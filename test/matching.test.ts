import { expect, test } from "vitest";
import { type CountryCode, isCountryName } from "../src/games/country.ts";
import { countryPlayersUrl } from "../src/iihf/score-source.ts";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import type { PlayerOverride } from "../src/matching/player-matcher.ts";
import playerOverrides from "../src/matching/player-overrides.json";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import type { Pool } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness } from "./harness.ts";

/**
 * Has an undrafted Player in a recorded sheet drafted by `handle`, with any other changes to the
 * row. The recorded drafts use up to Draft Pick 100.
 */
function draft(
  edge: Harness,
  pool: Pool,
  player: string,
  handle: string,
  draftPick: number,
  changes: { player?: string; country?: string } = {},
) {
  edge.serveSheet(
    pool,
    editSheetRow(fixture(`sheets/${pool}.csv`), player, {
      handle,
      draftPick: String(draftPick),
      drafted: "Yes",
      ...changes,
    }),
  );
}

function pickOf(edge: Harness, pool: Pool, draftPick: number) {
  return getPoolLeaderboard(edge, pool)
    .rows.flatMap((row) => row.roster)
    .find((pick) => pick.draftPick === draftPick);
}

/**
 * Serves one Country's IIHF Players, each given as [id, given name, family name]. The ids are
 * those of scorers in the recorded Games, so a matched Pick has points.
 */
function serveIihfPlayers(edge: Harness, country: CountryCode, ...players: [string, string, string][]) {
  edge.servePlayers(
    country,
    players.map(([id, givenName, familyName]) => ({ id, givenName, familyName, position: "F" })),
  );
}

/** Stores the 2027 schedule at the first Game's start, so a read adds to the Country's squad. */
async function afterFirstGame(edge: Harness): Promise<void> {
  edge.setNow("2026-12-26T18:00:00Z");
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
}

test("a sheet name matches the IIHF Player spelled without its accents", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["900", "Michal", "CAPOS"]);

  await syncSheets(edge);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ name: "Michal Čapoš", unmatched: false, total: 0 });
});

// In recorded Game 10, Player 3135998 has two goals and no assists, and 3140097 two assists and no goals.

test("\"Alberts Smits (inj)\" and \"Alberts Smits\" both match the same Player", async () => {
  const edge = createHarness();
  draft(edge, "a", "Alberts Smits (inj)", "duck", 101);
  draft(edge, "d", "Alberts Smits", "firebug", 101);
  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITS"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  expect(pickOf(edge, "a", 101)).toMatchObject({ name: "Alberts Smits (inj)", goals: 2, assists: 0, total: 2 });
  expect(pickOf(edge, "d", 101)).toMatchObject({ name: "Alberts Smits", goals: 2, assists: 0, total: 2 });
});

test("two Players of one Country who both fit a sheet name leave the Pick unmatched", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["3135998", "Michal", "CAPOS"], ["3140097", "Michal", "ČAPOŠ"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("a Player of another Country with the same name doesn't count", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["3135998", "Michal", "CAPOS"]);
  serveIihfPlayers(edge, "CZE", ["3140097", "Michal", "CAPOS"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, assists: 0 });
});

test("hyphens match spaces, and ø, æ and å match o, ae and a", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Bjørn-Håkon Kjær", country: "Norway" });
  serveIihfPlayers(edge, "NOR", ["3135998", "Bjorn Hakon", "KJAER"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2 });
});

test("đ, ł, ß and a curly apostrophe match their plain spellings", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Đorđe Weiß", country: "Germany" });
  draft(edge, "d", "Alberts Smits", "firebug", 101, { player: "Paweł O’Brien", country: "Germany" });
  serveIihfPlayers(edge, "GER", ["900", "Dorde", "WEISS"], ["901", "Pawel", "O'BRIEN"]);

  await syncSheets(edge);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false });
  expect(pickOf(edge, "d", 101)).toMatchObject({ unmatched: false });
});

// Player 3141074 has a goal and an assist in recorded Game 10, and a goal in recorded Game 26.
test("an override fixes a typo, and the Pick gets all its past points", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Fredik Test", country: "Finland" });
  serveIihfPlayers(edge, "FIN", ["3141074", "Fredrik", "TEST"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);
  await syncGame(edge, 26);
  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });

  edge.playerOverrides = [{ country: "Finland", sheetName: "Fredik Test", iihfPlayerId: "3141074" }];

  const pick = pickOf(edge, "a", 101);
  expect(pick).toMatchObject({ name: "Fredik Test", unmatched: false, goals: 2, assists: 1, total: 3 });
});

