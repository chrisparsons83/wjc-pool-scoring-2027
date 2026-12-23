import { PageTitle } from "../ui/page-title.tsx";
import { PoolSwitcher } from "./pool-switcher.tsx";
import { formatName, POOL_FORMATS, type PoolFormat, standingsPath } from "./pool.ts";

const TABS: { page: "all" | PoolFormat; name: string }[] = [
  { page: "all", name: "Pools" },
  ...POOL_FORMATS.map((format) => ({ page: format, name: formatName(format) })),
];

/**
 * The top of every All page: the switcher, the All pages' own tabs under it, its name and how fresh
 * the page is.
 */
export function AllHeader({
  page,
  title,
  updatedAt,
}: {
  page: "all" | PoolFormat;
  title: string;
  updatedAt: Date | null;
}) {
  return (
    <>
      <PoolSwitcher current="all" view="standings" />
      <nav className="tabs" aria-label="View">
        {TABS.map((tab) => (
          <a key={tab.page} href={standingsPath(tab.page)} aria-current={tab.page === page ? "page" : undefined}>
            {tab.name}
          </a>
        ))}
      </nav>
      <PageTitle title={title} updatedAt={updatedAt} />
    </>
  );
}
