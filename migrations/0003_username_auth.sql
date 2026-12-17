-- Đổi đăng nhập Google sang tên đăng nhập + mật khẩu.
-- Tài khoản Google, phiên đăng nhập, danh sách email được mời và link lịch (gắn theo email)
-- không dùng được nữa nên xóa; admin tạo lại tài khoản cho từng người ở trang Người dùng.
DELETE FROM `calendar_tokens`;--> statement-breakpoint
DELETE FROM `auth_session`;--> statement-breakpoint
DELETE FROM `auth_account`;--> statement-breakpoint
DELETE FROM `auth_verification`;--> statement-breakpoint
DELETE FROM `auth_user`;--> statement-breakpoint
CREATE TABLE `auth_rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_rate_limit_key_unique` ON `auth_rate_limit` (`key`);--> statement-breakpoint
DROP TABLE `invites`;--> statement-breakpoint
DROP INDEX `calendar_tokens_email_unique`;--> statement-breakpoint
ALTER TABLE `calendar_tokens` ADD `username` text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_tokens_username_unique` ON `calendar_tokens` (`username`);--> statement-breakpoint
ALTER TABLE `calendar_tokens` DROP COLUMN `email`;--> statement-breakpoint
ALTER TABLE `auth_user` ADD `username` text;--> statement-breakpoint
ALTER TABLE `auth_user` ADD `role` text DEFAULT 'viewer' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `auth_user_username_unique` ON `auth_user` (`username`);
