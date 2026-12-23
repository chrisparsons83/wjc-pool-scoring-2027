/**
 * The server's entry point. Every page, and the data a page is refreshed with, goes out cacheable:
 * it's the same for every viewer, and Cloudflare serves it during a busy Game. A server entry
 * rather than a `src/start.ts` middleware, which would replace Start's default CSRF protection.
 */
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

const CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

export default createServerEntry({
  async fetch(request, options) {
    const response = await handler.fetch(request, options);
    // An error must not be held onto.
    if (response.ok) response.headers.set("Cache-Control", CACHE_CONTROL);
    return response;
  },
});
