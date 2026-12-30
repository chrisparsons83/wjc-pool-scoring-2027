import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import {
  games,
  goals,
  goaltendingStatLines,
  groupTableRows,
  iihfFetches,
  iihfPlayers,
  lineupPlayers,
  playerStatLines,
} from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { COUNTRIES, type CountryCode, isCountryName } from "../games/country.ts";
import type { GameDetails } from "../games/game.ts";
import { isBeforeFirstGame } from "../games/stored-games.ts";
import { type PlayerStatLine, toGoaltendingLines } from "../scoring/scoring.ts";
import {
  type Answer,
  type Goal,
  GROUP_TABLES_URL,
  lineupsUrl,
  readCountryPlayers,
  readGame,
  readGoals,
  readGroupTables,
  readLineups,
  readSchedule,
  type ScoreSource,
} from "./score-source.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Stores every Game on the IIHF schedule. A Game that `syncGame` has stored is left alone: IIHF's
 * cache can serve a schedule hours old, which would undo what the Game's own payload said.
 */
export async function syncSchedule(edge: SyncEdge): Promise<void> {
  const answer = await readSchedule(scoreSource(edge));

  edge.db.transaction((tx) => {
    for (const game of answer.changed ?? []) {
      const row = { ...game, synced: false };
      tx.insert(games)
        .values(row)
        .onConflictDoUpdate({ target: games.number, set: row, setWhere: eq(games.synced, false) })
        .run();
    }
    recordFetch(tx, answer, edge.now());
  });
}

/** Stores one Game's status, score, goals and stat lines, replacing what it had. */
export async function syncGame(edge: SyncEdge, number: number): Promise<void> {
  const source = scoreSource(edge);
  // Both are read before anything is written, so a failed read changes nothing stored.
  const [game, scored] = await Promise.all([readGame(source, number), readGoals(source, number)]);

  edge.db.transaction((tx) => {
    if (game.changed) {
      const row = { ...game.changed, synced: true };
      tx.insert(games).values(row).onConflictDoUpdate({ target: games.number, set: row }).run();
      tx.delete(goaltendingStatLines).where(eq(goaltendingStatLines.gameNumber, number)).run();
      for (const line of goaltendingLines(game.changed)) tx.insert(goaltendingStatLines).values(line).run();
    }
    if (scored.changed) {
      tx.delete(goals).where(eq(goals.gameNumber, number)).run();
      for (const goal of scored.changed) tx.insert(goals).values(goal).run();
      tx.delete(playerStatLines).where(eq(playerStatLines.gameNumber, number)).run();
      for (const line of playerLines(number, scored.changed)) tx.insert(playerStatLines).values(line).run();
    }
    recordFetch(tx, game, edge.now());
    recordFetch(tx, scored, edge.now());
  });
}

/** Stores one Game's lineups. A Country whose lineup is posted has it replaced, and any other keeps what it had. */
export async function syncLineups(edge: SyncEdge, number: number): Promise<void> {
  const answer = await readLineups(scoreSource(edge), number);

  edge.db.transaction((tx) => {
    for (const { country, playerIds } of answer.changed ?? []) {
      tx.delete(lineupPlayers)
        .where(and(eq(lineupPlayers.gameNumber, number), eq(lineupPlayers.country, country)))
        .run();
      for (const playerId of new Set(playerIds)) {
        tx.insert(lineupPlayers).values({ gameNumber: number, country, playerId }).run();
      }
    }
    recordFetch(tx, answer, edge.now());
  });
}

/**
 * Whether a completed Game has a Country without a lineup, and IIHF hasn't answered about them since
 * it was completed. An answer with none in it still counts, as there'll be no more to come.
 */
export function isMissingLineups({ db }: Pick<SyncEdge, "db">, number: number, completedAt: Date): boolean {
  const posted = db
    .selectDistinct({ country: lineupPlayers.country })
    .from(lineupPlayers)
    .where(eq(lineupPlayers.gameNumber, number))
    .all();
  const areBothPosted = posted.length === 2;
  if (areBothPosted) return false;
  const answer = db.select().from(iihfFetches).where(eq(iihfFetches.url, lineupsUrl(number))).get();
  return !answer || answer.fetchedAt < completedAt;
}

