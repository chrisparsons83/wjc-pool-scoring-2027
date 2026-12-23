import { iihfPlayers, picks, pickConflicts } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { COUNTRIES } from "../games/country.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { createPickMatcher, publishedSquads } from "../matching/player-matcher.ts";
import { normaliseName, withoutNotes } from "../matching/player-name.ts";
import { type PlayerSuggestion, suggestPlayers } from "../matching/player-suggestions.ts";
import type { Pool, Position } from "../pools/pool.ts";
import { details } from "../sheets/pick-changes.ts";
import type { PickConflict } from "../sheets/sync-sheets.ts";

/** One drafted Pick of a listed Player. */
export interface CheckPick {
  pool: Pool;
  draftPick: number;
  /** As this Pool's sheet spells it. */
  handle: string;
}

/**
 * A drafted skater for whom something needs doing: no IIHF Player is found in their Country's published
 * squad, or their override names a Player outside it. One per Country and name, however many Pools
 * drafted them, as one override settles them all.
 */
export interface CheckPlayer {
  country: string;
  /** As a sheet spells it, without its notes. */
  name: string;
  /** Every position the sheets give them. */
  positions: Position[];
  picks: CheckPick[];
  /** The id the override file gives, when it isn't in the squad. Null for an unmatched Player. */
  offSquadPlayerId: string | null;
  /** Close, same-Country Players. The maintainer confirms one into the override file; none is applied. */
  suggestions: PlayerSuggestion[];
}

/** What the maintainer's unlisted check page shows. */
export interface CheckPage {
  /** The Countries whose squads IIHF hasn't published. */
  unpublished: string[];
  /** Whether any Pick is awaiting its squad, and so is neither matched nor listed. */
  anyAwaiting: boolean;
  /** Players with a suggestion, or whose override names a Player outside the squad. */
  checkName: CheckPlayer[];
  /** Players nobody in the squad has a name like. */
  probablyCut: CheckPlayer[];
  conflicts: PickConflict[];
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
}

/** Everything the check page lists, read from what the last syncs stored. */
export function getCheckPage({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">): CheckPage {
  const candidates = db.select().from(iihfPlayers).all();
  const matchPick = createPickMatcher(candidates, playerOverrides);
  const published = publishedSquads(candidates);
  const inSquad = new Set(candidates.map(({ id, country }) => `${country}|${id}`));

  const matched = db
    .select()
    .from(picks)
    .all()
    .sort(byPick)
    .map((pick) => ({ pick, match: matchPick(pick) }));

  const needingAttention = matched.flatMap(({ pick, match }): { pick: typeof pick; offSquadPlayerId: string | null }[] => {
    if (match.kind === "goaltending" || match.kind === "awaiting") return [];
    if (match.kind === "unmatched") return [{ pick, offSquadPlayerId: null }];
    // Only an override can name a Player the squad doesn't list, and until it's published that says nothing.
    const offSquad = published.has(pick.country) && !inSquad.has(`${pick.country}|${match.playerId}`);
    return offSquad ? [{ pick, offSquadPlayerId: match.playerId }] : [];
  });

  const players = [
    // Grouped as the matcher reads names, so every Pick in a group has the same match.
    ...Map.groupBy(needingAttention, ({ pick }) => `${pick.country}|${normaliseName(pick.player)}`).values(),
  ].map((group): CheckPlayer => {
    const { pick, offSquadPlayerId } = group[0]!;
    const name = withoutNotes(pick.player);
    return {
      country: pick.country,
      name,
      positions: [...new Set(group.map(({ pick }) => pick.pos))],
      picks: group.map(({ pick: { pool, draftPick, handle } }) => ({ pool, draftPick, handle })),
      offSquadPlayerId,
      suggestions: suggestPlayers(candidates, { player: name, pos: pick.pos, country: pick.country }),
    };
  });
  players.sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
  const nameToCheck = (player: CheckPlayer) => player.suggestions.length > 0 || player.offSquadPlayerId !== null;

  const rows = db.select().from(pickConflicts).all();
  const conflicts = [...Map.groupBy(rows, (row) => `${row.pool}:${row.draftPick}`).values()].map((claims) => ({
    pool: claims[0]!.pool,
    draftPick: claims[0]!.draftPick,
    claims: claims.map(details),
  }));

  return {
    unpublished: Object.values(COUNTRIES).filter((country) => !published.has(country)),
    anyAwaiting: matched.some(({ match }) => match.kind === "awaiting"),
    checkName: players.filter(nameToCheck),
    probablyCut: players.filter((player) => !nameToCheck(player)),
    conflicts: conflicts.sort(byPick),
    updatedAt: getLastFetch({ db }),
  };
}

function byPick(a: { pool: Pool; draftPick: number }, b: { pool: Pool; draftPick: number }): number {
  return a.pool.localeCompare(b.pool) || a.draftPick - b.draftPick;
}
