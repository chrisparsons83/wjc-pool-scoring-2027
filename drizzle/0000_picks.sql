CREATE TABLE `picks` (
	`pool` text NOT NULL,
	`draft_pick` integer NOT NULL,
	`handle` text NOT NULL,
	`player` text NOT NULL,
	`pos` text NOT NULL,
	`country` text NOT NULL,
	PRIMARY KEY(`pool`, `draft_pick`)
);
