import type { ReactNode } from "react";
import { PageHeader } from "../ui/page-header.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { type AllPage, allPath, formatName, POOL_FORMATS, standingsPath } from "./pool.ts";

const TABS: { page: AllPage; name: string }[] = [
  { page: "all", name: "Pools" },
  ...POOL_FORMATS.map((format) => ({ page: format, name: formatName(format) })),
  { page: "schedule", name: "Schedule" },
  { page: "countries", name: "Countries" },
];

interface Props {
  /** The tab the page belongs under. */
  page: AllPage;
  /** For a page under the tab, like a Game's or a Country's. It marks the tab without claiming to be it. */
  isSubpage?: boolean;
  title: ReactNode;
  updatedAt: Date | null;
  /** What's happening now, for beside the tabs. */
  children?: ReactNode;
}

/** The top of every page across Pools, with the All pages' own tabs. */
export function AllHeader({ page, isSubpage = false, title, updatedAt, children }: Props) {
  return (
    <PageHeader
      size={page === "all" ? "full" : "strip"}
      title={title}
      switcher={<PoolSwitcher current="all" pathIn={standingsPath} />}
      updatedAt={updatedAt}
    >
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a
            key={tab.page}
            href={allPath(tab.page)}
            aria-current={tab.page === page ? (isSubpage ? "true" : "page") : undefined}
          >
            {tab.name}
          </a>
        ))}
      </nav>
      {children}
    </PageHeader>
  );
}
