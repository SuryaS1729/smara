import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  SubmitExerciseInputSchema,
  applyMemorySignal,
  computeRetrievability,
  deriveWordStatus,
  getFsrsScheduler,
  rankExerciseQueue,
} from "@smara/core";
import { createLlmProvider } from "../ai/provider.js";
import { gradeExerciseWithLlm } from "../ai/services.js";
import { mapMemoryRow, mapWordRow } from "../db/index.js";
import {
  dailyParagraphs,
  exercises,
  paragraphWordEvents,
  reviewLogs,
  wordMemory,
  words,
} from "../db/schema.js";
import type { AppContext } from "../env.js";
import {
  ensureUserPreferences,
  generateId,
  getLocalDateString,
  loadUserWordsWithMemory,
} from "../lib/helpers.js";

export const exercisesRoutes = new Hono<AppContext>();

exercisesRoutes.get("/queue", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const nowMs = Date.now();

  const prefs = await ensureUserPreferences(db, user.id);
  const localDate = getLocalDateString(prefs.timezone, nowMs);
  const todayParagraph = await db
    .select({ id: dailyParagraphs.id })
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.userId, user.id), eq(dailyParagraphs.localDate, localDate)))
    .get();

  const peekedWordIds = new Set<string>();
  if (todayParagraph) {
    const events = await db
      .select()
      .from(paragraphWordEvents)
      .where(eq(paragraphWordEvents.paragraphId, todayParagraph.id));
    for (const evt of events) {
      if (evt.peekCount > 0 || evt.markedFuzzy === 1) {
        peekedWordIds.add(evt.wordId);
      }
    }
  }

  const allWords = await loadUserWordsWithMemory(db, user.id, nowMs);
  const queue = rankExerciseQueue(allWords, peekedWordIds, nowMs, 5).map((word) => ({
    word,
    exerciseType: "write_sentence" as const,
    paragraphId: todayParagraph?.id ?? null,
    wasPeekedToday: peekedWordIds.has(word.id),
    prompt: `Write one natural sentence using "${word.lemma}" so its meaning is clear from context.`,
  }));

  const recentHistory = await db
    .select()
    .from(exercises)
    .where(eq(exercises.userId, user.id))
    .orderBy(desc(exercises.createdAt))
    .limit(10);

  return c.json({ queue, recentHistory });
});

exercisesRoutes.post("/submit", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const body = await c.req.json();
  const parsed = SubmitExerciseInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid exercise submission", details: parsed.error.flatten() }, 400);
  }

  const wordRow = await db
    .select()
    .from(words)
    .where(and(eq(words.id, parsed.data.wordId), eq(words.userId, user.id)))
    .get();

  if (!wordRow) {
    return c.json({ error: "Word not found" }, 404);
  }

  const memRow = await db
    .select()
    .from(wordMemory)
    .where(and(eq(wordMemory.wordId, parsed.data.wordId), eq(wordMemory.userId, user.id)))
    .get();

  if (!memRow) {
    return c.json({ error: "Word memory record not found" }, 404);
  }

  const word = mapWordRow(wordRow);
  const currentMem = mapMemoryRow(memRow);
  const provider = createLlmProvider(c.env);

  const graded = await gradeExerciseWithLlm(
    provider,
    word,
    parsed.data.prompt,
    parsed.data.userResponse,
  );

  const nowMs = Date.now();
  const scheduler = await getFsrsScheduler();
  const { nextMemory, reviewLog } = await applyMemorySignal(
    currentMem,
    {
      source: "exercise",
      score: graded.score,
      errorType: graded.errorType,
      errorNote: graded.score <= 2 ? graded.feedback : null,
    },
    nowMs,
    scheduler,
  );

  const nextRetrievability = await computeRetrievability(nextMemory, nowMs, scheduler);
  const nextStatus = deriveWordStatus(nextMemory, nextRetrievability, word.status);
  const exerciseId = generateId();

  await db.batch([
    db.insert(exercises).values({
      id: exerciseId,
      userId: user.id,
      wordId: word.id,
      paragraphId: parsed.data.paragraphId ?? null,
      exerciseType: parsed.data.exerciseType,
      prompt: parsed.data.prompt,
      userResponse: parsed.data.userResponse,
      score: graded.score,
      errorType: graded.errorType,
      aiFeedback: graded.feedback,
      naturalRewrite: graded.naturalRewrite,
      createdAt: nowMs,
    }),
    db
      .update(wordMemory)
      .set({
        fsrsState: nextMemory.fsrsState,
        stability: nextMemory.stability,
        stabilityFast: nextMemory.stabilityFast,
        difficulty: nextMemory.difficulty,
        elapsedDays: nextMemory.elapsedDays,
        scheduledDays: nextMemory.scheduledDays,
        reps: nextMemory.reps,
        lapses: nextMemory.lapses,
        dueAt: nextMemory.dueAt,
        lastReviewAt: nextMemory.lastReviewAt,
        lastActiveAt: nextMemory.lastActiveAt,
        passiveStreak: nextMemory.passiveStreak,
        productionVerified: nextMemory.productionVerified ? 1 : 0,
        errorDebt: nextMemory.errorDebt,
        lastErrorType: nextMemory.lastErrorType,
        lastErrorNote: nextMemory.lastErrorNote,
        updatedAt: nowMs,
      })
      .where(eq(wordMemory.wordId, word.id)),
    db.update(words).set({ status: nextStatus }).where(eq(words.id, word.id)),
    db.insert(reviewLogs).values({
      id: generateId(),
      ...reviewLog,
    }),
  ]);

  return c.json({
    exercise: {
      id: exerciseId,
      wordId: word.id,
      lemma: word.lemma,
      score: graded.score,
      errorType: graded.errorType,
      aiFeedback: graded.feedback,
      naturalRewrite: graded.naturalRewrite,
    },
    memory: {
      ...nextMemory,
      status: nextStatus,
      retrievability: nextRetrievability,
    },
  });
});
