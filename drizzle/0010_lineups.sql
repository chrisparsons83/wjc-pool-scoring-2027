CREATE TABLE `lineup_players` (
	`game_number` integer NOT NULL,
	`country` text NOT NULL,
	`player_id` text NOT NULL,
	PRIMARY KEY(`game_number`, `country`, `player_id`)
);
