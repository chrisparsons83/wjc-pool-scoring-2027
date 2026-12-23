import type { ReactNode } from "react";
import { PageHeader } from "../ui/page-header.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import type { Freshness } from "./pool-leaderboard.ts";
import { type AllPage, formatName, POOL_FORMATS, standingsPath } from "./pool.ts";
import { StandingsStatus } from "./standings-status.tsx";

const TABS: { page: AllPage; name: string }[] = [
  { page: "all", name: "Pools" },
  ...POOL_FORMATS.map((format) => ({ page: format, name: formatName(format) })),
];

/** The top of every All page, with the All pages' own tabs and what's happening now. */
export function AllHeader({
  page,
  title,
  freshness,
}: {
  page: AllPage;
  title: ReactNode;
  freshness: Freshness;
}) {
  return (
    <PageHeader
      size={page === "all" ? "full" : "strip"}
      title={title}
      switcher={<PoolSwitcher current="all" pathIn={standingsPath} />}
      updatedAt={freshness.updatedAt}
    >
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.page} href={standingsPath(tab.page)} aria-current={tab.page === page ? "page" : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      <StandingsStatus {...freshness} />
    </PageHeader>
  );
}
