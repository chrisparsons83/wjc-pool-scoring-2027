import { asc, eq } from "drizzle-orm";
import { gameCorrections, games, iihfPlayers } from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { COUNTRIES } from "../games/country.ts";
import { syncGame, syncPlayers, syncSchedule } from "../iihf/sync-iihf.ts";
import type { Log } from "../log.ts";
import { runSheetSync } from "../sheets/run-sheet-sync.ts";

export const TICK_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;
const SHEETS_EVERY_MS = 15 * 60_000;
/** How long after a Game completes to fetch it again. IIHF can correct stats after the final whistle. */
const CORRECTION_AFTER_MS = HOUR_MS;

export interface Poller {
  /** Does whatever is due now. Meant to be called every `TICK_MS`. */
  tick(): Promise<void>;
}

export function createPoller(edge: SyncEdge, log: Log = console): Poller {
  const scheduleDue = every(HOUR_MS);
  const playersDue = every(HOUR_MS);
  const sheetsDue = every(SHEETS_EVERY_MS);
  const refetchTries = new Map<number, (now: number) => boolean>();

  /**
   * Whether this Game's re-fetch hasn't been tried in the last hour. A failing one would otherwise be
   * asked for on every tick, along with every other that is failing.
   */
  function refetchTryDue(gameNumber: number, now: number): boolean {
    const due = refetchTries.get(gameNumber) ?? every(HOUR_MS);
    refetchTries.set(gameNumber, due);
    return due(now);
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
   * Notes when a Game was first seen completed, and fetches it once more when that is long enough
   * ago.
   */
  async function noteOrRefetch(gameNumber: number, now: number): Promise<void> {
    const ofThisGame = eq(gameCorrections.gameNumber, gameNumber);
    const correction = edge.db.select().from(gameCorrections).where(ofThisGame).get();
    if (!correction) {
      edge.db.insert(gameCorrections).values({ gameNumber, completedAt: new Date(now) }).run();
    } else if (
      !correction.correctedAt &&
      now - correction.completedAt.getTime() >= CORRECTION_AFTER_MS &&
      refetchTryDue(gameNumber, now)
    ) {
      await syncGame(edge, gameNumber);
      edge.db.update(gameCorrections).set({ correctedAt: edge.now() }).where(ofThisGame).run();
    }
  }

  return {
    async tick() {
      const now = edge.now().getTime();
      if (scheduleDue(now)) await attempt(() => syncSchedule(edge));
      // Read after the schedule, which is where the first Game's start comes from.
      const drafting = isBeforeFirstGame(edge, now);
      if ((drafting || isAnyCountryWithoutPlayers(edge)) && playersDue(now)) await attempt(() => syncPlayers(edge));
      if (drafting && sheetsDue(now)) await attempt(() => runSheetSync(edge, log));
      // One at a time: IIHF blocks bursts.
      for (const game of edge.db.select().from(games).all()) {
        if (isLive(game, now)) await attempt(() => syncGame(edge, game.number));
      }
      // Read again, to take in the Games that have just completed.
      for (const { number } of edge.db.select().from(games).all().filter(isCompleted)) {
        await attempt(() => noteOrRefetch(number, now));
      }
    },
  };
}

type GameRow = typeof games.$inferSelect;

/** Whether its own payload has it completed. The schedule saying so isn't enough, as it carries no stats. */
function isCompleted({ status, synced }: GameRow): boolean {
  return synced && status === "completed";
}

/** From its scheduled start until it's completed. */
function isLive(game: GameRow, now: number): boolean {
  return game.start.getTime() <= now && !isCompleted(game);
}

/** True too before the schedule has ever been read. */
function isBeforeFirstGame({ db }: SyncEdge, now: number): boolean {
  const first = db.select().from(games).orderBy(asc(games.start)).limit(1).get();
  return !first || now < first.start.getTime();
}

function isAnyCountryWithoutPlayers({ db }: SyncEdge): boolean {
  const listed = db.selectDistinct({ country: iihfPlayers.country }).from(iihfPlayers).all();
  return listed.length < Object.keys(COUNTRIES).length;
}

/** Answers whether an interval has passed since it last said so, allowing for a timer that runs a little early. */
function every(interval: number): (now: number) => boolean {
  let last = -Infinity;
  return (now) => {
    if (now - last < interval - TICK_MS / 2) return false;
    last = now;
    return true;
  };
}
