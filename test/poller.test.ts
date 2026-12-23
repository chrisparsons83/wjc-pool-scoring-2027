import { expect, test } from "vitest";
import { COUNTRIES, type CountryCode } from "../src/games/country.ts";
import { countryPlayersUrl, gameUrls, SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { createPoller, type Poller } from "../src/poller/poller.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import { createHarness, type GamePayloads, type Harness, recordedGame } from "./harness.ts";

const SHEETS = Object.values(SHEET_URLS).flatMap(({ playerList, draftboard }) => [playerList, draftboard]);
const COUNTRY_CODES = Object.keys(COUNTRIES) as CountryCode[];
const PLAYER_LISTS = COUNTRY_CODES.map(countryPlayersUrl);

const quiet = { log: () => {}, error: () => {} };

/** A harness on the 2027 schedule, whose Game 1 starts on Dec 26 at 18:00 UTC. */
function beforeTheTournament(): { edge: Harness; poller: Poller } {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  return { edge, poller: createPoller(edge, quiet) };
}

/** Exactly what one tick at this time fetches, in any order. */
async function fetchesAt({ edge, poller }: { edge: Harness; poller: Poller }, iso: string): Promise<string[]> {
  edge.setNow(iso);
  edge.requests.length = 0;
  await poller.tick();
  return edge.requests.toSorted();
}

function only(...urls: (string | string[])[]): string[] {
  return urls.flat().toSorted();
}

test("before the first Game the schedule and Players are read hourly and the sheets every 15 minutes", async () => {
  const run = beforeTheTournament();

  expect(await fetchesAt(run, "2026-12-24T00:00:00Z")).toEqual(only(SCHEDULE_URL, PLAYER_LISTS, SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:05:00Z")).toEqual([]);
  expect(await fetchesAt(run, "2026-12-24T00:10:00Z")).toEqual([]);
  expect(await fetchesAt(run, "2026-12-24T00:15:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:30:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:45:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T01:00:00Z")).toEqual(only(SCHEDULE_URL, PLAYER_LISTS, SHEETS));
});

test("a tick that comes a few seconds early still does what's due", async () => {
  const run = beforeTheTournament();
  await fetchesAt(run, "2026-12-24T00:00:00Z");

  expect(await fetchesAt(run, "2026-12-24T00:14:59Z")).toEqual(only(SHEETS));
});

const isSheet = (url: string) => SHEETS.includes(url);

test("the sheets are read right up to the first puck drop and never after", async () => {
  const run = beforeTheTournament();

  expect((await fetchesAt(run, "2026-12-26T17:45:00Z")).filter(isSheet)).toEqual(only(SHEETS));
  for (const iso of ["2026-12-26T18:00:00Z", "2026-12-26T18:15:00Z", "2026-12-27T09:00:00Z"]) {
    expect((await fetchesAt(run, iso)).filter(isSheet)).toEqual([]);
  }
});

const isPlayerList = (url: string) => PLAYER_LISTS.includes(url);

/** One Player for every Country, so none is left to read. */
function servePlayersForAll(edge: Harness): void {
  for (const country of COUNTRY_CODES) {
    edge.servePlayers(country, [{ id: `${country}-1`, givenName: "A", familyName: "PLAYER", position: "F" }]);
  }
}

test("after the first puck drop the Player lists are read only until every Country has one", async () => {
  const run = beforeTheTournament();

  // IIHF has listed no Players yet.
  expect((await fetchesAt(run, "2026-12-27T09:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
  servePlayersForAll(run.edge);
  expect((await fetchesAt(run, "2026-12-27T10:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
  expect((await fetchesAt(run, "2026-12-27T11:00:00Z")).filter(isPlayerList)).toEqual([]);
});

const isGame = (url: string) => url.includes("/games/");
const GAME_1 = Object.values(gameUrls(1));

async function gameFetchesAt(run: { edge: Harness; poller: Poller }, iso: string): Promise<string[]> {
  return (await fetchesAt(run, iso)).filter(isGame);
}

async function game1FetchesAt(run: { edge: Harness; poller: Poller }, iso: string): Promise<string[]> {
  return (await fetchesAt(run, iso)).filter((url) => GAME_1.includes(url));
}

/** A recorded Game moved to Game 1's number and start. */
function asGame1(recording: string): GamePayloads {
  const payloads = recordedGame(recording);
  Object.assign(payloads.game, { number: 1, dateTime: "2026-12-26T12:00:00-06:00" });
  return payloads;
}

test("a live Game is fetched on every tick from its scheduled start until it's completed", async () => {
  const run = beforeTheTournament();
  const at = (time: string) => gameFetchesAt(run, `2026-12-26T${time}Z`);

  run.edge.serveGame(1, asGame1("scheduled"));
  expect(await at("17:55:00")).toEqual([]);
  // Due to start, though IIHF doesn't say it has yet.
  expect(await at("18:00:00")).toEqual(only(GAME_1));
  run.edge.serveGame(1, asGame1("in-play"));
  expect(await at("18:05:00")).toEqual(only(GAME_1));
  expect(await at("18:10:00")).toEqual(only(GAME_1));
  run.edge.serveGame(1, asGame1("regulation"));
  expect(await at("18:15:00")).toEqual(only(GAME_1));
  expect(await at("18:20:00")).toEqual([]);
});

test("a Game the schedule already has as completed is still fetched for its stats", async () => {
  // Started with the four completed Games of the 2026 tournament, none of them fetched yet.
  const edge = createHarness();
  const run = { edge, poller: createPoller(edge, quiet) };

  expect(await gameFetchesAt(run, "2026-12-22T18:00:00Z")).toEqual(
    only([6, 10, 15, 26].flatMap((number) => Object.values(gameUrls(number)))),
  );
  expect(await gameFetchesAt(run, "2026-12-22T18:05:00Z")).toEqual([]);
});

test("a failing fetch is logged, holds nothing else back, and doesn't count as a fetch", async () => {
  const errors: string[] = [];
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  const poller = createPoller(edge, { log: () => {}, error: (message) => void errors.push(String(message)) });
  const run = { edge, poller };
  edge.serveGame(1, asGame1("in-play"));
  await fetchesAt(run, "2026-12-26T18:00:00Z");
  errors.length = 0;

  for (const url of GAME_1) edge.serve(url, "The request is blocked.", { status: 403 });
  expect(await fetchesAt(run, "2026-12-26T18:05:00Z")).toEqual(only(GAME_1));

  expect(getPoolLeaderboard({ ...edge, playerOverrides: [] }, "a").updatedAt).toEqual(new Date("2026-12-26T18:00:00Z"));
  expect(errors).toEqual([expect.stringContaining("HTTP 403")]);
});

test("a schedule, Player list or sheet that can't be read doesn't stop the live Game being fetched", async () => {
  const run = beforeTheTournament();
  await fetchesAt(run, "2026-12-26T17:45:00Z");
  run.edge.serveGame(1, asGame1("in-play"));
  for (const url of [SCHEDULE_URL, ...PLAYER_LISTS, ...SHEETS]) run.edge.serve(url, "Nope", { status: 500 });

  expect((await fetchesAt(run, "2026-12-26T18:45:00Z")).filter(isGame)).toEqual(only(GAME_1));
});

/** Game 1, seen completed by the tick at 19:00 on Dec 26. Game 2 starts at 20:30. */
async function afterGame1(): Promise<{ edge: Harness; poller: Poller }> {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("regulation"));
  await fetchesAt(run, "2026-12-26T19:00:00Z");
  return run;
}

test("a completed Game is fetched exactly once more, an hour after it ends", async () => {
  const run = await afterGame1();

  expect(await game1FetchesAt(run, "2026-12-26T19:05:00Z")).toEqual([]);
  expect(await game1FetchesAt(run, "2026-12-26T19:55:00Z")).toEqual([]);
  expect(await game1FetchesAt(run, "2026-12-26T20:00:00Z")).toEqual(only(GAME_1));
  for (const iso of ["2026-12-26T20:05:00Z", "2026-12-26T21:00:00Z", "2026-12-28T00:00:00Z"]) {
    expect(await game1FetchesAt(run, iso)).toEqual([]);
  }
});

test("a restarted poller still re-fetches a completed Game once", async () => {
  const run = await afterGame1();
  const restarted = () => ({ edge: run.edge, poller: createPoller(run.edge, quiet) });

  expect(await game1FetchesAt(restarted(), "2026-12-26T19:30:00Z")).toEqual([]);
  expect(await game1FetchesAt(restarted(), "2026-12-26T20:30:00Z")).toEqual(only(GAME_1));
  expect(await game1FetchesAt(restarted(), "2026-12-26T21:30:00Z")).toEqual([]);
});

test("a correction re-fetch that fails is tried again an hour later", async () => {
  const run = await afterGame1();
  for (const url of GAME_1) run.edge.serve(url, "Nope", { status: 500 });

  expect(await game1FetchesAt(run, "2026-12-26T20:00:00Z")).toEqual(only(GAME_1));
  run.edge.serveGame(1, asGame1("regulation"));
  expect(await game1FetchesAt(run, "2026-12-26T20:05:00Z")).toEqual([]);
  expect(await game1FetchesAt(run, "2026-12-26T20:55:00Z")).toEqual([]);
  expect(await game1FetchesAt(run, "2026-12-26T21:00:00Z")).toEqual(only(GAME_1));
  expect(await game1FetchesAt(run, "2026-12-26T21:05:00Z")).toEqual([]);
});

test("between Games, with nothing due, a tick calls nobody", async () => {
  const run = await afterGame1();
  servePlayersForAll(run.edge);
  // The correction re-fetch, then the last Player list read, for Countries that had none.
  await fetchesAt(run, "2026-12-26T20:00:00Z");

  expect(await fetchesAt(run, "2026-12-26T20:05:00Z")).toEqual([]);
  expect(await fetchesAt(run, "2026-12-26T20:25:00Z")).toEqual([]);
});
