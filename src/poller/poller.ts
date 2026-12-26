import { eq } from "drizzle-orm";
import { gameCorrections, games } from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { isBeforeFirstGame, isCompleted, isEveryGameCompleted } from "../games/stored-games.ts";
import { syncGame, syncPlayers, syncSchedule } from "../iihf/sync-iihf.ts";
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
/** How early a timer may run and still count as on time. */
const EARLY_MS = 5_000;
/** How long a completed Game is re-read hourly. IIHF can correct stats after the final whistle. */
const CORRECTIONS_FOR_MS = 24 * HOUR_MS;
/** How long IIHF is asked for nothing after it refuses a request, as it does to a burst of them. */
const IIHF_PAUSE_MS = 5 * MINUTE_MS;
/** How late the last re-read can be made, when a pause or a slow tick holds it up. */
const CORRECTIONS_LATE_BY_MS = IIHF_PAUSE_MS + TICK_MS;
/** The statuses IIHF refuses with. */
const REFUSALS = [403, 429];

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
  const refetchTries = new Map<number, (now: number) => boolean>();
  let refusedAt: number | undefined;

  /** The edge the IIHF reads go through, which notes a refusal from any of their requests. */
  const iihf: SyncEdge = {
    ...edge,
    fetch: async (input, init) => {
      const response = await edge.fetch(input, init);
      if (REFUSALS.includes(response.status)) refusedAt = edge.now().getTime();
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

  /**
   * Whether this Game's re-fetch hasn't been tried in the last hour. A failing one would otherwise be
   * asked for on every tick, along with every other that is failing.
   */
  function refetchTryDue(gameNumber: number, now: number): boolean {
    const due = refetchTries.get(gameNumber) ?? every(HOUR_MS);
    refetchTries.set(gameNumber, due);
    return due(now);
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

  /**
   * Notes when a Game was first seen completed, and from then on fetches it again an hour after it was
   * last read, until it has been completed too long.
   */
  async function noteOrRefetch(gameNumber: number, now: number): Promise<void> {
    const ofThisGame = eq(gameCorrections.gameNumber, gameNumber);
    const correction = edge.db.select().from(gameCorrections).where(ofThisGame).get();
    if (!correction) {
      edge.db.insert(gameCorrections).values({ gameNumber, completedAt: new Date(now) }).run();
      return;
    }
    const completedAt = correction.completedAt.getTime();
    const readAt = correction.correctedAt?.getTime() ?? completedAt;
    if (now - completedAt > CORRECTIONS_FOR_MS + CORRECTIONS_LATE_BY_MS) return;
    if (!hasPassed(HOUR_MS, readAt, now) || isPaused() || !refetchTryDue(gameNumber, now)) return;
    await syncGame(iihf, gameNumber);
    // The tick's own time, so that reads don't drift later by however long each one took.
    edge.db.update(gameCorrections).set({ correctedAt: new Date(now) }).where(ofThisGame).run();
  }

  return {
    async tick() {
      const now = edge.now().getTime();
      if (!isPaused() && scheduleDue(now)) await attempt(() => syncSchedule(iihf));
      // Read after the schedule, which is where the first Game's start comes from.
      const drafting = isBeforeFirstGame(edge);
      if (!isEveryGameCompleted(edge) && !isPaused() && playersDue(now)) {
        await attempt(() => syncPlayers(iihf));
      }
      if (drafting) {
        // A Pool at a time, so one that can't be read doesn't hold back the others.
        const due = POOLS.filter((pool) => sheetDue(pool, now));
        await Promise.all(
          due.map((pool) => attempt(async () => logChanges(pool, await syncSheets(edge, [pool])))),
        );
      }
      // One at a time: IIHF blocks bursts.
      for (const game of edge.db.select().from(games).all()) {
        if (isLive(game, now) && !isPaused()) await attempt(() => syncGame(iihf, game.number));
      }
      // Read again, to take in the Games that have just completed.
      for (const { number } of edge.db.select().from(games).all().filter(isCompleted)) {
        await attempt(() => noteOrRefetch(number, now));
      }
    },
  };
}

type GameRow = typeof games.$inferSelect;

/** From its scheduled start until it's completed. */
function isLive(game: GameRow, now: number): boolean {
  return game.start.getTime() <= now && !isCompleted(game);
}

/** Whether an interval has passed since `last`, allowing for a timer that runs a little early. */
function hasPassed(interval: number, last: number | undefined, now: number): boolean {
  return last === undefined || now - last >= interval - EARLY_MS;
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
