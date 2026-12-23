import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getGameView } from "../pools/game-view.ts";
import { gameNumberIn, isPool } from "../pools/pool.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";

/** Not found for an unknown Pool or Game, so neither is redirected. */
const checkGame = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((params: { pool: string; game: string }) => params)
  .handler(({ data: { pool, game } }) => {
    const number = gameNumberIn(game);
    if (!isPool(pool) || !number || !getGameView(siteEdge(), number)) throw notFound();
  });

/** Each Pool once had a page of its own for a Game. Links to those lead to the one page there is now. */
export const Route = createFileRoute("/pool/$pool_/game/$game")({
  loader: async ({ params }) => {
    await checkGame({ data: params });
    throw redirect({ to: "/game/$game", params: { game: params.game }, statusCode: 301 });
  },
});
