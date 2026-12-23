import { expect, test } from "vitest";
import { getCheckPage } from "../src/checks/check-page.ts";
import type { Log } from "../src/log.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { runSheetSync } from "../src/sheets/run-sheet-sync.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture } from "./harness.ts";

test("a synced Pool lists every Manager alphabetically, all on 0 points and ranked T-1", async () => {
  const edge = createHarness();

  await syncSheets(edge);

  const leaderboard = getPoolLeaderboard(edge, "a");
  expect(leaderboard.rows.map(({ rank, handle, total }) => [rank, handle, total])).toEqual([
    ["T-1", "2slow", 0],
    ["T-1", "barrill", 0],
    ["T-1", "bobrovsky", 0],
    ["T-1", "christhrowsrocks", 0],
    ["T-1", "duck", 0],
    ["T-1", "nickfrompitt", 0],
    ["T-1", "sprx", 0],
    ["T-1", "tgmills", 0],
  ]);
});

test("a Roster is listed F, D, G, with Goaltending on one line under its Country", async () => {
  const edge = createHarness();

  await syncSheets(edge);

  // The sheet spells this Goaltending Pick "Team G Switz"; its Team column says Switzerland.
  const hannibal = getPoolLeaderboard(edge, "c").rows.find((row) => row.handle === "hannibal");
  expect(hannibal?.roster.map(({ draftPick, name, pos, country }) => ({ draftPick, name, pos, country }))).toEqual([
    { draftPick: 16, name: "Brady Martin", pos: "F", country: "Canada" },
    { draftPick: 17, name: "Eddie Genborg", pos: "F", country: "Sweden" },
    { draftPick: 32, name: "Theo Stockselius", pos: "F", country: "Sweden" },
    { draftPick: 33, name: "Oliver Suvanto", pos: "F", country: "Finland" },
    { draftPick: 49, name: "Max Westergard", pos: "F", country: "Finland" },
    { draftPick: 1, name: "Landon DuPont", pos: "D", country: "Canada" },
    { draftPick: 48, name: "Drew Schock", pos: "D", country: "USA" },
    { draftPick: 64, name: "Team G Switzerland", pos: "G", country: "Switzerland" },
  ]);
});

test("a draft still running shows only the Picks made, whatever order they were made in", async () => {
  const edge = createHarness();

  await syncSheets(edge);

  // Recorded with Pick 64 made and Pick 63 not. The sheet also has blank rows and a nameless one.
  const drafted = getPoolLeaderboard(edge, "c")
    .rows.flatMap((row) => row.roster.map((pick) => pick.draftPick))
    .sort((a, b) => a - b);
  expect(drafted).toHaveLength(63);
  expect(drafted.slice(-3)).toEqual([61, 62, 64]);
});

test("a Manager with no Pick yet is listed with an empty Roster", async () => {
  const edge = createHarness();

  await syncSheets(edge);

  const { rows } = getPoolLeaderboard(edge, "e");
  expect(rows.map(({ rank, handle, total, roster }) => [rank, handle, total, roster.length])).toEqual([
    ["T-1", "allen", 0, 0],
    ["T-1", "bobrovsky", 0, 0],
    ["T-1", "chris", 0, 0],
    ["T-1", "cyperone", 0, 1],
    ["T-1", "firebug", 0, 0],
    ["T-1", "goodleftundone", 0, 1],
    ["T-1", "hannibal", 0, 0],
    ["T-1", "sprx", 0, 1],
    ["T-1", "tomjane", 0, 1],
    ["T-1", "tooslow", 0, 0],
  ]);
});

test("a renamed Manager replaces the old Handle, and a Handle only a Pick uses is still listed", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  edge.serveDraftboard("e", fixture("sheets/e-draftboard.csv").replace("firebug", "firefly").replace("sprx", "sparx"));
  await syncSheets(edge);

  const handles = getPoolLeaderboard(edge, "e").rows.map((row) => row.handle);
  expect(handles).not.toContain("firebug");
  expect(handles).toEqual(expect.arrayContaining(["firefly", "sparx", "sprx"]));
});

test("a drafted row with no Player, Draft Pick number or Handle isn't a Pick yet", async () => {
  const edge = createHarness();
  let sheet = fixture("sheets/d.csv");
  sheet = editSheetRow(sheet, "Landon DuPont", { player: "" });
  sheet = editSheetRow(sheet, "Chase Reid", { draftPick: "" });
  sheet = editSheetRow(sheet, "Cole Reschny", { handle: "" });
  edge.serveSheet("d", sheet);

  await syncSheets(edge);

  const handles = getPoolLeaderboard(edge, "d")
    .rows.filter((row) => row.roster.length > 0)
    .map((row) => row.handle);
  expect(handles).toEqual(["barrill", "duck", "juno", "tsunkatse", "zodiac"]);
});

