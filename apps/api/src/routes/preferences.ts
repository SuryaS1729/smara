import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { MICRO_GENRES, UpdatePreferencesInputSchema } from "@smara/core";
import { DEFAULT_GEMINI_MODEL, DEFAULT_SARVAM_MODEL } from "../ai/provider.js";
import { userPreferences } from "../db/schema.js";
import type { AppContext } from "../env.js";
import { ensureUserPreferences } from "../lib/helpers.js";

export const preferencesRoutes = new Hono<AppContext>();

preferencesRoutes.get("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const preferences = await ensureUserPreferences(db, user.id);
  return c.json({
    preferences,
    availableGenres: MICRO_GENRES.map((g) => ({ id: g.id, label: g.label })),
    availableProviders: [
      {
        id: "sarvam" as const,
        label: "Sarvam",
        model: c.env.SARVAM_MODEL ?? DEFAULT_SARVAM_MODEL,
        configured: Boolean(c.env.SARVAM_API_KEY?.trim()),
      },
      {
        id: "gemini" as const,
        label: "Gemini",
        model:
          (c.env.LLM_MODEL?.includes("gemini") ? c.env.LLM_MODEL : undefined) ??
          DEFAULT_GEMINI_MODEL,
        configured: Boolean(c.env.LLM_API_KEY?.trim()),
      },
    ],
  });
});

preferencesRoutes.patch("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const body = await c.req.json();
  const parsed = UpdatePreferencesInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid preferences payload", details: parsed.error.flatten() }, 400);
  }

  await ensureUserPreferences(db, user.id);
  const nowMs = Date.now();

  await db
    .update(userPreferences)
    .set({
      ...(parsed.data.timezone !== undefined ? { timezone: parsed.data.timezone } : {}),
      ...(parsed.data.deliveryHour !== undefined ? { deliveryHour: parsed.data.deliveryHour } : {}),
      ...(parsed.data.wordsPerParagraph !== undefined
        ? { wordsPerParagraph: parsed.data.wordsPerParagraph }
        : {}),
      ...(parsed.data.dailyNewWordCap !== undefined
        ? { dailyNewWordCap: parsed.data.dailyNewWordCap }
        : {}),
      ...(parsed.data.preferredGenres !== undefined
        ? { preferredGenres: JSON.stringify(parsed.data.preferredGenres) }
        : {}),
      ...(parsed.data.aiProvider !== undefined ? { aiProvider: parsed.data.aiProvider } : {}),
      ...(parsed.data.expoPushToken !== undefined
        ? { expoPushToken: parsed.data.expoPushToken }
        : {}),
      updatedAt: nowMs,
    })
    .where(eq(userPreferences.userId, user.id));

  const updated = await ensureUserPreferences(db, user.id);
  return c.json({ preferences: updated });
});
