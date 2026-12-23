import { type Pool, poolPath, POOLS, type PoolView } from "./pool.ts";

/**
 * A B C D E, each to the same view of that Pool. Plain links, so each is loaded as the cached page it
 * is.
 */
export function PoolSwitcher({ current, view }: { current: Pool; view: PoolView }) {
  return (
    <nav className="switcher" aria-label="Pool">
      {POOLS.map((pool) => (
        <a key={pool} href={poolPath(pool, view)} aria-current={pool === current ? "page" : undefined}>
          {pool.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
