import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { scheduleChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { getSchedule } from "../pools/schedule.ts";
import { SchedulePage } from "../pools/schedule-page.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadSchedule = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .handler(() => getSchedule(siteEdge()));

const load = () => loadSchedule({ fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/schedule")({
  loader: () => load(),
  head: () => ({ meta: pageMeta("Schedule") }),
  component: ScheduleRoute,
});

function ScheduleRoute() {
  const live = useLiveRefresh(Route.useLoaderData(), load);
  return (
    <LiveChanges live={live} changesIn={scheduleChanges}>
      <SchedulePage schedule={live.data} />
    </LiveChanges>
  );
}
