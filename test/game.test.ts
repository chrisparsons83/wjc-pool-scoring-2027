import { expect, test } from "vitest";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolGame, type PoolGame } from "../src/pools/pool-game.ts";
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

test("before the start, Picks are listed F, D, G, then by draft number, each with its Manager, a list for each Country", async () => {
  const edge = await before2027();

  // Czechia v Norway.
  const { game, picksByCountry } = getPoolGame(edge, "a", 1)!;

  expect(game).toMatchObject({ status: "scheduled", start: new Date("2026-12-26T18:00:00Z") });
  expect(picksByCountry!.map(({ country }) => country)).toEqual(["Czechia", "Norway"]);
  const [czechia, norway] = picksByCountry!.map(({ picks }) =>
    picks.map(({ name, pos, handle, total }) => [name, pos, handle, total]),
  );
  expect(czechia).toEqual([
    ["Adam Benák", "F", "tgmills", 0],
    ["Vojtěch Čihař", "F", "tgmills", 0],
    ["Adam Novotný", "F", "christhrowsrocks", 0],
    ["Václav Nestrašil", "F", "2slow", 0],
    ["Matouš Jan Kucharčík", "F", "sprx", 0],
    ["Vladimír Dravecký", "D", "sprx", 0],
    ["Radim Mrtka", "D", "bobrovsky", 0],
    ["Team G Czechia", "G", "bobrovsky", 0],
  ]);
  expect(norway).toEqual([
    ["Tinus Luc Koblar", "F", "2slow", 0],
    ["Niklas Aaram-Olsen", "F", "nickfrompitt", 0],
  ]);
});

/** Pool A partway through Finland v Latvia, with three Finns matched to IIHF Players who score in it. */
async function game10InPlay(): Promise<Harness> {
  const edge = createHarness();
  edge.playerOverrides = [
    { country: "Finland", sheetName: "Luca Santala", iihfPlayerId: "3135998" }, // 2 goals
    { country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" }, // 2 assists
    { country: "Finland", sheetName: "Max Westergard", iihfPlayerId: "3141074" }, // a goal
  ];
  await syncWithGame10InPlay(edge);
  return edge;
}

/** Pool A's Picks in Game 10, as listed: Finland's, then Latvia's. */
function picksOf(edge: Harness) {
  return getPoolGame(edge, "a", 10)!.picksByCountry!.flatMap(({ picks }) => picks);
}

/** The first of them, down to the last with any points. */
function scorers(edge: Harness) {
  return picksOf(edge)
    .filter(({ total }) => total > 0)
    .map(({ name, handle, total }) => [name, handle, total]);
}

test("once it starts, Picks are listed by their points in the Game, whoever drafted them", async () => {
  const edge = await game10InPlay();

  expect(scorers(edge)).toEqual([
    ["Oliver Suvanto", "sprx", 2],
    ["Luca Santala", "duck", 2],
    ["Max Westergard", "christhrowsrocks", 1],
  ]);
  expect(picksOf(edge).slice(0, 3).map(({ total }) => total)).toEqual([2, 2, 1]);
});

test("only the points scored in this Game count", async () => {
  const edge = await game10InPlay();
  const before = picksOf(edge);
  // Switzerland's 4–0 win, which no Pick in Finland v Latvia should gain from.
  await syncGame(edge, 15);

  expect(picksOf(edge)).toEqual(before);
});

test("points outrank position, and Goaltending is one line", async () => {
  const edge = await game10InPlay();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" }]; // 2 goals
  edge.serveGame(10, "regulation"); // Finland 8–0: a win and a shutout
  await syncGame(edge, 10);

  expect(picksOf(edge).slice(0, 3).map(({ name, pos, total }) => [name, pos, total])).toEqual([
    ["Lasse Boelius", "D", 2],
    ["Team G Finland", "G", 2],
    ["Matias Vanhanen", "F", 0],
  ]);
  expect(picksOf(edge)[1]).toMatchObject({ handle: "barrill", goals: null, assists: null, wins: 1, shutouts: 1 });
});

test("an unmatched Pick is listed under its sheet Country, marked as such", async () => {
  const edge = await game10InPlay();
  edge.servePlayers("LAT", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  expect(picksOf(edge).find(({ name }) => name === "Rudolfs Berzkalns")).toMatchObject({
    handle: "barrill",
    country: "Latvia",
    unmatched: true,
    total: 0,
  });
});

test("a knockout Game still to be decided has nothing of the Pool's to list", async () => {
  const edge = await before2027();

  expect(getPoolGame(edge, "a", 21)).toMatchObject({
    game: { stage: "Relegation game", home: "A5", guest: "B5" },
    picksByCountry: null,
  });
});

test("a Country nobody in the Pool drafted from still has its list, with nothing in it", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await syncSchedule(edge);

  // Pool B has nobody from Latvia but its Goaltending, and Pool D nobody at all.
  const count = ({ picksByCountry }: PoolGame) => picksByCountry!.map(({ country, picks }) => [country, picks.length]);
  expect(count(getPoolGame(edge, "b", 10)!)).toEqual([["Finland", 8], ["Latvia", 1]]);
  expect(count(getPoolGame(edge, "d", 10)!)[1]).toEqual(["Latvia", 0]);
});

test("there's no page for a Game number that isn't on the schedule", async () => {
  const edge = await before2027();

  expect(getPoolGame(edge, "a", 99)).toBeNull();
});

test("the page carries every Game in play, whichever Game it's for", async () => {
  const edge = await game10InPlay();

  const live = getPoolGame(edge, "a", 10)!;
  expect(live.game).toMatchObject({ status: "inPlay", homeScore: 5, guestScore: 0, period: "2" });
  expect(live.updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  expect(live.liveGames.map(({ number }) => number)).toEqual([10]);
  // Game 15 is over.
  expect(getPoolGame(edge, "a", 15)!.liveGames.map(({ number }) => number)).toEqual([10]);
});