test("an override is applied first, over what the names say", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["3140097", "Michal", "CAPOS"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  edge.playerOverrides = [{ country: "Slovakia", sheetName: "Michal Čapoš", iihfPlayerId: "3135998" }];

  expect(pickOf(edge, "a", 101)).toMatchObject({ goals: 2, assists: 0 });
});

test("an override keyed on an old spelling or another Country goes unused", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["3140097", "Michal", "CAPOS"]);
  edge.playerOverrides = [
    { country: "Slovakia", sheetName: "Michel Čapoš", iihfPlayerId: "3135998" },
    { country: "Czechia", sheetName: "Michal Čapoš", iihfPlayerId: "3135998" },
  ];
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  expect(pickOf(edge, "a", 101)).toMatchObject({ goals: 0, assists: 2 });
});

test("a name corrected in the sheet re-matches on the next syncSheets", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Michel Čapoš" });
  serveIihfPlayers(edge, "SVK", ["3135998", "Michal", "CAPOS"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);
  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });

  draft(edge, "a", "Michal Čapoš", "duck", 101);
  await syncSheets(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });
});

test("a Pick whose Country's squad isn't published is awaiting it, not unmatched", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  await syncSheets(edge);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 0, assists: 0, total: 0 });

  serveIihfPlayers(edge, "SVK", ["900", "Somebody", "ELSE"]);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("a Player IIHF removes after the first Game starts stays matched and keeps their points", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Alberts Smits", country: "Latvia" });
  await syncSheets(edge);
  await afterFirstGame(edge);
  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITS"], ["900", "Someone", "ELSE"]);
  await syncPlayers(edge);
  await syncGame(edge, 10);
  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });

  serveIihfPlayers(edge, "LAT", ["900", "Someone", "ELSE"]);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });
});

test("a Player IIHF first lists after scoring in a completed Game is matched on the next read", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Alberts Smits", country: "Latvia" });
  await syncSheets(edge);
  await afterFirstGame(edge);
  await syncGame(edge, 10);
  expect(pickOf(edge, "a", 101)).toMatchObject({ goals: 0, total: 0 });

  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITS"]);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });
});

test("a Player IIHF removes before the first Game starts is no longer stored after the next read", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Alberts Smits", country: "Latvia" });
  await syncSheets(edge);
  edge.setNow("2026-12-26T17:00:00Z");
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITS"], ["900", "Someone", "ELSE"]);
  await syncPlayers(edge);
  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, total: 0 });

  serveIihfPlayers(edge, "LAT", ["900", "Someone", "ELSE"]);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });
});

test("a Player whose details change after the first Game starts is updated, not duplicated", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101, { player: "Alberts Smits", country: "Latvia" });
  draft(edge, "d", "Alberts Smits", "firebug", 101, { player: "Alberts Smiths" });
  await syncSheets(edge);
  await afterFirstGame(edge);
  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITS"]);
  await syncPlayers(edge);
  await syncGame(edge, 10);
  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });
  expect(pickOf(edge, "d", 101)).toMatchObject({ unmatched: true, total: 0 });

  serveIihfPlayers(edge, "LAT", ["3135998", "Alberts", "SMITHS"]);
  await syncPlayers(edge);

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: true, total: 0 });
  expect(pickOf(edge, "d", 101)).toMatchObject({ unmatched: false, goals: 2, total: 2 });
});

