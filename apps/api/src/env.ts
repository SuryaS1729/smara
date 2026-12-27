import type { Database } from "./db/index.js";

export type LlmProviderKind = "anthropic" | "openai-compatible" | "gemini" | "sarvam" | "mock";

export interface Env {
  DB: D1Database;
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<{ image?: string }>;
  };
  IMAGES?: R2Bucket;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  LLM_PROVIDER?: LlmProviderKind;
  LLM_MODEL?: string;
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  SARVAM_API_KEY?: string;
  SARVAM_MODEL?: string;
  SARVAM_BASE_URL?: string;
  CORS_ORIGINS?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
}

export interface AppVariables {
  db: Database;
  user: AuthUser;
}

export type AppContext = {
  Bindings: Env;
  Variables: AppVariables;
};
