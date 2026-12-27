import { DefaultScheduler, Rating, type DefaultScheduler as DefaultSchedulerInstance } from "ts-fsrs";
import type {
  ErrorType,
  FsrsStateCode,
  ReviewLogRecord,
  SignalSource,
  WordMemoryRecord,
} from "./types";

const MS_PER_DAY = 86_400_000;
const SAME_DAY_GUARD_DAYS = 0.5; // 12 hours
const PASSIVE_INIT_STABILITY_FACTOR = 0.5; // ~1.96d vs FSRS Good's ~3.92d
const PASSIVE_GAIN_DAMPENING = 0.45; // Passive reads capture 45% of an active Good gain
const PASSIVE_ONLY_STABILITY_CAP = 14; // Days; requires active check to grow past 14d
const MAX_INTERVAL_DAYS = 3650;
const DESIRED_RETENTION = 0.9;

type ScheduleStatus = "new" | "learning" | "review";

let cachedSchedulerPromise: Promise<DefaultSchedulerInstance<"FSRS-7">> | null = null;

export function getFsrsScheduler(options?: {
  enableFuzz?: boolean;
}): Promise<DefaultSchedulerInstance<"FSRS-7">> {
  if (options?.enableFuzz === false) {
    return DefaultScheduler({
      version: "FSRS-7",
      desiredRetention: DESIRED_RETENTION,
      enableShortTerm: false,
      enableFuzz: false,
      maximumInterval: MAX_INTERVAL_DAYS,
    });
  }

  if (!cachedSchedulerPromise) {
    cachedSchedulerPromise = DefaultScheduler({
      version: "FSRS-7",
      desiredRetention: DESIRED_RETENTION,
      enableShortTerm: false,
      enableFuzz: true,
      maximumInterval: MAX_INTERVAL_DAYS,
    });
  }

  return cachedSchedulerPromise;
}

function stateCodeToScheduleStatus(state: FsrsStateCode): ScheduleStatus {
  switch (state) {
    case 0:
      return "new";
    case 1:
    case 3:
      return "learning";
    case 2:
      return "review";
  }
}

function toFsrsStateCode(state: number): FsrsStateCode {
  if (state === 0 || state === 1 || state === 2 || state === 3) {
    return state;
  }
  return 2;
}

