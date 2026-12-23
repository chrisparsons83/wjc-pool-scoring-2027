ALTER TABLE `iihf_players` ADD `birth_date` text;--> statement-breakpoint
ALTER TABLE `iihf_players` ADD `club` text;--> statement-breakpoint
-- A squad already stored is asked for again with its ETag, and a 304 would leave the new columns empty.
UPDATE `iihf_fetches` SET `etag` = NULL WHERE `url` LIKE '%/teams/%/roster';
