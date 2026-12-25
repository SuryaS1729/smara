CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `daily_paragraphs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`local_date` text NOT NULL,
	`genre` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`word_mappings` text NOT NULL,
	`model_used` text NOT NULL,
	`read_completed_at` integer,
	`user_liked` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_paragraphs_user_date_uniq` ON `daily_paragraphs` (`user_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `daily_paragraphs_user_created_idx` ON `daily_paragraphs` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`word_id` text NOT NULL,
	`paragraph_id` text,
	`exercise_type` text NOT NULL,
	`prompt` text NOT NULL,
	`user_response` text NOT NULL,
	`score` integer NOT NULL,
	`error_type` text DEFAULT 'none' NOT NULL,
	`ai_feedback` text NOT NULL,
	`natural_rewrite` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`word_id`) REFERENCES `words`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`paragraph_id`) REFERENCES `daily_paragraphs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `exercises_user_created_idx` ON `exercises` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `paragraph_word_events` (
	`id` text PRIMARY KEY NOT NULL,
	`paragraph_id` text NOT NULL,
	`word_id` text NOT NULL,
	`user_id` text NOT NULL,
	`peek_count` integer DEFAULT 0 NOT NULL,
	`marked_fuzzy` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`paragraph_id`) REFERENCES `daily_paragraphs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`word_id`) REFERENCES `words`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paragraph_word_events_para_word_uniq` ON `paragraph_word_events` (`paragraph_id`,`word_id`);--> statement-breakpoint
CREATE TABLE `review_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`word_id` text NOT NULL,
	`signal_source` text NOT NULL,
	`rating` integer NOT NULL,
	`state_before` integer NOT NULL,
	`stability_before` real NOT NULL,
	`difficulty_before` real NOT NULL,
	`elapsed_days` real NOT NULL,
	`scheduled_days` real NOT NULL,
	`reviewed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`word_id`) REFERENCES `words`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_logs_user_reviewed_idx` ON `review_logs` (`user_id`,`reviewed_at`);--> statement-breakpoint
CREATE INDEX `review_logs_word_idx` ON `review_logs` (`word_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `user_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`delivery_hour` integer DEFAULT 8 NOT NULL,
	`words_per_paragraph` integer DEFAULT 5 NOT NULL,
	`daily_new_word_cap` integer DEFAULT 2 NOT NULL,
	`preferred_genres` text DEFAULT '[]' NOT NULL,
	`expo_push_token` text,
	`streak_count` integer DEFAULT 0 NOT NULL,
	`last_active_date` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `word_memory` (
	`word_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`fsrs_state` integer DEFAULT 0 NOT NULL,
	`stability` real DEFAULT 0 NOT NULL,
	`stability_fast` real DEFAULT 0 NOT NULL,
	`difficulty` real DEFAULT 5 NOT NULL,
	`elapsed_days` real DEFAULT 0 NOT NULL,
	`scheduled_days` real DEFAULT 0 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`due_at` integer NOT NULL,
	`last_review_at` integer,
	`last_exposed_at` integer,
	`last_active_at` integer,
	`passive_streak` integer DEFAULT 0 NOT NULL,
	`production_verified` integer DEFAULT 0 NOT NULL,
	`error_debt` real DEFAULT 0 NOT NULL,
	`last_error_type` text,
	`last_error_note` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`word_id`) REFERENCES `words`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `word_memory_user_due_idx` ON `word_memory` (`user_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `word_memory_user_debt_idx` ON `word_memory` (`user_id`,`error_debt`);--> statement-breakpoint
CREATE TABLE `words` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`lemma` text NOT NULL,
	`normalized_lemma` text NOT NULL,
	`part_of_speech` text NOT NULL,
	`phonetic` text,
	`definition` text NOT NULL,
	`nuance_note` text,
	`example_sentence` text,
	`register` text DEFAULT 'neutral' NOT NULL,
	`domain_tags` text DEFAULT '[]' NOT NULL,
	`source_context` text,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `words_user_lemma_uniq` ON `words` (`user_id`,`normalized_lemma`);--> statement-breakpoint
CREATE INDEX `words_user_status_idx` ON `words` (`user_id`,`status`);