import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// ============================================================================
// Better Auth Core Tables (SQLite / Cloudflare D1)
// ============================================================================

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ============================================================================
// Smara Domain Tables
// ============================================================================

export const userPreferences = sqliteTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull().default("UTC"),
  deliveryHour: integer("delivery_hour").notNull().default(8),
  wordsPerParagraph: integer("words_per_paragraph").notNull().default(5),
  dailyNewWordCap: integer("daily_new_word_cap").notNull().default(2),
  preferredGenres: text("preferred_genres").notNull().default("[]"),
  aiProvider: text("ai_provider").notNull().default("sarvam"),
  expoPushToken: text("expo_push_token"),
  streakCount: integer("streak_count").notNull().default(0),
  lastActiveDate: text("last_active_date"),
  updatedAt: integer("updated_at").notNull(),
});

export const words = sqliteTable(
  "words",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lemma: text("lemma").notNull(),
    normalizedLemma: text("normalized_lemma").notNull(),
    partOfSpeech: text("part_of_speech").notNull(),
    phonetic: text("phonetic"),
    definition: text("definition").notNull(),
    nuanceNote: text("nuance_note"),
    exampleSentence: text("example_sentence"),
    register: text("register").notNull().default("neutral"),
    domainTags: text("domain_tags").notNull().default("[]"),
    sourceContext: text("source_context"),
    status: text("status").notNull().default("new"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("words_user_lemma_uniq").on(table.userId, table.normalizedLemma),
    index("words_user_status_idx").on(table.userId, table.status),
  ],
);

export const wordMemory = sqliteTable(
  "word_memory",
  {
    wordId: text("word_id")
      .primaryKey()
      .references(() => words.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fsrsState: integer("fsrs_state").notNull().default(0),
    stability: real("stability").notNull().default(0),
    stabilityFast: real("stability_fast").notNull().default(0),
    difficulty: real("difficulty").notNull().default(5.0),
    elapsedDays: real("elapsed_days").notNull().default(0),
    scheduledDays: real("scheduled_days").notNull().default(0),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    dueAt: integer("due_at").notNull(),
    lastReviewAt: integer("last_review_at"),
    lastExposedAt: integer("last_exposed_at"),
    lastActiveAt: integer("last_active_at"),
    passiveStreak: integer("passive_streak").notNull().default(0),
    productionVerified: integer("production_verified").notNull().default(0),
    errorDebt: real("error_debt").notNull().default(0),
    lastErrorType: text("last_error_type"),
    lastErrorNote: text("last_error_note"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("word_memory_user_due_idx").on(table.userId, table.dueAt),
    index("word_memory_user_debt_idx").on(table.userId, table.errorDebt),
  ],
);

export const dailyParagraphs = sqliteTable(
  "daily_paragraphs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    genre: text("genre").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    wordMappings: text("word_mappings").notNull(),
    modelUsed: text("model_used").notNull(),
    imageKey: text("image_key"),
    readCompletedAt: integer("read_completed_at"),
    userLiked: integer("user_liked"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("daily_paragraphs_user_date_uniq").on(table.userId, table.localDate),
    index("daily_paragraphs_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const paragraphWordEvents = sqliteTable(
  "paragraph_word_events",
  {
    id: text("id").primaryKey(),
    paragraphId: text("paragraph_id")
      .notNull()
      .references(() => dailyParagraphs.id, { onDelete: "cascade" }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    peekCount: integer("peek_count").notNull().default(0),
    markedFuzzy: integer("marked_fuzzy").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("paragraph_word_events_para_word_uniq").on(table.paragraphId, table.wordId),
  ],
);

export const exercises = sqliteTable(
  "exercises",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    paragraphId: text("paragraph_id").references(() => dailyParagraphs.id, {
      onDelete: "set null",
    }),
    exerciseType: text("exercise_type").notNull(),
    prompt: text("prompt").notNull(),
    userResponse: text("user_response").notNull(),
    score: integer("score").notNull(),
    errorType: text("error_type").notNull().default("none"),
    aiFeedback: text("ai_feedback").notNull(),
    naturalRewrite: text("natural_rewrite"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("exercises_user_created_idx").on(table.userId, table.createdAt)],
);

export const reviewLogs = sqliteTable(
  "review_logs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    signalSource: text("signal_source").notNull(),
    rating: integer("rating").notNull(),
    stateBefore: integer("state_before").notNull(),
    stabilityBefore: real("stability_before").notNull(),
    difficultyBefore: real("difficulty_before").notNull(),
    elapsedDays: real("elapsed_days").notNull(),
    scheduledDays: real("scheduled_days").notNull(),
    reviewedAt: integer("reviewed_at").notNull(),
  },
  (table) => [
    index("review_logs_user_reviewed_idx").on(table.userId, table.reviewedAt),
    index("review_logs_word_idx").on(table.wordId),
  ],
);
