import { UpdatedAgo } from "../ui/local-time.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { type Pool, poolPath, type PoolView } from "./pool.ts";

const TABS: { view: PoolView; name: string }[] = [
  { view: "standings", name: "Standings" },
  { view: "schedule", name: "Schedule" },
];

/**
 * The top of every Pool page: the switcher, the Pool's tabs under it, its name and how fresh the
 * page is.
 */
export function PoolHeader({ pool, view, updatedAt }: { pool: Pool; view: PoolView; updatedAt: Date | null }) {
  return (
    <>
      <PoolSwitcher current={pool} view={view} />
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.view} href={poolPath(pool, tab.view)} aria-current={tab.view === view ? "page" : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      <h1>Pool {pool.toUpperCase()}</h1>
      {updatedAt && (
        <p className="quiet">
          <UpdatedAgo at={updatedAt} />
        </p>
      )}
    </>
  );
}