test("a Replacement takes over the Draft Pick number and is reported", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  let sheet = fixture("sheets/a.csv");
  sheet = editSheetRow(sheet, "Carson Carels", { handle: "", draftPick: "", drafted: "No" });
  sheet = editSheetRow(sheet, "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  edge.serveSheet("a", sheet);
  const { changes } = await syncSheets(edge);

  const duck = getPoolLeaderboard(edge, "a").rows.find((row) => row.handle === "duck");
  expect(duck?.roster).toHaveLength(8);
  expect(duck?.roster.find((pick) => pick.draftPick === 34)?.name).toBe("Brek Liske");
  expect(changes).toEqual([
    {
      kind: "replacement",
      pool: "a",
      draftPick: 34,
      before: { handle: "duck", player: "Carson Carels", pos: "D", country: "Canada" },
      after: { handle: "duck", player: "Brek Liske", pos: "D", country: "Canada" },
    },
  ]);
});

test("a name corrected in the sheet is reported as a correction", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const sheet = editSheetRow(fixture("sheets/a.csv"), "Carson Carels", { player: "Carson Carrels" });
  edge.serveSheet("a", sheet);
  const { changes } = await syncSheets(edge);

  expect(changes).toEqual([
    {
      kind: "correction",
      pool: "a",
      draftPick: 34,
      before: { handle: "duck", player: "Carson Carels", pos: "D", country: "Canada" },
      after: { handle: "duck", player: "Carson Carrels", pos: "D", country: "Canada" },
    },
  ]);
});

test("a Player marked injured while being replaced is still reported as a Replacement", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  let sheet = fixture("sheets/a.csv");
  sheet = editSheetRow(sheet, "Carson Carels", {
    handle: "",
    draftPick: "",
    drafted: "No",
    player: "Carson Carels (inj)",
  });
  sheet = editSheetRow(sheet, "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  edge.serveSheet("a", sheet);
  const { changes } = await syncSheets(edge);

  expect(changes).toMatchObject([{ kind: "replacement", draftPick: 34 }]);
});

test("an injury note added to or dropped from a drafted Player is a correction", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const plain = fixture("sheets/a.csv");
  edge.serveSheet("a", editSheetRow(plain, "Carson Carels", { player: "Carson Carels (inj)" }));
  const added = await syncSheets(edge);
  edge.serveSheet("a", plain);
  const dropped = await syncSheets(edge);

  expect(added.changes).toMatchObject([{ kind: "correction", draftPick: 34 }]);
  expect(dropped.changes).toMatchObject([{ kind: "correction", draftPick: 34 }]);
});

test("Picks made and withdrawn since the last sync are reported, and an unchanged sheet reports nothing", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  expect(await syncSheets(edge)).toMatchObject({ changes: [] });

  let sheet = fixture("sheets/e.csv");
  sheet = editSheetRow(sheet, "Ethan Wyttenbach", { handle: "", draftPick: "", drafted: "No" });
  sheet = editSheetRow(sheet, "Ryan Lin", { handle: "tooslow", draftPick: "5", drafted: "Yes" });
  edge.serveSheet("e", sheet);
  const { changes } = await syncSheets(edge);

  expect(changes).toEqual([
    {
      kind: "removed",
      pool: "e",
      draftPick: 4,
      before: { handle: "cyperone", player: "Ethan Wyttenbach", pos: "F", country: "USA" },
    },
    {
      kind: "added",
      pool: "e",
      draftPick: 5,
      after: { handle: "tooslow", player: "Ryan Lin", pos: "D", country: "Canada" },
    },
  ]);
});

test("two rows claiming one Draft Pick are reported as a conflict, and neither is guessed", async () => {
  const edge = createHarness();
  const sheet = editSheetRow(fixture("sheets/a.csv"), "Brek Liske", {
    handle: "sprx",
    draftPick: "34",
    drafted: "Yes",
  });
  edge.serveSheet("a", sheet);

  const { conflicts } = await syncSheets(edge);

  expect(conflicts).toEqual([
    {
      pool: "a",
      draftPick: 34,
      claims: [
        { handle: "duck", player: "Carson Carels", pos: "D", country: "Canada" },
        { handle: "sprx", player: "Brek Liske", pos: "D", country: "Canada" },
      ],
    },
  ]);
  const drafted = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(drafted).toHaveLength(63);
  expect(drafted.filter((pick) => pick.draftPick === 34)).toEqual([]);
});

