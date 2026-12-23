export const POOLS = ["a", "b", "c", "d", "e"] as const;
export type Pool = (typeof POOLS)[number];

export function isPool(value: string): value is Pool {
  return (POOLS as readonly string[]).includes(value);
}

/** The pages each Pool has a tab for. */
export type PoolView = "standings" | "schedule";

export function poolPath(pool: Pool, view: PoolView): string {
  return view === "standings" ? `/pool/${pool}` : `/pool/${pool}/${view}`;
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
