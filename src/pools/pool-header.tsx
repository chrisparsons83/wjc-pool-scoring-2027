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
  view: PoolView;
  updatedAt: Date | null;
  /** What's happening now, for beside the tabs. */
  children?: ReactNode;
}

/** The top of every Pool page, with the Pool's tabs. */
export function PoolHeader({ pool, view, updatedAt, children }: Props) {
  return (
    <PageHeader
      size={view === "standings" ? "full" : "strip"}
      title={
        <>
          <span>Pool</span> {pool.toUpperCase()}
        </>
      }
      switcher={<PoolSwitcher current={pool} pathIn={(other) => poolPath(other, view)} />}
      updatedAt={updatedAt}
    >
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.view} href={poolPath(pool, tab.view)} aria-current={tab.view === view ? "page" : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      {children}
    </PageHeader>
  );
}
