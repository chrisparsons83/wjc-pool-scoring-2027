import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { scheduleChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { isPool } from "../pools/pool.ts";
import { getSchedule } from "../pools/schedule.ts";
import { SchedulePage } from "../pools/schedule-page.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadSchedule = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
    return { pool, ...getSchedule(siteEdge()) };
  });

const load = (pool: string) => loadSchedule({ data: pool, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool_/schedule")({
  loader: ({ params }) => load(params.pool),
  head: ({ params }) => ({ meta: pageMeta(`Pool ${params.pool.toUpperCase()} schedule`) }),
  component: ScheduleRoute,
});

function ScheduleRoute() {
  const { pool } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(pool));
  // Keyed, so another Pool's schedule opens at its day again.
  return (
    <LiveChanges key={live.data.pool} live={live} changesIn={scheduleChanges}>
      <SchedulePage schedule={live.data} pool={live.data.pool} />
    </LiveChanges>
  );
}
