import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { PoolPage } from "../src/pools/pool-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness } from "./harness.ts";

test("/pool/{p} renders", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("christhrowsrocks");
  // No IIHF Players are synced, so every skater is unmatched.
  expect(html).toContain("not matched");
});
