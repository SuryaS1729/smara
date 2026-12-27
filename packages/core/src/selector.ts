import type { ExerciseType, WordRegister, WordWithMemory } from "./types";

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export interface SelectionOptions {
  count?: number;
  dailyNewWordCap?: number;
  nowMs?: number;
}

export interface ScoredWordCandidate {
  word: WordWithMemory;
  priority: number;
  isNew: boolean;
  isStruggling: boolean;
}

const REGISTER_DISTANCE: Record<WordRegister, number> = {
  casual: 0,
  neutral: 1,
  formal: 2,
  literary: 3,
};

export function scoreWordPriority(word: WordWithMemory, nowMs = Date.now()): ScoredWordCandidate {
  const { memory, retrievability } = word;
  const isNew = memory.reps === 0 && memory.lastExposedAt === null;
  const isStruggling = memory.errorDebt >= 0.5 || memory.fsrsState === 3;

  // 1. Forgetting urgency: peaks as retrievability drops
  const forgettingTerm = isNew ? 0.55 : 1 - retrievability;

  // 2. Overdue boost (clamped logarithmic)
  const overdueDays = Math.max(0, (nowMs - memory.dueAt) / MS_PER_DAY);
  const overdueTerm = Math.min(1, Math.log2(1 + overdueDays) / 4);

  // 3. Error debt normalized to [0, 1]
  const errorTerm = Math.min(1, memory.errorDebt / 1.5);

  // 4. New word boost (gradually rises over first ~14h)
  const hoursSinceCreated = Math.max(0, (nowMs - word.createdAt) / MS_PER_HOUR);
  const newBoost = isNew ? Math.min(1, 0.7 + hoursSinceCreated / 48) : 0;

  // 5. Passive-only nudge: words seen passively 2+ times without active verification
  const passiveNudge = !memory.productionVerified && memory.passiveStreak >= 2 ? 0.12 : 0;

  // 6. Cooldown penalty for recently exposed or recently practiced words (bypassed for struggling words)
  let cooldownPenalty = 0;
  if (!isStruggling) {
    if (memory.lastExposedAt !== null) {
      const hoursSinceExposed = (nowMs - memory.lastExposedAt) / MS_PER_HOUR;
      if (hoursSinceExposed < 24) {
        cooldownPenalty = 0.65;
      } else if (hoursSinceExposed < 48) {
        cooldownPenalty = 0.25;
      }
    }
    if (memory.lastActiveAt !== null) {
      const hoursSinceActive = (nowMs - memory.lastActiveAt) / MS_PER_HOUR;
      if (hoursSinceActive < 12) {
        cooldownPenalty = Math.max(cooldownPenalty, 0.35);
      }
    }
  }

  const priority =
    0.45 * forgettingTerm +
    0.2 * overdueTerm +
    0.2 * errorTerm +
    0.15 * newBoost +
    passiveNudge -
    cooldownPenalty;

  return {
    word,
    priority,
    isNew,
    isStruggling,
  };
}

function coherenceAffinity(anchor: WordWithMemory, candidate: WordWithMemory): number {
  const anchorTags = new Set(anchor.domainTags.map((t) => t.toLowerCase()));
  const candTags = candidate.domainTags.map((t) => t.toLowerCase());
  const overlap = candTags.filter((tag) => anchorTags.has(tag)).length;
  const tagScore = overlap > 0 ? Math.min(1, overlap / 2) : 0;

  const regDist = Math.abs(
    REGISTER_DISTANCE[anchor.register] - REGISTER_DISTANCE[candidate.register],
  );
  const registerScore = Math.max(0, 1 - regDist * 0.35);

  return 0.65 * tagScore + 0.35 * registerScore;
}

/**
 * 2-Stage Daily Paragraph Word Selector:
 * Stage 1: Score all active words by FSRS urgency + error debt + overdue + new boost - cooldown.
 * Stage 2: Pick anchor struggling words first, then fill review slots using priority + coherence
 *          pairing from the top pool, and cap newly introduced words per paragraph.
 */
