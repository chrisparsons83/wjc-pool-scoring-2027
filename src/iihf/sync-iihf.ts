import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { games, goaltendingStatLines, iihfFetches, iihfPlayers, playerStatLines } from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { COUNTRIES, type CountryCode, isCountryName } from "../games/country.ts";
import type { GameDetails } from "../games/game.ts";
import { toGoaltendingLines } from "../scoring/scoring.ts";
import {
  type Answer,
  readCountryPlayers,
  readGame,
  readPlayerStatLines,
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

/** Stores one Game's status, score and stat lines, replacing what it had. */
export async function syncGame(edge: SyncEdge, number: number): Promise<void> {
  const source = scoreSource(edge);
  // Both are read before anything is written, so a failed read changes nothing stored.
  const [game, playerLines] = await Promise.all([readGame(source, number), readPlayerStatLines(source, number)]);

  edge.db.transaction((tx) => {
    if (game.changed) {
      const row = { ...game.changed, synced: true };
      tx.insert(games).values(row).onConflictDoUpdate({ target: games.number, set: row }).run();
      tx.delete(goaltendingStatLines).where(eq(goaltendingStatLines.gameNumber, number)).run();
      for (const line of goaltendingLines(game.changed)) tx.insert(goaltendingStatLines).values(line).run();
    }
    if (playerLines.changed) {
      tx.delete(playerStatLines).where(eq(playerStatLines.gameNumber, number)).run();
      for (const line of playerLines.changed) tx.insert(playerStatLines).values(line).run();
    }
    recordFetch(tx, game, edge.now());
    recordFetch(tx, playerLines, edge.now());
  });
}

/**
 * Stores every Country's IIHF Players, which sheet Players are matched against. A Country that
 * can't be read keeps what it had, without holding back the others; the failures are thrown once
 * those are stored.
 */
export async function syncPlayers(edge: SyncEdge): Promise<void> {
  const source = scoreSource(edge);
  const countries = Object.keys(COUNTRIES) as CountryCode[];
  const reads = await Promise.allSettled(
    countries.map(async (code) => ({ country: COUNTRIES[code], answer: await readCountryPlayers(source, code) })),
  );

  edge.db.transaction((tx) => {
    for (const read of reads) {
      if (read.status === "rejected") continue;
      const { country, answer } = read.value;
      if (answer.changed) {
        tx.delete(iihfPlayers).where(eq(iihfPlayers.country, country)).run();
        for (const player of answer.changed) tx.insert(iihfPlayers).values({ ...player, country }).run();
      }
      recordFetch(tx, answer, edge.now());
    }
  });

  const failures = reads.flatMap((read) => (read.status === "rejected" ? [read.reason as Error] : []));
  if (failures.length > 0) {
    throw new AggregateError(failures, failures.map((failure) => failure.message).join("\n"));
  }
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
