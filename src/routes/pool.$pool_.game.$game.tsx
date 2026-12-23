import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { GamePage } from "../pools/game-page.tsx";
import { getPoolGame } from "../pools/pool-game.ts";
import { isPool } from "../pools/pool.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadGame = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((params: { pool: string; game: string }) => params)
  .handler(({ data: { pool, game } }) => {
    // Only a Game number as the site writes it, so each Game has one URL.
    const page = isPool(pool) && /^[1-9]\d*$/.test(game) ? getPoolGame(siteEdge(), pool, Number(game)) : null;
    if (!page) throw notFound();
    return page;
  });

const load = (pool: string, game: string) => loadGame({ data: { pool, game }, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/pool/$pool_/game/$game")({
  loader: ({ params }) => load(params.pool, params.game),
  head: ({ params }) => ({ meta: pageMeta(`Game ${params.game} · Pool ${params.pool.toUpperCase()}`) }),
  component: GameRoute,
});

function GameRoute() {
  const { pool, game } = Route.useParams();
  const page = useLiveRefresh(Route.useLoaderData(), () => load(pool, game));
  return <GamePage page={page} />;
}
