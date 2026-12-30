import { and, desc, notInArray, notLike } from "drizzle-orm";
import { iihfFetches } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { COUNTRIES, type CountryCode } from "../games/country.ts";
import { countryPlayersUrl, GROUP_TABLES_URL, LINEUPS_URL_PATTERN } from "./score-source.ts";

/** The URLs that make no score any fresher, besides every Game's lineups. */
const SCORELESS_URLS = [GROUP_TABLES_URL, ...(Object.keys(COUNTRIES) as CountryCode[]).map(countryPlayersUrl)];

/**
 * When IIHF last answered successfully about Games, whether or not anything had changed. Reading a
 * Country's Players, a Game's lineups or the Group tables doesn't count, as it makes no score any fresher.
 */
export function getLastFetch({ db }: Pick<Edge, "db">): Date | null {
  const latest = db
    .select()
    .from(iihfFetches)
    .where(and(notInArray(iihfFetches.url, SCORELESS_URLS), notLike(iihfFetches.url, LINEUPS_URL_PATTERN)))
    .orderBy(desc(iihfFetches.fetchedAt))
    .limit(1)
    .get();
  return latest?.fetchedAt ?? null;
}
