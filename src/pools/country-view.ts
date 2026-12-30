import { eq } from "drizzle-orm";
import { byName } from "../by-name.ts";
import { iihfPlayers } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { COUNTRIES, type CountryCode } from "../games/country.ts";
import type { GroupTableRow } from "../games/group-table.ts";
import { getGroupTables } from "../games/stored-group-tables.ts";
import { matchKey } from "../matching/player-matcher.ts";
import { inOrdinaryCase } from "../matching/player-name.ts";
import { eliminatedCountries } from "../scoring/elimination.ts";
import { createScorer, type PickMatch } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import type { PlayerWithPicks } from "./drafted-player.ts";
import { listedName, matchedTo, scoredFrom } from "./listed-pick.ts";
import { getLiveData, type LiveData } from "./live-data.ts";
import { playersWithPicks } from "./players-with-picks.ts";
import { POOLS, POSITIONS } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** A row of a Country's page: one Player or its Goaltending, with nobody in `picks` if they weren't drafted. */
export interface CountryRow extends PlayerWithPicks {
  /** Null for a goalie, as IIHF counts a backup as having played. */
  gamesPlayed: number | null;
}

/** One Country's squad and Goaltending, with what each has done in the tournament and who drafted them. */
export interface CountryView extends LiveData {
  code: CountryCode;
  country: string;
  /** Null while no Group table is stored. */
  place: Pick<GroupTableRow, "group" | "rank"> | null;
  eliminated: boolean;
  isSquadPublished: boolean;
  /** The squad's skaters, then drafted skaters who aren't in it, then the Goaltending, then the squad's goalies. */
  players: CountryRow[];
}

export function getCountryView(
  { db, now, playerOverrides }: Pick<Edge, "db" | "now" | "playerOverrides">,
  code: CountryCode,
): CountryView {
  const country = COUNTRIES[code];
  const facts = getScoringFacts({ db, now });
  const scoreOf = createScorer(facts);

  const picks = POOLS.flatMap(rosterReader({ db, playerOverrides })).flatMap((roster) => roster.picks);
  const drafted = playersWithPicks(picks.map((pick) => ({ ...pick, ...scoreOf(pick.match) }))).map(
    ({ player, firstPick }): CountryRow => ({ ...player, gamesPlayed: firstPick.gamesPlayed }),
  );
  const draftedByMatch = new Map(drafted.map((row) => [row.matchedTo, row]));
  const rowOf = (match: PickMatch, undrafted: Pick<CountryRow, "id" | "name" | "pos">): CountryRow => {
    const row = draftedByMatch.get(matchedTo(match));
    if (row) return row;
    const tally = scoreOf(match);
    // A lineup includes the backup goalie, so it can't say which of them played.
    const gamesPlayed = match.kind === "player" && undrafted.pos === "G" ? null : tally.gamesPlayed;
    return { ...undrafted, country, ...scoredFrom(match, tally), gamesPlayed, picks: [] };
  };

  const squad = db
    .select()
    .from(iihfPlayers)
    .where(eq(iihfPlayers.country, country))
    .all()
    .map(({ id, givenName, familyName, pos }) =>
      // By IIHF's id, as a squad can have two Players of one name.
      rowOf({ kind: "player", playerId: id }, { id: `player ${id}`, name: inOrdinaryCase(`${givenName} ${familyName}`), pos }),
    );
  const inSquad = new Set(squad.map(({ matchedTo }) => matchedTo));
  const teamName = listedName({ player: "", pos: "G", country });
  const goaltending = rowOf({ kind: "goaltending", country }, { id: matchKey(teamName, country), name: teamName, pos: "G" });

  return {
    code,
    country,
    place: placeOf(country, { db }),
    eliminated: eliminatedCountries(facts.games).has(country),
    isSquadPublished: squad.length > 0,
    players: [
      ...squad.filter(({ pos }) => pos !== "G").sort(byPoints),
      ...drafted
        .filter((row) => row.country === country && row.pos !== "G" && !inSquad.has(row.matchedTo))
        .sort(byPoints),
      goaltending,
      ...squad.filter(({ pos }) => pos === "G").sort(byPoints),
    ],
    ...getLiveData({ db, now }),
  };
}

function placeOf(country: string, edge: Pick<Edge, "db">): CountryView["place"] {
  const row = getGroupTables(edge)
    .flatMap(({ rows }) => rows)
    .find((one) => one.country === country);
  return row ? { group: row.group, rank: row.rank } : null;
}

/** The most points first, then F, D, G, then by name. */
function byPoints(a: CountryRow, b: CountryRow): number {
  return b.total - a.total || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || byName(a.name, b.name);
}
