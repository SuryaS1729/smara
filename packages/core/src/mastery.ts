import type { WordMemoryRecord, WordStatus } from "./types.js";

export interface MasteryMetrics {
  totalWords: number;
  newCount: number;
  learningCount: number;
  reviewCount: number;
  masteredCount: number;
  strugglingCount: number;
  dueNowCount: number;
  vocabularyStrengthIndex: number; // 0..100
  averageRetrievability: number; // 0..100
}

export function deriveWordStatus(
  memory: WordMemoryRecord,
  retrievability: number,
  currentStatus: WordStatus,
): WordStatus {
  if (currentStatus === "archived") return "archived";
  if (memory.reps === 0 && memory.lastExposedAt === null) return "new";
  if (
    memory.stability >= 21 &&
    retrievability >= 0.85 &&
    (memory.productionVerified || memory.passiveStreak >= 4)
  ) {
    return "mastered";
  }
  if (memory.fsrsState === 1 || memory.fsrsState === 3 || memory.errorDebt >= 0.8) {
    return "learning";
  }
  return "review";
}

export function computeMasteryMetrics(
  items: Array<{ status: WordStatus; memory: WordMemoryRecord; retrievability: number }>,
  nowMs = Date.now(),
): MasteryMetrics {
  const active = items.filter((item) => item.status !== "archived");
  if (active.length === 0) {
    return {
      totalWords: 0,
      newCount: 0,
      learningCount: 0,
      reviewCount: 0,
      masteredCount: 0,
      strugglingCount: 0,
      dueNowCount: 0,
      vocabularyStrengthIndex: 0,
      averageRetrievability: 0,
    };
  }

  let newCount = 0;
  let learningCount = 0;
  let reviewCount = 0;
  let masteredCount = 0;
  let strugglingCount = 0;
  let dueNowCount = 0;
  let strengthSum = 0;
  let retrievabilitySum = 0;

  for (const item of active) {
    const derived = deriveWordStatus(item.memory, item.retrievability, item.status);
    if (derived === "new") newCount++;
    else if (derived === "learning") learningCount++;
    else if (derived === "mastered") masteredCount++;
    else reviewCount++;

    if (item.memory.errorDebt >= 0.5 || item.memory.fsrsState === 3) {
      strugglingCount++;
    }
    if (item.memory.dueAt <= nowMs) {
      dueNowCount++;
    }

    const stabilityFactor = Math.min(1, Math.log2(1 + Math.max(0, item.memory.stability)) / 5);
    const activeBonus = item.memory.productionVerified ? 1 : 0.88;
    strengthSum += item.retrievability * stabilityFactor * activeBonus;
    retrievabilitySum += item.retrievability;
  }

  return {
    totalWords: active.length,
    newCount,
    learningCount,
    reviewCount,
    masteredCount,
    strugglingCount,
    dueNowCount,
    vocabularyStrengthIndex: Math.round((strengthSum / active.length) * 100),
    averageRetrievability: Math.round((retrievabilitySum / active.length) * 100),
  };
}
