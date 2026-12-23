import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { isPool } from "../pools/pool.ts";
import { getPoolSchedule } from "../pools/pool-schedule.ts";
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
    return getPoolSchedule(siteEdge(), pool);
  });

const load = (pool: string) => loadSchedule({ data: pool, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool_/schedule")({
  loader: ({ params }) => load(params.pool),
  head: ({ params }) => ({ meta: pageMeta(`Pool ${params.pool.toUpperCase()} schedule`) }),
  component: ScheduleRoute,
});

function ScheduleRoute() {
  const { pool } = Route.useParams();
  const schedule = useLiveRefresh(Route.useLoaderData(), () => load(pool));
  // Keyed, so another Pool's schedule opens at its day again.
  return <SchedulePage key={schedule.pool} schedule={schedule} />;
}