/** Stores both Group tables, replacing what they had. */
export async function syncGroupTables(edge: SyncEdge): Promise<void> {
  const answer = await readGroupTables(scoreSource(edge));

  edge.db.transaction((tx) => {
    if (answer.changed) {
      tx.delete(groupTableRows).run();
      for (const row of answer.changed) tx.insert(groupTableRows).values(row).run();
    }
    recordFetch(tx, answer, edge.now());
  });
}

/** Whether IIHF has answered about the Group tables since then. */
export function areGroupTablesReadSince({ db }: Pick<SyncEdge, "db">, since: Date): boolean {
  const answer = db.select().from(iihfFetches).where(eq(iihfFetches.url, GROUP_TABLES_URL)).get();
  return answer !== undefined && answer.fetchedAt >= since;
}

/**
 * Stores every Country's IIHF Players, which sheet Players are matched against. A Country that
 * can't be read keeps what it had, without holding back the others; the failures are thrown once
 * those are stored. Before the first Game a read replaces the Country's squad; from then on it adds
 * new Players and updates stored ones, so one IIHF removes keeps the points they scored.
 */
export async function syncPlayers(edge: SyncEdge): Promise<void> {
  const source = scoreSource(edge);
  const countries = Object.keys(COUNTRIES) as CountryCode[];
  const replace = isBeforeFirstGame(edge);
  const reads = await Promise.allSettled(
    countries.map(async (code) => ({ country: COUNTRIES[code], answer: await readCountryPlayers(source, code) })),
  );

  edge.db.transaction((tx) => {
    for (const read of reads) {
      if (read.status === "rejected") continue;
      const { country, answer } = read.value;
      if (answer.changed) {
        if (replace) tx.delete(iihfPlayers).where(eq(iihfPlayers.country, country)).run();
        for (const player of answer.changed) {
          const row = { ...player, country };
          tx.insert(iihfPlayers)
            .values(row)
            .onConflictDoUpdate({ target: iihfPlayers.id, set: row })
            .run();
        }
      }
      recordFetch(tx, answer, edge.now());
    }
  });

  const failures = reads.flatMap((read) => (read.status === "rejected" ? [read.reason as Error] : []));
  if (failures.length > 0) {
    throw new AggregateError(failures, failures.map((failure) => failure.message).join("\n"));
  }
}

/** Everyone with a goal or an assist among one Game's goals. */
function playerLines(gameNumber: number, scored: Goal[]): PlayerStatLine[] {
  const lines = new Map<string, PlayerStatLine>();
  const add = (playerId: string, stat: "goals" | "assists") => {
    const line = lines.get(playerId) ?? { gameNumber, playerId, goals: 0, assists: 0 };
    line[stat] += 1;
    lines.set(playerId, line);
  };
  for (const { scorerId, assistIds } of scored) {
    if (scorerId) add(scorerId, "goals");
    for (const assistId of assistIds) add(assistId, "assists");
  }
  return [...lines.values()];
}

function goaltendingLines(game: GameDetails) {
  // A win or shutout is only known from the final result.
  if (game.status !== "completed") return [];
  const lines = toGoaltendingLines({
    gameNumber: game.number,
    home: { country: game.home, goals: game.homeScore },
    guest: { country: game.guest, goals: game.guestScore },
    shootout: game.extraTime === "SO",
  });
  // IIHF can leave placeholders up, and both sides' can be the same text (like "SF").
  return lines.filter((line) => isCountryName(line.country));
}

function scoreSource({ db, fetch }: SyncEdge): ScoreSource {
  return {
    fetch,
    etagOf: (url) => db.select().from(iihfFetches).where(eq(iihfFetches.url, url)).get()?.etag ?? null,
  };
}

/** Kept in step with the stored data, so an ETag never vouches for a payload that wasn't stored. */
function recordFetch(tx: Transaction, { url, etag }: Answer<unknown>, fetchedAt: Date): void {
  const row = { url, etag, fetchedAt };
  tx.insert(iihfFetches).values(row).onConflictDoUpdate({ target: iihfFetches.url, set: row }).run();
}
