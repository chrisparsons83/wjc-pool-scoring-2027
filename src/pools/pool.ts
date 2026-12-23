export const POOLS = ["a", "b", "c", "d", "e"] as const;
export type Pool = (typeof POOLS)[number];

export function isPool(value: string): value is Pool {
  return (POOLS as readonly string[]).includes(value);
}

/** The two Pool formats, each with the Pools drafted that way. */
export const POOL_FORMATS = ["8x8", "10x10"] as const;
export type PoolFormat = (typeof POOL_FORMATS)[number];

export const FORMAT_POOLS: Record<PoolFormat, readonly Pool[]> = { "8x8": ["a", "b", "c"], "10x10": ["d", "e"] };

/** How many Managers each format has, which is also how many Draft rounds. */
export const FORMAT_SIZES: Record<PoolFormat, number> = { "8x8": 8, "10x10": 10 };

export function isPoolFormat(value: string): value is PoolFormat {
  return (POOL_FORMATS as readonly string[]).includes(value);
}

/** "Pool A", as a viewer reads it. */
export function poolName(pool: Pool): string {
  return `Pool ${pool.toUpperCase()}`;
}

/** "8×8", as a viewer reads it. */
export function formatName(format: PoolFormat): string {
  return format.replace("x", "×");
}

/** The pages each Pool has a tab for. */
export type PoolView = "standings" | "schedule" | "draft";

export function poolPath(pool: Pool, view: PoolView): string {
  return view === "standings" ? `/pool/${pool}` : `/pool/${pool}/${view}`;
}

/** A page across Pools: the overview of them all, or one Pool format's combined ranking. */
export type AllPage = "all" | PoolFormat;

/** A page of standings: one Pool's, or one across Pools. */
export type StandingsPage = Pool | AllPage;

export function isStandingsPage(value: string): value is StandingsPage {
  return value === "all" || isPool(value) || isPoolFormat(value);
}

export function standingsPath(page: StandingsPage): string {
  if (isPool(page)) return poolPath(page, "standings");
  return page === "all" ? "/all" : `/all/${page}`;
}

/** Tells one Roster from every other: a Handle is only unique within its Pool. */
export function rosterKey({ pool, handle }: { pool: Pool; handle: string }): string {
  return `${pool} ${handle}`;
}

/** Tells one Pick from every other: a Draft Pick's number is only unique within its Pool. */
export function pickKey({ pool, draftPick }: { pool: Pool; draftPick: number }): string {
  return `${pool} ${draftPick}`;
}

/** The page that brings one Manager's Rosters together. */
export function managerPath(slug: string): string {
  return `/manager/${encodeURIComponent(slug)}`;
}

/** The page one Pool has for one Game. */
export function gamePath(pool: Pool, gameNumber: number): string {
  return `/pool/${pool}/game/${gameNumber}`;
}

/** Listed in the order a Roster is shown. */
export const POSITIONS = ["F", "D", "G"] as const;
export type Position = (typeof POSITIONS)[number];

export function isPosition(value: string): value is Position {
  return (POSITIONS as readonly string[]).includes(value);
}
