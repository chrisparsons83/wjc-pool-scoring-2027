CREATE TABLE `group_table_rows` (
	`id` integer PRIMARY KEY NOT NULL,
	`group` text NOT NULL,
	`rank` integer NOT NULL,
	`country` text NOT NULL,
	`games_played` integer NOT NULL,
	`wins` integer NOT NULL,
	`overtime_wins` integer NOT NULL,
	`overtime_losses` integer NOT NULL,
	`losses` integer NOT NULL,
	`goals_for` integer NOT NULL,
	`goals_against` integer NOT NULL,
	`points` integer NOT NULL
);
