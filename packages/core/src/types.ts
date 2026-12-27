export type WordStatus = "new" | "learning" | "review" | "mastered" | "archived";

export type WordRegister = "casual" | "neutral" | "formal" | "literary";

export type FsrsStateCode = 0 | 1 | 2 | 3; // 0:New, 1:Learning, 2:Review, 3:Relearning

export type SignalSource =
  | "passive_read"
  | "peek_lapse"
  | "recognition_exercise"
  | "exercise";

export type ExerciseType = "write_sentence" | "spot_misuse" | "cloze";

export type ErrorType =
  | "none"
  | "wrong_meaning"
  | "wrong_pos"
  | "awkward_collocation"
  | "wrong_register"
  | "too_vague";

export interface WordRecord {
  id: string;
  userId: string;
  lemma: string;
  normalizedLemma: string;
  partOfSpeech: string;
  phonetic: string | null;
  definition: string;
  nuanceNote: string | null;
  exampleSentence: string | null;
  register: WordRegister;
  domainTags: string[];
  sourceContext: string | null;
  status: WordStatus;
  createdAt: number;
}

export interface WordMemoryRecord {
  wordId: string;
  userId: string;
  fsrsState: FsrsStateCode;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  dueAt: number;
  lastReviewAt: number | null;
  lastExposedAt: number | null;
  lastActiveAt: number | null;
  passiveStreak: number;
  productionVerified: boolean;
  errorDebt: number;
  lastErrorType: ErrorType | null;
  lastErrorNote: string | null;
  updatedAt: number;
}

export interface WordWithMemory extends WordRecord {
  memory: WordMemoryRecord;
  retrievability: number;
}

export interface WordMatchSpan {
  wordId: string;
  lemma: string;
  surfaceForm: string;
}

export interface DailyParagraphRecord {
  id: string;
  userId: string;
  localDate: string; // YYYY-MM-DD
  genre: string;
  title: string;
  body: string;
  wordMappings: WordMatchSpan[];
  modelUsed: string;
  imageUrl: string | null;
  readCompletedAt: number | null;
  userLiked: number | null;
  createdAt: number;
}

export interface ParagraphWordEventRecord {
  id: string;
  paragraphId: string;
  wordId: string;
  userId: string;
  peekCount: number;
  markedFuzzy: boolean;
  createdAt: number;
}

export interface ExerciseRecord {
  id: string;
  userId: string;
  wordId: string;
  paragraphId: string | null;
  exerciseType: ExerciseType;
  prompt: string;
  userResponse: string;
  score: 1 | 2 | 3 | 4;
  errorType: ErrorType;
  aiFeedback: string;
  naturalRewrite: string | null;
  createdAt: number;
}

export interface ReviewLogRecord {
  id: string;
  userId: string;
  wordId: string;
  signalSource: SignalSource;
  rating: 1 | 2 | 3 | 4;
  stateBefore: FsrsStateCode;
  stabilityBefore: number;
  difficultyBefore: number;
  elapsedDays: number;
  scheduledDays: number;
  reviewedAt: number;
}

export type AiProviderChoice = "gemini" | "sarvam";

export interface UserPreferencesRecord {
  userId: string;
  timezone: string;
  deliveryHour: number;
  wordsPerParagraph: number;
  dailyNewWordCap: number;
  preferredGenres: string[];
  aiProvider: AiProviderChoice;
  expoPushToken: string | null;
  streakCount: number;
  lastActiveDate: string | null;
  updatedAt: number;
}
