import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { EXTRA_TIMES, GAME_STATUSES, STAGES } from "../games/game.ts";
import { GROUPS } from "../games/group-table.ts";
import { POOLS, POSITIONS } from "../pools/pool.ts";

/** Every Manager's Handle in each Pool, whether or not they have a Pick yet. A Pool's sync replaces its own. */
export const poolHandles = sqliteTable(
  "pool_handles",
  {
    pool: text({ enum: POOLS }).notNull(),
    handle: text().notNull(),
    /** The Manager's place in the draft order, from 1. Null if last synced before this was kept. */
    draftOrder: integer("draft_order"),
  },
  (table) => [primaryKey({ columns: [table.pool, table.handle] })],
);

/**
 * When each Pool's sheets were last read successfully, whether or not anything had changed. A table of
 * its own, as every sync rewrites a Pool's other rows.
 */
export const sheetReads = sqliteTable("sheet_reads", {
  pool: text({ enum: POOLS }).primaryKey(),
  readAt: integer("read_at", { mode: "timestamp" }).notNull(),
});

/** What a drafted sheet row says. A function, as each table needs column builders of its own. */
const pickColumns = () => ({
  pool: text({ enum: POOLS }).notNull(),
  draftPick: integer("draft_pick").notNull(),
  handle: text().notNull(),
  /** As the sheet spells it. A Goaltending Pick reads like "Team G Switz". */
  player: text().notNull(),
  pos: text({ enum: POSITIONS }).notNull(),
  country: text().notNull(),
});

/** The Picks as the sheets last had them. A Pool's sync replaces its own. */
export const picks = sqliteTable("picks", pickColumns(), (table) => [
  primaryKey({ columns: [table.pool, table.draftPick] }),
]);

/** Each drafted row that claims a Draft Pick another drafted row also claims. A Pool's sync replaces its own. */
export const pickConflicts = sqliteTable("pick_conflicts", {
  id: integer().primaryKey({ autoIncrement: true }),
  ...pickColumns(),
});

/** The tournament's Games, as IIHF last had them. */
export const games = sqliteTable("games", {
  number: integer().primaryKey(),
  stage: text({ enum: STAGES }).notNull(),
  status: text({ enum: GAME_STATUSES }).notNull(),
  start: integer({ mode: "timestamp" }).notNull(),
  /** A Country's name, or IIHF's placeholder text until it's decided. */
  home: text().notNull(),
  guest: text().notNull(),
  homeScore: integer("home_score").notNull(),
  guestScore: integer("guest_score").notNull(),
  extraTime: text("extra_time", { enum: EXTRA_TIMES }),
  /** As IIHF names it: "1", "2", "3", "OT" or "GWS" (the shootout). Only a Game's own payload says. */
  period: text(),
  /** Whether this came from the Game's own payload. The schedule no longer changes it once it has. */
  synced: integer({ mode: "boolean" }).notNull(),
});

/**
 * The poller's hourly re-fetches of each completed Game, to pick up stat corrections. A table of its
 * own, as every sync rewrites a Game's row.
 */
export const gameCorrections = sqliteTable("game_corrections", {
  gameNumber: integer("game_number").primaryKey(),
  /** When the poller first saw the Game completed. */
  completedAt: integer("completed_at", { mode: "timestamp" }).notNull(),
  /** When the latest re-fetch succeeded. Null until one has. */
  refetchedAt: integer("corrected_at", { mode: "timestamp" }),
});

/** Each Country's squad, as IIHF last listed it, plus any it has removed since the first Game started. */
export const iihfPlayers = sqliteTable("iihf_players", {
  /** IIHF's own id, as the stat lines use it. */
  id: text().primaryKey(),
  /** Named as the sheets' Team column names it. */
  country: text().notNull(),
  familyName: text("family_name").notNull(),
  givenName: text("given_name").notNull(),
  pos: text({ enum: POSITIONS }).notNull(),
  /** As "2006-09-02". Null when IIHF doesn't say, as is `club`. */
  birthDate: text("birth_date"),
  club: text(),
});

/** Goals and assists per IIHF Player per Game, for those with any. Shootout goals are left out. */
export const playerStatLines = sqliteTable(
  "player_stat_lines",
  {
    gameNumber: integer("game_number").notNull(),
    /** IIHF's own id. */
    playerId: text("player_id").notNull(),
    goals: integer().notNull(),
    assists: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameNumber, table.playerId] })],
);

/** Each Game's goals, as IIHF last had them. Shootout goals are left out. A Game's sync replaces its own. */
export const goals = sqliteTable(
  "goals",
  {
    gameNumber: integer("game_number").notNull(),
    /** IIHF's own id for the event. */
    id: integer().notNull(),
    /** As IIHF names it: "1", "2", "3" or "OT". */
    period: text().notNull(),
    /** How far into the Game it was scored. The clock runs on from one period to the next. */
    gameSeconds: integer("game_seconds").notNull(),
    /** The Country that scored it, or IIHF's placeholder text until that's decided. */
    country: text().notNull(),
    /** IIHF's own id. Null until IIHF says who scored it. */
    scorerId: text("scorer_id"),
    assistIds: text("assist_ids", { mode: "json" }).$type<string[]>().notNull(),
    /** The score once it was scored. */
    homeScore: integer("home_score").notNull(),
    guestScore: integer("guest_score").notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameNumber, table.id] })],
);

/** The IIHF Players in each Country's lineup for a Game, once posted. A read replaces a Country's own. */
export const lineupPlayers = sqliteTable(
  "lineup_players",
  {
    gameNumber: integer("game_number").notNull(),
    country: text().notNull(),
    /** IIHF's own id. */
    playerId: text("player_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameNumber, table.country, table.playerId] })],
);

/** Both Countries' Goaltending results from each completed Game. */
export const goaltendingStatLines = sqliteTable(
  "goaltending_stat_lines",
  {
    gameNumber: integer("game_number").notNull(),
    country: text().notNull(),
    win: integer({ mode: "boolean" }).notNull(),
    shutout: integer({ mode: "boolean" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameNumber, table.country] })],
);

/** Both Group tables, as IIHF last had them. A read replaces them all. */
export const groupTableRows = sqliteTable("group_table_rows", {
  /** In the order IIHF lists them. */
  id: integer().primaryKey(),
  group: text({ enum: GROUPS }).notNull(),
  rank: integer().notNull(),
  country: text().notNull(),
  gamesPlayed: integer("games_played").notNull(),
  wins: integer().notNull(),
  overtimeWins: integer("overtime_wins").notNull(),
  overtimeLosses: integer("overtime_losses").notNull(),
  losses: integer().notNull(),
  goalsFor: integer("goals_for").notNull(),
  goalsAgainst: integer("goals_against").notNull(),
  points: integer().notNull(),
});

/** The last successful fetch of each IIHF URL. */
export const iihfFetches = sqliteTable("iihf_fetches", {
  url: text().primaryKey(),
  etag: text(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" }).notNull(),
});
