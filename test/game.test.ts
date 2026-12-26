import { expect, test } from "vitest";
import { SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import type { DraftedPlayer } from "../src/pools/drafted-player.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** The 2027 schedule before the tournament, with every Pool's sheet synced. */
async function before2027(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);
  return edge;
}

/** Who drafted a Player, a Pick to a line: "a duck 50". */
const draftedBy = ({ picks }: DraftedPlayer) =>
  picks.map(({ pool, handle, draftPick }) => `${pool} ${handle} ${draftPick}`);

test("before the start, each Country lists everyone drafted from it in any Pool: F, D, G, then by how many Pools, then by name", async () => {
  const edge = await before2027();

  // Czechia v Norway.
  const { game, countries } = getGameView(edge, 1)!;

  expect(game).toMatchObject({ status: "scheduled", start: new Date("2026-12-26T18:00:00Z") });
  expect(countries!.map(({ country }) => country)).toEqual(["Czechia", "Norway"]);
  const [czechia, norway] = countries!.map(({ players }) =>
    players.map(({ name, pos, picks, total }) => [name, pos, picks.map(({ pool }) => pool).join(""), total]),
  );
  expect(czechia).toEqual([
    ["Vojtěch Čihař", "F", "abcd", 0],
    ["Adam Benák", "F", "abc", 0],
    ["Adam Novotný", "F", "abc", 0],
    ["Václav Nestrašil", "F", "abc", 0],
    ["Tomáš Poletín", "F", "bc", 0],
    ["Jakub Frolo", "F", "b", 0],
    ["Matouš Jan Kucharčík", "F", "a", 0],
    ["Vladimír Dravecký", "D", "abcd", 0],
    ["Radim Mrtka", "D", "abc", 0],
    ["Team G Czechia", "G", "abc", 0],
  ]);
  expect(norway).toEqual([
    ["Niklas Aaram-Olsen", "F", "ab", 0],
    ["Tinus Luc Koblar", "F", "ab", 0],
  ]);
});

test("a Player awaiting a squad is one row, with who drafted them in each Pool, in Pool order", async () => {
  const edge = await before2027();

  const [czechia] = getGameView(edge, 1)!.countries!;
  const row = czechia!.players.find(({ name }) => name === "Vojtěch Čihař")!;

  expect(row).toMatchObject({ matchedTo: null, unmatched: false });
  expect(draftedBy(row)).toEqual(["a tgmills 9", "b goodleftundone 2", "c tom jane 11", "d tsunkatse 5"]);
});

/** Partway through Finland v Latvia, with three Finns matched to IIHF Players who score in it. */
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

/** The Players of Game 10, as listed: Finland's, then Latvia's. */
function playersOf(edge: Harness) {
  return getGameView(edge, 10)!.countries!.flatMap(({ players }) => players);
}

/** The first of them, down to the last with any points. */
function scorers(edge: Harness) {
  return playersOf(edge)
    .filter(({ total }) => total > 0)
    .map(({ name, total }) => [name, total]);
}

test("once it starts, Players are listed by their points in the Game, then by how many Pools drafted them", async () => {
  const edge = await game10InPlay();

  expect(scorers(edge)).toEqual([
    ["Oliver Suvanto", 2],
    ["Luca Santala", 2],
    ["Max Westergard", 1],
  ]);
  expect(playersOf(edge).slice(0, 3).map(({ total }) => total)).toEqual([2, 2, 1]);
});

test("only the points scored in this Game count", async () => {
  const edge = await game10InPlay();
  const before = playersOf(edge);
  // Switzerland's 4–0 win, which no Pick in Finland v Latvia should gain from.
  await syncGame(edge, 15);

  expect(playersOf(edge)).toEqual(before);
});

test("points outrank position, and Goaltending is one line", async () => {
  const edge = await game10InPlay();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" }]; // 2 goals
  edge.serveGame(10, "regulation"); // Finland 8–0: a win and a shutout
  await syncGame(edge, 10);

  expect(playersOf(edge).slice(0, 3).map(({ name, pos, total }) => [name, pos, total])).toEqual([
    ["Lasse Boelius", "D", 2],
    ["Team G Finland", "G", 2],
    ["Matias Vanhanen", "F", 0],
  ]);
  expect(draftedBy(playersOf(edge)[1]!)).toEqual(["a barrill 37", "b zodiac 25", "c cyperone 35"]);
  expect(playersOf(edge)[1]).toMatchObject({ goals: 0, assists: 0, wins: 1, shutouts: 1 });
});

test("a goalie's goal is on their Country's Goaltending row, for that Game only", async () => {
  const edge = await game10InPlay();
  edge.playerOverrides = [];
  // Scores in Finland's Game 26 as well.
  edge.servePlayers("FIN", [{ id: "3141074", givenName: "Petteri", familyName: "RIMPINEN", position: "GK" }]);
  await syncPlayers(edge);
  await syncGame(edge, 26);

  const goaltending = playersOf(edge).filter(({ pos }) => pos === "G");

  expect(goaltending.map(({ name, goals, assists, total }) => [name, goals, assists, total])).toEqual([
    ["Team G Finland", 1, 0, 1],
    ["Team G Latvia", 0, 0, 0],
  ]);
});

