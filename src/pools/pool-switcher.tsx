import { type Pool, POOLS } from "./pool.ts";

/** A B C D E. Plain links, so each is loaded as the cached page it is. */
export function PoolSwitcher({ current }: { current: Pool }) {
  return (
    <nav className="switcher" aria-label="Pool">
      {POOLS.map((pool) => (
        <a key={pool} href={`/pool/${pool}`} aria-current={pool === current ? "page" : undefined}>
          {pool.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
