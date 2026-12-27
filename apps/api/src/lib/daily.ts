import { and, desc, eq } from "drizzle-orm";
import {
  pickNextGenre,
  selectDailyWords,
  type DailyParagraphRecord,
  type WordMatchSpan,
} from "@smara/core";
import { createLlmProvider } from "../ai/provider.js";
import { generateDailyParagraphWithLlm, generateEditorialImage } from "../ai/services.js";
import { safeJsonParse, type Database } from "../db/index.js";
import { dailyParagraphs, paragraphWordEvents } from "../db/schema.js";
import type { Env } from "../env.js";
import {
  ensureUserPreferences,
  generateId,
  getLocalDateString,
  loadUserWordsWithMemory,
} from "./helpers.js";

export function mapParagraphRow(
  row: typeof dailyParagraphs.$inferSelect,
): DailyParagraphRecord {
  return {
    id: row.id,
    userId: row.userId,
    localDate: row.localDate,
    genre: row.genre,
    title: row.title,
    body: row.body,
    wordMappings: safeJsonParse<WordMatchSpan[]>(row.wordMappings, []),
    modelUsed: row.modelUsed,
    imageUrl: row.imageKey ? `/api/today/${row.id}/image?v=${row.createdAt}` : null,
    readCompletedAt: row.readCompletedAt,
    userLiked: row.userLiked,
    createdAt: row.createdAt,
  };
}

export async function getOrCreateDailyParagraph(
  db: Database,
  env: Env,
  userId: string,
  options?: { forceRegenerate?: boolean; nowMs?: number },
): Promise<
  | { status: "ready"; paragraph: DailyParagraphRecord }
  | { status: "needs_words"; wordCount: number; minimumRequired: number }
> {
  const nowMs = options?.nowMs ?? Date.now();
  const prefs = await ensureUserPreferences(db, userId);
  const localDate = getLocalDateString(prefs.timezone, nowMs);

  const existing = await db
    .select()
    .from(dailyParagraphs)
    .where(and(eq(dailyParagraphs.userId, userId), eq(dailyParagraphs.localDate, localDate)))
    .get();

  if (existing && !options?.forceRegenerate) {
    return { status: "ready", paragraph: mapParagraphRow(existing) };
  }

  const allWords = await loadUserWordsWithMemory(db, userId, nowMs);
  const activeWords = allWords.filter((w) => w.status !== "archived");

  const minimumRequired = 3;
  if (activeWords.length < minimumRequired) {
    return { status: "needs_words", wordCount: activeWords.length, minimumRequired };
  }

  const recentRows = await db
    .select({ genre: dailyParagraphs.genre })
    .from(dailyParagraphs)
    .where(eq(dailyParagraphs.userId, userId))
    .orderBy(desc(dailyParagraphs.createdAt))
    .limit(7);

  const selectedWords = selectDailyWords(activeWords, {
    count: Math.min(prefs.wordsPerParagraph, activeWords.length),
    dailyNewWordCap: prefs.dailyNewWordCap,
    nowMs,
  });

  const genre = pickNextGenre(
    recentRows.map((r) => r.genre),
    prefs.preferredGenres,
    nowMs,
  );

  const provider = createLlmProvider(env, prefs.aiProvider);
  const { output, modelUsed } = await generateDailyParagraphWithLlm(provider, selectedWords, genre);

  if (existing && options?.forceRegenerate) {
    const imageKey = await generateEditorialImage(env, output.imagePrompt ?? output.title, existing.id);
    await db.batch([
      db.delete(paragraphWordEvents).where(eq(paragraphWordEvents.paragraphId, existing.id)),
      db
        .update(dailyParagraphs)
        .set({
          genre: genre.id,
          title: output.title,
          body: output.body,
          wordMappings: JSON.stringify(output.matches),
          modelUsed,
          imageKey,
          readCompletedAt: null,
          userLiked: null,
          createdAt: nowMs,
        })
        .where(eq(dailyParagraphs.id, existing.id)),
    ]);

    return {
      status: "ready",
      paragraph: {
        id: existing.id,
        userId,
        localDate,
        genre: genre.id,
        title: output.title,
        body: output.body,
        wordMappings: output.matches,
        modelUsed,
        imageUrl: imageKey ? `/api/today/${existing.id}/image?v=${nowMs}` : null,
        readCompletedAt: null,
        userLiked: null,
        createdAt: nowMs,
      },
    };
  }

  const id = generateId();
  const imageKey = await generateEditorialImage(env, output.imagePrompt ?? output.title, id);
  await db.insert(dailyParagraphs).values({
    id,
    userId,
    localDate,
    genre: genre.id,
    title: output.title,
    body: output.body,
    wordMappings: JSON.stringify(output.matches),
    modelUsed,
    imageKey,
    readCompletedAt: null,
    userLiked: null,
    createdAt: nowMs,
  });

  return {
    status: "ready",
    paragraph: {
      id,
      userId,
      localDate,
      genre: genre.id,
      title: output.title,
      body: output.body,
      wordMappings: output.matches,
      modelUsed,
      imageUrl: imageKey ? `/api/today/${id}/image?v=${nowMs}` : null,
      readCompletedAt: null,
      userLiked: null,
      createdAt: nowMs,
    },
  };
}