test("Picks matched to one IIHF Player are one row, under the first Pool's spelling", async () => {
  const edge = await game10InPlay();
  // Pool B has him under another name altogether, and Pool C only without his accents.
  edge.playerOverrides.push({ country: "Finland", sheetName: "Ollie S", iihfPlayerId: "3140097" });
  edge.serveSheet("a", editSheetRow(fixture("sheets/a.csv"), "Oliver Suvanto", { player: "Olivér Suvanto" }));
  edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Oliver Suvanto", { player: "Ollie S" }));
  await syncSheets(edge);

  const rows = playersOf(edge).filter(({ matchedTo }) => matchedTo === "player 3140097");

  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: "Olivér Suvanto", assists: 2, total: 2 });
  expect(draftedBy(rows[0]!)).toEqual(["a sprx 38", "b juno 30", "c hannibal 33"]);
  expect(playersOf(edge).map(({ name }) => name)).not.toContain("Ollie S");
});

test.each(["awaiting a squad", "unmatched"])(
  "Picks %s are one row when their names agree as the matcher reads them, under the first Pool's spelling",
  async (state) => {
    const edge = createHarness();
    edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Lasse Boelius", { player: "lasse  Boélius (inj)" }));
    edge.serveSheet("c", editSheetRow(fixture("sheets/c.csv"), "Lasse Boelius", { player: "Lars Boelius" }));
    await syncWithGame10InPlay(edge);
    if (state === "unmatched") {
      edge.servePlayers("FIN", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
      await syncPlayers(edge);
    }

    const rows = playersOf(edge).filter(({ name }) => /Bo[eé]lius/.test(name));

    expect(rows.map((row) => [row.name, row.unmatched, draftedBy(row)])).toEqual([
      ["Lasse Boelius", state === "unmatched", ["a barrill 21", "b minnesota mayhem 45", "d barrill 8"]],
      ["Lars Boelius", state === "unmatched", ["c tom jane 27"]],
    ]);
  },
);

test("a Player's row goes by one name of its own, matched or not", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const idOf = (name: string) => playersOf(edge).find((player) => player.name === name)!.id;
  const before = idOf("Oliver Suvanto");
  edge.playerOverrides = [{ country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" }];

  expect(idOf("Oliver Suvanto")).toBe(before);
  const ids = playersOf(edge).map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("an unmatched Pick is listed under its sheet Country, marked as such", async () => {
  const edge = await game10InPlay();
  edge.servePlayers("LAT", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  expect(playersOf(edge).find(({ name }) => name === "Rudolfs Berzkalns")).toMatchObject({
    country: "Latvia",
    unmatched: true,
    total: 0,
  });
});

test("a knockout Game still to be decided has no Players to list", async () => {
  const edge = await before2027();

  expect(getGameView(edge, 21)).toMatchObject({
    game: { stage: "Relegation game", home: "A5", guest: "B5" },
    countries: null,
  });
});

test("a Country nobody drafted from still has its list, with nothing in it", async () => {
  const edge = createHarness();
  // Pool D has one Finn and no Latvian.
  await syncSheets(edge, ["d"]);
  await syncSchedule(edge);

  const { countries } = getGameView(edge, 10)!;
  expect(countries!.map(({ country, players }) => [country, players.length])).toEqual([["Finland", 1], ["Latvia", 0]]);
});

test("there's no page for a Game number that isn't on the schedule", async () => {
  const edge = await before2027();

  expect(getGameView(edge, 99)).toBeNull();
});

test("the page carries every Game in play, whichever Game it's for", async () => {
  const edge = await game10InPlay();

  const live = getGameView(edge, 10)!;
  expect(live.game).toMatchObject({ status: "inPlay", homeScore: 5, guestScore: 0, period: "2" });
  expect(live.updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  expect(live.liveGames.map(({ number }) => number)).toEqual([10]);
  // Game 15 is over.
  expect(getGameView(edge, 15)!.liveGames.map(({ number }) => number)).toEqual([10]);
});

/** The Games before and after one, as its page has them. */
function neighbours(edge: Harness, number: number): [number | null, number | null] {
  const { previousGameNumber, nextGameNumber } = getGameView(edge, number)!;
  return [previousGameNumber, nextGameNumber];
}

test("a Game is between the ones before and after it in the schedule, across a change of day", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  // Game 4 is the last of December 26, and Game 5 the first of December 27.
  expect(neighbours(edge, 4)).toEqual([3, 5]);
  expect(neighbours(edge, 5)).toEqual([4, 6]);
});

test("the first Game has none before it, and the last none after it", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  expect(neighbours(edge, 1)).toEqual([null, 2]);
  expect(neighbours(edge, 29)).toEqual([28, null]);
});

test("the Games either side go by start, whatever their numbers, then by number for equal starts", async () => {
  const edge = createHarness();
  const schedule = JSON.parse(fixture("iihf/781-schedule.json"));
  const startingAt = (number: number, dateTime: string) => {
    schedule.games.find((game: { number: number }) => game.number === number).dateTime = dateTime;
  };
  // Game 3 moves to after Game 4, and Games 7 and 8 to the same start.
  startingAt(3, "2026-12-26T22:00:00-06:00");
  startingAt(7, "2026-12-27T19:30:00-06:00");
  edge.serve(SCHEDULE_URL, JSON.stringify(schedule));
  await syncSchedule(edge);

  expect(neighbours(edge, 2)).toEqual([1, 4]);
  expect(neighbours(edge, 4)).toEqual([2, 3]);
  expect(neighbours(edge, 3)).toEqual([4, 5]);
  expect(neighbours(edge, 7)).toEqual([6, 8]);
  expect(neighbours(edge, 8)).toEqual([7, 9]);
});

test("an undecided Game has the Games either side too", async () => {
  const edge = await before2027();

  expect(neighbours(edge, 22)).toEqual([21, 23]);
});