export function selectDailyWords(
  words: WordWithMemory[],
  options: SelectionOptions = {},
): WordWithMemory[] {
  const count = Math.max(1, options.count ?? 5);
  const dailyNewWordCap = Math.max(0, options.dailyNewWordCap ?? 2);
  const nowMs = options.nowMs ?? Date.now();

  const eligible = words.filter((w) => w.status !== "archived");
  if (eligible.length <= count) {
    return [...eligible].sort(
      (a, b) => scoreWordPriority(b, nowMs).priority - scoreWordPriority(a, nowMs).priority,
    );
  }

  const scored = eligible
    .map((w) => scoreWordPriority(w, nowMs))
    .sort((a, b) => b.priority - a.priority);

  const selected: ScoredWordCandidate[] = [];
  const selectedIds = new Set<string>();
  let newCount = 0;

  const addCandidate = (candidate: ScoredWordCandidate) => {
    selected.push(candidate);
    selectedIds.add(candidate.word.id);
    if (candidate.isNew) newCount++;
  };

  // Slot 1-2: Struggling / relearning anchors (up to 2)
  const strugglingPool = scored.filter((c) => c.isStruggling);
  for (const item of strugglingPool.slice(0, Math.min(2, count))) {
    addCandidate(item);
  }

  // If no struggling words, anchor on the single highest-priority non-new word (or top word)
  if (selected.length === 0) {
    const firstNonNew = scored.find((c) => !c.isNew) ?? scored[0];
    if (firstNonNew) addCandidate(firstNonNew);
  }

  // Remaining slots: balance priority with semantic/register coherence from top-18 pool
  const topPool = scored.slice(0, Math.max(18, count * 3));

  while (selected.length < count) {
    const remaining = topPool.filter((c) => {
      if (selectedIds.has(c.word.id)) return false;
      if (c.isNew && newCount >= dailyNewWordCap) return false;
      return true;
    });

    if (remaining.length === 0) {
      // Fallback: relax new-word cap if the user mostly has new words
      const fallback = scored.find((c) => !selectedIds.has(c.word.id));
      if (!fallback) break;
      addCandidate(fallback);
      continue;
    }

    // Reserve at least 1 slot for a fresh word if one is available and we haven't added any yet
    const isLastSlot = selected.length === count - 1;
    if (isLastSlot && newCount === 0 && dailyNewWordCap > 0) {
      const freshCandidate = remaining.find((c) => c.isNew);
      if (freshCandidate) {
        addCandidate(freshCandidate);
        break;
      }
    }

    let bestCandidate = remaining[0]!;
    let bestCombined = -Infinity;

    for (const cand of remaining) {
      const avgAffinity =
        selected.reduce((sum, anchor) => sum + coherenceAffinity(anchor.word, cand.word), 0) /
        Math.max(1, selected.length);
      // Priority remains dominant; coherence acts as a meaningful tie-breaker
      const combined = cand.priority + 0.22 * avgAffinity;
      if (combined > bestCombined) {
        bestCombined = combined;
        bestCandidate = cand;
      }
    }

    addCandidate(bestCandidate);
  }

  return selected.map((c) => c.word);
}

/**
 * Orders words for the Active Exercise Queue:
 * 1. Words peeked / marked fuzzy in today's paragraph
 * 2. High error-debt or relearning words
 * 3. Words seen passively 2+ times without active verification
 * 4. Overdue / lowest-retrievability words
 */
