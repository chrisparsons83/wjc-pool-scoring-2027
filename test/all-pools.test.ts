import { expect, test } from "vitest";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, type Harness, syncWithGame10InPlay } from "./harness.ts";

/**
 * All five Pools after four Games of the 2026 tournament. No IIHF Players are listed, so only
 * Goaltending scores: Finland and Switzerland 2, Canada and Sweden 1.
 */
async function afterFourGames(): Promise<Harness> {
  const edge = createHarness();
  await syncSheets(edge);
  await syncSchedule(edge);
  for (const number of [6, 10, 15, 26]) await syncGame(edge, number);
  return edge;
}

test("the 8×8 ranking ranks the Rosters of Pools A, B and C together, sharing ranks", async () => {
  const edge = await afterFourGames();

  const { rows } = getFormatRanking(edge, "8x8");

  expect(rows.map(({ rank, handle, pool, total }) => [rank, handle, pool, total])).toEqual([
    ["T-1", "barrill", "a", 2],
    ["T-1", "cyperone", "c", 2],
    ["T-1", "hannibal", "c", 2],
    ["T-1", "indeed", "b", 2],
    ["T-1", "sprx", "a", 2],
    ["T-1", "zodiac", "b", 2],
    ["T-7", "2slow", "a", 1],
    ["T-7", "juno", "b", 1],
    ["T-7", "pharmerjack", "b", 1],
    ["T-7", "stereax", "c", 1],
    ["T-7", "tgmills", "a", 1],
    ["T-7", "tsunkatse", "c", 1],
    ["T-13", "allen", "c", 0],
    ["T-13", "bobrovsky", "a", 0],
    ["T-13", "christhrowsrocks", "a", 0],
    ["T-13", "dk", "b", 0],
    ["T-13", "duck", "a", 0],
    ["T-13", "goodleftundone", "b", 0],
    ["T-13", "minnesota mayhem", "b", 0],
    ["T-13", "mr chicken", "c", 0],
    ["T-13", "mr email", "c", 0],
    ["T-13", "nickfrompitt", "a", 0],
    ["T-13", "tom jane", "c", 0],
    ["T-13", "vin", "b", 0],
  ]);
});

test("the overview stacks each Pool's own standings, grouped by Pool format", async () => {
  const edge = await afterFourGames();

  const { formats } = getOverview(edge);

  expect(formats.map(({ format, pools }) => [format, pools.map(({ pool }) => pool)])).toEqual([
    ["8x8", ["a", "b", "c"]],
    ["10x10", ["d", "e"]],
  ]);
  // Ranked within the Pool, not across the format. Nothing follows the four Games, so only Countries in
  // none of them are left.
  expect(formats[0]!.pools[1]!.rows.slice(0, 5)).toEqual([
    { rank: "T-1", handle: "indeed", left: 3, today: 0, total: 2 },
    { rank: "T-1", handle: "zodiac", left: 3, today: 0, total: 2 },
    { rank: "T-3", handle: "juno", left: 3, today: 0, total: 1 },
    { rank: "T-3", handle: "pharmerjack", left: 3, today: 0, total: 1 },
    { rank: "T-5", handle: "dk", left: 5, today: 0, total: 0 },
  ]);
});

test("the overview totals each Pool's Left, Today and Total from its Rosters", async () => {
  const edge = createHarness();
  // The day one of Pool B's Countries played.
  edge.setNow("2025-12-28T23:00:00Z");
  await syncSheets(edge);
  await syncSchedule(edge);
  for (const number of [6, 10, 15, 26]) await syncGame(edge, number);

  const { pools } = getOverview(edge).formats[0]!;

  // Pool B's Rosters have 3, 3, 3, 3, 5, 2, 3 and 6 Picks left, zodiac's 2 points are Today's, and their
  // Totals are 2, 2, 1, 1 and four 0s.
  expect(pools[1]!.totals).toEqual({ left: 28, today: 2, total: 6 });
});

test("a combined ranking's figures and drill-in are the Pool page's", async () => {
  const edge = await afterFourGames();

  const { rows } = getFormatRanking(edge, "10x10");

  const onPoolPages = (["d", "e"] as const).flatMap((pool) => getPoolLeaderboard(edge, pool).rows);
  expect(rows).toHaveLength(onPoolPages.length);
  for (const row of rows) {
    const onPoolPage = onPoolPages.find(({ pool, handle }) => pool === row.pool && handle === row.handle)!;
    // Only the rank differs, being among the whole Pool format.
    expect({ ...row, rank: onPoolPage.rank }).toEqual(onPoolPage);
  }
});

test("before the first Game, every Roster on the All pages is T-1 on 0, with the start time", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);

  const overview = getOverview(edge);
  const ranking = getFormatRanking(edge, "8x8");

  const rows = [...overview.formats.flatMap(({ pools }) => pools.flatMap(({ rows }) => rows)), ...ranking.rows];
  expect(new Set(rows.map(({ rank, total }) => `${rank} ${total}`))).toEqual(new Set(["T-1 0"]));
  for (const page of [overview, ranking]) {
    expect(page.firstGameStart).toEqual(new Date("2026-12-26T18:00:00Z"));
    expect(page.liveGames).toEqual([]);
  }
});

test("the All pages list a Game in play, and how fresh they are", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  for (const page of [getOverview(edge), getFormatRanking(edge, "10x10")]) {
    expect(page.liveGames).toEqual([
      { number: 10, home: "Finland", guest: "Latvia", homeScore: 5, guestScore: 0, period: "2" },
    ]);
    expect(page.updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  }
});
