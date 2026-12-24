import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { gameChanges } from "../changes/changes.ts";
import { LiveChanges } from "../changes/live-changes.tsx";
import { GamePage } from "../pools/game-page.tsx";
import { getGameView } from "../pools/game-view.ts";
import { gameNumberIn } from "../pools/pool.ts";
import { siteEdge } from "../site-edge.ts";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";
import { fetchPastBrowserCache, useLiveRefresh } from "../ui/use-live-refresh.ts";

const loadGame = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((game: string) => game)
  .handler(({ data: game }) => {
    const number = gameNumberIn(game);
    const page = number && getGameView(siteEdge(), number);
    if (!page) throw notFound();
    return page;
  });

const load = (game: string) => loadGame({ data: game, fetch: fetchPastBrowserCache });

export const Route = createFileRoute("/game/$game")({
  loader: ({ params }) => load(params.game),
  head: ({ params }) => ({ meta: pageMeta(`Game ${params.game}`) }),
  component: GameRoute,
});

function GameRoute() {
  const { game } = Route.useParams();
  const live = useLiveRefresh(Route.useLoaderData(), () => load(game));
  // Keyed, so the Country chosen and whether managers show don't carry over to another Game.
  return (
    <LiveChanges key={live.data.game.number} live={live} changesIn={gameChanges}>
      <GamePage page={live.data} />
    </LiveChanges>
  );
}
