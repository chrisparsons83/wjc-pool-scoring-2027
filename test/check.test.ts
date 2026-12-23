import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, onTestFinished, test } from "vitest";
import { COUNTRIES, type CountryCode } from "../src/games/country.ts";
import { CheckPageView } from "../src/checks/check-page-view.tsx";
import { getCheckPage } from "../src/checks/check-page.ts";
import { openDatabase } from "../src/db/database.ts";
import { countryPlayersUrl } from "../src/iihf/score-source.ts";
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

/** Every Player the check page lists, in either list. */
function listed(edge: Harness) {
  const { checkName, probablyCut } = getCheckPage(edge);
  return [...checkName, ...probablyCut];
}

/** Publishes a Country's squad with one Player, whose name is like no sheet name. */
function publish(edge: Harness, ...countries: CountryCode[]) {
  for (const country of countries) {
    edge.servePlayers(country, [{ id: `${country}-1`, givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  }
}

const ALL_COUNTRIES = Object.values(COUNTRIES);

test("with no squads published, the check page names every Country and lists no Players", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await syncPlayers(edge);

  const page = getCheckPage(edge);

  expect(page.unpublished).toEqual(ALL_COUNTRIES);
  expect(page.checkName).toEqual([]);
  expect(page.probablyCut).toEqual([]);
  expect(page.anyAwaiting).toBe(true);
});

test("with some squads published, only their skaters are listed, and the other Countries are still named", async () => {
  const edge = createHarness();
  publish(edge, "FIN", "SVK");
  await syncSheets(edge);
  await syncPlayers(edge);

  const countries = new Set(listed(edge).map((player) => player.country));

  expect(countries).toEqual(new Set(["Finland", "Slovakia"]));
  expect(getCheckPage(edge).unpublished).toEqual(
    ALL_COUNTRIES.filter((country) => country !== "Finland" && country !== "Slovakia"),
  );
});

test("a Player drafted in several Pools is listed once, with every Pick, whatever notes the sheets add", async () => {
  const edge = createHarness();
  const drafted = { drafted: "Yes", country: "Latvia" };
  serveRows(edge, "a", [["Michal Čapoš", { ...drafted, handle: "duck", draftPick: "101", player: "Alberts Testins (inj)" }]]);
  serveRows(edge, "d", [["Alberts Smits", { ...drafted, handle: "firebug", draftPick: "101", player: "Alberts Testins" }]]);
  publish(edge, "LAT");
  await syncSheets(edge);
  await syncPlayers(edge);

  const testins = listed(edge).filter((player) => player.name.startsWith("Alberts Testins"));

  expect(testins).toEqual([
    expect.objectContaining({
      name: "Alberts Testins",
      country: "Latvia",
      picks: [
        { pool: "a", draftPick: 101, handle: "duck" },
        { pool: "d", draftPick: 101, handle: "firebug" },
      ],
    }),
  ]);
});

test("a name with a suggestion is one to check, and one with none is probably cut", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Fredik Test", country: "Finland" }],
  ]);
  edge.servePlayers("FIN", [{ id: "3141074", givenName: "Fredrik", familyName: "TEST", position: "F" }]);
  await syncSheets(edge);
  await syncPlayers(edge);

  const { checkName, probablyCut } = getCheckPage(edge);

  expect(checkName.map((player) => player.name)).toEqual(["Fredik Test"]);
  // barrill's other Finn.
  expect(probablyCut.map((player) => player.name)).toContain("Lasse Boelius");
  expect(probablyCut.every((player) => player.suggestions.length === 0)).toBe(true);
});

/**
 * Has duck draft `name` as a Finn in Pool A, with Finland's squad given as [id, given name, family
 * name], and gives back what the check page suggests for them.
 */
async function suggestedFor(name: string, squad: [string, string, string][]) {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: name, country: "Finland" }],
  ]);
  edge.servePlayers(
    "FIN",
    squad.map(([id, givenName, familyName]) => ({ id, givenName, familyName, position: "F" })),
  );
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  const player = listed(edge).find((entry) => entry.name === name)!;
  return { edge, names: player.suggestions.map((suggestion) => suggestion.name) };
}

