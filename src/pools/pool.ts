export const POOLS = ["a", "b", "c", "d", "e"] as const;
export type Pool = (typeof POOLS)[number];

export function isPool(value: string): value is Pool {
  return (POOLS as readonly string[]).includes(value);
}

/** The two Pool formats, each with the Pools drafted that way. */
export const POOL_FORMATS = ["8x8", "10x10"] as const;
export type PoolFormat = (typeof POOL_FORMATS)[number];

export const FORMAT_POOLS: Record<PoolFormat, readonly Pool[]> = { "8x8": ["a", "b", "c"], "10x10": ["d", "e"] };

export function isPoolFormat(value: string): value is PoolFormat {
  return (POOL_FORMATS as readonly string[]).includes(value);
}

/** "8×8", as a viewer reads it. */
export function formatName(format: string): string {
  return format.replace("x", "×");
}

/** The pages each Pool has a tab for. */
export type PoolView = "standings" | "schedule";

export function poolPath(pool: Pool, view: PoolView): string {
  return view === "standings" ? `/pool/${pool}` : `/pool/${pool}/${view}`;
}

/** A page of standings: one Pool's, the overview of them all, or one Pool format's combined ranking. */
export type StandingsPage = Pool | "all" | PoolFormat;

export function standingsPath(page: StandingsPage): string {
  if (isPool(page)) return poolPath(page, "standings");
  return page === "all" ? "/all" : `/all/${page}`;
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
