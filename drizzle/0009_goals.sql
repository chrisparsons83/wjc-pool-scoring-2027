CREATE TABLE `goals` (
	`game_number` integer NOT NULL,
	`id` integer NOT NULL,
	`period` text NOT NULL,
	`game_seconds` integer NOT NULL,
	`country` text NOT NULL,
	`scorer_id` text,
	`assist_ids` text NOT NULL,
	`home_score` integer NOT NULL,
	`guest_score` integer NOT NULL,
	PRIMARY KEY(`game_number`, `id`)
);
--> statement-breakpoint
-- Games already read have no goals stored, so each is read once more: without its ETag, as a 304 has
-- no body, and as if a completed one hadn't had its re-fetch.
UPDATE `iihf_fetches` SET `etag` = NULL WHERE `url` LIKE '%/games/%/events';--> statement-breakpoint
UPDATE `game_corrections` SET `corrected_at` = NULL;
