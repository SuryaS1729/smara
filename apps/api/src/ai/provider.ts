import { GoogleGenAI } from "@google/genai/web";
import type { Env, LlmProviderKind } from "../env.js";

export interface LlmCompletionRequest {
  system: string;
  user: string;
  temperature: number;
  topP?: number;
  maxTokens: number;
  jsonMode?: boolean;
  thinkingLevel?: "low" | "medium" | "high";
  timeoutMs?: number;
}

export interface LlmCompletionResponse {
  text: string;
  modelUsed: string;
}

export interface LlmProvider {
  readonly kind: LlmProviderKind;
  readonly model: string;
  complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse>;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

class AnthropicProvider implements LlmProvider {
  readonly kind = "anthropic" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, model: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.model = model;
    this.baseUrl = (baseUrl ?? "https://api.anthropic.com").replace(/\/$/, "");
  }

  async complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens,
        temperature: req.temperature,
        ...(req.topP !== undefined ? { top_p: req.topP } : {}),
        system: req.system,
        messages: [{ role: "user", content: req.user }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic API error (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      model?: string;
    };
    const text = data.content
      ?.filter((block) => block.type === "text" && block.text)
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (!text) {
      throw new Error("Anthropic API returned empty text content");
    }

    return {
      text: req.jsonMode ? stripJsonFences(text) : text,
      modelUsed: data.model ?? this.model,
    };
  }
}

class OpenAiCompatibleProvider implements LlmProvider {
  readonly kind = "openai-compatible" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, model: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.model = model;
    this.baseUrl = (baseUrl ?? "https://api.openai.com/v1").replace(/\/$/, "");
  }

  async complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens,
        temperature: req.temperature,
        ...(req.topP !== undefined ? { top_p: req.topP } : {}),
        ...(req.jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI-compatible API error (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("OpenAI-compatible API returned empty content");
    }

    return {
      text: req.jsonMode ? stripJsonFences(text) : text,
      modelUsed: data.model ?? this.model,
    };
  }
}

const GEMINI_FALLBACK_MODELS = [
  "models/gemini-3.5-flash-lite",
  "models/gemini-3.1-flash-lite",
] as const;

function isTransientGeminiError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: number; statusCode?: number; name?: string; message?: string };
  const code = e.status ?? e.statusCode;
  if (code === 429 || code === 500 || code === 502 || code === 503 || code === 504) {
    return true;
  }
  const msg = `${e.name ?? ""} ${e.message ?? ""}`.toLowerCase();
  return (
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("service_unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("unavailable") ||
    msg.includes("connection") ||
    msg.includes("aborted")
  );
}

class GeminiProvider implements LlmProvider {
  readonly kind = "gemini" as const;
  readonly model: string;
  private readonly ai: GoogleGenAI;

  constructor(apiKey: string, model: string, baseUrl?: string) {
    this.model = model;
    this.ai = new GoogleGenAI({
      apiKey,
      ...(baseUrl ? { httpOptions: { baseUrl: baseUrl.replace(/\/$/, "") } } : {}),
    });
  }

  private async runInteraction(
    model: string,
    req: LlmCompletionRequest,
    timeoutMs: number,
    thinkingLevel?: "minimal" | "low" | "medium" | "high",
  ): Promise<LlmCompletionResponse> {
    const interaction = await this.ai.interactions.create(
      {
        model,
        system_instruction: req.system,
        input: req.user,
        ...(req.jsonMode
          ? {
              response_format: {
                type: "text",
                mime_type: "application/json",
              },
            }
          : {}),
        generation_config: {
          max_output_tokens: Math.max(req.maxTokens, 4096),
          ...(thinkingLevel ? { thinking_level: thinkingLevel } : {}),
        },
        store: false,
      },
      {
        timeout_ms: timeoutMs,
        retries: { strategy: "none" },
      },
    );

    let text = interaction.output_text?.trim() ?? "";
    if (!text && interaction.steps) {
      const lastModelOutput = [...interaction.steps]
        .reverse()
        .find((step) => step.type === "model_output");
      if (lastModelOutput && "content" in lastModelOutput && Array.isArray(lastModelOutput.content)) {
        text = lastModelOutput.content
          .filter(
            (part): part is { type: "text"; text: string } =>
              part.type === "text" && typeof part.text === "string",
          )
          .map((part) => part.text)
          .join("")
          .trim();
      }
    }

    if (!text) {
      throw new Error(`Gemini API returned empty content (status: ${interaction.status})`);
    }

    return {
      text: req.jsonMode ? stripJsonFences(text) : text,
      modelUsed: interaction.model ?? model,
    };
  }

  async complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
    const attempts: Array<{
      model: string;
      timeoutMs: number;
      thinkingLevel?: "minimal" | "low" | "medium" | "high";
    }> = [
      {
        model: this.model,
        timeoutMs: req.timeoutMs ?? 8_000,
        thinkingLevel: req.thinkingLevel ?? "low",
      },
    ];

    for (const fallback of GEMINI_FALLBACK_MODELS) {
      if (fallback !== this.model && `models/${this.model}` !== fallback) {
        attempts.push({
          model: fallback,
          timeoutMs: 8_000,
          thinkingLevel: fallback === "models/gemini-3.5-flash-lite" ? "minimal" : undefined,
        });
      }
    }

    let lastErr: unknown;
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i]!;
      try {
        return await this.runInteraction(
          attempt.model,
          req,
          attempt.timeoutMs,
          attempt.thinkingLevel,
        );
      } catch (err) {
        lastErr = err;
        const hasNext = i < attempts.length - 1;
        if (!hasNext || !isTransientGeminiError(err)) {
          throw err;
        }
        console.warn(
          `[GeminiProvider] ${attempt.model} unavailable/slow, falling back to ${attempts[i + 1]!.model}:`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    throw lastErr;
  }
}

/**
 * Deterministic local fallback when LLM_PROVIDER="mock" or no API key is set in local dev.
 */
class MockProvider implements LlmProvider {
  readonly kind = "mock" as const;
  readonly model = "mock-local";

  async complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
    return {
      text: JSON.stringify({ mock: true, promptPreview: req.user.slice(0, 80) }),
      modelUsed: this.model,
    };
  }
}

export function createLlmProvider(env: Env): LlmProvider {
  const provider = env.LLM_PROVIDER ?? "gemini";
  const apiKey = env.LLM_API_KEY?.trim();

  if (provider === "mock" || !apiKey) {
    return new MockProvider();
  }

  if (provider === "anthropic") {
    return new AnthropicProvider(apiKey, env.LLM_MODEL ?? "claude-haiku-5-5", env.LLM_BASE_URL);
  }

  if (provider === "gemini") {
    return new GeminiProvider(apiKey, env.LLM_MODEL ?? "models/gemini-3.8-flash", env.LLM_BASE_URL);
  }

  return new OpenAiCompatibleProvider(apiKey, env.LLM_MODEL ?? "gpt-6-luna", env.LLM_BASE_URL);
}
