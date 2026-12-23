import { expect, test } from "vitest";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolGame } from "../src/pools/pool-game.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** The 2027 schedule before the tournament, with every Pool's sheet synced. */
async function before2027(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);
  return edge;
}

test("before the start, Managers are listed by their Picks in the Game, ties by Handle, and the rest in the footer", async () => {
  const edge = await before2027();

  // Czechia v Norway.
  const { stake } = getPoolGame(edge, "a", 1)!;

  expect(stake!.managers.map(({ handle, picks }) => [handle, picks.length])).toEqual([
    ["2slow", 2],
    ["bobrovsky", 2],
    ["sprx", 2],
    ["tgmills", 2],
    ["christhrowsrocks", 1],
    ["nickfrompitt", 1],
  ]);
  expect(stake!.noPicks).toEqual(["barrill", "duck"]);
});

test("before the start, a Manager's Picks are listed F, D, G on zeros", async () => {
  const edge = await before2027();

  const { game, stake } = getPoolGame(edge, "a", 1)!;

  expect(game).toMatchObject({ status: "scheduled", start: new Date("2026-12-26T18:00:00Z") });
  // bobrovsky drafted Czechia's Goaltending before the defender.
  const bobrovsky = stake!.managers.find(({ handle }) => handle === "bobrovsky")!;
  expect(bobrovsky.points).toBe(0);
  expect(bobrovsky.picks.map(({ name, goals, wins, total }) => [name, goals, wins, total])).toEqual([
    ["Radim Mrtka", 0, null, 0],
    ["Czechia Goaltending", null, 0, 0],
  ]);
});

/** Pool A partway through Finland v Latvia, with three Finns matched to IIHF Players who score in it. */
async function game10InPlay(): Promise<Harness> {
  const edge = createHarness();
  edge.playerOverrides = [
    { country: "Finland", sheetName: "Luca Santala", iihfPlayerId: "3135998" }, // duck's: 2 goals
    { country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" }, // sprx's: 2 assists
    { country: "Finland", sheetName: "Max Westergard", iihfPlayerId: "3141074" }, // christhrowsrocks's: a goal
  ];
  await syncWithGame10InPlay(edge);
  return edge;
}

/** Each Manager in the Game with what they've scored in it. */
function standings(edge: Harness) {
  return getPoolGame(edge, "a", 10)!.stake!.managers.map(({ handle, points }) => [handle, points]);
}

/** One Manager's Picks in Game 10, as listed. */
function picksOf(edge: Harness, manager: string) {
  return getPoolGame(edge, "a", 10)!.stake!.managers.find(({ handle }) => handle === manager)!.picks;
}

test("once it starts, Managers are listed by their points in the Game, ties by Handle", async () => {
  const edge = await game10InPlay();

  // barrill has the most Picks in it, and nothing yet.
  expect(standings(edge)).toEqual([
    ["duck", 2],
    ["sprx", 2],
    ["christhrowsrocks", 1],
    ["barrill", 0],
  ]);
});

test("only the points scored in this Game count", async () => {
  const edge = await game10InPlay();
  // Switzerland's 4–0 win, which would give sprx's Team G Switz 2.
  await syncGame(edge, 15);

  expect(standings(edge)[1]).toEqual(["sprx", 2]);
  expect(picksOf(edge, "sprx").map(({ name, total }) => [name, total])).toEqual([
    ["Oliver Suvanto", 2],
    ["Matias Vanhanen", 0],
  ]);
});

test("a Manager's Picks are listed by points, then F, D, G, with Goaltending as one line", async () => {
  const edge = await game10InPlay();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" }]; // 2 goals
  edge.serveGame(10, "regulation"); // Finland 8–0: a win and a shutout
  await syncGame(edge, 10);

  expect(picksOf(edge, "barrill").map(({ name, pos, total }) => [name, pos, total])).toEqual([
    ["Lasse Boelius", "D", 2],
    ["Finland Goaltending", "G", 2],
    ["Rudolfs Berzkalns", "F", 0],
  ]);
  expect(picksOf(edge, "barrill")[1]).toMatchObject({ goals: null, assists: null, wins: 1, shutouts: 1 });
});

test("an unmatched Pick is listed under its sheet Country, marked as such", async () => {
  const edge = await game10InPlay();

  expect(picksOf(edge, "barrill").find(({ name }) => name === "Rudolfs Berzkalns")).toMatchObject({
    country: "Latvia",
    unmatched: true,
    total: 0,
  });
});

test("a knockout Game still to be decided has nothing of the Pool's to list", async () => {
  const edge = await before2027();

  expect(getPoolGame(edge, "a", 21)).toMatchObject({
    game: { stage: "Relegation game", home: "A5", guest: "B5" },
    stake: null,
  });
});

test("there's no page for a Game number that isn't on the schedule", async () => {
  const edge = await before2027();

  expect(getPoolGame(edge, "a", 99)).toBeNull();
});

test("the page is live only while its own Game is in play", async () => {
  const edge = await game10InPlay();

  const live = getPoolGame(edge, "a", 10)!;
  expect(live.game).toMatchObject({ status: "inPlay", homeScore: 5, guestScore: 0, period: "2" });
  expect(live.updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  expect(live.liveGames.map(({ number }) => number)).toEqual([10]);
  // Game 15 is over, so another Game being in play changes nothing on its page.
  expect(getPoolGame(edge, "a", 15)!.liveGames).toEqual([]);
});
