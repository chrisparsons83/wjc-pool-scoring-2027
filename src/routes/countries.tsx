import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { countriesChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { CountriesPage } from "../pools/countries-page.tsx";
import { getCountriesView } from "../pools/countries-view.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadCountries = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .handler(() => getCountriesView(siteEdge()));

const load = () => loadCountries({ fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/countries")({
  loader: () => load(),
  head: () => ({ meta: pageMeta("Countries") }),
  component: CountriesRoute,
});

function CountriesRoute() {
  const live = useLiveRefresh(Route.useLoaderData(), load);
  return (
    <LiveChanges live={live} changesIn={countriesChanges}>
      <CountriesPage page={live.data} />
    </LiveChanges>
  );
}
