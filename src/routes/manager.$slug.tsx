import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { managerChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { getManagerPage } from "../managers/manager-page.ts";
import { ManagerPageView } from "../managers/manager-page-view.tsx";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadManager = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((slug: string) => slug)
  .handler(({ data: slug }) => {
    const page = getManagerPage(siteEdge(), slug);
    if (!page) throw notFound();
    return page;
  });

const load = (slug: string) => loadManager({ data: slug, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/manager/$slug")({
  loader: ({ params }) => load(params.slug),
  // An unknown slug gets a 404, which keeps the site's own title.
  head: ({ loaderData }) => ({ meta: loaderData ? pageMeta(loaderData.name) : [] }),
  component: ManagerRoute,
});

function ManagerRoute() {
  const { slug } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(slug));
  // Keyed, so one Manager's expanded Rosters don't carry over to another's.
  return (
    <LiveChanges key={live.data.slug} live={live} changesIn={managerChanges}>
      <ManagerPageView page={live.data} />
    </LiveChanges>
  );
}
