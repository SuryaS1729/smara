import { drizzle } from "drizzle-orm/d1";
import type {
  ErrorType,
  FsrsStateCode,
  WordMemoryRecord,
  WordRecord,
  WordRegister,
  WordStatus,
} from "@smara/core";
import * as schema from "./schema.js";

export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Database = ReturnType<typeof createDb>;

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapWordRow(row: typeof schema.words.$inferSelect): WordRecord {
  return {
    id: row.id,
    userId: row.userId,
    lemma: row.lemma,
    normalizedLemma: row.normalizedLemma,
    partOfSpeech: row.partOfSpeech,
    phonetic: row.phonetic,
    definition: row.definition,
    nuanceNote: row.nuanceNote,
    exampleSentence: row.exampleSentence,
    register: (row.register as WordRegister) ?? "neutral",
    domainTags: safeJsonParse<string[]>(row.domainTags, []),
    sourceContext: row.sourceContext,
    status: (row.status as WordStatus) ?? "new",
    createdAt: row.createdAt,
  };
}

export function mapMemoryRow(row: typeof schema.wordMemory.$inferSelect): WordMemoryRecord {
  return {
    wordId: row.wordId,
    userId: row.userId,
    fsrsState: (row.fsrsState as FsrsStateCode) ?? 0,
    stability: row.stability,
    stabilityFast: row.stabilityFast,
    difficulty: row.difficulty,
    elapsedDays: row.elapsedDays,
    scheduledDays: row.scheduledDays,
    reps: row.reps,
    lapses: row.lapses,
    dueAt: row.dueAt,
    lastReviewAt: row.lastReviewAt,
    lastExposedAt: row.lastExposedAt,
    lastActiveAt: row.lastActiveAt,
    passiveStreak: row.passiveStreak,
    productionVerified: row.productionVerified === 1,
    errorDebt: row.errorDebt,
    lastErrorType: (row.lastErrorType as ErrorType | null) ?? null,
    lastErrorNote: row.lastErrorNote,
    updatedAt: row.updatedAt,
  };
}
