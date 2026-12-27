import {
  AI_SLOP_BLOCKLIST,
  ExerciseGradeOutputSchema,
  ParagraphGenerationOutputSchema,
  QuickChallengeOutputSchema,
  WordEnrichmentOutputSchema,
  type ExerciseGradeOutput,
  type MicroGenre,
  type ParagraphGenerationOutput,
  type QuickChallengeOutput,
  type WordEnrichmentOutput,
  type WordRecord,
  type WordWithMemory,
} from "@smara/core";
import type { Env } from "../env.js";
import type { LlmProvider } from "./provider.js";

const FLUX_SCHNELL_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const EDITORIAL_IMAGE_STYLE =
  "minimalist hand-drawn black ink pen editorial illustration on a pure solid plain white background, New Yorker magazine spot art style, delicate pen linework and light cross-hatching filled with soft muted pastel color washes, restrained dusty editorial tones like pale ochre, sage, slate blue, and soft terracotta, clean crisp white background with generous blank white negative space, no yellowed or off-white background, no neon or oversaturated colors, no text, no letters, no watermark";

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates a cohesive editorial spot illustration (ink + muted watercolor,
 * rendered grayscale on-device when B&W mode is enabled) using Cloudflare
 * Workers AI (FLUX.1 [schnell], 4 steps) and stores it in R2. Fails gracefully
 * returning null so paragraph delivery is never blocked.
 */
