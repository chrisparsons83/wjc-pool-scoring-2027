import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { siteDatabase } from "../db/site-database.ts";
import playerOverrides from "../matching/player-overrides.json";
import { isPool } from "../pools/pool.ts";
import { getPoolLeaderboard } from "../pools/pool-leaderboard.ts";
import { PoolPage } from "../pools/pool-page.tsx";
import { uncachedFailures } from "../uncached-failures.ts";
import { useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadLeaderboard = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
    return getPoolLeaderboard({ db: siteDatabase(), now: () => new Date(), playerOverrides }, pool);
  });

/**
 * Asks the server rather than the browser's cache, which would otherwise answer with its stale copy
 * and leave every refresh a minute behind.
 */
const fetchPastBrowserCache: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-cache" });

const load = (pool: string) => loadLeaderboard({ data: pool, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool")({
  loader: ({ params }) => load(params.pool),
  head: ({ params }) => ({ meta: [{ title: `Pool ${params.pool.toUpperCase()} · WJC 2027` }] }),
  component: PoolRoute,
});

function PoolRoute() {
  const { pool } = Route.useParams();
  const leaderboard = useLiveRefresh(Route.useLoaderData(), () => load(pool));
  // Keyed, so one Pool's expanded Rosters don't carry over to another's.
  return <PoolPage key={leaderboard.pool} leaderboard={leaderboard} />;
}
