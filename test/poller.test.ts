import { expect, test } from "vitest";
import { COUNTRIES, type CountryCode } from "../src/games/country.ts";
import { countryPlayersUrl, gameUrls, SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { createPoller, type Poller } from "../src/poller/poller.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { type Pool, POOLS } from "../src/pools/pool.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import {
  createHarness,
  databaseUpgradedFrom,
  editSheetRow,
  fixture,
  type GamePayloads,
  type Harness,
  recordedGame,
} from "./harness.ts";

const sheetsOf = (...pools: Pool[]) => pools.flatMap((pool) => Object.values(SHEET_URLS[pool]));
const SHEETS = sheetsOf(...POOLS);
/** Pools A and B are recorded with every Pick made, and the others partway through their drafts. */
const DRAFTING = sheetsOf("c", "d", "e");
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

test("before the first Game the schedule and Players are read hourly and finished drafts every 15 minutes", async () => {
  const run = beforeTheTournament();

  expect(await fetchesAt(run, "2026-12-24T00:00:00Z")).toEqual(only(SCHEDULE_URL, PLAYER_LISTS, SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:05:00Z")).toEqual(only(DRAFTING));
  expect(await fetchesAt(run, "2026-12-24T00:10:00Z")).toEqual(only(DRAFTING));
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

test("ticking every minute, a live draft is read each time, a finished one every 15 minutes, and IIHF no more often", async () => {
  const run = beforeTheTournament();
  const minutesRead = new Map<string, number[]>();
  for (let minute = 0; minute <= 60; minute++) {
    const now = new Date(Date.parse("2026-12-24T00:00:00Z") + minute * 60_000).toISOString();
    for (const url of await fetchesAt(run, now)) minutesRead.set(url, [...(minutesRead.get(url) ?? []), minute]);
  }

  const everyMinute = Array.from({ length: 61 }, (_, minute) => minute);
  for (const url of DRAFTING) expect(minutesRead.get(url)).toEqual(everyMinute);
  for (const url of sheetsOf("a", "b")) expect(minutesRead.get(url)).toEqual([0, 15, 30, 45, 60]);
  for (const url of [SCHEDULE_URL, ...PLAYER_LISTS]) expect(minutesRead.get(url)).toEqual([0, 60]);
});

test("a draft goes back to every 15 minutes once its last Pick is in, and to every minute for a conflict", async () => {
  const run = beforeTheTournament();
  const poolC = async (time: string) =>
    (await fetchesAt(run, `2026-12-24T${time}Z`)).filter((url) => sheetsOf("c").includes(url)).length > 0;
  await poolC("00:00:00");

  // Pick 63 is the only one Pool C is recorded without.
  const drafted = fixture("sheets/c.csv");
  const undrafted = drafted.split("\r\n").find((line) => line.split(",")[3] === "No")!.split(",")[4]!;
  const complete = editSheetRow(drafted, undrafted, { handle: "stereax", draftPick: "63", drafted: "Yes" });
  run.edge.serveSheet("c", complete);
  expect(await poolC("00:01:00")).toBe(true);
  expect(await poolC("00:02:00")).toBe(false);
  expect(await poolC("00:15:00")).toBe(false);
  run.edge.serveSheet("c", editSheetRow(complete, "Landon DuPont", { draftPick: "63" }));
  expect(await poolC("00:16:00")).toBe(true);
  expect(await poolC("00:17:00")).toBe(true);
});

test("one Pool's sheet that can't be read is logged and doesn't hold up another's", async () => {
  const errors: string[] = [];
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  const poller = createPoller(edge, { log: () => {}, error: (message) => void errors.push(String(message)) });
  edge.serve(SHEET_URLS.d.playerList, "Nope", { status: 500 });

  await fetchesAt({ edge, poller }, "2026-12-24T00:00:00Z");

  expect(errors).toEqual([expect.stringContaining("Pool D's sheet")]);
  expect(getPoolLeaderboard(edge, "d").rows).toEqual([]);
  expect(getPoolLeaderboard(edge, "e").rows).toHaveLength(10);
});

test("the poller notes when it last read each Pool's sheets", async () => {
  const run = beforeTheTournament();
  await fetchesAt(run, "2026-12-24T00:00:00Z");
  run.edge.serve(SHEET_URLS.d.playerList, "Nope", { status: 500 });
  await fetchesAt(run, "2026-12-24T00:05:00Z");

  const updatedAt = (pool: Pool) => getDraftBoard(run.edge, pool).updatedAt?.toISOString();
  // A draft still going is read again, a finished one isn't yet, and Pool D's read failed.
  expect(POOLS.map(updatedAt)).toEqual([
    "2026-12-24T00:00:00.000Z",
    "2026-12-24T00:00:00.000Z",
    "2026-12-24T00:05:00.000Z",
    "2026-12-24T00:00:00.000Z",
    "2026-12-24T00:05:00.000Z",
  ]);
});

test("a conflict is logged when it's first read and when it changes, not on every read", async () => {
  const lines: string[] = [];
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  const poller = createPoller(edge, { log: (line) => void lines.push(String(line)), error: () => {} });
  const conflictsAt = async (time: string) => {
    lines.length = 0;
    await fetchesAt({ edge, poller }, `2026-12-24T${time}Z`);
    return lines.filter((line) => line.startsWith("Conflict"));
  };
  const claimed = editSheetRow(fixture("sheets/a.csv"), "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  edge.serveSheet("a", claimed);

  expect(await conflictsAt("00:00:00")).toEqual([expect.stringContaining("Pool A pick 34")]);
  expect(await conflictsAt("00:01:00")).toEqual([]);
  edge.serveSheet("a", editSheetRow(claimed, "Brek Liske", { handle: "sprx" }));
  expect(await conflictsAt("00:02:00")).toEqual([expect.stringContaining("sprx, Brek Liske")]);
  edge.serveSheet("a", fixture("sheets/a.csv"));
  expect(await conflictsAt("00:03:00")).toEqual([]);
  edge.serveSheet("a", claimed);
  expect(await conflictsAt("00:18:00")).toHaveLength(1);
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

/** Has IIHF list one Player for every Country. */
function servePlayersForAll(edge: Harness): void {
  for (const country of COUNTRY_CODES) {
    edge.servePlayers(country, [{ id: `${country}-1`, givenName: "A", familyName: "PLAYER", position: "F" }]);
  }
}

test("after the first puck drop the Player lists are read hourly, not on the ticks between", async () => {
  const run = beforeTheTournament();
  servePlayersForAll(run.edge);

  expect((await fetchesAt(run, "2026-12-27T09:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
  expect((await fetchesAt(run, "2026-12-27T09:05:00Z")).filter(isPlayerList)).toEqual([]);
  expect((await fetchesAt(run, "2026-12-27T10:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
});

/**
 * Serves a schedule holding only its first `count` Games. Game 1 starts at 18:00 UTC on Dec 26, and
 * Game 2 after it.
 */
function serveFirstGames(edge: Harness, count: number, changes: Record<string, unknown> = {}): void {
  const schedule = JSON.parse(fixture("iihf/781-schedule.json"));
  schedule.games = schedule.games.slice(0, count);
  Object.assign(schedule.games[0], changes);
  edge.serve(SCHEDULE_URL, JSON.stringify(schedule));
}

test("once every Game's own payload says it is completed, the Player lists aren't read again", async () => {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 1);
  run.edge.serveGame(1, asGame1("regulation"));

  expect((await fetchesAt(run, "2026-12-26T17:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
  const atKickoff = await fetchesAt(run, "2026-12-26T18:00:00Z");
  expect(atKickoff.filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
  expect(atKickoff.filter(isGame)).toEqual(only(GAME_1));
  expect((await fetchesAt(run, "2026-12-26T19:00:00Z")).filter(isPlayerList)).toEqual([]);
  expect((await fetchesAt(run, "2026-12-26T20:00:00Z")).filter(isPlayerList)).toEqual([]);
});

test("the Player lists are still read while any Game is left to complete", async () => {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 2);
  run.edge.serveGame(1, asGame1("regulation"));

  await fetchesAt(run, "2026-12-26T18:00:00Z");

  expect((await fetchesAt(run, "2026-12-26T19:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
});

test("a Game the schedule calls completed doesn't stop the Player lists until its own payload does", async () => {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 1, { status: "completed" });
  run.edge.serveGame(1, asGame1("in-play"));

  await fetchesAt(run, "2026-12-26T18:00:00Z");

  expect((await fetchesAt(run, "2026-12-26T19:00:00Z")).filter(isPlayerList)).toEqual(only(PLAYER_LISTS));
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

test("a live Game is fetched every five minutes from its scheduled start until it's completed", async () => {
  const run = beforeTheTournament();
  const at = (time: string) => gameFetchesAt(run, `2026-12-26T${time}Z`);

  run.edge.serveGame(1, asGame1("scheduled"));
  expect(await at("17:55:00")).toEqual([]);
  // Due to start, though IIHF doesn't say it has yet.
  expect(await at("18:00:00")).toEqual(only(GAME_1));
  run.edge.serveGame(1, asGame1("in-play"));
  for (const time of ["18:01:00", "18:02:00", "18:03:00", "18:04:00"]) expect(await at(time)).toEqual([]);
  expect(await at("18:05:00")).toEqual(only(GAME_1));
  expect(await at("18:09:00")).toEqual([]);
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
  // The correction re-fetch, then the hourly Player list read while Games remain.
  await fetchesAt(run, "2026-12-26T20:00:00Z");

  expect(await fetchesAt(run, "2026-12-26T20:05:00Z")).toEqual([]);
  expect(await fetchesAt(run, "2026-12-26T20:25:00Z")).toEqual([]);
});

test("a Game read and corrected before goals were stored is read once more, and gets its goals", async () => {
  const edge = createHarness();
  const { game, events } = gameUrls(1);
  const headers = { etag: '"as-stored"' };
  const recorded = asGame1("overtime");
  // IIHF's answers haven't changed, so asking for either with its ETag gets a 304.
  edge.serve(game, JSON.stringify(recorded.game), { headers });
  edge.serve(events, JSON.stringify(recorded.events), { headers });
  edge.serveSchedule("781-schedule");
  const [start, fetched] = [Date.parse("2026-12-26T18:00:00Z") / 1000, Date.parse("2026-12-26T21:55:00Z") / 1000];
  edge.db = databaseUpgradedFrom(9, (client) => {
    client
      .prepare(
        `INSERT INTO games (number, stage, status, start, home, guest, home_score, guest_score, extra_time, period, synced)
         VALUES (1, 'Group B', 'completed', ?, 'Latvia', 'Canada', 1, 2, 'OT', 'OT', 1)`,
      )
      .run(start);
    const addFetch = client.prepare("INSERT INTO iihf_fetches (url, etag, fetched_at) VALUES (?, ?, ?)");
    for (const url of [game, events]) addFetch.run(url, headers.etag, fetched);
    client
      .prepare("INSERT INTO game_corrections (game_number, completed_at, corrected_at) VALUES (1, ?, ?)")
      .run(fetched - 3600, fetched);
  });
  const run = { edge, poller: createPoller(edge, quiet) };
  expect(getGameView(edge, 1)).toMatchObject({ goals: [], updatedAt: new Date("2026-12-26T21:55:00Z") });

  expect(await game1FetchesAt(run, "2026-12-26T22:00:00Z")).toEqual(only(GAME_1));

  expect(getGameView(edge, 1)!.goals!.map(({ time }) => time)).toEqual(["0:44", "18:02", "2:22"]);
  expect(await game1FetchesAt(run, "2026-12-26T23:00:00Z")).toEqual([]);
});
