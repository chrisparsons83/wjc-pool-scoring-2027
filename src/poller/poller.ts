import { eq } from "drizzle-orm";
import { gameCorrections, games } from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { isGroupStage } from "../games/game.ts";
import { isBeforeFirstGame, isCompleted, isEveryGameCompleted, lineupsFrom } from "../games/stored-games.ts";
import {
  areGroupTablesReadSince,
  isMissingLineups,
  syncGame,
  syncGroupTables,
  syncLineups,
  syncPlayers,
  syncSchedule,
} from "../iihf/sync-iihf.ts";
import type { Log } from "../log.ts";
import { isDraftLive } from "../pools/live-draft.ts";
import { type Pool, POOLS } from "../pools/pool.ts";
import { logSheetSync } from "../sheets/run-sheet-sync.ts";
import { syncSheets, type SyncSheetsResult } from "../sheets/sync-sheets.ts";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const TICK_MS = MINUTE_MS;
const LIVE_DRAFT_EVERY_MS = MINUTE_MS;
/** A finished draft is still read, for Replacements. */
const FINISHED_DRAFT_EVERY_MS = 15 * MINUTE_MS;
/** How often a Game's lineups are looked for before it starts. */
const UPCOMING_LINEUPS_EVERY_MS = 5 * MINUTE_MS;
/** How often a completed Game's missing lineups are asked for again when the read fails. */
const MISSING_LINEUPS_EVERY_MS = HOUR_MS;
/** How often the Group tables are read while a result may be about to change them. */
const CHANGING_GROUP_TABLES_EVERY_MS = 5 * MINUTE_MS;
const SETTLED_GROUP_TABLES_EVERY_MS = HOUR_MS;
/** How long after a group Game is completed the Group tables may still be about to change. */
const GROUP_TABLES_CHANGE_FOR_MS = HOUR_MS;
/**
 * How long the Group tables aren't asked for after IIHF refuses them. Each refusal pauses every read, so asking again
 * as soon as the pause ends would hold live scores to one read a pause.
 */
const REFUSED_GROUP_TABLES_WAIT_MS = HOUR_MS;
/** How long the Group tables are read once the last group Game is completed. */
const FINAL_GROUP_TABLES_FOR_MS = 24 * HOUR_MS;
/** How early a timer may run and still count as on time. */
const EARLY_MS = 5_000;
/** How long a completed Game is re-read hourly. IIHF can correct stats after the final whistle. */
const CORRECTIONS_FOR_MS = 24 * HOUR_MS;
/** How long IIHF is asked for nothing after it refuses a request, as it does to a burst of them. */
const IIHF_PAUSE_MS = 5 * MINUTE_MS;
/** How late the last re-read can be made, when a pause or a slow tick holds it up. */
const CORRECTIONS_LATE_BY_MS = IIHF_PAUSE_MS + TICK_MS;
/** The statuses IIHF refuses with. */
const REFUSAL_STATUSES = [403, 429];

export interface Poller {
  /** Does whatever is due now. Meant to be called every `TICK_MS`. */
  tick(): Promise<void>;
}

