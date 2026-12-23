import { expect, test, vi } from "vitest";
import server from "../src/server.ts";

/** Stands in for Start's handler, which only a build has: it answers with the status the path names. */
vi.mock("@tanstack/react-start/server-entry", () => ({
  default: { fetch: (request: Request) => new Response("", { status: Number(new URL(request.url).pathname.slice(1)) }) },
  createServerEntry: <T>(entry: T) => entry,
}));

const cacheControl = async (status: number) =>
  (await server.fetch(new Request(`https://example.test/${status}`))).headers.get("Cache-Control");

test("a page is shared for a minute, and never served stale after that", async () => {
  expect(await cacheControl(200)).toBe("public, s-maxage=60");
});

test("an error says nothing about caching, so Cloudflare doesn't hold onto it", async () => {
  for (const status of [404, 500]) expect(await cacheControl(status)).toBeNull();
});
