import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { draftChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { isPool } from "../pools/pool.ts";
import { getDraftBoard } from "../pools/draft-board.ts";
import { DraftPage } from "../pools/draft-page.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadBoard = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
    return getDraftBoard(siteEdge(), pool);
  });

const load = (pool: string) => loadBoard({ data: pool, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool_/draft")({
  loader: ({ params }) => load(params.pool),
  head: ({ params }) => ({ meta: pageMeta(`Pool ${params.pool.toUpperCase()} draft board`) }),
  component: DraftRoute,
});

function DraftRoute() {
  const { pool } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(pool));
  // Keyed, so another Pool's board isn't left scrolled sideways.
  return (
    <LiveChanges key={live.data.pool} live={live} changesIn={draftChanges}>
      <DraftPage board={live.data} />
    </LiveChanges>
  );
}
