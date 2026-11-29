CREATE TABLE `posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`details` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`start_time` text,
	`end_time` text,
	`venue` text,
	`address` text,
	`town_id` integer NOT NULL,
	`listing_id` integer,
	`link` text,
	`code` text,
	`image_r2_key` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`review_note` text,
	`owner_user_id` text,
	`home_pick` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`town_id`) REFERENCES `towns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `posts_live_idx` ON `posts` (`kind`,`status`,`end_date`);--> statement-breakpoint
CREATE INDEX `posts_listing_idx` ON `posts` (`listing_id`);--> statement-breakpoint
CREATE INDEX `posts_owner_idx` ON `posts` (`owner_user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `listings` ADD `comp_tier` text;--> statement-breakpoint
ALTER TABLE `listings` ADD `comp_requested_at` integer;--> statement-breakpoint
ALTER TABLE `listings` ADD `comp_request_note` text;