test("a Player with the sheet name's family name is suggested, however different the given name", async () => {
  const { edge, names } = await suggestedFor("Bo Testaman", [["3135998", "Alexander", "TESTAMAN"]]);

  expect(names).toEqual(["Alexander TESTAMAN"]);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("a family name of more than one word is found whole", async () => {
  const { names } = await suggestedFor("Bo Van Der Testberg", [
    ["1", "Alexander", "VAN DER TESTBERG"],
    // The sheet name ends with these letters, but not with this name.
    ["2", "Maximilian", "BERG"],
  ]);

  expect(names).toEqual(["Alexander VAN DER TESTBERG"]);
});

test("the cap on suggestions never drops a Player with the sheet's family name", async () => {
  const { names } = await suggestedFor("Bo Testaman", [
    ["1", "Alexander", "TESTAMAN"],
    ["2", "Christopher", "TESTAMAN"],
    ["3", "Maximilian", "TESTAMAN"],
    ["4", "Sebastian", "TESTAMAN"],
    // Two edits from the sheet name, so close, but not the same family.
    ["5", "Bo", "Tastamen"],
  ]);

  expect(names).toEqual([
    "Alexander TESTAMAN",
    "Christopher TESTAMAN",
    "Maximilian TESTAMAN",
    "Sebastian TESTAMAN",
  ]);
});

test("family name matches come first, and edit distance fills the rest", async () => {
  const { names } = await suggestedFor("Bo Testaman", [
    ["1", "Bo", "Tastaman"],
    ["2", "Alexander", "TESTAMAN"],
  ]);

  expect(names).toEqual(["Alexander TESTAMAN", "Bo Tastaman"]);
});

test("suggestions show birth date and club, as far as IIHF gives them", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Bo Testaman", country: "Finland" }],
  ]);
  const player = (id: string, givenName: string) => ({ id, givenName, familyName: "TESTAMAN", position: "F" as const });
  edge.servePlayers("FIN", [
    { ...player("1", "Alexander"), dateOfBirth: "2007-03-14", club: "Test HC" },
    { ...player("2", "Christopher"), dateOfBirth: "2008-01-02" },
    { ...player("3", "Maximilian"), club: "Other IF" },
    player("4", "Sebastian"),
  ]);
  await syncSheets(edge);
  await syncPlayers(edge);

  const text = readable(renderCheck(edge));

  expect(text).toContain("(Alexander TESTAMAN, born 2007-03-14, Test HC)");
  expect(text).toContain("(Christopher TESTAMAN, born 2008-01-02)");
  expect(text).toContain("(Maximilian TESTAMAN, Other IF)");
  expect(text).toContain("(Sebastian TESTAMAN)");
});

/**
 * A database file as it was before squads had birth dates and clubs, holding one Finn and the ETag
 * his squad was read with. Gives back its path.
 */
function databaseWithoutBirthDates(etag: string): string {
  const folder = mkdtempSync(join(tmpdir(), "wjc-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const migrations = join(folder, "drizzle");
  cpSync("drizzle", migrations, { recursive: true });
  const journalFile = join(migrations, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalFile, "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx < 7);
  writeFileSync(journalFile, JSON.stringify(journal));

  const path = join(folder, "wjc.sqlite");
  const client = new BetterSqlite3(path);
  migrate(drizzle({ client }), { migrationsFolder: migrations });
  client
    .prepare("INSERT INTO iihf_players (id, country, family_name, given_name, pos) VALUES (?, ?, ?, ?, ?)")
    .run("1", "Finland", "TESTAMAN", "Alexander", "F");
  client
    .prepare("INSERT INTO iihf_fetches (url, etag, fetched_at) VALUES (?, ?, ?)")
    .run(countryPlayersUrl("FIN"), etag, 0);
  client.close();
  return path;
}

test("squads stored before birth dates and clubs were get them on the next sync", async () => {
  const edge = createHarness();
  const etag = '"as-stored"';
  edge.db = openDatabase(databaseWithoutBirthDates(etag));
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Bo Testaman", country: "Finland" }],
  ]);
  await syncSheets(edge);
  const squad = [
    { id: "1", givenName: "Alexander", familyName: "TESTAMAN", position: "F", dateOfBirth: "2007-03-14", club: "Test HC" },
  ];
  // IIHF's squad hasn't changed, so asking with its ETag would get a 304.
  edge.serve(countryPlayersUrl("FIN"), JSON.stringify({ players: squad }), { headers: { etag } });

  await syncPlayers(edge);

  const player = listed(edge).find((entry) => entry.name === "Bo Testaman");
  expect(player?.suggestions).toEqual([expect.objectContaining({ birthDate: "2007-03-14", club: "Test HC" })]);
});

test("an override settles a Pick whose squad isn't published, without being reported as outside it", async () => {
  const edge = createHarness();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" }]; // 2 goals
  await syncSheets(edge);
  await syncGame(edge, 10);

  expect(listed(edge)).toEqual([]);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.name === "Lasse Boelius")).toMatchObject({ unmatched: false, goals: 2 });

  publish(edge, "FIN");
  await syncPlayers(edge);

  expect(listed(edge).find((player) => player.name === "Lasse Boelius")).toMatchObject({
    offSquadPlayerId: "3135998",
  });
});

