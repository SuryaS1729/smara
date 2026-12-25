import { describe, expect, it } from "vitest";
import { createInitialWordMemory, MICRO_GENRES, type WordWithMemory } from "@smara/core";
import { createLlmProvider } from "../src/ai/provider.js";
import {
  enrichWordWithLlm,
  generateDailyParagraphWithLlm,
  gradeExerciseWithLlm,
} from "../src/ai/services.js";
import { getLocalDateString, getLocalHour } from "../src/lib/helpers.js";
import type { Env } from "../src/env.js";

const mockEnv = {
  LLM_PROVIDER: "mock",
} as unknown as Env;

describe("API LLM Services & Timezone Helpers", () => {
  it("falls back cleanly to mock provider when no API key is configured", () => {
    const provider = createLlmProvider({} as Env);
    expect(provider.kind).toBe("mock");
  });

  it("configures Gemini provider with models/gemini-3.8-flash by default", () => {
    const provider = createLlmProvider({
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "test-key",
    } as Env);
    expect(provider.kind).toBe("gemini");
    expect(provider.model).toBe("models/gemini-3.8-flash");
  });

  it("enriches a word and generates a valid daily paragraph with surface spans", async () => {
    const provider = createLlmProvider(mockEnv);
    const enriched = await enrichWordWithLlm(provider, "laconic");
    expect(enriched.lemma).toBe("laconic");

    const now = Date.now();
    const targetWords: WordWithMemory[] = ["laconic", "equivocate", "ephemeral"].map((lemma, i) => ({
      id: `w${i}`,
      userId: "u1",
      lemma,
      normalizedLemma: lemma,
      partOfSpeech: "adjective",
      phonetic: null,
      definition: `Def of ${lemma}`,
      nuanceNote: null,
      exampleSentence: null,
      register: "neutral",
      domainTags: ["everyday"],
      sourceContext: null,
      status: "new",
      createdAt: now,
      memory: createInitialWordMemory(`w${i}`, "u1", now),
      retrievability: 0,
    }));

    const { output } = await generateDailyParagraphWithLlm(
      provider,
      targetWords,
      MICRO_GENRES[0]!,
    );
    expect(output.matches).toHaveLength(3);
    expect(output.body.toLowerCase()).toContain("laconic");
    expect(output.body.toLowerCase()).toContain("equivocate");
  });

  it("grades sentence exercises with structured score and error types", async () => {
    const provider = createLlmProvider(mockEnv);
    const word = {
      id: "w1",
      userId: "u1",
      lemma: "laconic",
      normalizedLemma: "laconic",
      partOfSpeech: "adjective",
      phonetic: null,
      definition: "Using very few words.",
      nuanceNote: null,
      exampleSentence: "His laconic reply ended the meeting in ten seconds.",
      register: "neutral" as const,
      domainTags: ["speech"],
      sourceContext: null,
      status: "new" as const,
      createdAt: Date.now(),
    };

    const fail = await gradeExerciseWithLlm(provider, word, "Write a sentence", "Hello world");
    expect(fail.score).toBe(1);

    const pass = await gradeExerciseWithLlm(
      provider,
      word,
      "Write a sentence",
      "Her laconic email answered five questions in one sharp line.",
    );
    expect(pass.score).toBe(4);
  });

  it("computes local date and hour safely for valid and invalid timezones", () => {
    const ts = Date.parse("2026-12-22T00:30:00Z");
    expect(getLocalDateString("Asia/Kolkata", ts)).toBe("2026-12-22");
    expect(getLocalHour("Asia/Kolkata", ts)).toBe(6);
    expect(getLocalDateString("Invalid/Zone", ts)).toBe("2026-12-22");
  });
});
