import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialWordMemory, MICRO_GENRES, type WordWithMemory } from "@smara/core";
import { createLlmProvider } from "../src/ai/provider.js";
import {
  enrichWordWithLlm,
  generateDailyParagraphWithLlm,
  generateQuickChallengeWithLlm,
  gradeExerciseWithLlm,
} from "../src/ai/services.js";
import { getLocalDateString, getLocalHour } from "../src/lib/helpers.js";
import type { Env } from "../src/env.js";

const mockEnv = {
  LLM_PROVIDER: "mock",
} as unknown as Env;

describe("API LLM Services & Timezone Helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("falls back cleanly to mock provider when no API key is configured", () => {
    const provider = createLlmProvider({} as Env);
    expect(provider.kind).toBe("mock");
  });

  it("defaults to Sarvam (sarvam-105b-conversations) when SARVAM_API_KEY is configured", () => {
    const provider = createLlmProvider({
      SARVAM_API_KEY: "sarvam-key",
    } as Env);
    expect(provider.kind).toBe("sarvam");
    expect(provider.model).toBe("sarvam-105b-conversations");
  });

  it("configures Gemini provider with models/gemini-3.8-flash when selected", () => {
    const provider = createLlmProvider({
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "test-key",
    } as Env);
    expect(provider.kind).toBe("gemini");
    expect(provider.model).toBe("models/gemini-3.8-flash");
  });

  it("switches per-user between Gemini and Sarvam (sarvam-105b-conversations)", () => {
    const env = {
      LLM_PROVIDER: "gemini",
      LLM_MODEL: "models/gemini-3.8-flash",
      LLM_API_KEY: "gemini-key",
      SARVAM_API_KEY: "sarvam-key",
    } as Env;

    const gemini = createLlmProvider(env, "gemini");
    expect(gemini.kind).toBe("gemini");
    expect(gemini.model).toBe("models/gemini-3.8-flash");

    const sarvam = createLlmProvider(env, "sarvam");
    expect(sarvam.kind).toBe("sarvam");
    expect(sarvam.model).toBe("sarvam-105b-conversations");
  });

  it("throws a clear error when Sarvam is selected without SARVAM_API_KEY", () => {
    const env = {
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "gemini-key",
    } as Env;

    expect(() => createLlmProvider(env, "sarvam")).toThrow("Sarvam API key is not configured");
  });

  it("calls Sarvam v2 chat completions with api-subscription-key and parses JSON responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          model: "sarvam-105b-conversations",
          choices: [
            {
              message: {
                content:
                  '```json\n{"lemma":"laconic","partOfSpeech":"adjective","phonetic":"/ləˈkɒnɪk/","definition":"Using very few words.","nuanceNote":"Often implies dry wit rather than rudeness.","exampleSentence":"His laconic reply ended the debate.","register":"formal","domainTags":["speech","writing"]}\n```',
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = createLlmProvider(
      {
        LLM_PROVIDER: "gemini",
        LLM_API_KEY: "gemini-key",
        SARVAM_API_KEY: "sk_test_sarvam",
      } as Env,
      "sarvam",
    );

    const enriched = await enrichWordWithLlm(provider, "laconic");
    expect(enriched.lemma).toBe("laconic");
    expect(enriched.partOfSpeech).toBe("adjective");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/v2/chat/completions");
    expect((init.headers as Record<string, string>)["api-subscription-key"]).toBe("sk_test_sarvam");
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.model).toBe("sarvam-105b-conversations");
    expect(parsedBody.response_format).toEqual({ type: "json_object" });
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

  it("generates cloze and spot_misuse quick challenges with valid shuffled choices", async () => {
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

    const cloze = await generateQuickChallengeWithLlm(provider, word, "cloze", [
      "verbose",
      "ephemeral",
      "pragmatic",
    ]);
    expect(cloze.prompt).toContain("_____");
    expect(cloze.choices).toHaveLength(4);
    expect(cloze.choices[cloze.correctIndex]).toBe("laconic");

    const spot = await generateQuickChallengeWithLlm(provider, word, "spot_misuse");
    expect(spot.choices).toHaveLength(3);
    expect(spot.choices[spot.correctIndex]).toContain("laconic");
  });

  it("computes local date and hour safely for valid and invalid timezones", () => {
    const ts = Date.parse("2026-12-22T00:30:00Z");
    expect(getLocalDateString("Asia/Kolkata", ts)).toBe("2026-12-22");
    expect(getLocalHour("Asia/Kolkata", ts)).toBe(6);
    expect(getLocalDateString("Invalid/Zone", ts)).toBe("2026-12-22");
  });
});
