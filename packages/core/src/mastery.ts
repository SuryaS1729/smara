import type { WordMemoryRecord, WordStatus } from "./types";

export type ConfidenceBand = "unseen" | "fading" | "settling" | "rooted";

export interface WordConfidenceSnapshot {
  score: number; // 0..100
  band: ConfidenceBand;
  retrievabilityPct: number; // 0..100
  stabilityDays: number;
  isUnseen: boolean;
}

export interface MemoryCurvePoint {
  day: number;
  retention: number; // 0..1
}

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

// FSRS-7 default forgetting-curve parameters (w[23..33] from ts-fsrs v6).
// Kept dependency-free so @smara/core/mastery stays pure for React Native / Metro.
const FSRS7_CURVE_BOUNDS = {
  sMin: 1e-4,
  sMax: 36500,
  dMin: 1,
  dMax: 10,
} as const;

const FSRS7_W23 = 0.1567;
const FSRS7_W24 = 0.0801;
const FSRS7_W25 = 0.2421;
const FSRS7_W26 = 0.9464;
const FSRS7_W27 = 0.1433;
const FSRS7_W28 = 0.7145;
const FSRS7_W29 = 0;
const FSRS7_W30 = 0.5667;
const FSRS7_W31 = 0.3734;
const FSRS7_W32 = 0.5333;
const FSRS7_W33 = 0.3048;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Evaluates the exact FSRS-7 dual-trace forgetting curve (fast + slow trace)
 * matching `ts-fsrs` v6's `FSRS7Algorithm.curve`.
 */
export function evaluateFsrs7Curve(
  state: { stability: number; stabilityFast: number; difficulty: number },
  elapsedDays: number,
): number {
  const s = clamp(state.stability, FSRS7_CURVE_BOUNDS.sMin, FSRS7_CURVE_BOUNDS.sMax);
  const sFast = clamp(
    state.stabilityFast > 0 ? state.stabilityFast : s * 0.8,
    FSRS7_CURVE_BOUNDS.sMin,
    FSRS7_CURVE_BOUNDS.sMax,
  );
  const d = clamp(state.difficulty, FSRS7_CURVE_BOUNDS.dMin, FSRS7_CURVE_BOUNDS.dMax);
  const days = Math.max(0, elapsedDays);

  const fastDecay = -clamp(FSRS7_W23 * Math.pow(sFast, FSRS7_W33 - 0.3), 0.01, 0.95);
  const fastScale = (Math.exp(Math.min(Math.log(FSRS7_W25) / fastDecay, 60)) - 1) / sFast;
  const fastRecall = Math.pow(1 + fastScale * days, fastDecay);

  const slowDecay = -clamp(FSRS7_W24, 0.01, 0.95);
  const slowScale =
    ((Math.pow(FSRS7_W26, 1 / slowDecay) - 1) * Math.exp((d - 5) * (FSRS7_W32 - 0.3))) / s;
  const slowRecall = Math.pow(1 + slowScale * days, slowDecay);

  const weight1 = FSRS7_W27 * Math.pow(sFast, -FSRS7_W29);
  const weight2 = FSRS7_W28 * Math.pow(s, FSRS7_W30) * Math.exp((d - 5) * (FSRS7_W31 - 0.5));
  const total = weight1 + weight2;

  const raw = ((weight1 * fastRecall + weight2 * slowRecall) / total) * 0.99998 + 1e-5;
  if (!Number.isFinite(raw)) return 0;
  return clamp(raw, 0, 1);
}

/**
 * Computes a single intuitive 0..100 confidence score for a word from its
 * FSRS-7 memory state, combining current recall probability, stability depth,
 * unresolved error debt, and evidence tier (passive vs recognition vs production).
 */
