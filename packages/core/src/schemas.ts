import { z } from "zod";

export const WordRegisterSchema = z.enum(["casual", "neutral", "formal", "literary"]);

export const ErrorTypeSchema = z.enum([
  "none",
  "wrong_meaning",
  "wrong_pos",
  "awkward_collocation",
  "wrong_register",
  "too_vague",
]);

export const ExerciseTypeSchema = z.enum(["write_sentence", "spot_misuse", "cloze"]);

export const CreateWordInputSchema = z.object({
  lemma: z.string().trim().min(1).max(80),
  sourceContext: z.string().trim().max(280).optional(),
  customDefinition: z.string().trim().max(400).optional(),
});

export const BulkCreateWordsInputSchema = z.object({
  words: z
    .array(
      z.object({
        lemma: z.string().trim().min(1).max(80),
        sourceContext: z.string().trim().max(280).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const UpdateWordInputSchema = z.object({
  definition: z.string().trim().min(1).max(400).optional(),
  nuanceNote: z.string().trim().max(400).nullable().optional(),
  sourceContext: z.string().trim().max(280).nullable().optional(),
  status: z.enum(["new", "learning", "review", "mastered", "archived"]).optional(),
});

export const PeekWordInputSchema = z.object({
  wordId: z.string().min(1),
  markedFuzzy: z.boolean().optional(),
  incrementPeek: z.boolean().optional(),
});

export const QuickRecallInputSchema = z.object({
  remembered: z.boolean(),
});

export const CompleteParagraphInputSchema = z.object({
  userLiked: z.union([z.literal(-1), z.literal(0), z.literal(1)]).optional(),
});

export const SubmitExerciseInputSchema = z.object({
  wordId: z.string().min(1),
  paragraphId: z.string().min(1).optional(),
  exerciseType: ExerciseTypeSchema.default("write_sentence"),
  prompt: z.string().trim().min(1).max(500),
  userResponse: z.string().trim().min(1).max(1000),
  isCorrect: z.boolean().optional(),
  usedHint: z.boolean().optional(),
  explanation: z.string().trim().max(400).optional(),
});

export const AiProviderChoiceSchema = z.enum(["gemini", "sarvam"]);

export const UpdatePreferencesInputSchema = z.object({
  timezone: z.string().trim().min(1).max(80).optional(),
  deliveryHour: z.number().int().min(0).max(23).optional(),
  wordsPerParagraph: z.number().int().min(3).max(8).optional(),
  dailyNewWordCap: z.number().int().min(1).max(5).optional(),
  preferredGenres: z.array(z.string().min(1)).max(10).optional(),
  aiProvider: AiProviderChoiceSchema.optional(),
  expoPushToken: z.string().trim().min(1).max(255).nullable().optional(),
});

// Structured LLM output schemas
export const WordEnrichmentOutputSchema = z.object({
  lemma: z.string().min(1),
  partOfSpeech: z.string().min(1),
  phonetic: z.string().nullable().default(null),
  definition: z.string().min(1),
  nuanceNote: z.string().min(1),
  exampleSentence: z.string().min(1),
  register: WordRegisterSchema.default("neutral"),
  domainTags: z.array(z.string().min(1)).min(1).max(5),
});

export const ParagraphGenerationOutputSchema = z.object({
  title: z.string().min(1).max(100),
  body: z.string().min(60).max(1800),
  imagePrompt: z.string().min(5).max(300).optional(),
  matches: z
    .array(
      z.object({
        wordId: z.string().min(1),
        lemma: z.string().min(1),
        surfaceForm: z.string().min(1),
      }),
    )
    .min(1),
});

export const ExerciseGradeOutputSchema = z.object({
  score: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  errorType: ErrorTypeSchema,
  feedback: z.string().min(1).max(400),
  naturalRewrite: z.string().max(400).nullable().default(null),
});

export const QuickChallengeOutputSchema = z.object({
  prompt: z.string().min(10).max(500),
  correctOption: z.string().min(1).max(300),
  distractors: z.array(z.string().min(1).max(300)).min(2).max(3),
  explanation: z.string().min(1).max(320),
});

export type WordEnrichmentOutput = z.infer<typeof WordEnrichmentOutputSchema>;
export type ParagraphGenerationOutput = z.infer<typeof ParagraphGenerationOutputSchema>;
export type ExerciseGradeOutput = z.infer<typeof ExerciseGradeOutputSchema>;
export type QuickChallengeOutput = z.infer<typeof QuickChallengeOutputSchema>;
