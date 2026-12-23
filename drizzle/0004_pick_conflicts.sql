CREATE TABLE `pick_conflicts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pool` text NOT NULL,
	`draft_pick` integer NOT NULL,
	`handle` text NOT NULL,
	`player` text NOT NULL,
	`pos` text NOT NULL,
	`country` text NOT NULL
);
