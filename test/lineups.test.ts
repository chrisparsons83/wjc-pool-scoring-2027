import { expect, test } from "vitest";
import { lineupsUrl, readLineups } from "../src/iihf/score-source.ts";
import { syncGame, syncLineups, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, fixture, type Harness, type PlayerEntry, syncWithGame10InPlay } from "./harness.ts";

const SUVANTO = "3140097"; // 2 assists in Finland v Latvia
const SANTALA = "3135998"; // 2 goals
const VANHANEN = "901";
const BOELIUS = "902";

const FINNS: PlayerEntry[] = [
  { id: SUVANTO, givenName: "Oliver", familyName: "SUVANTO", position: "F" },
  { id: SANTALA, givenName: "Luca", familyName: "SANTALA", position: "F" },
  { id: VANHANEN, givenName: "Matias", familyName: "VANHANEN", position: "F" },
  { id: BOELIUS, givenName: "Lasse", familyName: "BOELIUS", position: "D" },
];

/** Partway through Game 10, Finland v Latvia, with a squad published for Finland alone. */
async function finlandInPlay(): Promise<Harness> {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", FINNS);
  await syncPlayers(edge);
  return edge;
}

/** Game 1, Czechia v Norway, before it starts. */
async function beforeGame1(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);
  return edge;
}

const playersOf = (edge: Harness, country: string, game = 10) =>
  getGameView(edge, game)!.countries!.find((side) => side.country === country)!.players;

const scratched = (edge: Harness) =>
  getGameView(edge, 10)!.countries!.flatMap(({ players }) =>
    players.filter((player) => player.scratched).map(({ name }) => name),
  );

/** Which Countries' lineups the page says aren't posted. */
const awaited = (edge: Harness, game: number) =>
  getGameView(edge, game)!.countries!.filter((side) => side.awaitingLineup).map(({ country }) => country);

test("a lineup is read as each side's Country and IIHF Player ids", async () => {
  const edge = createHarness();
  edge.serve(lineupsUrl(1), fixture("iihf/lineups.json"));

  const { changed } = await readLineups({ fetch: edge.fetch, etagOf: () => null }, 1);

  expect(changed!.map(({ country, playerIds }) => [country, playerIds.length, playerIds[0]])).toEqual([
    ["Czechia", 3, "3138015"],
    ["Norway", 3, "3140485"],
  ]);
});

test("a drafted skater missing from their Country's lineup is Scratched, and listed last for it", async () => {
  const edge = await finlandInPlay();
  expect(scratched(edge)).toEqual([]);
  expect(playersOf(edge, "Finland").at(-1)!.name).toBe("Team G Finland");

  edge.serveLineups(10, { FIN: [SUVANTO, SANTALA], LAT: ["1"] });
  await syncLineups(edge, 10);

  // Not the Goaltending, the unmatched Finns, or the Latvians, whose squad isn't published.
  expect(scratched(edge)).toEqual(["Matias Vanhanen", "Lasse Boelius"]);
  expect(playersOf(edge, "Finland").slice(-3).map(({ name }) => name)).toEqual([
    "Team G Finland",
    "Matias Vanhanen",
    "Lasse Boelius",
  ]);
});

test("a skater with a point in the Game isn't Scratched, whatever the lineup says", async () => {
  const edge = await finlandInPlay();
  edge.serveLineups(10, { FIN: [VANHANEN, BOELIUS] });
  await syncLineups(edge, 10);

  expect(scratched(edge)).toEqual([]);
  expect(playersOf(edge, "Finland").slice(0, 2).map(({ total }) => total)).toEqual([2, 2]);
});

test("an override to a Player outside the Country's stored squad is never Scratched", async () => {
  const edge = await finlandInPlay();
  edge.playerOverrides = [{ country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "999" }];
  edge.serveLineups(10, { FIN: [SUVANTO, SANTALA] });
  await syncLineups(edge, 10);

  expect(scratched(edge)).toEqual(["Matias Vanhanen"]);
});

test("only this Game's lineup counts", async () => {
  const edge = await finlandInPlay();
  edge.serveLineups(26, { SWE: ["1"], FIN: [SUVANTO, SANTALA] });
  await syncLineups(edge, 26);

  expect(scratched(edge)).toEqual([]);
});

test("a changed lineup replaces the old one, and an empty side leaves what is stored", async () => {
  const edge = await finlandInPlay();
  edge.serveLineups(10, { FIN: [SUVANTO, SANTALA, BOELIUS] });
  await syncLineups(edge, 10);
  edge.serveLineups(10, { FIN: [SUVANTO, SANTALA, VANHANEN] });
  await syncLineups(edge, 10);
  expect(scratched(edge)).toEqual(["Lasse Boelius"]);

  edge.serveLineups(10, { FIN: [], LAT: ["1"] });
  await syncLineups(edge, 10);
  expect(scratched(edge)).toEqual(["Lasse Boelius"]);
});

test("a scheduled Game awaits each Country's lineup until it's posted", async () => {
  const edge = await beforeGame1();
  expect(awaited(edge, 1)).toEqual(["Czechia", "Norway"]);

  edge.serveLineups(1, { CZE: ["1"], NOR: [] });
  await syncLineups(edge, 1);
  expect(awaited(edge, 1)).toEqual(["Norway"]);
});

test("a Game in play or completed awaits no lineup", async () => {
  const edge = await finlandInPlay();
  expect(awaited(edge, 10)).toEqual([]);

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);
  expect(awaited(edge, 10)).toEqual([]);
});

test("reading a lineup doesn't make the data any fresher", async () => {
  const edge = await finlandInPlay();
  const before = getGameView(edge, 10)!.updatedAt;
  edge.setNow("2025-12-28T22:50:00Z");
  await syncLineups(edge, 10);

  expect(getGameView(edge, 10)!.updatedAt).toEqual(before);
});
