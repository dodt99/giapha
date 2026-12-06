CREATE TABLE `calendar_tokens` (
	`token` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_tokens_email_unique` ON `calendar_tokens` (`email`);