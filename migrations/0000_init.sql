CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`actor` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`before` text,
	`after` text
);
--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_at_idx` ON `audit_log` (`at`);--> statement-breakpoint
CREATE TABLE `meta` (
	`id` integer PRIMARY KEY NOT NULL,
	`data_version` integer NOT NULL,
	CONSTRAINT "meta_single_row" CHECK("meta"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `persons` (
	`id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`common_name` text,
	`other_names` text,
	`gender` text NOT NULL,
	`living` text NOT NULL,
	`birth` text,
	`death` text,
	`burial_place` text,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `union_children` (
	`union_id` text NOT NULL,
	`child_id` text NOT NULL,
	`kind` text NOT NULL,
	`birth_order` integer,
	PRIMARY KEY(`union_id`, `child_id`),
	FOREIGN KEY (`union_id`) REFERENCES `unions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`child_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `union_children_child_idx` ON `union_children` (`child_id`);--> statement-breakpoint
CREATE TABLE `unions` (
	`id` text PRIMARY KEY NOT NULL,
	`partner1_id` text NOT NULL,
	`partner2_id` text,
	`partner1_rank` integer,
	`partner2_rank` integer,
	`status` text NOT NULL,
	`start_date` text,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`partner1_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`partner2_id`) REFERENCES `persons`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "unions_distinct_partners" CHECK("unions"."partner1_id" <> "unions"."partner2_id")
);
--> statement-breakpoint
CREATE INDEX `unions_partner1_idx` ON `unions` (`partner1_id`);--> statement-breakpoint
CREATE INDEX `unions_partner2_idx` ON `unions` (`partner2_id`);--> statement-breakpoint
-- Dòng duy nhất của bảng meta (thêm tay, drizzle-kit không sinh dữ liệu)
INSERT INTO `meta` (`id`, `data_version`) VALUES (1, 0);
