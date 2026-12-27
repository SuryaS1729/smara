import type { DailyParagraphRecord, WordStatus } from "@smara/core";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import {
  CompleteParagraphInputSchema,
  PeekWordInputSchema,
  applyMemorySignal,
  computeRetrievability,
  deriveWordStatus,
  getFsrsScheduler,
  rankExerciseQueue,
} from "@smara/core";
import { mapMemoryRow } from "../db/index.js";
import {
  dailyParagraphs,
  paragraphWordEvents,
  reviewLogs,
  userPreferences,
  wordMemory,
  words,
} from "../db/schema.js";
import type { AppContext } from "../env.js";
import { getOrCreateDailyParagraph, mapParagraphRow } from "../lib/daily.js";
import {
  ensureUserPreferences,
  generateId,
  getLocalDateString,
  loadUserWordsWithMemory,
} from "../lib/helpers.js";

export const todayRoutes = new Hono<AppContext>();

async function buildTodayReadyResponse(
  db: AppContext["Variables"]["db"],
  userId: string,
  paragraph: DailyParagraphRecord,
  nowMs: number,
) {
  const allWords = await loadUserWordsWithMemory(db, userId, nowMs);
  const wordsById = new Map(allWords.map((w) => [w.id, w]));

  const events = await db
    .select()
    .from(paragraphWordEvents)
    .where(eq(paragraphWordEvents.paragraphId, paragraph.id));

  const eventsByWordId = new Map(
    events.map((e) => [
      e.wordId,
      { peekCount: e.peekCount, markedFuzzy: e.markedFuzzy === 1 },
    ]),
  );

  const targetWords = paragraph.wordMappings
    .map((m) => {
      const word = wordsById.get(m.wordId);
      if (!word) return null;
      const evt = eventsByWordId.get(m.wordId);
      return {
        ...word,
        surfaceForm: m.surfaceForm,
        peekCount: evt?.peekCount ?? 0,
        markedFuzzy: evt?.markedFuzzy ?? false,
      };
    })
    .filter((w): w is NonNullable<typeof w> => w !== null);

  const peekedWordIds = new Set(
    events.filter((e) => e.peekCount > 0 || e.markedFuzzy === 1).map((e) => e.wordId),
  );
  const recommendedExercises = rankExerciseQueue(allWords, peekedWordIds, nowMs, 3);

  return {
    status: "ready" as const,
    paragraph,
    targetWords,
    recommendedExercises,
  };
}

todayRoutes.get("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const nowMs = Date.now();

  c.header("Cache-Control", "no-store");

  const result = await getOrCreateDailyParagraph(db, c.env, user.id, { nowMs });
  if (result.status === "needs_words") {
    return c.json(result);
  }

  return c.json(await buildTodayReadyResponse(db, user.id, result.paragraph, nowMs));
});

todayRoutes.get("/archive", async (c) => {
  const db = c.get("db");
  const user = c.get("user");

  c.header("Cache-Control", "no-store");

  const rows = await db
    .select({
      id: dailyParagraphs.id,
      localDate: dailyParagraphs.localDate,
      title: dailyParagraphs.title,
      genre: dailyParagraphs.genre,
      imageKey: dailyParagraphs.imageKey,
      readCompletedAt: dailyParagraphs.readCompletedAt,
      userLiked: dailyParagraphs.userLiked,
      createdAt: dailyParagraphs.createdAt,
    })
    .from(dailyParagraphs)
    .where(eq(dailyParagraphs.userId, user.id))
    .orderBy(desc(dailyParagraphs.localDate), desc(dailyParagraphs.createdAt))
    .limit(100);

  return c.json({
    issues: rows.map((row) => ({
      id: row.id,
      localDate: row.localDate,
      title: row.title,
      genre: row.genre,
      imageUrl: row.imageKey ? `/api/today/${row.id}/image?v=${row.createdAt}` : null,
      readCompletedAt: row.readCompletedAt,
      userLiked: row.userLiked,
      createdAt: row.createdAt,
    })),
  });
});

