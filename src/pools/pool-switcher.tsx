import { type Pool, poolPath, POOLS, type PoolView, standingsPath } from "./pool.ts";

/**
 * A B C D E | All. A Pool's link goes to the same view of that Pool. All goes to the overview, as
 * standings are the only view it has. Plain links, so each is loaded as the cached page it is.
 */
export function PoolSwitcher({ current, view }: { current: Pool | "all"; view: PoolView }) {
  return (
    <nav className="switcher" aria-label="Pool">
      {POOLS.map((pool) => (
        <a key={pool} href={poolPath(pool, view)} aria-current={pool === current ? "page" : undefined}>
          {pool.toUpperCase()}
        </a>
      ))}
      <span className="divider" aria-hidden="true" />
      <a href={standingsPath("all")} aria-current={current === "all" ? "page" : undefined}>
        All
      </a>
    </nav>
  );
}
