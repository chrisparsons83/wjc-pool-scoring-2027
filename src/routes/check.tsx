import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCheckPage } from "../checks/check-page.ts";
import { CheckPageView } from "../checks/check-page-view.tsx";
import { siteDatabase } from "../db/site-database.ts";
import playerOverrides from "../matching/player-overrides.json";
import { uncachedFailures } from "../uncached-failures.ts";
import { pageMeta } from "../ui/page-meta.ts";

/** Unlisted: no page links here. It's for the maintainer, and is kept out of search engines. */
const loadCheckPage = createServerFn({ method: "GET" })
  .middleware([uncachedFailures])
  .handler(() => getCheckPage({ db: siteDatabase(), playerOverrides }));

export const Route = createFileRoute("/check")({
  loader: () => loadCheckPage(),
  head: () => ({
    meta: [...pageMeta("Check"), { name: "robots", content: "noindex" }],
  }),
  component: () => <CheckPageView page={Route.useLoaderData()} />,
});
