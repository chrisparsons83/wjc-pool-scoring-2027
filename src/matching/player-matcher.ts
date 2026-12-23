import { isCountryName } from "../games/country.ts";
import type { IihfPlayer } from "../iihf/score-source.ts";
import type { Position } from "../pools/pool.ts";
import type { PickMatch } from "../scoring/scoring.ts";
import { normaliseName } from "./player-name.ts";

/** An IIHF Player a sheet Player can be matched to. */
export interface MatchCandidate extends Pick<IihfPlayer, "id" | "givenName" | "familyName"> {
  /** Named as the sheets' Team column names it. */
  country: string;
}

/**
 * A match the maintainer has settled by hand, for a sheet name that the names alone can't match. It's
 * authoritative, so it holds even if IIHF doesn't list that Player for the Country.
 */
export interface PlayerOverride {
  /** Named as the sheets' Team column names it. */
  country: string;
  sheetName: string;
  iihfPlayerId: string;
}

/** What the matcher needs to know about a Pick. */
export interface MatchablePick {
  /** As the sheet spells it. */
  player: string;
  pos: Position;
  country: string;
}

/**
 * Works out who each Pick scores from. A skater is matched by name and Country alone, so the same
 * sheet Player gets the same match in every Pool.
 */
export function createPickMatcher(
  players: MatchCandidate[],
  overrides: PlayerOverride[],
): (pick: MatchablePick) => PickMatch {
  const byName = Map.groupBy(players, (player) => matchKey(`${player.givenName} ${player.familyName}`, player.country));
  const overridden = new Map(overrides.map((entry) => [matchKey(entry.sheetName, entry.country), entry.iihfPlayerId]));
  const published = publishedSquads(players);

  return ({ player, pos, country }) => {
    // Goaltending is the Country's, so its Pick's name ("Team G Switz") never matters.
    if (pos === "G") return { kind: "goaltending", country };
    const key = matchKey(player, country);
    const playerId = overridden.get(key);
    if (playerId) return { kind: "player", playerId };
    const fits = byName.get(key) ?? [];
    // Two who fit can't be told apart by name, so neither is guessed.
    if (fits.length === 1) return { kind: "player", playerId: fits[0]!.id };
    // A Team that isn't one of the tournament's Countries has no squad to wait for.
    const awaiting = isCountryName(country) && !published.has(country);
    return { kind: awaiting ? "awaiting" : "unmatched" };
  };
}

/** What the matcher reads of a name and Country. Picks with the same key get the same match. */
export function matchKey(name: string, country: string): string {
  return `${country}|${normaliseName(name)}`;
}

/** The Countries whose squads IIHF has published: those with any Players stored. */
export function publishedSquads(players: Pick<MatchCandidate, "country">[]): Set<string> {
  return new Set(players.map((player) => player.country));
}