test.each([
  ["playerList", "an error response", "Sorry, unable to open the file", { status: 500 }],
  ["playerList", "an unrelated page", "<!DOCTYPE html><title>Sign in</title>", { status: 200 }],
  ["draftboard", "an error response", "Sorry, unable to open the file", { status: 500 }],
  ["draftboard", "an unrelated page", "<!DOCTYPE html><title>Sign in</title>", { status: 200 }],
] as const)("a %s tab answering with %s fails the sync and leaves every Pick as it was", async (tab, _, body, init) => {
  const edge = createHarness();
  await syncSheets(edge);
  const before = getPoolLeaderboard(edge, "a");

  edge.serve(SHEET_URLS.b[tab], body, init);

  await expect(syncSheets(edge)).rejects.toThrow(/Pool B/);
  expect(getPoolLeaderboard(edge, "a")).toEqual(before);
  expect(getPoolLeaderboard(edge, "b").rows).toHaveLength(8);
});

test("syncing one Pool leaves the others' Handles, Picks and conflicts alone", async () => {
  const edge = createHarness();
  const claimed = editSheetRow(fixture("sheets/a.csv"), "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  edge.serveSheet("a", claimed);
  await syncSheets(edge);
  const others = () =>
    (["a", "b", "c", "d"] as const).map((pool) => [getPoolLeaderboard(edge, pool).rows, getDraftBoard(edge, pool)]);
  const before = others();

  // Every sheet has changed, or can't be read, and only Pool E's is asked for.
  edge.serveSheet("a", fixture("sheets/a.csv"));
  edge.serveDraftboard("b", fixture("sheets/b-draftboard.csv").replace("dk", "someone else"));
  edge.serve(SHEET_URLS.c.playerList, "Nope", { status: 500 });
  edge.serveDraftboard("e", fixture("sheets/e-draftboard.csv").replace("firebug", "firefly"));
  edge.serveSheet("e", editSheetRow(fixture("sheets/e.csv"), "Ryan Lin", { handle: "tooslow", draftPick: "5", drafted: "Yes" }));
  const { changes, conflicts } = await syncSheets(edge, ["e"]);

  expect(others()).toEqual(before);
  expect(getCheckPage(edge).conflicts).toMatchObject([{ pool: "a", draftPick: 34 }]);
  expect(changes).toMatchObject([{ kind: "added", pool: "e", draftPick: 5 }]);
  expect(conflicts).toEqual([]);
  expect(getDraftBoard(edge, "e").managers).toContain("firefly");
});

/** A log that keeps what it's told. */
function logTo(lines: string[]): Log {
  return { log: (line) => void lines.push(String(line)), error: () => {} };
}

test("the sync-sheets command replaces the Picks and prints what changed", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const lines: string[] = [];
  const print = () => runSheetSync(edge, logTo(lines));

  let sheet = fixture("sheets/e.csv");
  sheet = editSheetRow(sheet, "Ethan Wyttenbach", { handle: "", draftPick: "", drafted: "No" });
  sheet = editSheetRow(sheet, "Ryan Lin", { handle: "tooslow", draftPick: "5", drafted: "Yes" });
  edge.serveSheet("e", sheet);
  // Long after the first puck drop, when the poller no longer reads the sheets.
  edge.setNow("2027-01-02T12:00:00Z");
  await print();

  expect(lines).toEqual([
    "Pool E pick 4 removed: cyperone, Ethan Wyttenbach (F, USA)",
    "Pool E pick 5 added: tooslow, Ryan Lin (D, Canada)",
  ]);
  const drafted = getPoolLeaderboard(edge, "e").rows.flatMap((row) => row.roster.map((pick) => pick.draftPick));
  expect(drafted).toContain(5);
  expect(drafted).not.toContain(4);

  lines.length = 0;
  edge.setNow("2027-01-02T12:05:00Z");
  await print();
  expect(lines).toEqual(["No Picks changed."]);
  // The command notes when it read, as the poller does. IIHF has no schedule here, so it's before the first Game.
  expect(getDraftBoard(edge, "e").updatedAt).toEqual(new Date("2027-01-02T12:05:00Z"));
});

test("the change log says what each changed Pick was and is, and names every conflict", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const lines: string[] = [];

  let sheet = fixture("sheets/a.csv");
  sheet = editSheetRow(sheet, "Carson Carels", { handle: "", draftPick: "", drafted: "No" });
  sheet = editSheetRow(sheet, "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  edge.serveSheet("a", sheet);
  await runSheetSync(edge, logTo(lines));
  edge.serveSheet("a", editSheetRow(sheet, "Carson Carels", { handle: "sprx", draftPick: "34", drafted: "Yes" }));
  await runSheetSync(edge, logTo(lines));

  expect(lines).toEqual([
    "Pool A pick 34 replaced: duck, Carson Carels (D, Canada) -> duck, Brek Liske (D, Canada)",
    "Pool A pick 34 removed: duck, Brek Liske (D, Canada)",
    "Conflict on Pool A pick 34, scored for nobody until the sheet is fixed: sprx, Carson Carels (D, Canada); duck, Brek Liske (D, Canada)",
  ]);
});