todayRoutes.get("/:id", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const paragraphId = c.req.param("id");
  const nowMs = Date.now();

  c.header("Cache-Control", "no-store");

  const row = await db
    .select()
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.id, paragraphId), eq(dailyParagraphs.userId, user.id)))
    .get();

  if (!row) {
    return c.json({ error: "Paragraph not found" }, 404);
  }

  return c.json(await buildTodayReadyResponse(db, user.id, mapParagraphRow(row), nowMs));
});

todayRoutes.get("/:id/image", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const paragraphId = c.req.param("id");

  if (!c.env.IMAGES) {
    return c.json({ error: "Image storage not configured" }, 404);
  }

  const row = await db
    .select({ imageKey: dailyParagraphs.imageKey })
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.id, paragraphId), eq(dailyParagraphs.userId, user.id)))
    .get();

  if (!row?.imageKey) {
    return c.json({ error: "Image not found" }, 404);
  }

  const obj = await c.env.IMAGES.get(row.imageKey);
  if (!obj) {
    return c.json({ error: "Image object not found" }, 404);
  }

  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "image/jpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
});

todayRoutes.post("/:id/peek", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const paragraphId = c.req.param("id");
  const body = await c.req.json();
  const parsed = PeekWordInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid peek payload", details: parsed.error.flatten() }, 400);
  }

  const paragraph = await db
    .select()
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.id, paragraphId), eq(dailyParagraphs.userId, user.id)))
    .get();
  if (!paragraph) {
    return c.json({ error: "Paragraph not found" }, 404);
  }

  const nowMs = Date.now();
  const existing = await db
    .select()
    .from(paragraphWordEvents)
    .where(
      and(
        eq(paragraphWordEvents.paragraphId, paragraphId),
        eq(paragraphWordEvents.wordId, parsed.data.wordId),
      ),
    )
    .get();

  const shouldIncrement = parsed.data.incrementPeek !== false;
  const nextPeekCount = (existing?.peekCount ?? 0) + (shouldIncrement ? 1 : 0);
  const nextMarkedFuzzy =
    parsed.data.markedFuzzy !== undefined
      ? parsed.data.markedFuzzy
      : existing?.markedFuzzy === 1;

  if (existing) {
    await db
      .update(paragraphWordEvents)
      .set({
        peekCount: nextPeekCount,
        markedFuzzy: nextMarkedFuzzy ? 1 : 0,
      })
      .where(eq(paragraphWordEvents.id, existing.id));
  } else {
    await db.insert(paragraphWordEvents).values({
      id: generateId(),
      paragraphId,
      wordId: parsed.data.wordId,
      userId: user.id,
      peekCount: nextPeekCount,
      markedFuzzy: nextMarkedFuzzy ? 1 : 0,
      createdAt: nowMs,
    });
  }

  return c.json({
    ok: true,
    peekCount: nextPeekCount,
    markedFuzzy: nextMarkedFuzzy,
  });
});

