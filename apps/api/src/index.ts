import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAuth } from "./auth.js";
import { DEFAULT_GEMINI_MODEL, DEFAULT_SARVAM_MODEL } from "./ai/provider.js";
import { createDb } from "./db/index.js";
import { userPreferences } from "./db/schema.js";
import type { AppContext, Env } from "./env.js";
import { getOrCreateDailyParagraph } from "./lib/daily.js";
import { getLocalHour } from "./lib/helpers.js";
import { exercisesRoutes } from "./routes/exercises.js";
import { preferencesRoutes } from "./routes/preferences.js";
import { statsRoutes } from "./routes/stats.js";
import { todayRoutes } from "./routes/today.js";
import { wordsRoutes } from "./routes/words.js";

const app = new Hono<AppContext>();

app.use(
  "*",
  cors({
    origin: (origin, c) => {
      if (!origin) return "";
      if (origin.startsWith("chrome-extension://") || origin.startsWith("moz-extension://")) {
        return origin;
      }
      const allowed = new Set([
        "http://localhost:8081",
        "http://localhost:19006",
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        ...(c.env.CORS_ORIGINS ?? "")
          .split(",")
          .map((o: string) => o.trim())
          .filter(Boolean),
      ]);
      return allowed.has(origin) ? origin : "";
    },
    allowHeaders: ["Content-Type", "Authorization", "Cookie"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  }),
);

// Public health check
app.get("/health", (c) => {
  const defaultProvider = c.env.LLM_PROVIDER ?? "sarvam";
  return c.json({
    ok: true,
    service: "smara-api",
    llmProvider: defaultProvider,
    llmModel:
      defaultProvider === "sarvam"
        ? (c.env.SARVAM_MODEL ?? DEFAULT_SARVAM_MODEL)
        : (c.env.LLM_MODEL ?? DEFAULT_GEMINI_MODEL),
    sarvamModel: c.env.SARVAM_MODEL ?? DEFAULT_SARVAM_MODEL,
    sarvamConfigured: Boolean(c.env.SARVAM_API_KEY?.trim()),
  });
});

// Better Auth handler (Google OAuth + Expo deep-link redirects)
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const auth = createAuth(c.env, c.executionCtx);
  return auth.handler(c.req.raw);
});

// Authenticated middleware for all Smara API routes
app.use("/api/*", async (c, next) => {
  const auth = createAuth(c.env, c.executionCtx);
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("db", createDb(c.env.DB));
  c.set("user", {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    image: session.user.image,
  });

  await next();
});

app.get("/api/me", (c) => {
  return c.json({ user: c.get("user") });
});

app.route("/api/today", todayRoutes);
app.route("/api/words", wordsRoutes);
app.route("/api/exercises", exercisesRoutes);
app.route("/api/stats", statsRoutes);
app.route("/api/preferences", preferencesRoutes);

app.onError((err, c) => {
  console.error("Unhandled API error:", err);
  return c.json(
    {
      error: "Internal server error",
    },
    500,
  );
});

export default {
  fetch: app.fetch,

  // Hourly Cron Trigger: pre-generate daily paragraphs ~2 hours before each user's delivery hour
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    const db = createDb(env.DB);
    const nowMs = Date.now();
    const allPrefs = await db.select().from(userPreferences);

    const eligible = allPrefs.filter((pref) => {
      const localHour = getLocalHour(pref.timezone, nowMs);
      const pregenHour = (pref.deliveryHour + 22) % 24;
      return localHour === pregenHour;
    });

    ctx.waitUntil(
      Promise.allSettled(
        eligible.map((pref) => getOrCreateDailyParagraph(db, env, pref.userId, { nowMs })),
      ),
    );
  },
};
