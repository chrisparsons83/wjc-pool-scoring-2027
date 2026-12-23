import { UpdatedAgo } from "../ui/local-time.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { type Pool, poolPath, type PoolView } from "./pool.ts";

const TABS: { view: PoolView; name: string }[] = [
  { view: "standings", name: "Standings" },
  { view: "schedule", name: "Schedule" },
];

interface Props {
  pool: Pool;
  /** The tab the page belongs under. */
  view: PoolView;
  /**
   * For a page under the tab, like a Game's: where the switcher finds it in another Pool. Left out on
   * the tab's own page.
   */
  subpagePathIn?: (pool: Pool) => string;
  updatedAt: Date | null;
}

/**
 * The top of every Pool page: the switcher, the Pool's tabs under it, its name and how fresh the
 * page is.
 */
export function PoolHeader({ pool, view, subpagePathIn, updatedAt }: Props) {
  // A page under a tab marks the tab without claiming to be it.
  const current = subpagePathIn ? "true" : "page";
  return (
    <>
      <PoolSwitcher current={pool} pathIn={subpagePathIn ?? ((other) => poolPath(other, view))} />
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.view} href={poolPath(pool, tab.view)} aria-current={tab.view === view ? current : undefined}>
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
