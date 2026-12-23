import { iihfPlayers, picks, pickConflicts } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import { type PlayerSuggestion, suggestPlayers } from "../matching/player-suggestions.ts";
import type { Pool, Position } from "../pools/pool.ts";

/**
 * A drafted Pick with no IIHF Player found for it, or whose override names a Player who isn't on the
 * Country's IIHF roster.
 */
export interface UnmatchedView {
  pool: Pool;
  draftPick: number;
  handle: string;
  /** As the sheet spells it. */
  player: string;
  pos: Position;
  country: string;
  /** The id the override file gives the Pick, when it isn't on the roster. Null for an unmatched Pick. */
  offRosterPlayerId: string | null;
  /** Close, same-Country Players. The organiser confirms one into the override file; none is applied. */
  suggestions: PlayerSuggestion[];
}

/** One drafted row claiming a Draft Pick. */
export interface ConflictClaim {
  handle: string;
  player: string;
  pos: Position;
  country: string;
}

/** Several drafted rows claim one Draft Pick. None is scored: a person has to fix the sheet. */
export interface ConflictView {
  pool: Pool;
  draftPick: number;
  claims: ConflictClaim[];
}

/** What the organiser's unlisted check page shows. */
export interface CheckPage {
  unmatched: UnmatchedView[];
  conflicts: ConflictView[];
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
}

/** Everything the check page lists, read from what the last syncs stored. */
export function getCheckPage({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">): CheckPage {
  const matchPick = getPickMatcher({ db, playerOverrides });
  const candidates = db.select().from(iihfPlayers).all();

  const rostered = new Set(candidates.map(({ id, country }) => `${country}|${id}`));

  const unmatched = db
    .select()
    .from(picks)
    .all()
    .flatMap((pick): UnmatchedView[] => {
      const match = matchPick(pick);
      if (match.kind === "goaltending") return [];
      const { pool, draftPick, handle, player, pos, country } = pick;
      // Only an override can name a Player the roster doesn't list.
      const offRosterPlayerId =
        match.kind === "player" && !rostered.has(`${country}|${match.playerId}`) ? match.playerId : null;
      if (match.kind === "player" && offRosterPlayerId === null) return [];
      const suggestions = suggestPlayers(candidates, pick);
      return [{ pool, draftPick, handle, player, pos, country, offRosterPlayerId, suggestions }];
    });

  const rows = db.select().from(pickConflicts).all();
  const conflicts = [...Map.groupBy(rows, (row) => `${row.pool}:${row.draftPick}`).values()].map((claims) => ({
    pool: claims[0]!.pool,
    draftPick: claims[0]!.draftPick,
    claims: claims.map(({ handle, player, pos, country }) => ({ handle, player, pos, country })),
  }));

  return {
    unmatched: unmatched.sort(byPick),
    conflicts: conflicts.sort(byPick),
    updatedAt: getLastFetch({ db }),
  };
}

function byPick(a: { pool: Pool; draftPick: number }, b: { pool: Pool; draftPick: number }): number {
  return a.pool.localeCompare(b.pool) || a.draftPick - b.draftPick;
}