export function computeWordConfidence(
  memory: WordMemoryRecord,
  retrievability: number,
): WordConfidenceSnapshot {
  const isUnseen = memory.reps === 0 && memory.lastExposedAt === null;
  const clampedR = Math.max(0, Math.min(1, Number.isFinite(retrievability) ? retrievability : 0));
  const stabilityDays = Math.max(0, Number.isFinite(memory.stability) ? memory.stability : 0);

  if (isUnseen) {
    return {
      score: 0,
      band: "unseen",
      retrievabilityPct: 0,
      stabilityDays: 0,
      isUnseen: true,
    };
  }

  // Log-scaled stability depth: ~0.35 at 2d, ~0.60 at 7d, ~0.79 at 14d, 1.0 at 30d+
  const stabilityDepth = Math.min(1, Math.log2(1 + stabilityDays) / Math.log2(31));
  const base = 0.55 * clampedR + 0.45 * stabilityDepth;
  const debtFactor = Math.max(0.45, 1 - Math.max(0, memory.errorDebt) * 0.18);
  // Evidence-depth weighting: passive-only caps in "settling", recognition can reach "rooted",
  // and verified production receives full confidence credit.
  const activeFactor = memory.productionVerified
    ? 1.0
    : memory.lastActiveAt !== null
      ? 0.93
      : 0.86;

  const score = Math.round(Math.max(1, Math.min(100, base * debtFactor * activeFactor * 100)));

  let band: ConfidenceBand;
  if (score >= 80) band = "rooted";
  else if (score >= 50) band = "settling";
  else band = "fading";

  return {
    score,
    band,
    retrievabilityPct: Math.round(clampedR * 100),
    stabilityDays: Math.round(stabilityDays * 10) / 10,
    isUnseen: false,
  };
}

/**
 * Projects the exact FSRS-7 dual-trace forgetting curve over the next `horizonDays`,
 * anchored cleanly to the word's `currentRetrievability` at day 0.
 */
export function predictMemoryCurve(
  memory: WordMemoryRecord,
  currentRetrievability: number,
  horizonDays = 30,
  steps = 15,
): MemoryCurvePoint[] {
  const isUnseen = memory.reps === 0 && memory.lastExposedAt === null;
  const points: MemoryCurvePoint[] = [];

  if (isUnseen || memory.stability <= 0) {
    for (let i = 0; i <= steps; i++) {
      points.push({ day: (horizonDays * i) / steps, retention: 0 });
    }
    return points;
  }

  const state = {
    stability: memory.stability,
    stabilityFast: memory.stabilityFast > 0 ? memory.stabilityFast : memory.stability * 0.8,
    difficulty: Number.isFinite(memory.difficulty) ? memory.difficulty : 5,
  };

  const r0 = clamp(Number.isFinite(currentRetrievability) ? currentRetrievability : 0, 0.01, 1);
  const rAtZero = evaluateFsrs7Curve(state, 0);

  // Recover effective elapsed time t0 on the FSRS-7 curve matching r0 so the curve connects smoothly
  let t0 = 0;
  if (r0 < rAtZero) {
    let low = 0;
    let high = Math.max(1, state.stability);
    while (evaluateFsrs7Curve(state, high) > r0 && high < FSRS7_CURVE_BOUNDS.sMax) {
      high = Math.min(FSRS7_CURVE_BOUNDS.sMax, high * 2);
    }
    for (let i = 0; i < 36; i++) {
      const mid = (low + high) / 2;
      if (evaluateFsrs7Curve(state, mid) > r0) low = mid;
      else high = mid;
    }
    t0 = (low + high) / 2;
  }

  for (let i = 0; i <= steps; i++) {
    const day = (horizonDays * i) / steps;
    const retention = i === 0 ? r0 : evaluateFsrs7Curve(state, t0 + day);
    points.push({
      day,
      retention: clamp(retention, 0, 1),
    });
  }

  return points;
}

export function deriveWordStatus(
  memory: WordMemoryRecord,
  retrievability: number,
  currentStatus: WordStatus,
): WordStatus {
  if (currentStatus === "archived") return "archived";
  if (memory.reps === 0 && memory.lastExposedAt === null) return "new";

  const activelyVerified =
    memory.productionVerified || (memory.lastActiveAt !== null && memory.reps >= 4);

  if (
    memory.stability >= 21 &&
    retrievability >= 0.85 &&
    memory.errorDebt < 0.25 &&
    activelyVerified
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
    const activeBonus = item.memory.productionVerified
      ? 1
      : item.memory.lastActiveAt !== null
        ? 0.92
        : 0.84;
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
