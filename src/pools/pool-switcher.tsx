import { type Pool, POOLS, standingsPath } from "./pool.ts";

/**
 * A B C D E | All. A Pool's link goes to the same page of that Pool, and All to the overview. Plain
 * links, so each is loaded as the cached page it is. `current` is left out on a page that belongs to
 * none of them.
 */
export function PoolSwitcher({ current, pathIn }: { current?: Pool | "all"; pathIn: (pool: Pool) => string }) {
  return (
    <nav className="switcher" aria-label="Pool">
      {POOLS.map((pool) => (
        <a key={pool} href={pathIn(pool)} aria-current={pool === current ? "page" : undefined}>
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
