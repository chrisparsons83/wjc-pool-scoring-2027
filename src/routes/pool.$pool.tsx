import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { standingsChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { isPool } from "../pools/pool.ts";
import { getPoolLeaderboard } from "../pools/pool-leaderboard.ts";
import { PoolPage } from "../pools/pool-page.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadLeaderboard = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
    return getPoolLeaderboard(siteEdge(), pool);
  });

const load = (pool: string) => loadLeaderboard({ data: pool, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool")({
  loader: ({ params }) => load(params.pool),
  head: ({ params }) => ({ meta: pageMeta(`Pool ${params.pool.toUpperCase()}`) }),
  component: PoolRoute,
});

function PoolRoute() {
  const { pool } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(pool));
  // Keyed, so one Pool's expanded Rosters don't carry over to another's.
  return (
    <LiveChanges key={live.data.pool} live={live} changesIn={standingsChanges}>
      <PoolPage leaderboard={live.data} />
    </LiveChanges>
  );
}
