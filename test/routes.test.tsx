import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { CheckPageView } from "../src/checks/check-page-view.tsx";
import { getCheckPage } from "../src/checks/check-page.ts";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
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

test("/check renders its unmatched Picks", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<CheckPageView page={getCheckPage(edge)} />);

  expect(html).toContain("Unmatched Picks");
  // No IIHF Players are synced, so every drafted skater is unmatched.
  expect(html).toContain("Lasse Boelius");
  expect(html).toContain("No Draft Pick is claimed twice.");
});

test("/pool/{p} renders a Game in play, with times that don't depend on the viewer", async () => {
  const edge = createHarness();
  edge.setNow("2025-12-28T22:45:00Z");
  await syncSheets(edge);
  await syncSchedule(edge);
  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("● LIVE");
  expect(html).toContain("2nd period");
  expect(html).toContain("10:45 PM UTC");
});
