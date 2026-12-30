import { expect, test } from "vitest";
import { syncGame, syncGroupTables, syncLineups, syncPlayers } from "../src/iihf/sync-iihf.ts";
import { getCountriesView } from "../src/pools/countries-view.ts";
import { type CountryRow, getCountryView } from "../src/pools/country-view.ts";
import { countryCodeIn, countryPath } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import {
  createHarness,
  editSheetRow,
  fixture,
  type Harness,
  type PlayerEntry,
  serveResults,
  syncWithGame10InPlay,
} from "./harness.ts";

const SANTALA = "3135998"; // 2 goals in Finland v Latvia
const SUVANTO = "3140097"; // 2 assists
const WESTERGARD = "3141074"; // a goal

/** Finland's squad, with the last of its three scorers someone nobody drafted. */
const FINNS: PlayerEntry[] = [
  { id: "1", givenName: "Petteri", familyName: "RIMPINEN", position: "GK" },
  { id: "2", givenName: "Aku", familyName: "KOSKENVUO", position: "GK" },
  { id: "3", givenName: "Ville", familyName: "ÄIJÄLÄ", position: "D" },
  { id: "4", givenName: "Arttu", familyName: "AALTO", position: "D" },
  { id: "5", givenName: "Matias", familyName: "VANHANEN", position: "F" },
  { id: SANTALA, givenName: "Luca", familyName: "SANTALA", position: "F" },
  { id: SUVANTO, givenName: "Oliver", familyName: "SUVANTO", position: "F" },
  { id: WESTERGARD, givenName: "Mikko", familyName: "O'BRIEN-HAKALA", position: "F" },
];

/** Partway through Finland v Latvia, with the given squad published. The schedule has Finland's Game 26 completed. */
async function finlandInPlay(squad: PlayerEntry[] = FINNS): Promise<Harness> {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", squad);
  await syncPlayers(edge);
  return edge;
}

const finland = (edge: Harness) => getCountryView(edge, "FIN");
const row = (edge: Harness, name: string) => finland(edge).players.find((player) => player.name === name)!;
/** Who drafted a Player, a Pick to a line: "a duck 50". */
const draftedBy = ({ picks }: CountryRow) => picks.map(({ pool, handle, draftPick }) => `${pool} ${handle} ${draftPick}`);
const figures = ({ gamesPlayed, goals, assists, wins, shutouts, total }: CountryRow) => [
  gamesPlayed,
  goals,
  assists,
  wins,
  shutouts,
  total,
];

test("each Country has one address, its IIHF code in lower case", () => {
  expect(countryPath("CAN")).toBe("/country/can");
  expect(countryCodeIn("can")).toBe("CAN");
  // "ſ" in capitals is "S".
  for (const address of ["CAN", "Can", "xyz", "den", "", "ſui", "constructor"]) expect(countryCodeIn(address)).toBeNull();
});

test("a squad is listed as skaters by points, F, D, then name, then drafted skaters not in it, Goaltending and goalies", async () => {
  const edge = await finlandInPlay();
  // Rimpinen has an assist, and so comes ahead of Koskenvuo.
  const game = JSON.parse(fixture("iihf/in-play.json"));
  const events = JSON.parse(fixture("iihf/in-play-events.json"));
  const goal = events.events.find((event: any) => event.playerId === SANTALA);
  goal.assistIds = [...(goal.assistIds ?? []).filter((id: string) => id !== SUVANTO), "1"];
  edge.serveGame(10, { game, events });
  await syncGame(edge, 10);

  const { players } = finland(edge);
  const listed = players.map(({ name, pos }) => `${pos} ${name}`);

  expect(listed.slice(0, 6)).toEqual([
    "F Luca Santala",
    "F Mikko O'Brien-Hakala",
    "F Oliver Suvanto",
    "F Matias Vanhanen",
    "D Arttu Aalto",
    "D Ville Äijälä",
  ]);
  const others = players.slice(6, -3);
  expect(others.length).toBeGreaterThan(1);
  expect(others.every(({ unmatched, picks, pos }) => unmatched && picks.length > 0 && pos !== "G")).toBe(true);
  // F before D, and then by name.
  const names = others.map(({ pos, name }) => `${pos === "F" ? 0 : 1} ${name}`);
  expect(names).toEqual(names.toSorted(new Intl.Collator("en").compare));
  expect(listed.slice(-3)).toEqual(["G Team G Finland", "G Petteri Rimpinen", "G Aku Koskenvuo"]);
});

