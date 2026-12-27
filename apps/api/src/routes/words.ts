import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  BulkCreateWordsInputSchema,
  CreateWordInputSchema,
  QuickRecallInputSchema,
  UpdateWordInputSchema,
  applyMemorySignal,
  computeRetrievability,
  createInitialWordMemory,
  deriveWordStatus,
  getFsrsScheduler,
} from "@smara/core";
import { createLlmProvider } from "../ai/provider.js";
import { enrichWordWithLlm } from "../ai/services.js";
import type { Database } from "../db/index.js";
import { mapMemoryRow, mapWordRow } from "../db/index.js";
import { reviewLogs, wordMemory, words } from "../db/schema.js";
import type { AppContext, Env } from "../env.js";
import { lookupDictionaryWord } from "../lib/dictionary.js";
import { ensureUserPreferences, generateId, loadUserWordsWithMemory } from "../lib/helpers.js";

async function enrichWordInBackground(
  db: Database,
  env: Env,
  params: {
    wordId: string;
    userId: string;
    lemma: string;
    sourceContext?: string;
    customDefinition?: string;
  },
): Promise<void> {
  try {
    const prefs = await ensureUserPreferences(db, params.userId);
    const provider = createLlmProvider(env, prefs.aiProvider);
    const enriched = await enrichWordWithLlm(
      provider,
      params.lemma,
      params.sourceContext,
      params.customDefinition,
    );

    await db
      .update(words)
      .set({
        lemma: enriched.lemma,
        partOfSpeech: enriched.partOfSpeech,
        ...(enriched.phonetic ? { phonetic: enriched.phonetic } : {}),
        definition: params.customDefinition ?? enriched.definition,
        nuanceNote: enriched.nuanceNote,
        exampleSentence: enriched.exampleSentence,
        register: enriched.register,
        domainTags: JSON.stringify(enriched.domainTags),
      })
      .where(and(eq(words.id, params.wordId), eq(words.userId, params.userId)));
  } catch (err) {
    console.warn(
      `[words] Background enrichment failed for "${params.lemma}" (${params.wordId}):`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

function runInBackground(
  c: { executionCtx?: { waitUntil: (promise: Promise<unknown>) => void } },
  promise: Promise<unknown>,
): void {
  try {
    c.executionCtx?.waitUntil(promise);
  } catch {
    // In unit tests without a Workers ExecutionContext, let the promise settle quietly.
    void promise;
  }
}

export const wordsRoutes = new Hono<AppContext>();

wordsRoutes.get("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const filter = c.req.query("filter"); // all | due | struggling | new | mastered | archived
  const q = c.req.query("q")?.trim().toLowerCase();
  const nowMs = Date.now();

  let items = await loadUserWordsWithMemory(db, user.id, nowMs);

  items = items.map((item) => ({
    ...item,
    status: deriveWordStatus(item.memory, item.retrievability, item.status),
  }));

  if (filter === "due") {
    items = items.filter((w) => w.status !== "archived" && w.memory.dueAt <= nowMs);
  } else if (filter === "struggling") {
    items = items.filter(
      (w) => w.status !== "archived" && (w.memory.errorDebt >= 0.5 || w.memory.fsrsState === 3),
    );
  } else if (filter === "new" || filter === "mastered" || filter === "archived") {
    items = items.filter((w) => w.status === filter);
  } else {
    items = items.filter((w) => w.status !== "archived");
  }

  if (q) {
    items = items.filter(
      (w) =>
        w.normalizedLemma.includes(q) ||
        w.definition.toLowerCase().includes(q) ||
        w.domainTags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }

  items.sort((a, b) => b.createdAt - a.createdAt);
  return c.json({ words: items });
});

wordsRoutes.post("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const body = await c.req.json();
  const parsed = CreateWordInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid word payload", details: parsed.error.flatten() }, 400);
  }

  const trimmedLemma = parsed.data.lemma.trim().replace(/\s+/g, " ");
  const normalizedLemma = trimmedLemma.toLowerCase();
  const existing = await db
    .select()
    .from(words)
    .where(and(eq(words.userId, user.id), eq(words.normalizedLemma, normalizedLemma)))
    .get();

  if (existing) {
    return c.json({ error: `"${trimmedLemma}" is already in your vault.`, wordId: existing.id }, 409);
  }

  const dictEntry = await lookupDictionaryWord(trimmedLemma);

  const initialLemma = dictEntry?.lemma ?? trimmedLemma;
  const initialPartOfSpeech =
    dictEntry?.partOfSpeech ?? (trimmedLemma.includes(" ") ? "phrase" : "word");
  const initialPhonetic = dictEntry?.phonetic ?? null;
  const initialDefinition =
    parsed.data.customDefinition ?? dictEntry?.definition ?? "Enriching definition...";
  const initialExampleSentence = dictEntry?.exampleSentence ?? null;

  const nowMs = Date.now();
  const wordId = generateId();
  const initialMemory = createInitialWordMemory(wordId, user.id, nowMs);

  await db.batch([
    db.insert(words).values({
      id: wordId,
      userId: user.id,
      lemma: initialLemma,
      normalizedLemma,
      partOfSpeech: initialPartOfSpeech,
      phonetic: initialPhonetic,
      definition: initialDefinition,
      nuanceNote: null,
      exampleSentence: initialExampleSentence,
      register: "neutral",
      domainTags: JSON.stringify([]),
      sourceContext: parsed.data.sourceContext ?? null,
      status: "new",
      createdAt: nowMs,
    }),
    db.insert(wordMemory).values({
      wordId: initialMemory.wordId,
      userId: initialMemory.userId,
      fsrsState: initialMemory.fsrsState,
      stability: initialMemory.stability,
      stabilityFast: initialMemory.stabilityFast,
      difficulty: initialMemory.difficulty,
      elapsedDays: initialMemory.elapsedDays,
      scheduledDays: initialMemory.scheduledDays,
      reps: initialMemory.reps,
      lapses: initialMemory.lapses,
      dueAt: initialMemory.dueAt,
      lastReviewAt: initialMemory.lastReviewAt,
      lastExposedAt: initialMemory.lastExposedAt,
      lastActiveAt: initialMemory.lastActiveAt,
      passiveStreak: initialMemory.passiveStreak,
      productionVerified: 0,
      errorDebt: initialMemory.errorDebt,
      lastErrorType: null,
      lastErrorNote: null,
      updatedAt: nowMs,
    }),
  ]);

  runInBackground(
    c,
    enrichWordInBackground(db, c.env, {
      wordId,
      userId: user.id,
      lemma: trimmedLemma,
      sourceContext: parsed.data.sourceContext,
      customDefinition: parsed.data.customDefinition,
    }),
  );

  return c.json(
    {
      word: {
        id: wordId,
        userId: user.id,
        lemma: initialLemma,
        normalizedLemma,
        partOfSpeech: initialPartOfSpeech,
        phonetic: initialPhonetic,
        definition: initialDefinition,
        nuanceNote: null,
        exampleSentence: initialExampleSentence,
        register: "neutral" as const,
        domainTags: [],
        sourceContext: parsed.data.sourceContext ?? null,
        status: "new" as const,
        createdAt: nowMs,
        memory: initialMemory,
        retrievability: 0,
      },
    },
    201,
  );
});

wordsRoutes.post("/bulk", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const body = await c.req.json();
  const parsed = BulkCreateWordsInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid bulk word payload", details: parsed.error.flatten() }, 400);
  }

  const added: string[] = [];
  const skipped: string[] = [];
  const toEnrich: Array<{ wordId: string; lemma: string; sourceContext?: string }> = [];

  for (const entry of parsed.data.words) {
    const trimmedLemma = entry.lemma.trim().replace(/\s+/g, " ");
    const normalizedLemma = trimmedLemma.toLowerCase();
    const existing = await db
      .select({ id: words.id })
      .from(words)
      .where(and(eq(words.userId, user.id), eq(words.normalizedLemma, normalizedLemma)))
      .get();

    if (existing) {
      skipped.push(entry.lemma);
      continue;
    }

    const dictEntry = await lookupDictionaryWord(trimmedLemma, 1000);
    const nowMs = Date.now();
    const wordId = generateId();
    const initialMemory = createInitialWordMemory(wordId, user.id, nowMs);
    const initialLemma = dictEntry?.lemma ?? trimmedLemma;

    await db.batch([
      db.insert(words).values({
        id: wordId,
        userId: user.id,
        lemma: initialLemma,
        normalizedLemma,
        partOfSpeech: dictEntry?.partOfSpeech ?? (trimmedLemma.includes(" ") ? "phrase" : "word"),
        phonetic: dictEntry?.phonetic ?? null,
        definition: dictEntry?.definition ?? "Enriching definition...",
        nuanceNote: null,
        exampleSentence: dictEntry?.exampleSentence ?? null,
        register: "neutral",
        domainTags: JSON.stringify([]),
        sourceContext: entry.sourceContext ?? null,
        status: "new",
        createdAt: nowMs,
      }),
      db.insert(wordMemory).values({
        wordId: initialMemory.wordId,
        userId: initialMemory.userId,
        fsrsState: 0,
        stability: 0,
        stabilityFast: 0,
        difficulty: 5.0,
        elapsedDays: 0,
        scheduledDays: 0,
        reps: 0,
        lapses: 0,
        dueAt: nowMs,
        lastReviewAt: null,
        lastExposedAt: null,
        lastActiveAt: null,
        passiveStreak: 0,
        productionVerified: 0,
        errorDebt: 0,
        lastErrorType: null,
        lastErrorNote: null,
        updatedAt: nowMs,
      }),
    ]);

    added.push(initialLemma);
    toEnrich.push({ wordId, lemma: trimmedLemma, sourceContext: entry.sourceContext });
  }

  if (toEnrich.length > 0) {
    runInBackground(
      c,
      (async () => {
        for (const item of toEnrich) {
          await enrichWordInBackground(db, c.env, {
            wordId: item.wordId,
            userId: user.id,
            lemma: item.lemma,
            sourceContext: item.sourceContext,
          });
        }
      })(),
    );
  }

  return c.json({ addedCount: added.length, added, skipped }, 201);
});

