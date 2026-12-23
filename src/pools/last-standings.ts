import { isPool, isPoolFormat, type StandingsPage } from "./pool.ts";

/** Where the browser keeps the standings viewed last. Named from when only Pools had any. */
const KEY = "lastPool";

/** The standings for a visitor who hasn't viewed any. */
export const DEFAULT_STANDINGS: StandingsPage = "a";

/** Browsers that block storage throw on any use of it, and then nothing is remembered. */
export function rememberStandings(page: StandingsPage): void {
  try {
    localStorage.setItem(KEY, page);
  } catch {}
}

/** The standings to open for a visitor: those viewed last, or the default. */
export function lastStandings(): StandingsPage {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && (isPool(stored) || isPoolFormat(stored) || stored === "all")) return stored;
  } catch {}
  return DEFAULT_STANDINGS;
}