test("a Player drafted in several Pools is one row with each Pool's Pick, under the first Pool's spelling and position", async () => {
  const edge = createHarness();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Ollie S", iihfPlayerId: SUVANTO }];
  edge.serveSheet("a", editSheetRow(fixture("sheets/a.csv"), "Oliver Suvanto", { player: "Olivér Suvanto", pos: "D" }));
  edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Oliver Suvanto", { player: "Ollie S" }));
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", FINNS);
  await syncPlayers(edge);

  const rows = finland(edge).players.filter(({ matchedTo }) => matchedTo === `player ${SUVANTO}`);

  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: "Olivér Suvanto", pos: "D", assists: 2, total: 2 });
  expect(draftedBy(rows[0]!)).toEqual(["a sprx 38", "b juno 30", "c hannibal 33"]);
});

test("an undrafted Player goes by IIHF's name in ordinary case, with nobody who drafted them", async () => {
  const edge = await finlandInPlay();

  expect(row(edge, "Mikko O'Brien-Hakala")).toMatchObject({ pos: "F", picks: [], unmatched: false, goals: 1, total: 1 });
});

test("an undrafted skater's GP, G and A follow the same rules as a drafted one's", async () => {
  const edge = await finlandInPlay();
  const drafted = () => figures(row(edge, "Oliver Suvanto"));
  const undrafted = () => figures(row(edge, "Mikko O'Brien-Hakala"));
  // With no lineup, a point in the Game in progress is what says they played.
  expect(drafted()).toEqual([1, 0, 2, null, null, 2]);
  expect(undrafted()).toEqual([1, 1, 0, null, null, 1]);
  expect(figures(row(edge, "Arttu Aalto"))).toEqual([0, 0, 0, null, null, 0]);

  // Dressed for a Game without a point in it.
  edge.serveLineups(10, { FIN: ["4", "5"] });
  await syncLineups(edge, 10);
  expect(figures(row(edge, "Arttu Aalto"))[0]).toBe(1);
  expect(figures(row(edge, "Matias Vanhanen"))[0]).toBe(1);

  // Figures are for the whole tournament: Game 26 adds to Game 10's.
  edge.serveLineups(26, { SWE: [], FIN: [SUVANTO, WESTERGARD, "4"] });
  await syncLineups(edge, 26);
  expect([drafted()[0], undrafted()[0], figures(row(edge, "Arttu Aalto"))[0]]).toEqual([2, 2, 2]);
});

test("a goalie's goals and assists are in their own row and the Goaltending's, with no GP, W, SO or Managers of their own", async () => {
  // The scorer of one goal is a goalie.
  const edge = await finlandInPlay([
    { id: WESTERGARD, givenName: "Petteri", familyName: "RIMPINEN", position: "GK" },
    { id: "2", givenName: "Aku", familyName: "KOSKENVUO", position: "GK" },
  ]);
  edge.serveLineups(10, { FIN: [WESTERGARD, "2"] });
  await syncLineups(edge, 10);
  edge.serveGame(10, "regulation"); // 8–0
  await syncGame(edge, 10);

  const goaltending = row(edge, "Team G Finland");
  const goalie = row(edge, "Petteri Rimpinen");

  const { goals, assists } = goalie;
  expect(goals).toBeGreaterThan(0);
  expect(figures(goalie)).toEqual([null, goals, assists, null, null, goals + assists]);
  // Both of Finland's Games that have started, and a win and a shutout in Game 10.
  expect(figures(goaltending)).toEqual([2, goals, assists, 1, 1, goals + assists + 2]);
  expect(figures(row(edge, "Aku Koskenvuo"))).toEqual([null, 0, 0, null, null, 0]);
  expect(draftedBy(goaltending)).toEqual(["a barrill 37", "b zodiac 25", "c cyperone 35"]);
  expect(goalie.picks).toEqual([]);
});