test("an unmatched Pick scores 0 without blocking the leaderboard, and is marked unmatched", async () => {
  const edge = createHarness();
  serveIihfPlayers(edge, "FIN", ["900", "Somebody", "ELSE"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  const { rows } = getPoolLeaderboard(edge, "a");

  // Finland's Goaltending still counts for barrill.
  expect(rows[0]).toMatchObject({ rank: "1", handle: "barrill", goals: 0, assists: 0, total: 2 });
  expect(rows[0]?.roster.find((pick) => pick.name === "Lasse Boelius")).toMatchObject({
    unmatched: true,
    total: 0,
  });
});

test("a Goaltending Pick is never name-matched", async () => {
  const edge = createHarness();
  serveIihfPlayers(edge, "SUI", ["3135998", "Team G", "SWITZ"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  const goaltending = getPoolLeaderboard(edge, "a")
    .rows.flatMap((row) => row.roster)
    .find((pick) => pick.name === "Team G Switzerland");

  expect(goaltending).toMatchObject({ unmatched: false, goals: null, assists: null, total: 0 });
});

test("a Manager's goals and assists add up their skaters'", async () => {
  const edge = createHarness();
  // barrill's Picks: Boelius (Finland) and Radivojevič (Slovakia).
  serveIihfPlayers(edge, "FIN", ["3135998", "Lasse", "BOELIUS"]);
  serveIihfPlayers(edge, "SVK", ["3140097", "Luka", "RADIVOJEVIC"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  const barrill = getPoolLeaderboard(edge, "a").rows.find((row) => row.handle === "barrill");

  expect(barrill).toMatchObject({ goals: 2, assists: 2, wins: 1, shutouts: 1, total: 6 });
});

test("the drill-in lists a Roster by position, then by points", async () => {
  const edge = createHarness();
  // Chovan, drafted 53rd, goes above Brady Martin, drafted 5th, on points.
  serveIihfPlayers(edge, "SVK", ["3135998", "Ján", "CHOVAN"], ["3140097", "Luka", "RADIVOJEVIC"]);
  await syncSheets(edge);
  await syncPlayers(edge);
  await syncGame(edge, 10);

  const barrill = getPoolLeaderboard(edge, "a").rows.find((row) => row.handle === "barrill")!;

  expect(barrill.roster.map(({ name, total }) => [name, total])).toEqual([
    ["Ján Chovan", 2],
    ["Brady Martin", 0],
    ["Cole McKinney", 0],
    ["Cullen Potter", 0],
    ["Rudolfs Berzkalns", 0],
    ["Luka Radivojevič", 2],
    ["Lasse Boelius", 0],
    ["Team G Finland", 2],
  ]);
});

test("a Country whose Players aren't published yet doesn't hold back the others", async () => {
  const edge = createHarness();
  draft(edge, "a", "Michal Čapoš", "duck", 101);
  serveIihfPlayers(edge, "SVK", ["3135998", "Michal", "CAPOS"]);
  edge.serve(countryPlayersUrl("CAN"), "", { status: 404 });
  await syncSheets(edge);

  await expect(syncPlayers(edge)).rejects.toThrow("teams/CAN/roster: HTTP 404");

  expect(pickOf(edge, "a", 101)).toMatchObject({ unmatched: false });
});

test("\"Updated\" doesn't move when only the Countries' Players are read", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await syncPlayers(edge);
  expect(getPoolLeaderboard(edge, "a").updatedAt).toBeNull();

  await syncGame(edge, 10);
  edge.setNow("2026-12-22T19:00:00Z");
  await syncPlayers(edge);

  expect(getPoolLeaderboard(edge, "a").updatedAt).toEqual(new Date("2026-12-22T18:00:00Z"));
});

// A misspelled Country would leave its entry silently unused.
test("every entry in the override file names a Country", () => {
  const entries = playerOverrides as PlayerOverride[];

  expect(entries.filter((entry) => !isCountryName(entry.country))).toEqual([]);
});

test("the override file has exactly the eight confirmed matches", () => {
  expect(playerOverrides).toEqual([
    { country: "Czechia", sheetName: "Matouš Jan Kucharčík", iihfPlayerId: "3140595" },
    { country: "Latvia", sheetName: "Leonards Aleksandrs Grundmanis", iihfPlayerId: "3143503" },
    { country: "Norway", sheetName: "Alexander Moltu Kiønig", iihfPlayerId: "3140486" },
    { country: "Norway", sheetName: "Axel Eker Christoffersen", iihfPlayerId: "3140708" },
    { country: "Norway", sheetName: "Jonas Frostestad Gulbrandsen", iihfPlayerId: "3142295" },
    { country: "Norway", sheetName: "Phillip Tollefsen", iihfPlayerId: "3142281" },
    { country: "Norway", sheetName: "Romeo Edvardsen Sørensen", iihfPlayerId: "3140501" },
    { country: "Sweden", sheetName: "Victor Klingsell", iihfPlayerId: "3140448" },
  ]);
});
