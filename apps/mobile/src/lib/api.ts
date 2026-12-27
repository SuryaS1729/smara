import type {
  AiProviderChoice,
  DailyParagraphRecord,
  ErrorType,
  ExerciseType,
  MasteryMetrics,
  UserPreferencesRecord,
  WordWithMemory,
} from "@smara/core";
import { Platform } from "react-native";
import { API_BASE_URL, authClient } from "./auth-client";

export { API_BASE_URL };

export async function getAuthHeaders(): Promise<Record<string, string>> {
  if (Platform.OS === "web") return {};
  const getCookie = (authClient as unknown as { getCookie?: () => Promise<string> | string })
    .getCookie;
  const cookie = getCookie ? await getCookie() : "";
  return cookie ? { Cookie: cookie } : {};
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  if (Platform.OS !== "web") {
    const getCookie = (authClient as unknown as { getCookie?: () => Promise<string> | string })
      .getCookie;
    const cookie = getCookie ? await getCookie() : "";
    if (cookie) {
      headers.set("Cookie", cookie);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25_000);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? controller.signal,
      credentials: Platform.OS === "web" ? "include" : "omit",
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    const message =
      payload.error && payload.error !== "Internal server error"
        ? payload.error
        : payload.message ?? payload.error ?? `Request failed (${res.status})`;
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export interface TodayTargetWord extends WordWithMemory {
  surfaceForm: string;
  peekCount: number;
  markedFuzzy: boolean;
}

export type TodayReadyResponse = {
  status: "ready";
  paragraph: DailyParagraphRecord;
  targetWords: TodayTargetWord[];
  recommendedExercises: WordWithMemory[];
};

export type TodayResponse =
  | {
      status: "needs_words";
      wordCount: number;
      minimumRequired: number;
    }
  | TodayReadyResponse;

export interface ExerciseQueueItem {
  word: WordWithMemory;
  exerciseType: "write_sentence";
  paragraphId: string | null;
  wasPeekedToday: boolean;
  prompt: string;
}

export interface PracticePromptItem {
  word: WordWithMemory;
  exerciseType: ExerciseType;
  paragraphId: string | null;
  prompt: string;
  choices?: string[];
  correctIndex?: number;
  explanation?: string;
}

export interface QuickRecallResponse {
  memory: WordWithMemory["memory"] & {
    status: string;
    retrievability: number;
  };
}

export interface SubmitExerciseResponse {
  exercise: {
    id: string;
    wordId: string;
    lemma: string;
    score: 1 | 2 | 3 | 4;
    errorType: ErrorType;
    aiFeedback: string;
    naturalRewrite: string | null;
  };
  memory: WordWithMemory["memory"] & {
    status: string;
    retrievability: number;
  };
}

export interface ParagraphArchiveItem {
  id: string;
  localDate: string;
  title: string;
  genre: string;
  imageUrl: string | null;
  readCompletedAt: number | null;
  userLiked: number | null;
  createdAt: number;
}

export interface AiProviderOption {
  id: AiProviderChoice;
  label: string;
  model: string;
  configured: boolean;
}

export interface StatsResponse {
  streakCount: number;
  lastActiveDate: string | null;
  mastery: MasteryMetrics;
  recentParagraphs: Array<{
    id: string;
    localDate: string;
    title: string;
    genre: string;
    imageUrl: string | null;
    readCompletedAt: number | null;
  }>;
  recentExercises: Array<{
    id: string;
    wordId: string;
    score: number;
    errorType: string;
    createdAt: number;
  }>;
}

export const smaraApi = {
  getToday: () => apiFetch<TodayResponse>("/api/today"),

  listArchive: () => apiFetch<{ issues: ParagraphArchiveItem[] }>("/api/today/archive"),

  getParagraph: (paragraphId: string) =>
    apiFetch<TodayReadyResponse>(`/api/today/${paragraphId}`),

  peekWord: (
    paragraphId: string,
    wordId: string,
    markedFuzzy?: boolean,
    incrementPeek?: boolean,
  ) =>
    apiFetch<{ ok: boolean; peekCount: number; markedFuzzy: boolean }>(
      `/api/today/${paragraphId}/peek`,
      {
        method: "POST",
        body: JSON.stringify({ wordId, markedFuzzy, incrementPeek }),
      },
    ),

  completeParagraph: (paragraphId: string, userLiked?: -1 | 0 | 1) =>
    apiFetch<{ ok: boolean; streakCount?: number }>(`/api/today/${paragraphId}/complete`, {
      method: "POST",
      body: JSON.stringify({ userLiked }),
    }),

  regenerateParagraph: (paragraphId: string) =>
    apiFetch<TodayResponse>(`/api/today/${paragraphId}/regenerate`, {
      method: "POST",
    }),

  listWords: (filter?: string, q?: string) => {
    const params = new URLSearchParams();
    if (filter && filter !== "all") params.set("filter", filter);
    if (q) params.set("q", q);
    const qs = params.toString();
    return apiFetch<{ words: WordWithMemory[] }>(`/api/words${qs ? `?${qs}` : ""}`);
  },

  addWord: (lemma: string, sourceContext?: string) =>
    apiFetch<{ word: WordWithMemory }>("/api/words", {
      method: "POST",
      body: JSON.stringify({ lemma, sourceContext }),
    }),

  bulkAddWords: (words: Array<{ lemma: string; sourceContext?: string }>) =>
    apiFetch<{ addedCount: number; added: string[]; skipped: string[] }>("/api/words/bulk", {
      method: "POST",
      body: JSON.stringify({ words }),
    }),

  updateWord: (
    wordId: string,
    patch: {
      definition?: string;
      nuanceNote?: string | null;
      sourceContext?: string | null;
      status?: "new" | "learning" | "review" | "mastered" | "archived";
    },
  ) =>
    apiFetch<{ ok: boolean }>(`/api/words/${wordId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  deleteWord: (wordId: string) =>
    apiFetch<{ ok: boolean }>(`/api/words/${wordId}`, { method: "DELETE" }),

  quickRecallWord: (wordId: string, remembered: boolean) =>
    apiFetch<QuickRecallResponse>(`/api/words/${wordId}/recall`, {
      method: "POST",
      body: JSON.stringify({ remembered }),
    }),

  getExerciseQueue: (focusWordId?: string) => {
    const qs = focusWordId ? `?wordId=${encodeURIComponent(focusWordId)}` : "";
    return apiFetch<{ queue: ExerciseQueueItem[] }>(`/api/exercises/queue${qs}`);
  },

  getPracticePrompt: (options?: {
    wordId?: string;
    exclude?: string[];
    type?: ExerciseType;
  }) => {
    const params = new URLSearchParams();
    if (options?.wordId) params.set("wordId", options.wordId);
    if (options?.exclude && options.exclude.length > 0) {
      params.set("exclude", options.exclude.join(","));
    }
    if (options?.type) params.set("type", options.type);
    const qs = params.toString();
    return apiFetch<{ prompt: PracticePromptItem | null }>(
      `/api/exercises/prompt${qs ? `?${qs}` : ""}`,
    );
  },

  submitExercise: (payload: {
    wordId: string;
    paragraphId?: string | null;
    exerciseType?: ExerciseType;
    prompt: string;
    userResponse: string;
    isCorrect?: boolean;
    usedHint?: boolean;
    explanation?: string;
  }) =>
    apiFetch<SubmitExerciseResponse>("/api/exercises/submit", {
      method: "POST",
      body: JSON.stringify({
        wordId: payload.wordId,
        paragraphId: payload.paragraphId ?? undefined,
        exerciseType: payload.exerciseType ?? "write_sentence",
        prompt: payload.prompt,
        userResponse: payload.userResponse,
        isCorrect: payload.isCorrect,
        usedHint: payload.usedHint,
        explanation: payload.explanation,
      }),
    }),

  getStats: () => apiFetch<StatsResponse>("/api/stats"),

  getPreferences: () =>
    apiFetch<{
      preferences: UserPreferencesRecord;
      availableGenres: Array<{ id: string; label: string }>;
      availableProviders?: AiProviderOption[];
    }>("/api/preferences"),

  updatePreferences: (patch: Partial<UserPreferencesRecord>) =>
    apiFetch<{ preferences: UserPreferencesRecord }>("/api/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
};
