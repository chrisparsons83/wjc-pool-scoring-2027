import { isNotFound, isRedirect } from "@tanstack/react-router";
import { expect, test, vi } from "vitest";
import { POOLS } from "../src/pools/pool.ts";
import { Route } from "../src/routes/pool.$pool_.schedule.tsx";

/** Stands in for Start, which only a build has: a server function runs its handler where it's called. */
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ server: () => ({}) }),
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      validator: () => builder,
      handler: (handle: (call: { data: unknown }) => unknown) => async (call: { data: unknown }) => handle(call),
    };
    return builder;
  },
}));

/** What visiting a Pool's old schedule address throws. */
async function visit(pool: string): Promise<unknown> {
  const load = Route.options.loader as (context: { params: { pool: string } }) => Promise<void>;
  return load({ params: { pool } }).catch((thrown: unknown) => thrown);
}

test("/pool/{p}/schedule permanently redirects to /schedule", async () => {
  for (const pool of POOLS) {
    const thrown = await visit(pool);
    expect(isRedirect(thrown) && thrown.options).toMatchObject({ to: "/schedule", statusCode: 301 });
  }
});

test("an unknown Pool's schedule is not found, rather than redirected", async () => {
  expect(isNotFound(await visit("z"))).toBe(true);
});
