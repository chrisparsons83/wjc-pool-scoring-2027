import { expect, test } from "vitest";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import managerLinks from "../src/managers/manager-links.json";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { getFormatRanking } from "../src/pools/all-pools.ts";
import { getPoolLeaderboard, type LeaderboardRow } from "../src/pools/pool-leaderboard.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, fixture, type Harness } from "./harness.ts";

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

/** Each Roster on a Manager's page, as its Pool and the Handle it goes by there. */
function rostersOf(edge: Harness, slug: string): string[] | undefined {
  return getManagerPage(edge, slug)?.rosters.map(({ pool, handle }) => `${pool} ${handle}`);
}

test("equal Handles in two Pools are one Manager", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  expect(getManagerPage(edge, "duck")?.name).toBe("duck");
  expect(rostersOf(edge, "duck")).toEqual(["a duck", "d duck"]);
});

test("Handles that differ only in case, spacing and accents are one Manager, spelled as each sheet has it", async () => {
  const edge = createHarness();
  edge.serveSheet("d", fixture("sheets/d.csv").replaceAll(",duck,", ",DÚCK,"));
  edge.serveDraftboard(
    "d",
    fixture("sheets/d-draftboard.csv").replace(",duck,", ",DÚCK,").replace(",yoshi,", ",Minnesota  Mayhem,"),
  );
  await syncSheets(edge);

  expect(rostersOf(edge, "duck")).toEqual(["a duck", "d DÚCK"]);
  expect(rostersOf(edge, "minnesota-mayhem")).toEqual(["b minnesota mayhem", "d Minnesota  Mayhem"]);
});

test("a Manager page has a section per Roster, ranked in its own Pool, and nothing across them", async () => {
  const edge = await afterFourGames();

  const page = getManagerPage(edge, "barrill")!;

  expect(page.rosters.map(({ pool, rank, today, total }) => [pool, rank, today, total])).toEqual([
    ["a", "T-1", 0, 2],
    ["d", "T-3", 0, 0],
  ]);
  // Each section opens to the Pool page's drill-in.
  expect(page.rosters[0]!.roster).toEqual(
    getPoolLeaderboard(edge, "a").rows.find(({ handle }) => handle === "barrill")!.roster,
  );
  expect(page).not.toHaveProperty("total");
  expect(page).not.toHaveProperty("rank");
});

test("a slug no Manager has finds no page", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  expect(getManagerPage(edge, "nobody")).toBeNull();
});

test("the checked-in links join Handles that are spelled differently", async () => {
  const edge = createHarness();
  edge.managerLinks = managerLinks;
  await syncSheets(edge);

  expect(rostersOf(edge, "tom-jane")).toEqual(["c tom jane", "e tomjane"]);
  expect(rostersOf(edge, "2slow")).toEqual(["a 2slow", "e tooslow"]);
  expect(rostersOf(edge, "christhrowsrocks")).toEqual(["a christhrowsrocks", "e chris"]);
  // Pool E's own Handle is no page of its own.
  expect(getManagerPage(edge, "tooslow")).toBeNull();
});

test("a link naming one Handle splits it from one spelled the same", async () => {
  const edge = createHarness();
  edge.managerLinks = [{ handles: { d: "duck" } }];
  await syncSheets(edge);

  expect(rostersOf(edge, "duck")).toEqual(["a duck"]);
  // Two Managers can't share a page, so the second is told apart by its Pool.
  expect(rostersOf(edge, "duck-d")).toEqual(["d duck"]);
});

test("a link's display name heads the page and makes its slug", async () => {
  const edge = createHarness();
  edge.managerLinks = [{ handles: { c: "tom jane", e: "tomjane" }, name: "Tom Jané Smith" }];
  await syncSheets(edge);

  expect(getManagerPage(edge, "tom-jane-smith")?.name).toBe("Tom Jané Smith");
  expect(rostersOf(edge, "tom-jane-smith")).toEqual(["c tom jane", "e tomjane"]);
  expect(getManagerPage(edge, "tom-jane")).toBeNull();
});

test("a Roster says which other Pool its Manager is in, on the Pool page and the combined ranking", async () => {
  const edge = createHarness();
  edge.managerLinks = managerLinks;
  await syncSheets(edge);

  const alsoIn = (rows: LeaderboardRow[], handle: string) => rows.find((row) => row.handle === handle)!.alsoIn;

  expect(alsoIn(getPoolLeaderboard(edge, "a").rows, "2slow")).toEqual({ pools: ["e"], slug: "2slow" });
  expect(alsoIn(getPoolLeaderboard(edge, "e").rows, "tooslow")).toEqual({ pools: ["a"], slug: "2slow" });
  expect(alsoIn(getFormatRanking(edge, "10x10").rows, "chris")).toEqual({ pools: ["a"], slug: "christhrowsrocks" });
});

test("a Handle with no partner is a Manager with one Roster, and no other Pool to point to", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  expect(getPoolLeaderboard(edge, "a").rows.find(({ handle }) => handle === "nickfrompitt")!.alsoIn).toBeNull();
  expect(rostersOf(edge, "nickfrompitt")).toEqual(["a nickfrompitt"]);
});
