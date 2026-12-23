CREATE TABLE `games` (
	`number` integer PRIMARY KEY NOT NULL,
	`stage` text NOT NULL,
	`status` text NOT NULL,
	`start` integer NOT NULL,
	`home` text NOT NULL,
	`guest` text NOT NULL,
	`home_score` integer NOT NULL,
	`guest_score` integer NOT NULL,
	`extra_time` text,
	`period` text,
	`synced` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `goaltending_stat_lines` (
	`game_number` integer NOT NULL,
	`country` text NOT NULL,
	`win` integer NOT NULL,
	`shutout` integer NOT NULL,
	PRIMARY KEY(`game_number`, `country`)
);
--> statement-breakpoint
CREATE TABLE `iihf_fetches` (
	`url` text PRIMARY KEY NOT NULL,
	`etag` text,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `player_stat_lines` (
	`game_number` integer NOT NULL,
	`player_id` text NOT NULL,
	`goals` integer NOT NULL,
	`assists` integer NOT NULL,
	PRIMARY KEY(`game_number`, `player_id`)
);
