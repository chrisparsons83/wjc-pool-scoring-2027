import type { ReactNode } from "react";
import { PageHeader } from "../ui/page-header.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { allPath, type Pool, poolPath, type PoolView } from "./pool.ts";

/** The schedule is one page for every Pool, so its tab leaves the Pool. */
const TABS: { page: PoolView | "schedule"; name: string }[] = [
  { page: "standings", name: "Standings" },
  { page: "schedule", name: "Schedule" },
  { page: "draft", name: "Draft" },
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
          <a
            key={tab.page}
            href={tab.page === "schedule" ? allPath(tab.page) : poolPath(pool, tab.page)}
            aria-current={tab.page === view ? "page" : undefined}
          >
            {tab.name}
          </a>
        ))}
      </nav>
      {children}
    </PageHeader>
  );
}