function toRating(score: 1 | 2 | 3 | 4) {
  switch (score) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

function roundMetric(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function computeNextScheduledDays(
  sched: DefaultSchedulerInstance<"FSRS-7">,
  state: { stability: number; stabilityFast: number; difficulty: number },
  fallbackDays: number,
): number {
  const raw = sched.model.nextInterval(state, DESIRED_RETENTION);
  if (!Number.isFinite(raw) || raw <= 0) {
    return Math.max(1, Math.min(MAX_INTERVAL_DAYS, Math.round(fallbackDays)));
  }
  return Math.max(1, Math.min(MAX_INTERVAL_DAYS, Math.round(raw)));
}

export function createInitialWordMemory(
  wordId: string,
  userId: string,
  nowMs = Date.now(),
): WordMemoryRecord {
  return {
    wordId,
    userId,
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
    productionVerified: false,
    errorDebt: 0,
    lastErrorType: null,
    lastErrorNote: null,
    updatedAt: nowMs,
  };
}

export async function computeRetrievability(
  memory: WordMemoryRecord,
  nowMs = Date.now(),
  scheduler?: DefaultSchedulerInstance<"FSRS-7">,
): Promise<number> {
  if (memory.reps === 0 || memory.stability <= 0 || memory.lastReviewAt === null) {
    return 0;
  }

  const sched = scheduler ?? (await getFsrsScheduler());
  const elapsedDays = Math.max(0, (nowMs - memory.lastReviewAt) / MS_PER_DAY);
  const raw = sched.model.forgettingCurve(
    {
      stability: memory.stability,
      stabilityFast: memory.stabilityFast > 0 ? memory.stabilityFast : memory.stability * 0.8,
      difficulty: memory.difficulty,
    },
    elapsedDays,
  );

  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(1, raw));
}

export type MemorySignal =
  | { source: "passive_read" }
  | { source: "peek_lapse"; peekCount: number; markedFuzzy?: boolean }
  | {
      source: "recognition_exercise";
      correct: boolean;
      usedHint?: boolean;
      errorNote?: string | null;
    }
  | {
      source: "exercise";
      score: 1 | 2 | 3 | 4;
      usedHint?: boolean;
      errorType?: ErrorType;
      errorNote?: string | null;
    };

export interface ApplyMemorySignalResult {
  nextMemory: WordMemoryRecord;
  reviewLog: Omit<ReviewLogRecord, "id">;
  effectiveRating: 1 | 2 | 3 | 4;
  sameDayGuarded: boolean;
}

/**
 * Calibrates Smara's multi-tier user signals onto FSRS-7 ratings:
 * - passive_read: 3 (Good), dampened stability gain & 14d passive-only ceiling
 * - peek_lapse: 2 (Hard) for 1 peek, 1 (Again) for fuzzy or 2+ peeks
 * - recognition_exercise (cloze / spot_misuse): max 3 (Good), 2 if hinted, 1 if wrong
 * - exercise (write_sentence): 1..4; using a hint drops positive grades by 1 (4->3, 3->2)
 */
export function resolveEffectiveRating(signal: MemorySignal): 1 | 2 | 3 | 4 {
  if (signal.source === "passive_read") {
    return 3;
  }
  if (signal.source === "peek_lapse") {
    return signal.markedFuzzy || signal.peekCount >= 2 ? 1 : 2;
  }
  if (signal.source === "recognition_exercise") {
    if (!signal.correct) return 1;
    return signal.usedHint ? 2 : 3;
  }
  // Free-form production exercise (write_sentence)
  if (signal.usedHint) {
    if (signal.score === 4) return 3;
    if (signal.score === 3) return 2;
  }
  return signal.score;
}

export async function applyMemorySignal(
  memory: WordMemoryRecord,
  signal: MemorySignal,
  nowMs = Date.now(),
  scheduler?: DefaultSchedulerInstance<"FSRS-7">,
): Promise<ApplyMemorySignalResult> {
  const sched = scheduler ?? (await getFsrsScheduler());
  const now = new Date(nowMs);
  const rating = resolveEffectiveRating(signal);

  const isBrandNew = memory.reps === 0 && memory.lastReviewAt === null;
  const elapsedDays =
    memory.lastReviewAt !== null ? Math.max(0, (nowMs - memory.lastReviewAt) / MS_PER_DAY) : 0;

  // Same-day positive review guard:
  // Repeating positive signals within 12h must not inflate reps, crash difficulty,
  // or compound stability. Lapses (rating <= 2) always apply immediately.
  const isSameDayPositive = !isBrandNew && elapsedDays < SAME_DAY_GUARD_DAYS && rating >= 3;

  let nextFsrsState: FsrsStateCode = memory.fsrsState;
  let nextStability = memory.stability;
  let nextStabilityFast =
    memory.stabilityFast > 0 ? memory.stabilityFast : Math.max(0, memory.stability * 0.8);
  let nextDifficulty = memory.difficulty;
  let nextScheduledDays = memory.scheduledDays;
  let nextDueAt = memory.dueAt;
  let nextReps = memory.reps;
  let nextLapses = memory.lapses;
  let nextLastReviewAt = memory.lastReviewAt;

  if (!isSameDayPositive) {
    const cardInput = isBrandNew
      ? sched.newCard({ now, cardId: memory.wordId })
      : {
          cardId: memory.wordId,
          stability: Math.max(0.01, memory.stability),
          stabilityFast:
            memory.stabilityFast > 0 ? memory.stabilityFast : Math.max(0.01, memory.stability * 0.8),
          difficulty: Math.max(1, Math.min(10, memory.difficulty)),
          state: memory.fsrsState,
          scheduleStatus: stateCodeToScheduleStatus(memory.fsrsState),
          dueAt: new Date(memory.dueAt),
          lastReviewAt: memory.lastReviewAt ? new Date(memory.lastReviewAt) : null,
          reps: memory.reps,
          lapses: memory.lapses,
          scheduledDays: memory.scheduledDays,
          learningStep: 0,
        };

    const reviewed = sched.review({
      card: cardInput,
      grade: toRating(rating),
      now,
    });

    nextFsrsState = toFsrsStateCode(reviewed.card.state);
    nextStability = reviewed.card.stability;
    nextStabilityFast = reviewed.card.stabilityFast;
    nextDifficulty = reviewed.card.difficulty;
    nextScheduledDays = reviewed.card.scheduledDays;
    nextDueAt = reviewed.card.dueAt.getTime();
    nextReps = reviewed.card.reps;
    nextLapses = reviewed.card.lapses;
    nextLastReviewAt = nowMs;

    // Dampen stability growth on passive reads: contextual reading is weaker
    // evidence than active recall and cannot push an unverified word past 14d.
    if (signal.source === "passive_read") {
      if (isBrandNew) {
        nextStability = roundMetric(Math.max(0.5, reviewed.card.stability * PASSIVE_INIT_STABILITY_FACTOR));
        nextStabilityFast = roundMetric(Math.max(0.4, nextStability * 0.8));
      } else {
        const gain = Math.max(0, reviewed.card.stability - memory.stability);
        const fastBase = memory.stabilityFast > 0 ? memory.stabilityFast : memory.stability * 0.8;
        const fastGain = Math.max(0, reviewed.card.stabilityFast - fastBase);

        let dampenedS = memory.stability + gain * PASSIVE_GAIN_DAMPENING;
        let dampenedSFast = fastBase + fastGain * PASSIVE_GAIN_DAMPENING;

        // Passive-only words (never verified actively) cap at 14d stability;
        // words already stronger from active work keep their existing stability floor.
        const hasActiveEvidence = memory.productionVerified || memory.lastActiveAt !== null;
        if (!hasActiveEvidence) {
          dampenedS = Math.min(PASSIVE_ONLY_STABILITY_CAP, dampenedS);
          dampenedSFast = Math.min(PASSIVE_ONLY_STABILITY_CAP * 0.85, dampenedSFast);
        }

        nextStability = roundMetric(Math.max(memory.stability, dampenedS));
        nextStabilityFast = roundMetric(Math.max(fastBase, dampenedSFast));
      }

      // Gently nudge difficulty back toward prior value so passive reads don't
      // artificially mark hard words as trivial.
      if (!isBrandNew) {
        nextDifficulty = roundMetric(
          memory.difficulty + (reviewed.card.difficulty - memory.difficulty) * 0.4,
        );
      }

      nextScheduledDays = computeNextScheduledDays(
        sched,
        {
          stability: nextStability,
          stabilityFast: nextStabilityFast,
          difficulty: nextDifficulty,
        },
        reviewed.card.scheduledDays,
      );
      nextDueAt = nowMs + nextScheduledDays * MS_PER_DAY;
    }
  } else if (signal.source === "exercise" && !signal.usedHint) {
    // Same-day upgrade: e.g. user read a new word passively in Today's story and
    // immediately proved active production in Practice. Upgrade stability up to
    // a single fresh active review without double-counting reps or crashing difficulty.
    const baselineCard = sched.newCard({ now, cardId: memory.wordId });
    const singleStep = sched.review({
      card: baselineCard,
      grade: toRating(rating),
      now,
    });
    if (singleStep.card.stability > nextStability) {
      nextStability = singleStep.card.stability;
      nextStabilityFast = Math.max(nextStabilityFast, singleStep.card.stabilityFast);
      nextScheduledDays = computeNextScheduledDays(
        sched,
        {
          stability: nextStability,
          stabilityFast: nextStabilityFast,
          difficulty: nextDifficulty,
        },
        singleStep.card.scheduledDays,
      );
      nextDueAt = nowMs + nextScheduledDays * MS_PER_DAY;
    }
  }

  let nextPassiveStreak = memory.passiveStreak;
  let nextProductionVerified = memory.productionVerified;
  let nextErrorDebt = memory.errorDebt;
  let nextLastErrorType = memory.lastErrorType;
  let nextLastErrorNote = memory.lastErrorNote;
  let nextLastExposedAt = memory.lastExposedAt;
  let nextLastActiveAt = memory.lastActiveAt;

  if (signal.source === "passive_read") {
    nextPassiveStreak = isSameDayPositive ? memory.passiveStreak : memory.passiveStreak + 1;
    nextLastExposedAt = nowMs;
    nextErrorDebt = Math.max(0, Number((memory.errorDebt * 0.85).toFixed(3)));
  } else if (signal.source === "peek_lapse") {
    nextPassiveStreak = 0;
    nextLastExposedAt = nowMs;
    const debtIncrement = rating === 1 ? 0.8 : 0.5;
    nextErrorDebt = Math.min(3, Number((memory.errorDebt + debtIncrement).toFixed(3)));
  } else if (signal.source === "recognition_exercise") {
    nextLastActiveAt = nowMs;
    nextPassiveStreak = 0;
    if (signal.correct) {
      // Recognition reduces error debt partially but does NOT verify active production.
      const debtDecay = signal.usedHint ? 0.75 : 0.55;
      nextErrorDebt = Math.max(0, Number((memory.errorDebt * debtDecay).toFixed(3)));
      if (nextErrorDebt < 0.15) {
        nextLastErrorType = null;
        nextLastErrorNote = null;
      }
    } else {
      nextErrorDebt = Math.min(3, Number((memory.errorDebt + 0.9).toFixed(3)));
      nextLastErrorType = "wrong_meaning";
      nextLastErrorNote = signal.errorNote ?? memory.lastErrorNote;
    }
  } else {
    // Free-form production exercise (write_sentence)
    nextLastActiveAt = nowMs;
    nextPassiveStreak = 0;
    const unhinted = !signal.usedHint;

    if (rating === 4 && unhinted) {
      nextProductionVerified = true;
      nextErrorDebt = 0;
      nextLastErrorType = null;
      nextLastErrorNote = null;
    } else if (rating === 3) {
      if (unhinted) {
        nextProductionVerified = true;
      }
      const debtDecay = unhinted ? 0.35 : 0.5;
      nextErrorDebt = Math.max(0, Number((memory.errorDebt * debtDecay).toFixed(3)));
      if (nextErrorDebt < 0.15) {
        nextLastErrorType = null;
        nextLastErrorNote = null;
      }
    } else if (rating === 2) {
      if (signal.usedHint && signal.score >= 3) {
        // Hinted "good" sentence: small debt relief, no new error penalty
        nextErrorDebt = Math.max(0, Number((memory.errorDebt * 0.75).toFixed(3)));
      } else {
        nextErrorDebt = Math.min(3, Number((memory.errorDebt + 0.5).toFixed(3)));
        nextLastErrorType = signal.errorType ?? "awkward_collocation";
        nextLastErrorNote = signal.errorNote ?? memory.lastErrorNote;
      }
    } else {
      nextErrorDebt = Math.min(3, Number((memory.errorDebt + 1.0).toFixed(3)));
      nextLastErrorType = signal.errorType ?? "wrong_meaning";
      nextLastErrorNote = signal.errorNote ?? memory.lastErrorNote;
    }
  }

  const nextMemory: WordMemoryRecord = {
    ...memory,
    fsrsState: nextFsrsState,
    stability: nextStability,
    stabilityFast: nextStabilityFast,
    difficulty: nextDifficulty,
    elapsedDays,
    scheduledDays: nextScheduledDays,
    reps: nextReps,
    lapses: nextLapses,
    dueAt: nextDueAt,
    lastReviewAt: nextLastReviewAt,
    lastExposedAt: nextLastExposedAt,
    lastActiveAt: nextLastActiveAt,
    passiveStreak: nextPassiveStreak,
    productionVerified: nextProductionVerified,
    errorDebt: nextErrorDebt,
    lastErrorType: nextLastErrorType,
    lastErrorNote: nextLastErrorNote,
    updatedAt: nowMs,
  };

  const reviewLog: Omit<ReviewLogRecord, "id"> = {
    userId: memory.userId,
    wordId: memory.wordId,
    signalSource: signal.source as SignalSource,
    rating,
    stateBefore: memory.fsrsState,
    stabilityBefore: memory.stability,
    difficultyBefore: memory.difficulty,
    elapsedDays,
    scheduledDays: nextScheduledDays,
    reviewedAt: nowMs,
  };

  return {
    nextMemory,
    reviewLog,
    effectiveRating: rating,
    sameDayGuarded: isSameDayPositive,
  };
}
