import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { countryChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { CountryPage } from "../pools/country-page.tsx";
import { getCountryView } from "../pools/country-view.ts";
import { countryCodeIn } from "../pools/pool.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadCountry = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((country: string) => country)
  .handler(({ data: country }) => {
    const code = countryCodeIn(country);
    if (!code) throw notFound();
    return getCountryView(siteEdge(), code);
  });

const load = (country: string) => loadCountry({ data: country, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/country/$country")({
  loader: ({ params }) => load(params.country),
  // An unknown Country gets a 404, which keeps the site's own title.
  head: ({ loaderData }) => ({ meta: loaderData ? pageMeta(loaderData.country) : [] }),
  component: CountryRoute,
});

function CountryRoute() {
  const { country } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(country));
  // Keyed, so whether managers show doesn't carry over to another Country.
  return (
    <LiveChanges key={live.data.code} live={live} changesIn={countryChanges}>
      <CountryPage page={live.data} />
    </LiveChanges>
  );
}