todayRoutes.post("/:id/complete", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const paragraphId = c.req.param("id");
  const rawBody = await c.req.json().catch(() => ({}));
  const parsed = CompleteParagraphInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Invalid complete payload" }, 400);
  }

  const row = await db
    .select()
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.id, paragraphId), eq(dailyParagraphs.userId, user.id)))
    .get();

  if (!row) {
    return c.json({ error: "Paragraph not found" }, 404);
  }

  const paragraph = mapParagraphRow(row);
  const nowMs = Date.now();

  // Idempotent: if already completed, only update userLiked if supplied
  if (paragraph.readCompletedAt !== null) {
    if (parsed.data.userLiked !== undefined) {
      await db
        .update(dailyParagraphs)
        .set({ userLiked: parsed.data.userLiked })
        .where(eq(dailyParagraphs.id, paragraphId));
    }
    return c.json({ ok: true, alreadyCompleted: true });
  }

  const events = await db
    .select()
    .from(paragraphWordEvents)
    .where(eq(paragraphWordEvents.paragraphId, paragraphId));
  const eventsByWord = new Map(events.map((e) => [e.wordId, e]));

  const scheduler = await getFsrsScheduler();
  const wordIds = paragraph.wordMappings.map((m) => m.wordId);
  const [memRows, wordStatusRows] =
    wordIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(wordMemory)
            .where(and(eq(wordMemory.userId, user.id), inArray(wordMemory.wordId, wordIds))),
          db
            .select({ id: words.id, status: words.status })
            .from(words)
            .where(and(eq(words.userId, user.id), inArray(words.id, wordIds))),
        ])
      : [[], []];
  const memByWordId = new Map(memRows.map((row) => [row.wordId, mapMemoryRow(row)]));
  const statusByWordId = new Map(wordStatusRows.map((row) => [row.id, row.status as WordStatus]));
  const lowerBody = paragraph.body.toLowerCase();

  const wordUpdateStatements = [];
  const processedWordIds = new Set<string>();
  for (const mapping of paragraph.wordMappings) {
    if (processedWordIds.has(mapping.wordId)) continue;
    const currentMem = memByWordId.get(mapping.wordId);
    if (!currentMem) continue;

    // Skip phantom mappings whose surfaceForm never actually appeared in the paragraph body
    if (!mapping.surfaceForm || !lowerBody.includes(mapping.surfaceForm.toLowerCase())) {
      continue;
    }
    processedWordIds.add(mapping.wordId);

    const evt = eventsByWord.get(mapping.wordId);
    const wasPeeked = evt !== undefined && (evt.peekCount > 0 || evt.markedFuzzy === 1);

    const { nextMemory, reviewLog } = await applyMemorySignal(
      currentMem,
      wasPeeked
        ? {
            source: "peek_lapse",
            peekCount: evt.peekCount,
            markedFuzzy: evt.markedFuzzy === 1,
          }
        : { source: "passive_read" },
      nowMs,
      scheduler,
    );

    const nextRetrievability = await computeRetrievability(nextMemory, nowMs, scheduler);
    const currentStatus = statusByWordId.get(mapping.wordId) ?? "review";
    const nextStatus = deriveWordStatus(nextMemory, nextRetrievability, currentStatus);

    wordUpdateStatements.push(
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
          lastExposedAt: nextMemory.lastExposedAt,
          passiveStreak: nextMemory.passiveStreak,
          errorDebt: nextMemory.errorDebt,
          updatedAt: nowMs,
        })
        .where(eq(wordMemory.wordId, mapping.wordId)),
      db.update(words).set({ status: nextStatus }).where(eq(words.id, mapping.wordId)),
      db.insert(reviewLogs).values({
        id: generateId(),
        ...reviewLog,
      }),
    );
  }

  // Update streak in user_preferences
  const prefs = await ensureUserPreferences(db, user.id);
  const todayStr = getLocalDateString(prefs.timezone, nowMs);
  const yesterdayStr = getLocalDateString(prefs.timezone, nowMs - 86_400_000);
  let nextStreak = prefs.streakCount;
  if (prefs.lastActiveDate !== todayStr) {
    nextStreak = prefs.lastActiveDate === yesterdayStr ? prefs.streakCount + 1 : 1;
  }

  await db.batch([
    db
      .update(dailyParagraphs)
      .set({
        readCompletedAt: nowMs,
        ...(parsed.data.userLiked !== undefined ? { userLiked: parsed.data.userLiked } : {}),
      })
      .where(eq(dailyParagraphs.id, paragraphId)),
    db
      .update(userPreferences)
      .set({
        streakCount: nextStreak,
        lastActiveDate: todayStr,
        updatedAt: nowMs,
      })
      .where(eq(userPreferences.userId, user.id)),
    ...wordUpdateStatements,
  ]);

  return c.json({ ok: true, streakCount: nextStreak });
});

todayRoutes.post("/:id/regenerate", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const nowMs = Date.now();

  c.header("Cache-Control", "no-store");

  const result = await getOrCreateDailyParagraph(db, c.env, user.id, {
    forceRegenerate: true,
    nowMs,
  });
  if (result.status === "needs_words") {
    return c.json(result);
  }

  return c.json(await buildTodayReadyResponse(db, user.id, result.paragraph, nowMs));
});