export async function generateEditorialImage(
  env: Env,
  imagePrompt: string | undefined,
  paragraphId: string,
): Promise<string | null> {
  if (!env.AI || !env.IMAGES || !imagePrompt?.trim()) {
    return null;
  }

  try {
    const prompt = `${imagePrompt.trim()}, ${EDITORIAL_IMAGE_STYLE}`;
    const result = await env.AI.run(FLUX_SCHNELL_MODEL, {
      prompt,
      steps: 4,
    });

    if (!result?.image) {
      console.warn(
        `[image] Workers AI returned no image payload for paragraph ${paragraphId}:`,
        typeof result,
      );
      return null;
    }

    const bytes = decodeBase64ToBytes(result.image);
    const key = `paragraphs/${paragraphId}.jpg`;
    await env.IMAGES.put(key, bytes, {
      httpMetadata: {
        contentType: "image/jpeg",
        cacheControl: "private, max-age=86400",
      },
    });
    return key;
  } catch (err) {
    console.warn(
      `[image] Failed to generate illustration for paragraph ${paragraphId}:`,
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

export async function enrichWordWithLlm(
  provider: LlmProvider,
  lemma: string,
  sourceContext?: string,
  customDefinition?: string,
): Promise<WordEnrichmentOutput> {
  if (provider.kind === "mock") {
    return {
      lemma: lemma.trim(),
      partOfSpeech: "noun",
      phonetic: null,
      definition: customDefinition ?? `A practical English definition for "${lemma.trim()}".`,
      nuanceNote: "Configure LLM_API_KEY in .dev.vars for rich AI dictionary nuance notes.",
      exampleSentence: `She used "${lemma.trim()}" naturally in conversation at lunch.`,
      register: "neutral",
      domainTags: ["everyday", "conversation"],
    };
  }

  const system = `You are a concise, precise English lexicographer for an adult vocabulary retention app.
Return ONLY valid JSON matching this exact shape:
{
  "lemma": "canonical lowercase/dictionary form",
  "partOfSpeech": "noun | verb | adjective | adverb | idiom | phrase",
  "phonetic": "IPA string or null",
  "definition": "clear, plain-English 1-sentence definition (max 25 words)",
  "nuanceNote": "1 short sentence explaining how it differs from near-synonyms or common traps",
  "exampleSentence": "1 crisp, natural modern sentence showing exact usage",
  "register": "casual | neutral | formal | literary",
  "domainTags": ["1 to 4 lowercase topical tags like workplace, psychology, food, debate, design"]
}`;

  const user = [
    `Word or phrase: "${lemma}"`,
    sourceContext ? `Where the user encountered it: "${sourceContext}"` : null,
    customDefinition ? `User's own draft definition (refine if helpful): "${customDefinition}"` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await provider.complete({
    system,
    user,
    temperature: 0.2,
    maxTokens: 350,
    jsonMode: true,
    thinkingLevel: "low",
    timeoutMs: 8_000,
  });

  return WordEnrichmentOutputSchema.parse(JSON.parse(res.text));
}

function reconcileParagraphMatches(
  output: ParagraphGenerationOutput,
  targetWords: WordWithMemory[],
): ParagraphGenerationOutput {
  const lowerBody = output.body.toLowerCase();
  const verifiedMatches: ParagraphGenerationOutput["matches"] = [];

  for (const target of targetWords) {
    const claimed = output.matches.find((m) => m.wordId === target.id);
    if (claimed && claimed.surfaceForm && lowerBody.includes(claimed.surfaceForm.toLowerCase())) {
      verifiedMatches.push(claimed);
      continue;
    }

    // Attempt recovery if the LLM used the word/inflection in the body but botched `matches`
    const escaped = target.normalizedLemma.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const recovered = output.body.match(new RegExp(`\\b${escaped}[a-z]*\\b`, "i"));
    if (recovered?.[0]) {
      verifiedMatches.push({
        wordId: target.id,
        lemma: target.lemma,
        surfaceForm: recovered[0],
      });
    }
  }

  return {
    ...output,
    matches: verifiedMatches.length > 0 ? verifiedMatches : output.matches.filter(
      (m) => m.surfaceForm && lowerBody.includes(m.surfaceForm.toLowerCase()),
    ),
  };
}

function validateGeneratedParagraph(
  output: ParagraphGenerationOutput,
  targetWords: WordWithMemory[],
): string | null {
  const lowerBody = output.body.toLowerCase();

  for (const target of targetWords) {
    const match = output.matches.find((m) => m.wordId === target.id);
    if (!match) {
      return `Missing match entry for wordId "${target.id}" (${target.lemma}).`;
    }
    if (!lowerBody.includes(match.surfaceForm.toLowerCase())) {
      return `Surface form "${match.surfaceForm}" for "${target.lemma}" does not appear verbatim in body.`;
    }
  }

  for (const banned of AI_SLOP_BLOCKLIST) {
    const isTargetWord = targetWords.some(
      (w) => w.normalizedLemma === banned || w.normalizedLemma.includes(banned),
    );
    if (!isTargetWord && lowerBody.includes(banned)) {
      return `Paragraph used banned cliché "${banned}". Rewrite cleanly without AI clichés.`;
    }
  }

  return null;
}

export async function generateDailyParagraphWithLlm(
  provider: LlmProvider,
  targetWords: WordWithMemory[],
  genre: MicroGenre,
): Promise<{ output: ParagraphGenerationOutput; modelUsed: string }> {
  if (provider.kind === "mock") {
    const wordLines = targetWords.map((w) => w.lemma);
    const body =
      `On the late train back across town, the conductor made an announcement that sounded strangely ` +
      wordLines.join(", ") +
      `—and yet everyone in the quiet car nodded as if they had been expecting those exact words all week. ` +
      `By the second stop, two passengers were still trading notes about it over lukewarm coffee.`;

    return {
      modelUsed: provider.model,
      output: {
        title: `${genre.label} (Local Mock)`,
        body,
        imagePrompt: "A quiet late-night commuter train car with two passengers talking over coffee cups",
        matches: targetWords.map((w) => ({
          wordId: w.id,
          lemma: w.lemma,
          surfaceForm: w.lemma,
        })),
      },
    };
  }

  const wordSpec = targetWords.map((w) => ({
    wordId: w.id,
    lemma: w.lemma,
    partOfSpeech: w.partOfSpeech,
    definition: w.definition,
    ...(w.memory.lastErrorNote
      ? {
          usageCorrectionNote: `Learner previously struggled here (${w.memory.lastErrorType ?? "usage"}): ${w.memory.lastErrorNote}. Model the correct meaning unmistakably in context.`,
        }
      : {}),
  }));

  const system = `You write short, vivid, unmistakably human-sounding daily micro-essays (100 to 155 words) for an English vocabulary app.

STYLE RULES (CRITICAL):
- Voice / Genre: ${genre.label} — ${genre.voicePrompt}
- Weave EVERY target word or phrase in naturally (inflections like plural/past/gerund and natural pronoun/tense adaptation for idioms like "chip on his shoulder" are encouraged; put the exact adapted substring appearing in body into "surfaceForm").
- Vary sentence length. Use concrete nouns, specific places/objects, and dry wit or sharp observation.
- NEVER explain or define a word inside the prose.
- NEVER use AI clichés or melodrama. Forbidden unless explicitly in targetWords: ${AI_SLOP_BLOCKLIST.join(", ")}.
- NEVER end with a tidy moralizing punchline or Hallmark takeaway. End on a concrete detail or crisp observation.

Return ONLY valid JSON matching:
{
  "title": "short evocative 2-6 word title",
  "body": "single cohesive paragraph (100-155 words)",
  "imagePrompt": "1 crisp concrete visual scene (max 25 words) capturing the paragraph's mood/setting, zero text or words in the image",
  "matches": [
    { "wordId": "...", "lemma": "...", "surfaceForm": "exact substring appearing in body" }
  ]
}`;

  const baseUser = `Include ALL of these target words naturally:\n${JSON.stringify(wordSpec, null, 2)}`;

  let lastFeedback: string | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const userPrompt = lastFeedback
      ? `${baseUser}\n\nFix this issue from your previous draft: ${lastFeedback}`
      : baseUser;

    const res = await provider.complete({
      system,
      user: userPrompt,
      temperature: attempt === 0 ? 0.95 : 0.75,
      topP: 0.93,
      maxTokens: 650,
      jsonMode: true,
      thinkingLevel: "medium",
      timeoutMs: 14_000,
    });

    const parsed = ParagraphGenerationOutputSchema.parse(JSON.parse(res.text));
    const reconciled = reconcileParagraphMatches(parsed, targetWords);
    const validationErr = validateGeneratedParagraph(reconciled, targetWords);
    if (!validationErr || attempt === 2) {
      return { output: reconciled, modelUsed: res.modelUsed };
    }
    lastFeedback = validationErr;
  }

  throw new Error("Failed to generate valid daily paragraph");
}

export interface GeneratedQuickChallenge {
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

function shuffleWithCorrectIndex(
  correctOption: string,
  distractors: string[],
): { choices: string[]; correctIndex: number } {
  const uniqueDistractors = distractors
    .map((d) => d.trim())
    .filter((d) => d.length > 0 && d.toLowerCase() !== correctOption.trim().toLowerCase());
  const tagged = [
    { text: correctOption.trim(), isCorrect: true },
    ...uniqueDistractors.map((text) => ({ text, isCorrect: false })),
  ];
  for (let i = tagged.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = tagged[i]!;
    tagged[i] = tagged[j]!;
    tagged[j] = tmp;
  }
  const correctIndex = tagged.findIndex((item) => item.isCorrect);
  return {
    choices: tagged.map((item) => item.text),
    correctIndex: correctIndex === -1 ? 0 : correctIndex,
  };
}

export async function generateQuickChallengeWithLlm(
  provider: LlmProvider,
  word: WordRecord,
  exerciseType: "cloze" | "spot_misuse",
  vaultDistractors: string[] = [],
): Promise<GeneratedQuickChallenge> {
  if (provider.kind === "mock") {
    if (exerciseType === "cloze") {
      const distractors = vaultDistractors
        .filter((d) => d.toLowerCase() !== word.normalizedLemma)
        .slice(0, 3);
      while (distractors.length < 3) {
        distractors.push(["ordinary", "verbose", "abrupt"][distractors.length]!);
      }
      const { choices, correctIndex } = shuffleWithCorrectIndex(word.lemma, distractors);
      return {
        prompt: `In the quiet meeting room, her _____ remark settled the whole argument in one breath.`,
        choices,
        correctIndex,
        explanation: `"${word.lemma}" means: ${word.definition}`,
      };
    }

    const correctSentence =
      word.exampleSentence ??
      `She used "${word.lemma}" with calm precision during the afternoon discussion.`;
    const { choices, correctIndex } = shuffleWithCorrectIndex(correctSentence, [
      `He tried to ${word.lemma} the heavy wooden table across the hallway by himself.`,
      `The weather forecast predicted three inches of ${word.lemma} before sunrise.`,
    ]);
    return {
      prompt: `which sentence uses "${word.lemma}" naturally?`,
      choices,
      correctIndex,
      explanation: `Only this sentence matches the true meaning of "${word.lemma}" (${word.definition}).`,
    };
  }

  const isCloze = exerciseType === "cloze";
  const system = isCloze
    ? `You create quick, natural 1-tap fill-in-the-blank vocabulary prompts for an adult reading app.
Rules:
- Write 1 vivid, modern English sentence (12-26 words) containing a single "_____" blank where the target word/phrase clearly fits from context.
- NEVER include the target word itself anywhere in "prompt".
- Put the exact word/phrase that fills the blank (inflected naturally if needed) in "correctOption".
- Provide exactly 3 wrong-word options in "distractors" (same part of speech, clearly different meaning — NEVER use a close synonym that could also plausibly fit the blank).
- Keep "explanation" to 1 crisp, friendly sentence (max 28 words).

Return ONLY valid JSON:
{
  "prompt": "sentence with _____ blank",
  "correctOption": "word or phrase that fits the blank",
  "distractors": ["wrong1", "wrong2", "wrong3"],
  "explanation": "short explanation of why the answer fits"
}`
    : `You create quick, sharp 1-tap usage challenges for an adult English vocabulary app.
Rules:
- Set "prompt" to: which sentence uses "<lemma>" naturally?
- Write 1 genuinely natural, idiomatic modern sentence in "correctOption" that clearly demonstrates the true meaning of the target word/phrase.
- Write exactly 2 UNAMBIGUOUSLY WRONG sentences in "distractors" that misuse the word (e.g., mistaking it for a look-alike word, using the wrong meaning, or wrong part of speech).
- CRITICAL: NEVER create a distractor that is accidentally correct via negation (e.g. "would not <word>", "refused to <word>"). Both distractors must clearly misuse the word.
- Every sentence (correct and distractors) MUST actually contain the target word/phrase (or a natural inflection).
- Keep "explanation" to 1 crisp, warm sentence (max 28 words) explaining why the right sentence works.

Return ONLY valid JSON:
{
  "prompt": "which sentence uses \\"<lemma>\\" naturally?",
  "correctOption": "the 1 natural, accurate sentence",
  "distractors": ["wrong sentence 1", "wrong sentence 2"],
  "explanation": "short explanation"
}`;

  const user = JSON.stringify({
    targetWord: {
      lemma: word.lemma,
      partOfSpeech: word.partOfSpeech,
      definition: word.definition,
      nuanceNote: word.nuanceNote,
      register: word.register,
    },
    ...(isCloze && vaultDistractors.length > 0
      ? {
          optionalDistractorInspiration: vaultDistractors.slice(0, 6),
        }
      : {}),
  });

  const res = await provider.complete({
    system,
    user,
    temperature: 0.7,
    maxTokens: 380,
    jsonMode: true,
    thinkingLevel: "low",
    timeoutMs: 10_000,
  });

  const parsed: QuickChallengeOutput = QuickChallengeOutputSchema.parse(JSON.parse(res.text));
  const { choices, correctIndex } = shuffleWithCorrectIndex(
    parsed.correctOption,
    parsed.distractors.slice(0, isCloze ? 3 : 2),
  );

  return {
    prompt: parsed.prompt,
    choices,
    correctIndex,
    explanation: parsed.explanation,
  };
}

export async function gradeExerciseWithLlm(
  provider: LlmProvider,
  word: WordRecord,
  prompt: string,
  userResponse: string,
): Promise<ExerciseGradeOutput> {
  if (provider.kind === "mock") {
    const escapedLemma = word.normalizedLemma.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const usesWord = new RegExp(`\\b${escapedLemma}(?:s|es|ed|ing|d)?\\b`, "i").test(
      userResponse,
    );
    const isLongEnough = userResponse.trim().split(/\s+/).length >= 6;
    if (!usesWord) {
      return {
        score: 1,
        errorType: "wrong_meaning",
        feedback: `Try including "${word.lemma}" directly in your sentence so we can check your usage.`,
        naturalRewrite: word.exampleSentence,
      };
    }
    if (!isLongEnough) {
      return {
        score: 2,
        errorType: "too_vague",
        feedback: `Good start, though the sentence is a bit short to prove the meaning of "${word.lemma}". Add a concrete detail.`,
        naturalRewrite: word.exampleSentence,
      };
    }
    return {
      score: 4,
      errorType: "none",
      feedback: `Natural, clear sentence using "${word.lemma}" in context. (Local mock grader — add LLM_API_KEY for full AI coaching.)`,
      naturalRewrite: null,
    };
  }

  const system = `You are a sharp, encouraging English writing coach grading a learner's single-sentence vocabulary exercise (word, idiom, or phrase).

GRADING RUBRIC:
- 4 (Easy): Accurate meaning, natural collocation & grammar, sentence clearly reveals the word's meaning.
- 3 (Good): Accurate meaning and understandable, only tiny stylistic awkwardness.
- 2 (Hard): Partially right, wrong register/preposition/collocation, OR "too_vague" (e.g. "I like the word X" — grammatical but doesn't demonstrate meaning).
- 1 (Again): Wrong meaning, wrong part of speech, missing the target word, or nonsensical.

Return ONLY valid JSON matching:
{
  "score": 1 | 2 | 3 | 4,
  "errorType": "none" | "wrong_meaning" | "wrong_pos" | "awkward_collocation" | "wrong_register" | "too_vague",
  "feedback": "1-2 crisp, warm sentences explaining what worked or what to adjust",
  "naturalRewrite": "a tighter/corrected version of the learner's own sentence, or null if score is 4"
}`;

  const user = JSON.stringify({
    targetWord: {
      lemma: word.lemma,
      partOfSpeech: word.partOfSpeech,
      definition: word.definition,
      nuanceNote: word.nuanceNote,
      register: word.register,
    },
    prompt,
    learnerSentence: userResponse,
  });

  const res = await provider.complete({
    system,
    user,
    temperature: 0.2,
    maxTokens: 320,
    jsonMode: true,
    thinkingLevel: "low",
    timeoutMs: 10_000,
  });

  return ExerciseGradeOutputSchema.parse(JSON.parse(res.text));
}
