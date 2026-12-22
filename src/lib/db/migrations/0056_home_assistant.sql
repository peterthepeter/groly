CREATE TABLE `ha_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`digest` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ha_connections_digest_unique` ON `ha_connections` (`digest`);--> statement-breakpoint
CREATE UNIQUE INDEX `ha_connections_owner_idx` ON `ha_connections` (`owner_id`);--> statement-breakpoint
CREATE TABLE `ha_deletions` (
	`list_id` text NOT NULL,
	`item_id` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`list_id`, `item_id`),
	FOREIGN KEY (`list_id`) REFERENCES `lists`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `ha_edits` (
	`item_id` text PRIMARY KEY NOT NULL,
	`base` integer NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `ha_grants` (
	`connection_id` text NOT NULL,
	`list_id` text NOT NULL,
	PRIMARY KEY(`connection_id`, `list_id`),
	FOREIGN KEY (`connection_id`) REFERENCES `ha_connections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`list_id`) REFERENCES `lists`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `ha_receipts` (
	`connection_id` text NOT NULL,
	`request_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	`result_id` text NOT NULL,
	PRIMARY KEY(`connection_id`, `request_id`),
	FOREIGN KEY (`connection_id`) REFERENCES `ha_connections`(`id`) ON UPDATE no action ON DELETE cascade
);
