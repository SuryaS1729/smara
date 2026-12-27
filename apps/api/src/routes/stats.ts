import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { computeMasteryMetrics } from "@smara/core";
import { dailyParagraphs, exercises } from "../db/schema.js";
import type { AppContext } from "../env.js";
import { ensureUserPreferences, getLocalDateString, loadUserWordsWithMemory } from "../lib/helpers.js";

export const statsRoutes = new Hono<AppContext>();

statsRoutes.get("/", async (c) => {
  const db = c.get("db");
  const user = c.get("user");
  const nowMs = Date.now();

  const [prefs, allWords, recentParagraphs, recentExercises] = await Promise.all([
    ensureUserPreferences(db, user.id),
    loadUserWordsWithMemory(db, user.id, nowMs),
    db
      .select({
        id: dailyParagraphs.id,
        localDate: dailyParagraphs.localDate,
        title: dailyParagraphs.title,
        genre: dailyParagraphs.genre,
        imageKey: dailyParagraphs.imageKey,
        readCompletedAt: dailyParagraphs.readCompletedAt,
        createdAt: dailyParagraphs.createdAt,
      })
      .from(dailyParagraphs)
      .where(eq(dailyParagraphs.userId, user.id))
      .orderBy(desc(dailyParagraphs.createdAt))
      .limit(14),
    db
      .select({
        id: exercises.id,
        wordId: exercises.wordId,
        score: exercises.score,
        errorType: exercises.errorType,
        createdAt: exercises.createdAt,
      })
      .from(exercises)
      .where(eq(exercises.userId, user.id))
      .orderBy(desc(exercises.createdAt))
      .limit(20),
  ]);

  const mastery = computeMasteryMetrics(allWords, nowMs);
  const todayStr = getLocalDateString(prefs.timezone, nowMs);
  const yesterdayStr = getLocalDateString(prefs.timezone, nowMs - 86_400_000);
  const effectiveStreak =
    prefs.lastActiveDate === todayStr || prefs.lastActiveDate === yesterdayStr
      ? prefs.streakCount
      : 0;

  return c.json({
    streakCount: effectiveStreak,
    lastActiveDate: prefs.lastActiveDate,
    mastery,
    recentParagraphs: recentParagraphs.map((p) => ({
      id: p.id,
      localDate: p.localDate,
      title: p.title,
      genre: p.genre,
      imageUrl: p.imageKey ? `/api/today/${p.id}/image?v=${p.createdAt}` : null,
      readCompletedAt: p.readCompletedAt,
    })),
    recentExercises,
  });
});
