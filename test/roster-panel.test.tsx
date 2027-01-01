import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { FormatRankingPage } from "../src/pools/format-ranking-page.tsx";
import { getFormatRanking } from "../src/pools/all-pools.ts";
import { Leaderboard } from "../src/pools/leaderboard.tsx";
import { PoolPage } from "../src/pools/pool-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { roster, skater } from "./changes.ts";
import { createHarness, readable, serveResults, syncWithGame10InPlay } from "./harness.ts";

/** The panel beside the standings, as its HTML. Empty when the page has none. */
function panel(html: string): string {
  return /<section[^>]*class="roster-panel".*?<\/section>/s.exec(html)?.[0] ?? "";
}

test("the first row's Roster is in the panel on arrival", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const leaderboard = getPoolLeaderboard(edge, "a");
  const [first] = leaderboard.rows;

  const shown = readable(panel(renderToString(<PoolPage leaderboard={leaderboard} />)));

  expect(shown).toContain(`${first!.handle} ${first!.total} points`);
  for (const pick of first!.roster) expect(shown).toContain(pick.name);
  // No Country is Eliminated, so how many Picks are Left isn't shown.
  expect(shown).not.toContain("Left");
  expect(shown).not.toContain("Pool A");
});

test("the panel names the Pool in a combined ranking", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const ranking = getFormatRanking(edge, "10x10");

  const shown = readable(panel(renderToString(<FormatRankingPage ranking={ranking} />)));

  expect(shown).toContain(`Pool ${ranking.rows[0]!.pool.toUpperCase()}`);
});

test("once a Country is Eliminated, the panel says how many Picks are Left only in an 8×8 Pool", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await serveResults(edge, 21);
  const eightByEight = getPoolLeaderboard(edge, "a");
  const tenByTen = getPoolLeaderboard(edge, "d");
  const first = eightByEight.rows[0]!;
  const other = tenByTen.rows[0]!;

  const shown = readable(panel(renderToString(<PoolPage leaderboard={eightByEight} />)));
  const notShown = readable(panel(renderToString(<PoolPage leaderboard={tenByTen} />)));

  expect(typeof first.left).toBe("number");
  expect(shown).toContain(`${first.left} of ${first.roster.length} picks left`);
  expect(typeof other.left).toBe("number");
  expect(notShown).not.toMatch(/\bpicks? left\b/);

  // The combined rankings' panels go the same way.
  const ranking = (format: "8x8" | "10x10") =>
    readable(panel(renderToString(<FormatRankingPage ranking={getFormatRanking(edge, format)} />)));
  expect(ranking("8x8")).toMatch(/\bpicks left\b/);
  expect(ranking("10x10")).not.toMatch(/\bpicks? left\b/);
});

test("a 10×10 Roster whose count differs from the others' still shows no Left", () => {
  const rows = [
    roster("short", [skater("Solo Pick", { pool: "d" })], { pool: "d", left: 9 }),
    roster("full", [skater("Other Pick", { pool: "d", draftPick: 2 })], { pool: "d", left: 10 }),
  ];

  // The first row's Roster is the one in the panel.
  const shown = readable(renderToString(<Leaderboard rows={rows} />));

  expect(shown).not.toMatch(/\bLeft\b|\bpicks? left\b/);
});

test("the panel links to the Manager's page when they're in another Pool too", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  // Pool C's first row is allen, who drafts in Pool E too.
  const html = panel(renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "c")} />));

  expect(html).toContain('href="/manager/allen"');
  expect(readable(html)).toContain("Also in Pool E");
});

test("an empty Pool has no panel", () => {
  const edge = createHarness();

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(readable(html)).toContain("No managers yet.");
  expect(panel(html)).toBe("");
});

test("a Roster of one is counted in the singular", () => {
  const row = roster("chrisp", [skater("Solo Pick")], { left: 0 });
  const shown = readable(panel(renderToString(<Leaderboard rows={[row]} />)));

  expect(shown).toContain("of 1 pick left");
});
