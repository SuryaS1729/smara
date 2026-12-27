import { describe, expect, it } from "vitest";
import {
  applyMemorySignal,
  computeMasteryMetrics,
  computeRetrievability,
  createInitialWordMemory,
  deriveWordStatus,
  getFsrsScheduler,
  pickNextGenre,
  pickWeightedPracticeWord,
  rankExerciseQueue,
  selectDailyWords,
  type WordWithMemory,
} from "../src/index.js";

const DAY = 86_400_000;

function makeWord(
  id: string,
  lemma: string,
  overrides?: Partial<WordWithMemory>,
): WordWithMemory {
  const now = Date.parse("2026-12-20T08:00:00Z");
  const memory = createInitialWordMemory(id, "u1", now);
  return {
    id,
    userId: "u1",
    lemma,
    normalizedLemma: lemma.toLowerCase(),
    partOfSpeech: "adjective",
    phonetic: null,
    definition: `Definition of ${lemma}`,
    nuanceNote: null,
    exampleSentence: null,
    register: "neutral",
    domainTags: ["everyday"],
    sourceContext: null,
    status: "new",
    createdAt: now - DAY,
    memory,
    retrievability: 0,
    ...overrides,
  };
}

describe("Dual-Signal FSRS Memory Engine", () => {
  it("allows repeated clean passive reads to grow stability organically into mastery", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    let t = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t);

    for (let i = 0; i < 6; i++) {
      const res = await applyMemorySignal(mem, { source: "passive_read" }, t, sched);
      mem = res.nextMemory;
      t += Math.max(1, Math.round(mem.scheduledDays)) * DAY;
    }

    expect(mem.productionVerified).toBe(false);
    expect(mem.passiveStreak).toBe(6);
    expect(mem.stability).toBeGreaterThan(21);
    const r = await computeRetrievability(mem, mem.lastReviewAt! + DAY, sched);
    expect(deriveWordStatus(mem, r, "review")).toBe("mastered");
  });

  it("rewards active sentence writing and clears error debt", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t0);

    // First user peeks and marks fuzzy -> adds error debt
    const peeked = await applyMemorySignal(
      mem,
      { source: "peek_lapse", peekCount: 2, markedFuzzy: true },
      t0,
      sched,
    );
    mem = peeked.nextMemory;
    expect(mem.errorDebt).toBeGreaterThanOrEqual(0.8);

    // Then user writes an excellent sentence -> verifies production & clears debt
    const aced = await applyMemorySignal(
      mem,
      { source: "exercise", score: 4 },
      t0 + DAY,
      sched,
    );
    mem = aced.nextMemory;
    expect(mem.productionVerified).toBe(true);
    expect(mem.errorDebt).toBe(0);
    expect(mem.lastErrorType).toBeNull();
    const r = await computeRetrievability(mem, t0 + 2 * DAY, sched);
    expect(r).toBeGreaterThan(0.8);
  });

  it("captures diagnostic error notes on wrong exercise attempts", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    const mem = createInitialWordMemory("w1", "u1", t0);

    const failed = await applyMemorySignal(
      mem,
      {
        source: "exercise",
        score: 1,
        errorType: "wrong_meaning",
        errorNote: "Confused 'equivocate' with 'equalize'",
      },
      t0,
      sched,
    );

    expect(failed.nextMemory.errorDebt).toBeGreaterThanOrEqual(1);
    expect(failed.nextMemory.lastErrorType).toBe("wrong_meaning");
    expect(failed.nextMemory.lastErrorNote).toContain("equivocate");
    expect(failed.reviewLog.rating).toBe(1);
  });
});

describe("2-Stage Daily Word Selection & Exercise Queue", () => {
  it("prioritizes struggling anchors and pairs coherent domains while respecting new-word cap", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");

    const words: WordWithMemory[] = [
      makeWord("struggling", "equivocate", {
        register: "formal",
        domainTags: ["workplace", "debate"],
        status: "learning",
        retrievability: 0.45,
        memory: {
          ...createInitialWordMemory("struggling", "u1", now),
          reps: 2,
          lapses: 1,
          fsrsState: 3,
          errorDebt: 1.2,
          lastReviewAt: now - 2 * DAY,
          dueAt: now - DAY,
        },
      }),
      makeWord("due_match", "pragmatic", {
        register: "formal",
        domainTags: ["workplace", "strategy"],
        status: "review",
        retrievability: 0.6,
        memory: {
          ...createInitialWordMemory("due_match", "u1", now),
          reps: 3,
          fsrsState: 2,
          lastReviewAt: now - 5 * DAY,
          dueAt: now - DAY,
        },
      }),
      makeWord("due_clash", "petrichor", {
        register: "literary",
        domainTags: ["nature", "weather"],
        status: "review",
        retrievability: 0.6,
        memory: {
          ...createInitialWordMemory("due_clash", "u1", now),
          reps: 3,
          fsrsState: 2,
          lastReviewAt: now - 5 * DAY,
          dueAt: now - DAY,
        },
      }),
      makeWord("fresh1", "tacit", {
        register: "formal",
        domainTags: ["workplace"],
      }),
      makeWord("fresh2", "sanguine", {
        register: "literary",
        domainTags: ["emotion"],
      }),
      makeWord("fresh3", "alacrity", {
        register: "formal",
        domainTags: ["workplace"],
      }),
    ];

    const picked = selectDailyWords(words, { count: 4, dailyNewWordCap: 1, nowMs: now });
    expect(picked).toHaveLength(4);
    expect(picked[0]?.id).toBe("struggling");
    // Coherent workplace word should outrank mismatched nature word at identical retrievability
    const ids = picked.map((w) => w.id);
    expect(ids).toContain("due_match");
    // At most 1 new word (since 3 non-new words fill the rest)
    const newPicked = picked.filter((w) => w.memory.reps === 0 && w.memory.lastExposedAt === null);
    expect(newPicked.length).toBeLessThanOrEqual(1);
  });

  it("ranks peeked words at the top of the exercise queue", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const w1 = makeWord("w1", "ephemeral", { retrievability: 0.9 });
    const w2 = makeWord("w2", "laconic", { retrievability: 0.5 });

    const queue = rankExerciseQueue([w2, w1], new Set(["w1"]), now, 2);
    expect(queue[0]?.id).toBe("w1");
  });

  it("picks weighted-random practice words while respecting exclusions", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const w1 = makeWord("w1", "ephemeral", { retrievability: 0.9 });
    const w2 = makeWord("w2", "laconic", { retrievability: 0.4 });

    const picked = pickWeightedPracticeWord([w1, w2], {
      excludeWordIds: new Set(["w1"]),
      nowMs: now,
      rng: () => 0.1,
    });
    expect(picked?.id).toBe("w2");
  });

  it("rotates micro-genres without repeating recent ones", () => {
    const next = pickNextGenre(["cafe_overheard", "opinionated_review"], [], 0);
    expect(next.id).not.toBe("cafe_overheard");
    expect(next.id).not.toBe("opinionated_review");
  });

  it("computes mastery metrics cleanly", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const mastered = makeWord("m1", "cogent", {
      status: "review",
      retrievability: 0.94,
      memory: {
        ...createInitialWordMemory("m1", "u1", now),
        reps: 5,
        stability: 30,
        productionVerified: true,
        dueAt: now + 10 * DAY,
        lastReviewAt: now - 2 * DAY,
      },
    });
    const metrics = computeMasteryMetrics([mastered], now);
    expect(metrics.masteredCount).toBe(1);
    expect(metrics.vocabularyStrengthIndex).toBeGreaterThan(80);
  });
});
