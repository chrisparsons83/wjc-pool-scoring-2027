import { FORMAT_POOLS, type Pool } from "./pool.ts";

/** How many Managers a Pool's format has, which is also how many Draft rounds. */
export function draftSize(pool: Pool): number {
  return FORMAT_POOLS["8x8"].includes(pool) ? 8 : 10;
}

/**
 * The Draft rounds, each as its Picks' overall numbers from the first Manager's to the last's. The
 * order Managers pick in turns around after every Draft round, so even ones count down.
 */
export function snakeRounds(pool: Pool): number[][] {
  const size = draftSize(pool);
  return Array.from({ length: size }, (_, round) => {
    const draftPicks = Array.from({ length: size }, (_, place) => round * size + place + 1);
    return round % 2 === 0 ? draftPicks : draftPicks.reverse();
  });
}

/** A Pick's number as a viewer reads it: "2.04" is the fourth made in the second Draft round. */
export function pickNumber(pool: Pool, draftPick: number): string {
  const size = draftSize(pool);
  const round = Math.ceil(draftPick / size);
  const place = ((draftPick - 1) % size) + 1;
  return `${round}.${String(place).padStart(2, "0")}`;
}
