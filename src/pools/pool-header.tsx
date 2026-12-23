import type { ReactNode } from "react";
import { PageHeader } from "../ui/page-header.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { type Pool, poolPath, type PoolView } from "./pool.ts";

const TABS: { view: PoolView; name: string }[] = [
  { view: "standings", name: "Standings" },
  { view: "schedule", name: "Schedule" },
  { view: "draft", name: "Draft" },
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
  /** What's happening now, for beside the tabs. */
  children?: ReactNode;
}

/** The top of every Pool page, with the Pool's tabs. */
export function PoolHeader({ pool, view, subpagePathIn, updatedAt, children }: Props) {
  // A page under a tab marks the tab without claiming to be it.
  const current = subpagePathIn ? "true" : "page";
  return (
    <PageHeader
      size={view === "standings" ? "full" : "strip"}
      title={
        <>
          <span>Pool</span> {pool.toUpperCase()}
        </>
      }
      switcher={<PoolSwitcher current={pool} pathIn={subpagePathIn ?? ((other) => poolPath(other, view))} />}
      updatedAt={updatedAt}
    >
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.view} href={poolPath(pool, tab.view)} aria-current={tab.view === view ? current : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      {children}
    </PageHeader>
  );
}
