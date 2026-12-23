import { iihfPlayers, picks, pickConflicts } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import { type PlayerSuggestion, suggestPlayers } from "../matching/player-suggestions.ts";
import type { Pool, Position } from "../pools/pool.ts";

/** A drafted Pick with no IIHF Player found for it. It scores 0 until one is. */
export interface UnmatchedView {
  pool: Pool;
  draftPick: number;
  handle: string;
  /** As the sheet spells it. */
  player: string;
  pos: Position;
  country: string;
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
}

/** Everything the check page lists, read from what the last syncs stored. */
export function getCheckPage({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">): CheckPage {
  const matchPick = getPickMatcher({ db, playerOverrides });
  const candidates = db.select().from(iihfPlayers).all();

  const unmatched = db
    .select()
    .from(picks)
    .all()
    .flatMap((pick): UnmatchedView[] => {
      if (matchPick(pick).kind !== "unmatched") return [];
      const { pool, draftPick, handle, player, pos, country } = pick;
      return [{ pool, draftPick, handle, player, pos, country, suggestions: suggestPlayers(candidates, pick) }];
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
  };
}

function byPick(a: { pool: Pool; draftPick: number }, b: { pool: Pool; draftPick: number }): number {
  return a.pool.localeCompare(b.pool) || a.draftPick - b.draftPick;
}
