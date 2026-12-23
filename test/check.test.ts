import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { CheckPageView } from "../src/checks/check-page-view.tsx";
import { getCheckPage } from "../src/checks/check-page.ts";
import { syncGame, syncPlayers } from "../src/iihf/sync-iihf.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import type { Pool } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness, readable } from "./harness.ts";

type RowChanges = Parameters<typeof editSheetRow>[2];

/** Serves a Pool's recorded draft with each named row changed, several rows at once. */
function serveRows(edge: Harness, pool: Pool, rows: [player: string, changes: RowChanges][]) {
  const csv = rows.reduce(
    (text, [player, changes]) => editSheetRow(text, player, changes),
    fixture(`sheets/${pool}.csv`),
  );
  edge.serveSheet(pool, csv);
}

test("two drafted rows claiming one Draft Pick are listed as a conflict, and neither is scored", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes" }],
    ["Lasse Boelius", { handle: "tgmills", draftPick: "101", drafted: "Yes" }],
  ]);
  await syncSheets(edge);

  const { conflicts } = getCheckPage(edge);

  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]).toMatchObject({ pool: "a", draftPick: 101 });
  expect(conflicts[0]!.claims.map(({ handle, player }) => [handle, player]).sort()).toEqual([
    ["duck", "Michal Čapoš"],
    ["tgmills", "Lasse Boelius"],
  ]);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.some((pick) => pick.draftPick === 101)).toBe(false);
});

test("an unmatched typo lists fuzzy same-Country suggestions, as override entries", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Fredik Test", country: "Finland" }],
  ]);
  edge.servePlayers("FIN", [
    { id: "3141074", givenName: "Fredrik", familyName: "TEST", position: "F" },
    { id: "3135998", givenName: "Lasse", familyName: "BOELIUS", position: "D" },
  ]);
  edge.servePlayers("CZE", [{ id: "9001", givenName: "Fredrik", familyName: "Test", position: "F" }]);
  await syncSheets(edge);
  await syncPlayers(edge);

  const pick = getCheckPage(edge).unmatched.find((unmatched) => unmatched.draftPick === 101);

  expect(pick).toMatchObject({
    pool: "a",
    handle: "duck",
    player: "Fredik Test",
    country: "Finland",
    suggestions: [
      {
        playerId: "3141074",
        name: "Fredrik TEST",
        override: { country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141074" },
      },
    ],
  });
});

// Player 3141074 has a goal and an assist in recorded Game 10, and a goal in recorded Game 26.
async function syncTypoPick() {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Fredik Test", country: "Finland" }],
  ]);
  edge.servePlayers("FIN", [{ id: "3141074", givenName: "Fredrik", familyName: "TEST", position: "F" }]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);
  await syncGame(edge, 26);
  return edge;
}

test("a suggestion doesn't change scoring: the Pick stays unmatched and scores 0", async () => {
  const edge = await syncTypoPick();

  const suggested = getCheckPage(edge).unmatched.find((pick) => pick.draftPick === 101);
  expect(suggested?.suggestions.map((suggestion) => suggestion.playerId)).toEqual(["3141074"]);

  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("once an override settles a Pick, it no longer appears on the check page", async () => {
  const edge = await syncTypoPick();
  expect(getCheckPage(edge).unmatched.some((pick) => pick.draftPick === 101)).toBe(true);

  edge.playerOverrides = [{ country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141074" }];

  expect(getCheckPage(edge).unmatched.some((pick) => pick.draftPick === 101)).toBe(false);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({
    unmatched: false,
    goals: 2,
    assists: 1,
    total: 3,
  });
});

test("an override naming a Player who isn't on the Country's IIHF roster stays listed", async () => {
  const edge = await syncTypoPick();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141O74" }];

  const listed = getCheckPage(edge).unmatched.find((pick) => pick.draftPick === 101);

  expect(listed).toMatchObject({ pool: "a", country: "Finland", offRosterPlayerId: "3141O74" });
  expect(listed!.suggestions.map((suggestion) => suggestion.playerId)).toEqual(["3141074"]);
});

test("the check page says when IIHF was last fetched", async () => {
  const edge = createHarness();
  expect(getCheckPage(edge).updatedAt).toBeNull();

  await syncGame(edge, 10);

  expect(getCheckPage(edge).updatedAt).toEqual(new Date("2026-12-22T18:00:00Z"));
});

test("/check's wide table can be scrolled from the keyboard", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(createElement(CheckPageView, { page: getCheckPage(edge) }));

  expect(html).toContain('<div class="scroller" role="region" aria-label="Unmatched picks" tabindex="0">');
});

test("/check gives pick numbers, and names a Goaltending Pick by its Country", async () => {
  const edge = createHarness();
  // Overall pick 12 of Pool A is barrill's Luka Radivojevič.
  serveRows(edge, "a", [["Team G Switz", { handle: "duck", draftPick: "12", drafted: "Yes" }]]);
  await syncSheets(edge);

  const text = readable(renderToString(createElement(CheckPageView, { page: getCheckPage(edge) })));

  expect(text).toContain("Pool A, pick 2.04");
  expect(text).toContain("duck: Team G Switzerland (G, Switzerland)");
  expect(text).not.toContain("Team G Switz (");
  // Overall pick 11.
  expect(text).toMatch(/A 2\.03 sprx Daxon Rudolph/);
});