export function rankExerciseQueue(
  words: WordWithMemory[],
  todayPeekedWordIds: Set<string> = new Set(),
  nowMs = Date.now(),
  limit = 5,
): WordWithMemory[] {
  const active = words.filter((w) => w.status !== "archived");

  return [...active]
    .sort((a, b) => {
      const scoreOf = (w: WordWithMemory) => {
        const isUnseen = w.memory.reps === 0 && w.memory.lastExposedAt === null;
        if (isUnseen) {
          return 0.1;
        }
        const peekBonus = todayPeekedWordIds.has(w.id) ? 2.0 : 0;
        const debtScore = Math.min(1.5, w.memory.errorDebt);
        const unverifiedBonus =
          !w.memory.productionVerified && w.memory.lastExposedAt !== null ? 0.6 : 0;
        const dueBonus = w.memory.dueAt <= nowMs ? 0.45 : 0;
        const forgetScore = 1 - w.retrievability;
        return peekBonus + debtScore + unverifiedBonus + dueBonus + 0.4 * forgetScore;
      };
      return scoreOf(b) - scoreOf(a);
    })
    .slice(0, limit);
}

/**
 * Picks a single word using weighted random sampling so optional practice
 * feels organic and varied while quietly favoring seen words with lower confidence.
 * Unseen words receive a gentle low weight so Practice reinforces encountered words
 * rather than ambushing learners with freshly saved vault entries.
 */
export function pickWeightedPracticeWord(
  words: WordWithMemory[],
  options: {
    todayPeekedWordIds?: Set<string>;
    excludeWordIds?: Set<string>;
    nowMs?: number;
    rng?: () => number;
  } = {},
): WordWithMemory | null {
  const nowMs = options.nowMs ?? Date.now();
  const todayPeeked = options.todayPeekedWordIds ?? new Set<string>();
  const excluded = options.excludeWordIds ?? new Set<string>();
  const rng = options.rng ?? Math.random;

  const active = words.filter((w) => w.status !== "archived");
  if (active.length === 0) return null;

  const pool = active.filter((w) => !excluded.has(w.id));
  const candidates = pool.length > 0 ? pool : active;

  const weights = candidates.map((w) => {
    const isUnseen = w.memory.reps === 0 && w.memory.lastExposedAt === null;
    if (isUnseen) {
      // Keep unseen words eligible on Day 1 (when all words are unseen),
      // but heavily outranked once the learner has encountered words in stories.
      return todayPeeked.has(w.id) ? 2.4 : 0.22;
    }

    const peekBoost = todayPeeked.has(w.id) ? 2.4 : 0;
    const debtBoost = Math.min(2.0, w.memory.errorDebt * 1.4);
    const forgetBoost = (1 - w.retrievability) * 1.5;
    const dueBoost = w.memory.dueAt <= nowMs ? 0.7 : 0;
    const unverifiedBoost =
      !w.memory.productionVerified && w.memory.passiveStreak >= 2 ? 0.35 : 0;
    // Cool down words practiced within the last 12h so practice stays varied
    const recentPracticeFactor =
      w.memory.lastActiveAt !== null && nowMs - w.memory.lastActiveAt < 12 * MS_PER_HOUR
        ? 0.25
        : 1;
    // Keep a baseline floor (0.35) so familiar words occasionally resurface naturally
    return Math.max(
      0.15,
      (0.35 + peekBoost + debtBoost + forgetBoost + dueBoost + unverifiedBoost) *
        recentPracticeFactor,
    );
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let target = rng() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    target -= weights[i]!;
    if (target <= 0) {
      return candidates[i]!;
    }
  }

  return candidates[candidates.length - 1] ?? null;
}

/**
 * Selects an exercise format adapted to the word's maturity:
 * - Words settling nicely through passive/recognition exposure without production
 *   verification get invited into `write_sentence` more often (45%).
 * - Earlier or already production-verified words favor breezy 1-tap prompts (82%).
 */
export function pickPracticeExerciseType(
  word: WordWithMemory,
  rng: () => number = Math.random,
): ExerciseType {
  const readyForProductionCheck =
    !word.memory.productionVerified &&
    (word.memory.stability >= 10 || word.memory.passiveStreak >= 3);

  const r = rng();
  if (readyForProductionCheck) {
    if (r < 0.3) return "cloze";
    if (r < 0.55) return "spot_misuse";
    return "write_sentence";
  }

  if (r < 0.42) return "cloze";
  if (r < 0.82) return "spot_misuse";
  return "write_sentence";
}
