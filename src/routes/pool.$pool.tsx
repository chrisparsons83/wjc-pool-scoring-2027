import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { siteDatabase } from "../db/site-database.ts";
import playerOverrides from "../matching/player-overrides.json";
import { isPool } from "../pools/pool.ts";
import { getPoolLeaderboard } from "../pools/pool-leaderboard.ts";
import { PoolPage } from "../pools/pool-page.tsx";

const loadLeaderboard = createServerFn({ method: "GET" })
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
    return getPoolLeaderboard({ db: siteDatabase(), now: () => new Date(), playerOverrides }, pool);
  });

export const Route = createFileRoute("/pool/$pool")({
  loader: ({ params }) => loadLeaderboard({ data: params.pool }),
  head: ({ params }) => ({ meta: [{ title: `Pool ${params.pool.toUpperCase()} · WJC 2027` }] }),
  component: () => <PoolPage leaderboard={Route.useLoaderData()} />,
});