export function createPoller(edge: SyncEdge, log: Log = console): Poller {
  const scheduleDue = every(HOUR_MS);
  const playersDue = every(HOUR_MS);
  const sheetReads = new Map<Pool, number>();
  /** Each Pool's conflicts as last logged. */
  const loggedConflicts = new Map<Pool, string>();
  /** The latest hour after each Game's completion in which its re-fetch was tried. */
  const refetchTries = new Map<number, number>();
  /** When each Game's lineups were last asked for. */
  const lineupTries = new Map<number, number>();
  /** When the Group tables were last asked for. */
  let groupTablesTriedAt: number | undefined;
  /** When IIHF last refused them. */
  let groupTablesRefusedAt: number | undefined;
  let refusedAt: number | undefined;

  /** The edge the IIHF reads go through, which notes a refusal from any of their requests. */
  const iihfEdge: SyncEdge = {
    ...edge,
    fetch: async (input, init) => {
      const response = await edge.fetch(input, init);
      if (REFUSAL_STATUSES.includes(response.status)) refusedAt = edge.now().getTime();
      return response;
    },
  };

  /**
   * Whether IIHF refused too recently to be asked for anything. Asked before whether a read is due, so
   * that one falling due meanwhile is made afterwards.
   */
  function isPaused(): boolean {
    return !hasPassed(IIHF_PAUSE_MS, refusedAt, edge.now().getTime());
  }

  function sheetDue(pool: Pool, now: number): boolean {
    const interval = isDraftLive(edge, pool) ? LIVE_DRAFT_EVERY_MS : FINISHED_DRAFT_EVERY_MS;
    if (!hasPassed(interval, sheetReads.get(pool), now)) return false;
    sheetReads.set(pool, now);
    return true;
  }

  /** A conflict keeps its draft live, so logging it on every read would repeat it every minute. */
  function logChanges(pool: Pool, { changes, conflicts }: SyncSheetsResult): void {
    const found = JSON.stringify(conflicts);
    const isLogged = found === loggedConflicts.get(pool);
    loggedConflicts.set(pool, found);
    logSheetSync({ changes, conflicts: isLogged ? [] : conflicts }, log);
  }

  /** A failed read changes nothing stored, so it's only logged, and tried again when next due. */
  async function attempt(sync: () => Promise<unknown>): Promise<void> {
    try {
      await sync();
    } catch (error) {
      log.error(error instanceof Error ? error.message : String(error));
    }
  }

  async function tryLineups(gameNumber: number, now: number): Promise<void> {
    if (isPaused()) return;
    lineupTries.set(gameNumber, now);
    await attempt(() => syncLineups(iihfEdge, gameNumber));
  }

  function lineupsDue(interval: number, gameNumber: number, now: number): boolean {
    return hasPassed(interval, lineupTries.get(gameNumber), now);
  }

  /** How often the Group tables are to be read now. Null once they're final. */
  function groupTablesInterval(now: number): number | null {
    const groupGames = edge.db
      .select({
        stage: games.stage,
        status: games.status,
        synced: games.synced,
        start: games.start,
        completedAt: gameCorrections.completedAt,
      })
      .from(games)
      .leftJoin(gameCorrections, eq(gameCorrections.gameNumber, games.number))
      .all()
      .filter(({ stage }) => isGroupStage(stage));
    const completions = groupGames.flatMap((game) =>
      isCompleted(game) && game.completedAt ? [game.completedAt.getTime()] : [],
    );
    const isChanging =
      groupGames.some((game) => isLive(game, now)) ||
      completions.some((completedAt) => !hasPassed(GROUP_TABLES_CHANGE_FOR_MS, completedAt, now));
    if (isChanging) return CHANGING_GROUP_TABLES_EVERY_MS;

    // None are stored before the schedule is known.
    const areAllCompleted = groupGames.length > 0 && completions.length === groupGames.length;
    if (areAllCompleted) {
      const last = Math.max(...completions);
      const isOver = hasPassed(FINAL_GROUP_TABLES_FOR_MS, last, now);
      if (isOver && areGroupTablesReadSince(edge, new Date(last))) return null;
    }
    return SETTLED_GROUP_TABLES_EVERY_MS;
  }

  async function tryGroupTables(now: number): Promise<void> {
    if (isPaused() || !hasPassed(REFUSED_GROUP_TABLES_WAIT_MS, groupTablesRefusedAt, now)) return;
    const interval = groupTablesInterval(now);
    if (interval === null || !hasPassed(interval, groupTablesTriedAt, now)) return;
    groupTablesTriedAt = now;
    await attempt(() => syncGroupTables(iihfEdge));
    // Nothing was paused before this read, so a pause now is from its own refusal.
    if (isPaused()) groupTablesRefusedAt = now;
  }

  /**
   * Notes when a Game was first seen completed, and from then on fetches it again every hour, until it
   * has been completed too long. A late fetch doesn't put off the ones after it. Answers whether its
   * lineups are due too: with each of those fetches, and afterwards only while it's missing any.
   */
  async function followUpCompleted(gameNumber: number, now: number): Promise<boolean> {
    const ofThisGame = eq(gameCorrections.gameNumber, gameNumber);
    const correction = edge.db.select().from(gameCorrections).where(ofThisGame).get();
    if (!correction) {
      edge.db.insert(gameCorrections).values({ gameNumber, completedAt: new Date(now) }).run();
      return false;
    }
    const completedAt = correction.completedAt.getTime();
    if (now - completedAt > CORRECTIONS_FOR_MS + CORRECTIONS_LATE_BY_MS) {
      return (
        lineupsDue(MISSING_LINEUPS_EVERY_MS, gameNumber, now) && isMissingLineups(edge, gameNumber, correction.completedAt)
      );
    }
    const hour = hoursBetween(completedAt, now);
    const readHour = hoursBetween(completedAt, correction.refetchedAt?.getTime() ?? completedAt);
    // Once an hour even when it fails, or every failing one would be asked for on every tick.
    if (hour <= readHour || isPaused() || refetchTries.get(gameNumber) === hour) return false;
    refetchTries.set(gameNumber, hour);
    await attempt(async () => {
      await syncGame(iihfEdge, gameNumber);
      // The tick's own time, so that a slow read isn't counted in the hour after its own.
      edge.db.update(gameCorrections).set({ refetchedAt: new Date(now) }).where(ofThisGame).run();
    });
    return true;
  }

  return {
    async tick() {
      const now = edge.now().getTime();
      if (!isPaused() && scheduleDue(now)) await attempt(() => syncSchedule(iihfEdge));
      // Read after the schedule, which is where the first Game's start comes from.
      const drafting = isBeforeFirstGame(edge);
      if (!isEveryGameCompleted(edge) && !isPaused() && playersDue(now)) {
        await attempt(() => syncPlayers(iihfEdge));
      }
      if (drafting) {
        // A Pool at a time, so one that can't be read doesn't hold back the others.
        const due = POOLS.filter((pool) => sheetDue(pool, now));
        await Promise.all(
          due.map((pool) => attempt(async () => logChanges(pool, await syncSheets(edge, [pool])))),
        );
      }
      /** The Games whose lineups are due, read after every score so that a refused one holds none back. */
      const lineupsToRead: number[] = [];
      // One at a time: IIHF blocks bursts.
      for (const game of edge.db.select().from(games).all()) {
        if (!isLive(game, now) || isPaused()) continue;
        await attempt(() => syncGame(iihfEdge, game.number));
        lineupsToRead.push(game.number);
      }
      // Read again, to take in the Games that have just completed.
      for (const { number } of edge.db.select().from(games).all().filter(isCompleted)) {
        await attempt(async () => {
          if (await followUpCompleted(number, now)) lineupsToRead.push(number);
        });
      }
      for (const game of edge.db.select().from(games).all()) {
        if (isUpcoming(game, now) && lineupsDue(UPCOMING_LINEUPS_EVERY_MS, game.number, now)) {
          lineupsToRead.push(game.number);
        }
      }
      for (const number of lineupsToRead) await tryLineups(number, now);
      // Last of all, so that a slow or refused read holds back nothing else.
      await tryGroupTables(now);
    },
  };
}

type GameRow = typeof games.$inferSelect;

/** From its scheduled start until it's completed. */
function isLive(game: Pick<GameRow, "start" | "status" | "synced">, now: number): boolean {
  return game.start.getTime() <= now && !isCompleted(game);
}

/** From when its lineups may be posted until its scheduled start. */
function isUpcoming(game: GameRow, now: number): boolean {
  return lineupsFrom(game).getTime() <= now && now < game.start.getTime() && !isCompleted(game);
}

/** Whether an interval has passed since `last`, allowing for a timer that runs a little early. */
function hasPassed(interval: number, last: number | undefined, now: number): boolean {
  return last === undefined || now - last >= interval - EARLY_MS;
}

/** The whole hours from one time to another, allowing for a timer that runs a little early. */
function hoursBetween(from: number, to: number): number {
  return Math.floor((to - from + EARLY_MS) / HOUR_MS);
}

/** Answers whether an interval has passed since it last said so. */
function every(interval: number): (now: number) => boolean {
  let last: number | undefined;
  return (now) => {
    if (!hasPassed(interval, last, now)) return false;
    last = now;
    return true;
  };
}
