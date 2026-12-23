import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getOverview } from "../pools/all-pools.ts";
import { OverviewPage } from "../pools/overview-page.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadOverview = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .handler(() => getOverview(siteEdge()));

const load = () => loadOverview({ fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/all")({
  loader: () => load(),
  head: () => ({ meta: pageMeta("All Pools") }),
  component: OverviewRoute,
});

function OverviewRoute() {
  return <OverviewPage overview={useLiveRefresh(Route.useLoaderData(), load)} />;
}
