import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  ExerciseTypeSchema,
  SubmitExerciseInputSchema,
  applyMemorySignal,
  computeRetrievability,
  deriveWordStatus,
  getFsrsScheduler,
  pickPracticeExerciseType,
  pickWeightedPracticeWord,
  rankExerciseQueue,
  type ExerciseType,
  type MemorySignal,
} from "@smara/core";
import { createLlmProvider } from "../ai/provider.js";
import { generateQuickChallengeWithLlm, gradeExerciseWithLlm } from "../ai/services.js";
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

exercisesRoutes.get("/prompt", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const nowMs = Date.now();

  c.header("Cache-Control", "no-store");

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
  const activeWords = allWords.filter((w) => w.status !== "archived");

  if (activeWords.length === 0) {
    return c.json({ prompt: null });
  }

  const focusWordId = c.req.query("wordId")?.trim();
  const excludeParam = c.req.query("exclude")?.trim() ?? "";
  const excludeWordIds = new Set(
    excludeParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const requestedTypeRaw = c.req.query("type")?.trim();
  const parsedType = requestedTypeRaw ? ExerciseTypeSchema.safeParse(requestedTypeRaw) : null;

  const chosenWord =
    (focusWordId ? activeWords.find((w) => w.id === focusWordId) : null) ??
    pickWeightedPracticeWord(activeWords, {
      todayPeekedWordIds: peekedWordIds,
      excludeWordIds,
      nowMs,
    });

  if (!chosenWord) {
    return c.json({ prompt: null });
  }

  const exerciseType: ExerciseType = parsedType?.success
    ? parsedType.data
    : pickPracticeExerciseType(chosenWord);

  if (exerciseType === "cloze" || exerciseType === "spot_misuse") {
    try {
      const provider = createLlmProvider(c.env, prefs.aiProvider);
      const vaultDistractors = activeWords
        .filter((w) => w.id !== chosenWord.id && w.partOfSpeech === chosenWord.partOfSpeech)
        .map((w) => w.lemma);

      const challenge = await generateQuickChallengeWithLlm(
        provider,
        chosenWord,
        exerciseType,
        vaultDistractors,
      );

      return c.json({
        prompt: {
          word: chosenWord,
          exerciseType,
          paragraphId: todayParagraph?.id ?? null,
          prompt: challenge.prompt,
          choices: challenge.choices,
          correctIndex: challenge.correctIndex,
          explanation: challenge.explanation,
        },
      });
    } catch (err) {
      console.warn(
        `[exercises] Failed to generate ${exerciseType} challenge for "${chosenWord.lemma}", falling back to write_sentence:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return c.json({
    prompt: {
      word: chosenWord,
      exerciseType: "write_sentence" as const,
      paragraphId: todayParagraph?.id ?? null,
      prompt: `write a short sentence using "${chosenWord.lemma}" naturally.`,
    },
  });
});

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

  const focusWordId = c.req.query("wordId")?.trim();
  const allWords = await loadUserWordsWithMemory(db, user.id, nowMs);
  const rankedWords = rankExerciseQueue(allWords, peekedWordIds, nowMs, 5);

  let orderedWords = rankedWords;
  if (focusWordId) {
    const focused = allWords.find((w) => w.id === focusWordId && w.status !== "archived");
    if (focused) {
      orderedWords = [focused, ...rankedWords.filter((w) => w.id !== focused.id)].slice(0, 5);
    }
  }

  const queue = orderedWords.map((word) => ({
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
  const prefs = await ensureUserPreferences(db, user.id);

  const isQuickChoice =
    (parsed.data.exerciseType === "cloze" || parsed.data.exerciseType === "spot_misuse") &&
    parsed.data.isCorrect !== undefined;

  const graded = isQuickChoice
    ? {
        score: (parsed.data.isCorrect ? (parsed.data.usedHint ? 2 : 3) : 1) as 1 | 2 | 3 | 4,
        errorType: (parsed.data.isCorrect ? "none" : "wrong_meaning") as
          | "none"
          | "wrong_meaning",
        feedback:
          parsed.data.explanation?.trim() ||
          (parsed.data.isCorrect
            ? `Nice catch — "${word.lemma}" fits cleanly here.`
            : `"${word.lemma}" means: ${word.definition}`),
        naturalRewrite: null,
      }
    : await gradeExerciseWithLlm(
        createLlmProvider(c.env, prefs.aiProvider),
        word,
        parsed.data.prompt,
        parsed.data.userResponse,
      );

  const signal: MemorySignal = isQuickChoice
    ? {
        source: "recognition_exercise",
        correct: Boolean(parsed.data.isCorrect),
        usedHint: parsed.data.usedHint,
        errorNote: parsed.data.isCorrect ? null : graded.feedback,
      }
    : {
        source: "exercise",
        score: graded.score,
        usedHint: parsed.data.usedHint,
        errorType: graded.errorType,
        errorNote: graded.score <= 2 ? graded.feedback : null,
      };

  const nowMs = Date.now();
  const scheduler = await getFsrsScheduler();
  const { nextMemory, reviewLog, effectiveRating } = await applyMemorySignal(
    currentMem,
    signal,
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
      score: effectiveRating,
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
      score: effectiveRating,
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
