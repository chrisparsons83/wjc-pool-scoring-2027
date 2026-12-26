import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { isPool } from "../pools/pool.ts";
import { uncachedFailures } from "../uncached-failures.ts";

/** Not found for an unknown Pool, so it isn't redirected. */
const checkPool = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .validator((pool: string) => pool)
  .handler(({ data: pool }) => {
    if (!isPool(pool)) throw notFound();
  });

/** Each Pool once had a schedule page of its own. Links to those lead to the one there is now. */
export const Route = createFileRoute("/pool/$pool_/schedule")({
  loader: async ({ params }) => {
    await checkPool({ data: params.pool });
    throw redirect({ to: "/schedule", statusCode: 301 });
  },
});