wordsRoutes.patch("/:id", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const wordId = c.req.param("id");
  const body = await c.req.json();
  const parsed = UpdateWordInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid update payload", details: parsed.error.flatten() }, 400);
  }

  const existing = await db
    .select()
    .from(words)
    .where(and(eq(words.id, wordId), eq(words.userId, user.id)))
    .get();

  if (!existing) {
    return c.json({ error: "Word not found" }, 404);
  }

  await db
    .update(words)
    .set({
      ...(parsed.data.definition !== undefined ? { definition: parsed.data.definition } : {}),
      ...(parsed.data.nuanceNote !== undefined ? { nuanceNote: parsed.data.nuanceNote } : {}),
      ...(parsed.data.sourceContext !== undefined
        ? { sourceContext: parsed.data.sourceContext }
        : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    })
    .where(and(eq(words.id, wordId), eq(words.userId, user.id)));

  return c.json({ ok: true });
});

wordsRoutes.post("/:id/recall", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const wordId = c.req.param("id");
  const body = await c.req.json();
  const parsed = QuickRecallInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid recall payload", details: parsed.error.flatten() }, 400);
  }

  const wordRow = await db
    .select()
    .from(words)
    .where(and(eq(words.id, wordId), eq(words.userId, user.id)))
    .get();

  if (!wordRow) {
    return c.json({ error: "Word not found" }, 404);
  }

  const memRow = await db
    .select()
    .from(wordMemory)
    .where(and(eq(wordMemory.wordId, wordId), eq(wordMemory.userId, user.id)))
    .get();

  if (!memRow) {
    return c.json({ error: "Word memory record not found" }, 404);
  }

  const word = mapWordRow(wordRow);
  const currentMem = mapMemoryRow(memRow);
  const nowMs = Date.now();
  const scheduler = await getFsrsScheduler();

  const signal = parsed.data.remembered
    ? ({ source: "passive_read" } as const)
    : ({ source: "peek_lapse", peekCount: 1, markedFuzzy: true } as const);

  const { nextMemory, reviewLog } = await applyMemorySignal(currentMem, signal, nowMs, scheduler);
  const nextRetrievability = await computeRetrievability(nextMemory, nowMs, scheduler);
  const nextStatus = deriveWordStatus(nextMemory, nextRetrievability, word.status);

  await db.batch([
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
    memory: {
      ...nextMemory,
      status: nextStatus,
      retrievability: nextRetrievability,
    },
  });
});

wordsRoutes.delete("/:id", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const wordId = c.req.param("id");

  const existing = await db
    .select({ id: words.id })
    .from(words)
    .where(and(eq(words.id, wordId), eq(words.userId, user.id)))
    .get();

  if (!existing) {
    return c.json({ error: "Word not found" }, 404);
  }

  await db.delete(words).where(and(eq(words.id, wordId), eq(words.userId, user.id)));
  return c.json({ ok: true });
});