test("a Country's Goaltending is listed even if nobody drafted it", async () => {
  const edge = createHarness();
  await serveResults(edge, 1);

  // No sheet is synced, and no squad.
  expect(getCountryView(edge, "CZE").players).toMatchObject([{ name: "Team G Czechia", pos: "G", picks: [], gamesPlayed: 1 }]);
});

test("a Country whose squad isn't published lists its drafted skaters, looking ordinary, and its Goaltending", async () => {
  const edge = await finlandInPlay([]);

  const view = finland(edge);

  expect(view.isSquadPublished).toBe(false);
  expect(view.players.at(-1)).toMatchObject({ name: "Team G Finland" });
  const skaters = view.players.slice(0, -1);
  expect(skaters.length).toBeGreaterThan(3);
  for (const skater of skaters) expect(skater).toMatchObject({ unmatched: false, matchedTo: null, gamesPlayed: 0 });
  expect(draftedBy(row(edge, "Lasse Boelius"))).toEqual(["a barrill 21", "b minnesota mayhem 45", "c tom jane 27", "d barrill 8"]);

  edge.servePlayers("FIN", FINNS);
  await syncPlayers(edge);
  expect(finland(edge).isSquadPublished).toBe(true);
});

test("a squad's namesakes are a row each, which no other row shares its id with", async () => {
  const edge = await finlandInPlay([
    ...FINNS,
    { id: "50", givenName: "Lasse", familyName: "BOELIUS", position: "D" },
    { id: "51", givenName: "Lasse", familyName: "BOELIUS", position: "F" },
  ]);

  const { players } = finland(edge);

  // The two in the squad, and the Pick that could be of either.
  expect(players.filter(({ name }) => name === "Lasse Boelius")).toHaveLength(3);
  expect(new Set(players.map(({ id }) => id)).size).toBe(players.length);
});

test("a Player an override takes from another Country's squad is on both Countries' pages, each time with who drafted them", async () => {
  const edge = await finlandInPlay();
  edge.servePlayers("LAT", [{ id: "70", givenName: "Lasse", familyName: "BOELIUS", position: "D" }]);
  await syncPlayers(edge);
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "70" }];

  const drafted = ["a barrill 21", "b minnesota mayhem 45", "c tom jane 27", "d barrill 8"];
  expect(draftedBy(row(edge, "Lasse Boelius"))).toEqual(drafted);
  const [latvian] = getCountryView(edge, "LAT").players;
  expect(latvian).toMatchObject({ name: "Lasse Boelius" });
  expect(draftedBy(latvian!)).toEqual(drafted);
});

test("a Country has its place in its Group once a table is stored, and is Out once Eliminated", async () => {
  const edge = createHarness();
  await serveResults(edge, 20);
  expect(getCountryView(edge, "CAN")).toMatchObject({ country: "Canada", place: null, eliminated: false });

  await syncGroupTables(edge);
  expect(getCountryView(edge, "CAN").place).toEqual({ group: "B", rank: 2 });

  // Germany beats Latvia in the Relegation game.
  await serveResults(edge, 21);
  expect(getCountryView(edge, "LAT")).toMatchObject({ place: { group: "B", rank: 5 }, eliminated: true });
});

test("the Countries page has both Group tables, and who's Eliminated", async () => {
  const edge = createHarness();
  await serveResults(edge, 21);
  expect(getCountriesView(edge).groups).toEqual([]);

  await syncGroupTables(edge);
  const { groups } = getCountriesView(edge);

  expect(groups.map(({ group, rows }) => [group, rows.length])).toEqual([["A", 5], ["B", 5]]);
  const rows = groups.flatMap(({ rows }) => rows);
  expect(rows.slice(5, 7)).toMatchObject([{ rank: 1, country: "Czechia" }, { rank: 2, country: "Canada" }]);
  expect(rows.filter(({ eliminated }) => eliminated).map(({ country }) => country)).toEqual(["Germany", "Latvia"]);
});

test("neither page refreshes itself at any other time than the schedule does", async () => {
  const edge = createHarness();
  await serveResults(edge, 3);
  await syncSheets(edge);

  // Game 4's start.
  const { refreshFrom } = getCountriesView(edge);
  expect(refreshFrom).not.toBeNull();
  expect(getCountryView(edge, "CAN").refreshFrom).toEqual(refreshFrom);
});
