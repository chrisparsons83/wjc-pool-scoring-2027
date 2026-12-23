import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { standingsChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { getFormatRanking } from "../pools/all-pools.ts";
import { FormatRankingPage } from "../pools/format-ranking-page.tsx";
import { formatName, isPoolFormat } from "../pools/pool.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadRanking = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((format: string) => format)
  .handler(({ data: format }) => {
    if (!isPoolFormat(format)) throw notFound();
    return getFormatRanking(siteEdge(), format);
  });

const load = (format: string) => loadRanking({ data: format, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/all_/$format")({
  loader: ({ params }) => load(params.format),
  head: ({ params: { format } }) => ({
    // An unknown format gets a 404, which keeps the site's own title.
    meta: isPoolFormat(format) ? pageMeta(`${formatName(format)} ranking`) : [],
  }),
  component: FormatRankingRoute,
});

function FormatRankingRoute() {
  const { format } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(format));
  // Keyed, so one ranking's expanded Rosters don't carry over to the other's.
  return (
    <LiveChanges key={live.data.format} live={live} changesIn={standingsChanges}>
      <FormatRankingPage ranking={live.data} />
    </LiveChanges>
  );
}