test("a Pick whose Team isn't a tournament Country is unmatched, not awaiting a squad that never comes", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", country: "Slovkia" }],
  ]);
  await syncSheets(edge);

  expect(listed(edge)).toEqual([expect.objectContaining({ name: "Michal Čapoš", country: "Slovkia" })]);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({ unmatched: true });
  expect(readable(renderCheck(edge))).toContain("a mistake in the sheet's Team column");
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

  const player = listed(edge).find((entry) => entry.name === "Fredik Test");

  expect(player).toMatchObject({
    name: "Fredik Test",
    picks: [{ pool: "a", draftPick: 101, handle: "duck" }],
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

  const suggested = listed(edge).find((player) => player.name === "Fredik Test");
  expect(suggested?.suggestions.map((suggestion) => suggestion.playerId)).toEqual(["3141074"]);

  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("once an override settles a Pick, it no longer appears on the check page", async () => {
  const edge = await syncTypoPick();
  expect(listed(edge).some((player) => player.name === "Fredik Test")).toBe(true);

  edge.playerOverrides = [{ country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141074" }];

  expect(listed(edge).some((player) => player.name === "Fredik Test")).toBe(false);
  const scored = getPoolLeaderboard(edge, "a").rows.flatMap((row) => row.roster);
  expect(scored.find((pick) => pick.draftPick === 101)).toMatchObject({
    unmatched: false,
    goals: 2,
    assists: 1,
    total: 3,
  });
});

test("an override naming a Player outside the Country's squad is one to check the name of", async () => {
  const edge = await syncTypoPick();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141O74" }];

  const [player] = getCheckPage(edge).checkName.filter((entry) => entry.name === "Fredik Test");

  expect(player).toMatchObject({ country: "Finland", offSquadPlayerId: "3141O74" });
  expect(player!.suggestions.map((suggestion) => suggestion.playerId)).toEqual(["3141074"]);
});

test("the check page says when IIHF was last fetched", async () => {
  const edge = createHarness();
  expect(getCheckPage(edge).updatedAt).toBeNull();

  await syncGame(edge, 10);

  expect(getCheckPage(edge).updatedAt).toEqual(new Date("2026-12-22T18:00:00Z"));
});

function renderCheck(edge: Harness) {
  return renderToString(createElement(CheckPageView, { page: getCheckPage(edge) }));
}

test("/check says which squads aren't published, and not that every Pick is matched", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const text = readable(renderCheck(edge));

  expect(text).toContain(`IIHF hasn't published the squads of ${ALL_COUNTRIES.join(", ")}.`);
  expect(text).not.toContain("Every drafted pick is matched");
  expect(text).not.toContain("Check the name");
  expect(text).not.toContain("Probably cut");
});

test("/check says every Pick is matched once none is awaiting or needs attention", async () => {
  const edge = createHarness();
  await syncPlayers(edge);

  expect(readable(renderCheck(edge))).toContain("Every drafted pick is matched.");
});

test("/check lists each Player under what to do about them, with their Picks", async () => {
  const edge = createHarness();
  serveRows(edge, "a", [
    ["Michal Čapoš", { handle: "duck", draftPick: "101", drafted: "Yes", player: "Fredik Test", country: "Finland" }],
  ]);
  edge.servePlayers("FIN", [{ id: "3141074", givenName: "Fredrik", familyName: "TEST", position: "F" }]);
  await syncSheets(edge);
  await syncPlayers(edge);

  const text = readable(renderCheck(edge));

  const checkName = text.slice(text.indexOf("Check the name"), text.indexOf("Probably cut"));
  expect(checkName).toContain("Fredik Test");
  expect(checkName).toContain("Pool A, pick 13.05, duck");
  const cut = text.slice(text.indexOf("Probably cut"), text.indexOf("Conflicts"));
  expect(cut).toContain("Nobody in that country's squad has a similar name");
  expect(cut).toContain("may need a replacement before the first game");
  expect(cut).toContain("Lasse Boelius");
  expect(cut).not.toContain("Team column");
});

test("/check's wide tables can be scrolled from the keyboard", async () => {
  const edge = createHarness();
  publish(edge, "FIN");
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" }];
  await syncSheets(edge);
  await syncPlayers(edge);

  const html = renderCheck(edge);

  expect(html).toContain('<div class="scroller" role="region" aria-label="Check the name" tabindex="0">');
  expect(html).toContain('<div class="scroller" role="region" aria-label="Probably cut" tabindex="0">');
});

test("/check gives pick numbers, and names a Goaltending Pick by its Country", async () => {
  const edge = createHarness();
  // Overall pick 12 of Pool A is barrill's Luka Radivojevič.
  serveRows(edge, "a", [["Team G Switz", { handle: "duck", draftPick: "12", drafted: "Yes" }]]);
  publish(edge, "CAN");
  await syncSheets(edge);
  await syncPlayers(edge);

  const text = readable(renderCheck(edge));

  expect(text).toContain("Pool A, pick 2.04");
  expect(text).toContain("duck: Team G Switzerland (G, Switzerland)");
  expect(text).not.toContain("Team G Switz (");
  // Overall pick 11.
  expect(text).toMatch(/Daxon Rudolph\s+D\s+Canada\s+Pool A, pick 2\.03, sprx/);
});
