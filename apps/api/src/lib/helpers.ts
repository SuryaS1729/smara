import { eq } from "drizzle-orm";
import {
  computeRetrievability,
  createInitialWordMemory,
  getFsrsScheduler,
  type UserPreferencesRecord,
  type WordWithMemory,
} from "@smara/core";
import { mapMemoryRow, mapWordRow, safeJsonParse, type Database } from "../db/index.js";
import { userPreferences, wordMemory, words } from "../db/schema.js";

export function getLocalDateString(timezone: string, nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(nowMs));
    const year = parts.find((p) => p.type === "year")?.value ?? "1970";
    const month = parts.find((p) => p.type === "month")?.value ?? "01";
    const day = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${year}-${month}-${day}`;
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

export function getLocalHour(timezone: string, nowMs = Date.now()): number {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false,
    }).format(new Date(nowMs));
    const parsed = Number.parseInt(hourStr, 10);
    return Number.isNaN(parsed) ? 0 : parsed % 24;
  } catch {
    return new Date(nowMs).getUTCHours();
  }
}

export async function ensureUserPreferences(
  db: Database,
  userId: string,
): Promise<UserPreferencesRecord> {
  const existing = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .get();

  if (existing) {
    return {
      userId: existing.userId,
      timezone: existing.timezone,
      deliveryHour: existing.deliveryHour,
      wordsPerParagraph: existing.wordsPerParagraph,
      dailyNewWordCap: existing.dailyNewWordCap,
      preferredGenres: safeJsonParse<string[]>(existing.preferredGenres, []),
      aiProvider: existing.aiProvider === "gemini" ? "gemini" : "sarvam",
      expoPushToken: existing.expoPushToken,
      streakCount: existing.streakCount,
      lastActiveDate: existing.lastActiveDate,
      updatedAt: existing.updatedAt,
    };
  }

  const now = Date.now();
  await db
    .insert(userPreferences)
    .values({
      userId,
      timezone: "UTC",
      deliveryHour: 8,
      wordsPerParagraph: 5,
      dailyNewWordCap: 2,
      preferredGenres: "[]",
      aiProvider: "sarvam",
      expoPushToken: null,
      streakCount: 0,
      lastActiveDate: null,
      updatedAt: now,
    })
    .onConflictDoNothing();

  return {
    userId,
    timezone: "UTC",
    deliveryHour: 8,
    wordsPerParagraph: 5,
    dailyNewWordCap: 2,
    preferredGenres: [],
    aiProvider: "sarvam",
    expoPushToken: null,
    streakCount: 0,
    lastActiveDate: null,
    updatedAt: now,
  };
}

export async function loadUserWordsWithMemory(
  db: Database,
  userId: string,
  nowMs = Date.now(),
): Promise<WordWithMemory[]> {
  const rows = await db
    .select({
      word: words,
      memory: wordMemory,
    })
    .from(words)
    .leftJoin(wordMemory, eq(words.id, wordMemory.wordId))
    .where(eq(words.userId, userId));

  const scheduler = await getFsrsScheduler();

  return Promise.all(
    rows.map(async (row) => {
      const mappedWord = mapWordRow(row.word);
      const mappedMemory = row.memory
        ? mapMemoryRow(row.memory)
        : createInitialWordMemory(mappedWord.id, userId, mappedWord.createdAt);
      const retrievability = await computeRetrievability(mappedMemory, nowMs, scheduler);
      return {
        ...mappedWord,
        memory: mappedMemory,
        retrievability,
      };
    }),
  );
}

export function generateId(): string {
  return crypto.randomUUID();
}
