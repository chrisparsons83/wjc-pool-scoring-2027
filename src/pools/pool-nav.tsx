import { PoolSwitcher } from "./pool-switcher.tsx";
import { type Pool, poolPath, type PoolView } from "./pool.ts";

const TABS: { view: PoolView; name: string }[] = [
  { view: "standings", name: "Standings" },
  { view: "schedule", name: "Schedule" },
];

/** The top of every Pool page: the switcher, with the Pool's tabs under it. */
export function PoolNav({ pool, view }: { pool: Pool; view: PoolView }) {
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
    </>
  );
}
