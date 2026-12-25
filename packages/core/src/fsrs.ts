import { DefaultScheduler, Rating, type DefaultScheduler as DefaultSchedulerInstance } from "ts-fsrs";
import type {
  ErrorType,
  FsrsStateCode,
  ReviewLogRecord,
  SignalSource,
  WordMemoryRecord,
} from "./types.js";

const MS_PER_DAY = 86_400_000;
const PASSIVE_UNVERIFIED_MAX_DAYS = 14;

type ScheduleStatus = "new" | "learning" | "review";

let cachedSchedulerPromise: Promise<DefaultSchedulerInstance<"FSRS-7">> | null = null;

export function getFsrsScheduler(options?: {
  enableFuzz?: boolean;
}): Promise<DefaultSchedulerInstance<"FSRS-7">> {
  if (options?.enableFuzz === false) {
    return DefaultScheduler({
      version: "FSRS-7",
      desiredRetention: 0.9,
      enableShortTerm: false,
      enableFuzz: false,
      maximumInterval: 3650,
    });
  }

  if (!cachedSchedulerPromise) {
    cachedSchedulerPromise = DefaultScheduler({
      version: "FSRS-7",
      desiredRetention: 0.9,
      enableShortTerm: false,
      enableFuzz: true,
      maximumInterval: 3650,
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
      source: "exercise";
      score: 1 | 2 | 3 | 4;
      errorType?: ErrorType;
      errorNote?: string | null;
    };

export interface ApplyMemorySignalResult {
  nextMemory: WordMemoryRecord;
  reviewLog: Omit<ReviewLogRecord, "id">;
}

export async function applyMemorySignal(
  memory: WordMemoryRecord,
  signal: MemorySignal,
  nowMs = Date.now(),
  scheduler?: DefaultSchedulerInstance<"FSRS-7">,
): Promise<ApplyMemorySignalResult> {
  const sched = scheduler ?? (await getFsrsScheduler());
  const now = new Date(nowMs);

  let rating: 1 | 2 | 3 | 4;
  if (signal.source === "passive_read") {
    rating = 3;
  } else if (signal.source === "peek_lapse") {
    rating = signal.markedFuzzy || signal.peekCount >= 2 ? 1 : 2;
  } else {
    rating = signal.score;
  }

  const isBrandNew = memory.reps === 0 && memory.lastReviewAt === null;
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

  const elapsedDays =
    memory.lastReviewAt !== null ? Math.max(0, (nowMs - memory.lastReviewAt) / MS_PER_DAY) : 0;

  let nextScheduledDays = reviewed.card.scheduledDays;
  let nextDueAt = reviewed.card.dueAt.getTime();
  let nextStability = reviewed.card.stability;

  // Cap passive-only growth until the learner proves active usage in an exercise
  if (signal.source === "passive_read" && !memory.productionVerified) {
    if (nextScheduledDays > PASSIVE_UNVERIFIED_MAX_DAYS) {
      nextScheduledDays = PASSIVE_UNVERIFIED_MAX_DAYS;
      nextDueAt = nowMs + PASSIVE_UNVERIFIED_MAX_DAYS * MS_PER_DAY;
    }
    nextStability = Math.min(nextStability, PASSIVE_UNVERIFIED_MAX_DAYS);
  }

  let nextPassiveStreak = memory.passiveStreak;
  let nextProductionVerified = memory.productionVerified;
  let nextErrorDebt = memory.errorDebt;
  let nextLastErrorType = memory.lastErrorType;
  let nextLastErrorNote = memory.lastErrorNote;
  let nextLastExposedAt = memory.lastExposedAt;
  let nextLastActiveAt = memory.lastActiveAt;

  if (signal.source === "passive_read") {
    nextPassiveStreak = memory.passiveStreak + 1;
    nextLastExposedAt = nowMs;
    nextErrorDebt = Math.max(0, Number((memory.errorDebt * 0.85).toFixed(3)));
  } else if (signal.source === "peek_lapse") {
    nextPassiveStreak = 0;
    nextLastExposedAt = nowMs;
    const debtIncrement = rating === 1 ? 0.8 : 0.5;
    nextErrorDebt = Math.min(3, Number((memory.errorDebt + debtIncrement).toFixed(3)));
  } else {
    nextLastActiveAt = nowMs;
    if (signal.score === 4) {
      nextProductionVerified = true;
      nextPassiveStreak = 0;
      nextErrorDebt = 0;
      nextLastErrorType = null;
      nextLastErrorNote = null;
    } else if (signal.score === 3) {
      nextProductionVerified = true;
      nextPassiveStreak = 0;
      nextErrorDebt = Math.max(0, Number((memory.errorDebt * 0.35).toFixed(3)));
      if (nextErrorDebt < 0.15) {
        nextLastErrorType = null;
        nextLastErrorNote = null;
      }
    } else if (signal.score === 2) {
      nextPassiveStreak = 0;
      nextErrorDebt = Math.min(3, Number((memory.errorDebt + 0.5).toFixed(3)));
      nextLastErrorType = signal.errorType ?? "awkward_collocation";
      nextLastErrorNote = signal.errorNote ?? memory.lastErrorNote;
    } else {
      nextPassiveStreak = 0;
      nextErrorDebt = Math.min(3, Number((memory.errorDebt + 1.0).toFixed(3)));
      nextLastErrorType = signal.errorType ?? "wrong_meaning";
      nextLastErrorNote = signal.errorNote ?? memory.lastErrorNote;
    }
  }

  const nextMemory: WordMemoryRecord = {
    ...memory,
    fsrsState: toFsrsStateCode(reviewed.card.state),
    stability: nextStability,
    stabilityFast: reviewed.card.stabilityFast,
    difficulty: reviewed.card.difficulty,
    elapsedDays,
    scheduledDays: nextScheduledDays,
    reps: reviewed.card.reps,
    lapses: reviewed.card.lapses,
    dueAt: nextDueAt,
    lastReviewAt: nowMs,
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

  return { nextMemory, reviewLog };
}
