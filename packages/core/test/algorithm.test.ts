import { describe, expect, it } from "vitest";
import {
  applyMemorySignal,
  computeMasteryMetrics,
  computeRetrievability,
  computeWordConfidence,
  createInitialWordMemory,
  deriveWordStatus,
  evaluateFsrs7Curve,
  getFsrsScheduler,
  pickNextGenre,
  pickPracticeExerciseType,
  pickWeightedPracticeWord,
  predictMemoryCurve,
  rankExerciseQueue,
  selectDailyWords,
  type WordWithMemory,
} from "../src/index.js";

const HOUR = 3_600_000;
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

describe("Hybrid FSRS-7 + Smara Signal Engine", () => {
  it("dampens passive-only reads and caps them below mastery without active verification", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    let t = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t);

    for (let i = 0; i < 8; i++) {
      const res = await applyMemorySignal(mem, { source: "passive_read" }, t, sched);
      mem = res.nextMemory;
      t += Math.max(2, Math.round(mem.scheduledDays)) * DAY;
    }

    expect(mem.productionVerified).toBe(false);
    expect(mem.lastActiveAt).toBeNull();
    expect(mem.passiveStreak).toBe(8);
    expect(mem.stability).toBeGreaterThan(2);
    expect(mem.stability).toBeLessThanOrEqual(14);

    const r = await computeRetrievability(mem, mem.lastReviewAt! + DAY, sched);
    expect(deriveWordStatus(mem, r, "review")).toBe("review");

    const conf = computeWordConfidence(mem, r);
    expect(conf.band).toBe("settling");
    expect(conf.score).toBeLessThan(80);
  });

  it("caps recognition exercises (cloze/spot_misuse) at Good without verifying production", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t0);

    // Peek lapse creates debt
    const lapsed = await applyMemorySignal(
      mem,
      { source: "peek_lapse", peekCount: 2, markedFuzzy: true },
      t0,
      sched,
    );
    mem = lapsed.nextMemory;
    expect(mem.errorDebt).toBeCloseTo(0.8, 3);

    // Correct quick-choice recognition next day -> Good (3), partial debt relief, NOT productionVerified
    const recog = await applyMemorySignal(
      mem,
      { source: "recognition_exercise", correct: true },
      t0 + DAY,
      sched,
    );
    expect(recog.effectiveRating).toBe(3);
    expect(recog.reviewLog.signalSource).toBe("recognition_exercise");
    expect(recog.nextMemory.productionVerified).toBe(false);
    expect(recog.nextMemory.errorDebt).toBeGreaterThan(0);
    expect(recog.nextMemory.errorDebt).toBeLessThan(mem.errorDebt);

    // Wrong recognition -> Again (1) + adds debt
    const wrong = await applyMemorySignal(
      recog.nextMemory,
      { source: "recognition_exercise", correct: false, errorNote: "Picked wrong option" },
      t0 + 2 * DAY,
      sched,
    );
    expect(wrong.effectiveRating).toBe(1);
    expect(wrong.nextMemory.errorDebt).toBeGreaterThan(recog.nextMemory.errorDebt);
    expect(wrong.nextMemory.lastErrorType).toBe("wrong_meaning");
  });

  it("rewards unhinted sentence writing and caps hinted production exercises", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t0);

    // Peek lapse -> adds error debt
    const peeked = await applyMemorySignal(
      mem,
      { source: "peek_lapse", peekCount: 2, markedFuzzy: true },
      t0,
      sched,
    );
    mem = peeked.nextMemory;
    expect(mem.errorDebt).toBeGreaterThanOrEqual(0.8);

    // Hinted score-4 sentence -> drops to Good (3), does NOT verify production
    const hinted = await applyMemorySignal(
      mem,
      { source: "exercise", score: 4, usedHint: true },
      t0 + DAY,
      sched,
    );
    expect(hinted.effectiveRating).toBe(3);
    expect(hinted.nextMemory.productionVerified).toBe(false);
    expect(hinted.nextMemory.errorDebt).toBeGreaterThan(0);

    // Unhinted score-4 sentence -> Easy (4), verifies production & clears debt completely
    const aced = await applyMemorySignal(
      hinted.nextMemory,
      { source: "exercise", score: 4, usedHint: false },
      t0 + 4 * DAY,
      sched,
    );
    expect(aced.effectiveRating).toBe(4);
    expect(aced.nextMemory.productionVerified).toBe(true);
    expect(aced.nextMemory.errorDebt).toBe(0);
    expect(aced.nextMemory.lastErrorType).toBeNull();
    const r = await computeRetrievability(aced.nextMemory, t0 + 5 * DAY, sched);
    expect(r).toBeGreaterThan(0.85);
  });

  it("guards against same-day positive inflation while still recording lapses and production upgrades", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    const init = createInitialWordMemory("w1", "u1", t0);

    // 8:00 AM: clean passive read
    const read = await applyMemorySignal(init, { source: "passive_read" }, t0, sched);
    expect(read.sameDayGuarded).toBe(false);
    expect(read.nextMemory.reps).toBe(1);
    const stabilityAfterRead = read.nextMemory.stability;
    const difficultyAfterRead = read.nextMemory.difficulty;

    // 8:10 AM: repeated recognition practice on the same day must NOT inflate reps/stability/difficulty
    const recog1 = await applyMemorySignal(
      read.nextMemory,
      { source: "recognition_exercise", correct: true },
      t0 + 10 * 60_000,
      sched,
    );
    expect(recog1.sameDayGuarded).toBe(true);
    expect(recog1.nextMemory.reps).toBe(1);
    expect(recog1.nextMemory.stability).toBe(stabilityAfterRead);
    expect(recog1.nextMemory.difficulty).toBe(difficultyAfterRead);

    // 8:20 AM: unhinted sentence writing upgrades productionVerified & stability without double-counting reps
    const write = await applyMemorySignal(
      recog1.nextMemory,
      { source: "exercise", score: 4, usedHint: false },
      t0 + 20 * 60_000,
      sched,
    );
    expect(write.sameDayGuarded).toBe(true);
    expect(write.nextMemory.reps).toBe(1);
    expect(write.nextMemory.productionVerified).toBe(true);
    expect(write.nextMemory.stability).toBeGreaterThan(stabilityAfterRead);

    // 8:30 AM: same-day lapse STILL applies immediately
    const lapse = await applyMemorySignal(
      write.nextMemory,
      { source: "recognition_exercise", correct: false },
      t0 + 30 * 60_000,
      sched,
    );
    expect(lapse.sameDayGuarded).toBe(false);
    expect(lapse.effectiveRating).toBe(1);
    expect(lapse.nextMemory.errorDebt).toBeGreaterThanOrEqual(0.9);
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

  it("simulates a 30-day realistic journey from first encounter + lapse into rooted mastery", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t0);

    // Day 0: First seen in daily paragraph (clean passive read)
    mem = (await applyMemorySignal(mem, { source: "passive_read" }, t0, sched)).nextMemory;
    expect(mem.stability).toBeLessThan(3);

    // Day 2: Peeked in story (lapse)
    mem = (
      await applyMemorySignal(
        mem,
        { source: "peek_lapse", peekCount: 1, markedFuzzy: false },
        t0 + 2 * DAY,
        sched,
      )
    ).nextMemory;
    expect(mem.errorDebt).toBeGreaterThan(0);

    // Day 3: Passed cloze recognition in Practice
    mem = (
      await applyMemorySignal(
        mem,
        { source: "recognition_exercise", correct: true },
        t0 + 3 * DAY,
        sched,
      )
    ).nextMemory;
    expect(mem.productionVerified).toBe(false);

    // Day 8: Wrote a strong sentence without hint -> verifies production & clears debt
    mem = (
      await applyMemorySignal(
        mem,
        { source: "exercise", score: 4, usedHint: false },
        t0 + 8 * DAY,
        sched,
      )
    ).nextMemory;
    expect(mem.productionVerified).toBe(true);
    expect(mem.errorDebt).toBe(0);

    // Day 18: Another successful production recall
    mem = (
      await applyMemorySignal(
        mem,
        { source: "exercise", score: 4, usedHint: false },
        t0 + 18 * DAY,
        sched,
      )
    ).nextMemory;

    // Day 25: Check mastery & confidence
    const r = await computeRetrievability(mem, t0 + 25 * DAY, sched);
    expect(mem.stability).toBeGreaterThanOrEqual(21);
    expect(r).toBeGreaterThanOrEqual(0.85);
    expect(deriveWordStatus(mem, r, "review")).toBe("mastered");
    expect(computeWordConfidence(mem, r).band).toBe("rooted");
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
    const ids = picked.map((w) => w.id);
    expect(ids).toContain("due_match");
    const newPicked = picked.filter((w) => w.memory.reps === 0 && w.memory.lastExposedAt === null);
    expect(newPicked.length).toBeLessThanOrEqual(1);
  });

  it("ranks peeked words at the top of the exercise queue and keeps unseen words at the back", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const peeked = makeWord("w1", "ephemeral", {
      retrievability: 0.9,
      memory: { ...createInitialWordMemory("w1", "u1", now), reps: 2, lastExposedAt: now - HOUR },
    });
    const seen = makeWord("w2", "laconic", {
      retrievability: 0.5,
      memory: { ...createInitialWordMemory("w2", "u1", now), reps: 2, lastExposedAt: now - 2 * DAY },
    });
    const unseen = makeWord("w3", "tacit", { retrievability: 0 });

    const queue = rankExerciseQueue([unseen, seen, peeked], new Set(["w1"]), now, 3);
    expect(queue.map((w) => w.id)).toEqual(["w1", "w2", "w3"]);
  });

  it("heavily favors seen fading words over brand-new unseen words in weighted practice", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const unseen = makeWord("unseen", "alacrity", { retrievability: 0 });
    const seenFading = makeWord("fading", "laconic", {
      retrievability: 0.5,
      memory: {
        ...createInitialWordMemory("fading", "u1", now),
        reps: 2,
        lastExposedAt: now - 3 * DAY,
        dueAt: now - DAY,
      },
    });

    let fadingCount = 0;
    const trials = 100;
    for (let i = 0; i < trials; i++) {
      const picked = pickWeightedPracticeWord([unseen, seenFading], {
        nowMs: now,
        rng: () => i / trials,
      });
      if (picked?.id === "fading") fadingCount++;
    }
    expect(fadingCount).toBeGreaterThan(80);
  });

  it("respects exclusions and adapts exercise type to invite production on settling words", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const w1 = makeWord("w1", "ephemeral", { retrievability: 0.9 });
    const w2 = makeWord("w2", "laconic", { retrievability: 0.4 });

    const picked = pickWeightedPracticeWord([w1, w2], {
      excludeWordIds: new Set(["w1"]),
      nowMs: now,
      rng: () => 0.1,
    });
    expect(picked?.id).toBe("w2");

    const settlingUnverified = makeWord("s1", "cogent", {
      memory: {
        ...createInitialWordMemory("s1", "u1", now),
        reps: 3,
        stability: 12,
        productionVerified: false,
      },
    });
    const earlyWord = makeWord("e1", "tacit", {
      memory: {
        ...createInitialWordMemory("e1", "u1", now),
        reps: 1,
        stability: 2,
        productionVerified: false,
      },
    });

    expect(pickPracticeExerciseType(settlingUnverified, () => 0.6)).toBe("write_sentence");
    expect(pickPracticeExerciseType(earlyWord, () => 0.6)).toBe("spot_misuse");
  });

  it("rotates micro-genres without repeating recent ones", () => {
    const next = pickNextGenre(["cafe_overheard", "opinionated_review"], [], 0);
    expect(next.id).not.toBe("cafe_overheard");
    expect(next.id).not.toBe("opinionated_review");
  });
});

