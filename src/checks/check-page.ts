import { iihfPlayers, picks, pickConflicts } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { createPickMatcher } from "../matching/player-matcher.ts";
import { type PlayerSuggestion, suggestPlayers } from "../matching/player-suggestions.ts";
import type { Pool } from "../pools/pool.ts";
import { details, type PickDetails } from "../sheets/pick-changes.ts";
import type { PickConflict } from "../sheets/sync-sheets.ts";

/**
 * A drafted Pick with no IIHF Player found for it, or whose override names a Player who isn't on the
 * Country's IIHF roster.
 */
export interface UnmatchedView extends PickDetails {
  pool: Pool;
  draftPick: number;
  /** The id the override file gives the Pick, when it isn't on the roster. Null for an unmatched Pick. */
  offRosterPlayerId: string | null;
  /** Close, same-Country Players. The maintainer confirms one into the override file; none is applied. */
  suggestions: PlayerSuggestion[];
}

/** What the maintainer's unlisted check page shows. */
export interface CheckPage {
  unmatched: UnmatchedView[];
  conflicts: PickConflict[];
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
}

/** Everything the check page lists, read from what the last syncs stored. */
export function getCheckPage({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">): CheckPage {
  const candidates = db.select().from(iihfPlayers).all();
  const matchPick = createPickMatcher(candidates, playerOverrides);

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
    claims: claims.map(details),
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
