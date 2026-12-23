import { type Pool, POOLS } from "./pool.ts";

/**
 * A B C D E, each to the same page of that Pool. Plain links, so each is loaded as the cached page it
 * is.
 */
export function PoolSwitcher({ current, pathIn }: { current: Pool; pathIn: (pool: Pool) => string }) {
  return (
    <nav className="switcher" aria-label="Pool">
      {POOLS.map((pool) => (
        <a key={pool} href={pathIn(pool)} aria-current={pool === current ? "page" : undefined}>
          {pool.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