describe("Mastery Metrics & Exact FSRS-7 Forgetting Curve", () => {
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

  it("matches ts-fsrs FSRS-7 dual-trace forgetting curve within 1e-5 across elapsed days", async () => {
    const sched = await getFsrsScheduler({ enableFuzz: false });
    const t0 = Date.parse("2026-12-01T08:00:00Z");
    let mem = createInitialWordMemory("w1", "u1", t0);

    mem = (await applyMemorySignal(mem, { source: "exercise", score: 3 }, t0, sched)).nextMemory;
    mem = (await applyMemorySignal(mem, { source: "peek_lapse", peekCount: 2, markedFuzzy: true }, t0 + 3 * DAY, sched)).nextMemory;

    for (const days of [0, 0.5, 1, 5, 14, 30]) {
      const fromTsFsrs = await computeRetrievability(mem, mem.lastReviewAt! + days * DAY, sched);
      const fromPure = evaluateFsrs7Curve(
        {
          stability: mem.stability,
          stabilityFast: mem.stabilityFast,
          difficulty: mem.difficulty,
        },
        days,
      );
      expect(Math.abs(fromTsFsrs - fromPure)).toBeLessThan(1e-5);
    }

    // Verify predictMemoryCurve anchors at currentRetrievability and decays along FSRS-7
    const rAtDay2 = await computeRetrievability(mem, mem.lastReviewAt! + 2 * DAY, sched);
    const rAtDay12 = await computeRetrievability(mem, mem.lastReviewAt! + 12 * DAY, sched);
    const curve = predictMemoryCurve(mem, rAtDay2, 30, 30);
    expect(curve[0]!.retention).toBeCloseTo(rAtDay2, 5);
    expect(curve[10]!.retention).toBeCloseTo(rAtDay12, 4);
    expect(curve[30]!.retention).toBeLessThan(curve[0]!.retention);
  });

  it("computes word confidence snapshots cleanly across unseen, fading, settling, and rooted bands", () => {
    const now = Date.parse("2026-12-20T08:00:00Z");
    const unseen = createInitialWordMemory("u", "u1", now);
    expect(computeWordConfidence(unseen, 0)).toMatchObject({
      score: 0,
      band: "unseen",
      isUnseen: true,
    });

    const rootedMem = {
      ...createInitialWordMemory("r", "u1", now),
      reps: 5,
      stability: 28,
      productionVerified: true,
      lastExposedAt: now - 2 * DAY,
      lastActiveAt: now - 2 * DAY,
      lastReviewAt: now - 2 * DAY,
    };
    const rooted = computeWordConfidence(rootedMem, 0.94);
    expect(rooted.band).toBe("rooted");
    expect(rooted.score).toBeGreaterThanOrEqual(85);

    const fadingMem = {
      ...createInitialWordMemory("f", "u1", now),
      reps: 2,
      stability: 2,
      errorDebt: 1.5,
      lastExposedAt: now - 4 * DAY,
      lastReviewAt: now - 4 * DAY,
    };
    const fading = computeWordConfidence(fadingMem, 0.45);
    expect(fading.band).toBe("fading");
    expect(fading.score).toBeLessThan(50);
  });
});
