import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { gameCorrections, groupTableRows, iihfFetches } from "../src/db/schema.ts";
import { COUNTRIES, type CountryCode } from "../src/games/country.ts";
import { getGroupTables } from "../src/games/stored-group-tables.ts";
import { countryPlayersUrl, gameUrls, GROUP_TABLES_URL, lineupsUrl, SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { createPoller, type Poller } from "../src/poller/poller.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getScoringFacts } from "../src/scoring/stored-facts.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { type Pool, POOLS } from "../src/pools/pool.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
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

test("before the first Game the schedule, Players and Group tables are read hourly and finished drafts every 15 minutes", async () => {
  const run = beforeTheTournament();

  expect(await fetchesAt(run, "2026-12-24T00:00:00Z")).toEqual(only(SCHEDULE_URL, PLAYER_LISTS, SHEETS, GROUP_TABLES_URL));
  expect(await fetchesAt(run, "2026-12-24T00:05:00Z")).toEqual(only(DRAFTING));
  expect(await fetchesAt(run, "2026-12-24T00:10:00Z")).toEqual(only(DRAFTING));
  expect(await fetchesAt(run, "2026-12-24T00:15:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:30:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T00:45:00Z")).toEqual(only(SHEETS));
  expect(await fetchesAt(run, "2026-12-24T01:00:00Z")).toEqual(only(SCHEDULE_URL, PLAYER_LISTS, SHEETS, GROUP_TABLES_URL));
});

test("a tick that comes a few seconds early still does what's due", async () => {
  const run = beforeTheTournament();
  await fetchesAt(run, "2026-12-24T00:00:00Z");

  expect(await fetchesAt(run, "2026-12-24T00:14:59Z")).toEqual(only(SHEETS));
});

test("ticking every minute, a live draft is read each time, a finished one every 15 minutes, and the schedule and Players hourly", async () => {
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

const isLineup = (url: string) => url.endsWith("/lineups");
/** A Game's score or events. Its lineups have tests of their own. */
const isGame = (url: string) => url.includes("/games/") && !isLineup(url);
const GAME_1 = Object.values(gameUrls(1));
const GAME_2 = Object.values(gameUrls(2));

/** Has IIHF refuse these from now on. */
function refuse(edge: Harness, urls: string[], status = 403): void {
  for (const url of urls) edge.serve(url, "The request is blocked.", { status });
}

/** A new poller on the same harness, as after a deploy. */
function restarted({ edge }: { edge: Harness }): { edge: Harness; poller: Poller } {
  return { edge, poller: createPoller(edge, quiet) };
}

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

test("a live Game is fetched every minute from its scheduled start until it's completed", async () => {
  const run = beforeTheTournament();
  const at = (time: string) => gameFetchesAt(run, `2026-12-26T${time}Z`);

  run.edge.serveGame(1, asGame1("scheduled"));
  expect(await at("17:59:00")).toEqual([]);
  // Due to start, though IIHF doesn't say it has yet.
  expect(await at("18:00:00")).toEqual(only(GAME_1));
  run.edge.serveGame(1, asGame1("in-play"));
  for (const time of ["18:01:00", "18:02:00", "18:03:00", "18:04:00", "18:05:00", "18:06:00"]) {
    expect(await at(time)).toEqual(only(GAME_1));
  }
  run.edge.serveGame(1, asGame1("regulation"));
  expect(await at("18:07:00")).toEqual(only(GAME_1));
  expect(await at("18:08:00")).toEqual([]);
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

  refuse(edge, GAME_1);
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

/** A recorded Game moved to Game 2's number and start. */
function asGame2(recording: string): GamePayloads {
  const payloads = recordedGame(recording);
  Object.assign(payloads.game, { number: 2, dateTime: "2026-12-26T14:30:00-06:00" });
  return payloads;
}

/** Game 1, seen completed by the tick at 19:00 on Dec 26. Game 2 starts at 20:30. */
async function afterGame1(): Promise<{ edge: Harness; poller: Poller }> {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("regulation"));
  await fetchesAt(run, "2026-12-26T19:00:00Z");
  return run;
}

/** The time this long after 19:00 on Dec 26, when `afterGame1` saw Game 1 completed. */
function afterCompletion(hours: number, minutes = 0): string {
  return new Date(Date.parse("2026-12-26T19:00:00Z") + (hours * 60 + minutes) * 60_000).toISOString();
}

test("a completed Game is fetched every hour for 24 hours after it's first seen completed, then no more", async () => {
  const run = await afterGame1();

  for (let hour = 1; hour <= 24; hour++) {
    expect(await game1FetchesAt(run, afterCompletion(hour - 1, 1))).toEqual([]);
    expect(await game1FetchesAt(run, afterCompletion(hour - 1, 59))).toEqual([]);
    expect(await game1FetchesAt(run, afterCompletion(hour))).toEqual(only(GAME_1));
  }
  for (const hours of [25, 26, 48]) expect(await game1FetchesAt(run, afterCompletion(hours))).toEqual([]);
});

test("a late hourly fetch doesn't put off the ones after it", async () => {
  const run = await afterGame1();

  // Late, as a pause or a deploy would leave it.
  expect(await game1FetchesAt(run, afterCompletion(1, 10))).toEqual(only(GAME_1));
  for (let hour = 2; hour <= 24; hour++) {
    expect(await game1FetchesAt(run, afterCompletion(hour))).toEqual(only(GAME_1));
  }
});

test("a goal, assist or score corrected by a later hourly fetch reaches the stored results and totals", async () => {
  const run = await afterGame1();
  // That tick was too late to read the sheets.
  await syncSheets(run.edge);
  const finland = () => {
    const rows = getPoolLeaderboard({ ...run.edge, playerOverrides: [] }, "a").rows;
    const row = rows.find(({ roster }) => roster.some((pick) => pick.pos === "G" && pick.country === "Finland"))!;
    return { wins: row.wins, shutouts: row.shutouts, total: row.total };
  };
  const scored = (playerId: string) => {
    const lines = getScoringFacts(run.edge).playerLines.filter((line) => line.playerId === playerId);
    return lines.map(({ goals, assists }) => ({ goals, assists }));
  };
  for (let hour = 1; hour <= 4; hour++) await fetchesAt(run, afterCompletion(hour));
  expect(finland()).toEqual({ wins: 1, shutouts: 1, total: 2 });
  expect(scored("3135998")).toEqual([{ goals: 2, assists: 0 }]);

  // Finland's first goal goes to the Player who assisted it, and Latvia turns out to have scored once.
  const corrected = asGame1("regulation");
  corrected.game.state.guestScore = 1;
  const goal = corrected.events.events.find((event: any) => event.id === 1807983);
  Object.assign(goal, { playerId: "3140097", assistIds: ["3135998"] });
  corrected.events.events.push({ ...goal, id: 1808200, teamCode: "LAT", playerId: "latvian", assistIds: [] });
  run.edge.serveGame(1, corrected);
  await fetchesAt(run, afterCompletion(5));

  expect(finland()).toEqual({ wins: 1, shutouts: 0, total: 1 });
  expect(scored("3135998")).toEqual([{ goals: 1, assists: 1 }]);
  expect(getGameView(run.edge, 1)!.game).toMatchObject({ homeScore: 8, guestScore: 1 });
});

test("a completed Game's hourly fetches go on while another Game is live", async () => {
  const run = await afterGame1();
  run.edge.serveGame(2, asGame2("in-play"));

  expect(await gameFetchesAt(run, "2026-12-26T20:00:00Z")).toEqual(only(GAME_1));
  expect(await gameFetchesAt(run, "2026-12-26T20:30:00Z")).toEqual(only(GAME_2));
  expect(await gameFetchesAt(run, "2026-12-26T21:00:00Z")).toEqual(only(GAME_1, GAME_2));
  expect(await gameFetchesAt(run, "2026-12-26T21:01:00Z")).toEqual(only(GAME_2));
});

test("after every Game is completed, each is still fetched hourly", async () => {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 1);
  run.edge.serveGame(1, asGame1("regulation"));
  await fetchesAt(run, "2026-12-26T19:00:00Z");

  expect(await game1FetchesAt(run, "2026-12-26T20:00:00Z")).toEqual(only(GAME_1));
  expect(await game1FetchesAt(run, "2026-12-26T21:00:00Z")).toEqual(only(GAME_1));
});

test("a restarted poller waits out the hour since a completed Game's last read, and keeps to its 24 hours", async () => {
  const run = await afterGame1();
  await fetchesAt(run, afterCompletion(1));

  expect(await game1FetchesAt(restarted(run), afterCompletion(1, 30))).toEqual([]);
  expect(await game1FetchesAt(restarted(run), afterCompletion(2))).toEqual(only(GAME_1));
  expect(await game1FetchesAt(restarted(run), afterCompletion(25))).toEqual([]);
});

test("a completed Game that had its one re-fetch under the old rule is still fetched within its 24 hours", async () => {
  const run = await afterGame1();
  // The old poller marked its single re-fetch in the same column.
  run.edge.db.update(gameCorrections).set({ refetchedAt: new Date(afterCompletion(1)) }).run();

  expect(await game1FetchesAt(restarted(run), afterCompletion(5))).toEqual(only(GAME_1));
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

test.each([403, 429])(
  "after a %i IIHF is asked for nothing for five minutes, while the sheets are still read",
  async (status) => {
    const run = beforeTheTournament();
    await fetchesAt(run, "2026-12-24T00:00:00Z");
    refuse(run.edge, [SCHEDULE_URL], status);

    // The squads are due too, but left for later.
    expect(await fetchesAt(run, "2026-12-24T01:00:00Z")).toEqual(only(SCHEDULE_URL, SHEETS));
    for (const minute of ["01", "02", "03", "04"]) {
      expect(await fetchesAt(run, `2026-12-24T01:${minute}:00Z`)).toEqual(only(DRAFTING));
    }
    expect(await fetchesAt(run, "2026-12-24T01:05:00Z")).toEqual(only(PLAYER_LISTS, DRAFTING, GROUP_TABLES_URL));
  },
);

test("a refusal leaves the rest of the tick's Games, and they're fetched when the pause ends", async () => {
  const run = beforeTheTournament();
  refuse(run.edge, GAME_1);
  run.edge.serveGame(2, asGame2("in-play"));
  await fetchesAt(run, "2026-12-26T17:45:00Z");

  expect(await gameFetchesAt(run, "2026-12-26T20:30:00Z")).toEqual(only(GAME_1));
  expect(await fetchesAt(run, "2026-12-26T20:34:00Z")).toEqual([]);
  run.edge.serveGame(1, asGame1("in-play"));
  expect(await gameFetchesAt(run, "2026-12-26T20:35:00Z")).toEqual(only(GAME_1, GAME_2));
});

test("one squad refused among those that can't be read pauses the Games too", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));
  run.edge.serve(countryPlayersUrl("CAN"), "Not published", { status: 404 });
  refuse(run.edge, [countryPlayersUrl("SWE")], 429);

  expect(await gameFetchesAt(run, "2026-12-26T18:00:00Z")).toEqual([]);
  expect(await gameFetchesAt(run, "2026-12-26T18:05:00Z")).toEqual(only(GAME_1));
});

test("a completed Game's hourly fetch that falls due during a pause is made when it ends", async () => {
  const run = await afterGame1();
  await fetchesAt(run, "2026-12-26T20:00:00Z");
  refuse(run.edge, GAME_2);
  await fetchesAt(run, "2026-12-26T20:58:00Z");
  run.edge.serveGame(2, asGame2("in-play"));

  expect(await game1FetchesAt(run, "2026-12-26T21:00:00Z")).toEqual([]);
  expect(await game1FetchesAt(run, "2026-12-26T21:03:00Z")).toEqual(only(GAME_1));
});

test("the last hourly fetch is still made if it falls due during a pause", async () => {
  const run = await afterGame1();
  for (let hour = 1; hour < 24; hour++) await fetchesAt(run, afterCompletion(hour));
  // Game 2 has never been completed here, so it's live, and IIHF refuses it just before the 24th hour.
  refuse(run.edge, GAME_2);
  await fetchesAt(run, afterCompletion(23, 58));
  run.edge.serveGame(2, asGame2("in-play"));

  expect(await game1FetchesAt(run, afterCompletion(24))).toEqual([]);
  expect(await game1FetchesAt(run, afterCompletion(24, 3))).toEqual(only(GAME_1));
});

test.each([
  ["a 500", 500],
  ["a 404", 404],
])("a live Game that fails with %s is fetched again on the next tick", async (_, status) => {
  const run = beforeTheTournament();
  for (const url of GAME_1) run.edge.serve(url, "Nope", { status });

  expect(await gameFetchesAt(run, "2026-12-26T18:00:00Z")).toEqual(only(GAME_1));
  expect(await gameFetchesAt(run, "2026-12-26T18:01:00Z")).toEqual(only(GAME_1));
});

test("a live Game whose fetch times out is fetched again on the next tick", async () => {
  const run = beforeTheTournament();
  const answer = run.edge.fetch;
  run.edge.fetch = async (input, init) => {
    const response = await answer(input, init);
    if (GAME_1.includes(String(input))) throw new DOMException("The operation timed out.", "TimeoutError");
    return response;
  };

  expect(await gameFetchesAt(run, "2026-12-26T18:00:00Z")).toEqual(only(GAME_1));
  expect(await gameFetchesAt(run, "2026-12-26T18:01:00Z")).toEqual(only(GAME_1));
});

test("between Games, with nothing due, a tick calls nobody", async () => {
  const run = await afterGame1();
  servePlayersForAll(run.edge);
  // The correction re-fetch, then the hourly Player list read while Games remain.
  await fetchesAt(run, "2026-12-26T20:00:00Z");

  // Game 2's lineup is read every five minutes before it starts.
  expect(await fetchesAt(run, "2026-12-26T20:04:00Z")).toEqual([]);
  expect(await fetchesAt(run, "2026-12-26T20:24:00Z")).toEqual([lineupsUrl(2)]);
  expect(await fetchesAt(run, "2026-12-26T20:25:00Z")).toEqual([]);
});

test("a Game read and corrected before goals were stored is read again, and gets its goals", async () => {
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
  expect(await game1FetchesAt(run, "2026-12-26T22:05:00Z")).toEqual([]);
});

async function lineupFetchesAt(run: { edge: Harness; poller: Poller }, iso: string, game = 1): Promise<string[]> {
  return (await fetchesAt(run, iso)).filter((url) => url === lineupsUrl(game));
}

/** The minutes after `from` at which Game 1's lineup is read, ticking every minute for `minutes`. */
async function lineupMinutes(run: { edge: Harness; poller: Poller }, from: string, minutes: number): Promise<number[]> {
  const read: number[] = [];
  for (let minute = 0; minute <= minutes; minute++) {
    const now = new Date(Date.parse(from) + minute * 60_000).toISOString();
    if ((await lineupFetchesAt(run, now)).length > 0) read.push(minute);
  }
  return read;
}

test("a lineup is read every 5 minutes from 2 hours before the start, then every minute until the Game is completed", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));

  // 15:55 to 16:20, for a start at 18:00.
  expect(await lineupMinutes(run, "2026-12-26T15:55:00Z", 25)).toEqual([5, 10, 15, 20, 25]);
  expect(await lineupMinutes(run, "2026-12-26T17:55:00Z", 8)).toEqual([0, 5, 6, 7, 8]);
  run.edge.serveGame(1, asGame1("regulation"));
  expect(await lineupMinutes(run, "2026-12-26T18:04:00Z", 10)).toEqual([0]);
});

test("a completed Game's lineup is read with each hourly fetch, and no more once it's stored", async () => {
  const run = await afterGame1();
  run.edge.serveLineups(1, { CZE: ["1"], NOR: ["2"] });

  for (let hour = 1; hour <= 24; hour++) {
    expect(await lineupFetchesAt(run, afterCompletion(hour - 1, 30))).toEqual([]);
    expect(await lineupFetchesAt(run, afterCompletion(hour))).toEqual([lineupsUrl(1)]);
  }
  for (const hours of [25, 26, 48]) expect(await lineupFetchesAt(run, afterCompletion(hours))).toEqual([]);
});

/** Game 1, completed and read hourly for its day by a poller that knew nothing of lineups. */
async function afterGame1WithoutLineups(): Promise<{ edge: Harness; poller: Poller }> {
  const run = await afterGame1();
  run.edge.db.delete(iihfFetches).where(eq(iihfFetches.url, lineupsUrl(1))).run();
  run.edge.db.update(gameCorrections).set({ refetchedAt: new Date(afterCompletion(24)) }).run();
  return restarted(run);
}

test.each([
  ["posted", { CZE: ["1"], NOR: ["2"] }],
  ["empty", {}],
])("a Game completed over a day ago with no lineup stored has it read once, even if it's %s", async (_, sides) => {
  const run = await afterGame1WithoutLineups();
  run.edge.serveLineups(1, sides);

  expect(await fetchesAt(run, afterCompletion(48))).toContain(lineupsUrl(1));
  expect(await game1FetchesAt(run, afterCompletion(48, 1))).toEqual([]);
  for (const hours of [49, 50, 72]) expect(await lineupFetchesAt(run, afterCompletion(hours))).toEqual([]);
  expect(await lineupFetchesAt(restarted(run), afterCompletion(73))).toEqual([]);
});

test("a failed read of a long-completed Game's lineup is tried again hourly until it succeeds", async () => {
  const run = await afterGame1WithoutLineups();
  run.edge.serve(lineupsUrl(1), "Nope", { status: 500 });

  expect(await lineupMinutes(run, afterCompletion(48), 61)).toEqual([0, 60]);
  run.edge.serveLineups(1, {});
  expect(await lineupMinutes(run, afterCompletion(49, 2), 120)).toEqual([58]);
});

test("a lineup that can't be read is logged, and the Game is stored and its hourly fetch counted all the same", async () => {
  const errors: string[] = [];
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  const run = { edge, poller: createPoller(edge, { log: () => {}, error: (line) => void errors.push(String(line)) }) };
  edge.serveGame(1, asGame1("in-play"));
  edge.serve(lineupsUrl(1), "Nope", { status: 500 });

  await fetchesAt(run, "2026-12-26T18:59:00Z");

  expect(errors.filter((line) => line.includes("/lineups"))).toHaveLength(1);
  expect(getGameView(edge, 1)).toMatchObject({ game: { homeScore: 5 }, goals: { length: 5 } });
  expect(getScoringFacts(edge).playerLines).not.toEqual([]);

  edge.serveGame(1, asGame1("regulation"));
  await fetchesAt(run, "2026-12-26T19:00:00Z");
  expect(await game1FetchesAt(run, afterCompletion(1))).toEqual(only(GAME_1));
  // A new poller has only what's stored to go by.
  expect(await game1FetchesAt(restarted(run), afterCompletion(1, 10))).toEqual([]);
});

test("a lineup is stored though the Game's score can't be read", async () => {
  const run = beforeTheTournament();
  for (const url of GAME_1) run.edge.serve(url, "Nope", { status: 500 });
  run.edge.serveLineups(1, { CZE: ["1"], NOR: [] });

  await fetchesAt(run, "2026-12-26T18:00:00Z");

  expect(getGameView(run.edge, 1)!.countries!.map(({ awaitingLineup }) => awaitingLineup)).toEqual([false, true]);
});

test("no lineup is read during a pause, and one due before the start is read when it ends", async () => {
  const run = beforeTheTournament();
  await fetchesAt(run, "2026-12-26T15:58:00Z");
  refuse(run.edge, [SCHEDULE_URL]);
  await fetchesAt(run, "2026-12-26T16:58:00Z");

  expect(await lineupMinutes(run, "2026-12-26T16:59:00Z", 6)).toEqual([4]);
});

test("a refused score leaves the Game's lineup for after the pause", async () => {
  const run = beforeTheTournament();
  refuse(run.edge, GAME_1);

  expect(await lineupMinutes(run, "2026-12-26T18:00:00Z", 4)).toEqual([]);
  run.edge.serveGame(1, asGame1("in-play"));
  expect(await lineupFetchesAt(run, "2026-12-26T18:05:00Z")).toEqual([lineupsUrl(1)]);
});

test("a refused lineup keeps no other live Game's score from being read", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));
  refuse(run.edge, [lineupsUrl(1)]);

  // Both Games are past their starts.
  expect(await fetchesAt(run, "2026-12-26T20:30:00Z")).toEqual(expect.arrayContaining([...GAME_1, ...GAME_2]));
});

const tablesRead = (urls: string[]) => urls.filter((url) => url === GROUP_TABLES_URL).length > 0;

/** The minutes after `from` at which the Group tables are read, ticking every minute for `minutes`. */
async function groupTableMinutes(
  run: { edge: Harness; poller: Poller },
  from: string,
  minutes: number,
): Promise<number[]> {
  const read: number[] = [];
  for (let minute = 0; minute <= minutes; minute++) {
    const now = new Date(Date.parse(from) + minute * 60_000).toISOString();
    if (tablesRead(await fetchesAt(run, now))) read.push(minute);
  }
  return read;
}

test("the Group tables are read hourly, and every 5 minutes from a group Game's start until an hour after it's completed", async () => {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 2);
  // Game 1 starts at 18:00, 50 minutes after the last hourly read.
  expect(await groupTableMinutes(run, "2026-12-26T16:10:00Z", 109)).toEqual([0, 60]);
  run.edge.serveGame(1, asGame1("in-play"));
  expect(await groupTableMinutes(run, "2026-12-26T18:00:00Z", 11)).toEqual([0, 5, 10]);
  // First seen completed at 18:12.
  run.edge.serveGame(1, asGame1("regulation"));
  expect(await groupTableMinutes(run, "2026-12-26T18:12:00Z", 70)).toEqual([3, 8, 13, 18, 23, 28, 33, 38, 43, 48, 53, 58]);
  // Hourly again, until Game 2 starts at 20:30.
  run.edge.serveGame(2, asGame2("in-play"));
  expect(await groupTableMinutes(run, "2026-12-26T19:23:00Z", 78)).toEqual([47, 67, 72, 77]);
});

test("a knockout Game has the Group tables read no more often", async () => {
  const edge = createHarness();
  const schedule = JSON.parse(fixture("iihf/781-schedule.json"));
  // The relegation Game alone moved up to Dec 26, ahead of every group Game.
  schedule.games.find((game: any) => game.number === 21).dateTime = "2026-12-26T06:00:00-06:00";
  edge.serve(SCHEDULE_URL, JSON.stringify(schedule));
  const run = { edge, poller: createPoller(edge, quiet) };

  expect(await groupTableMinutes(run, "2026-12-26T12:00:00Z", 61)).toEqual([0, 60]);
});

/** A tournament whose one group Game was seen completed at 19:00 on Dec 26. */
async function afterLastGroupGame(): Promise<{ edge: Harness; poller: Poller }> {
  const run = beforeTheTournament();
  serveFirstGames(run.edge, 1);
  run.edge.serveGame(1, asGame1("regulation"));
  await fetchesAt(run, "2026-12-26T19:00:00Z");
  return run;
}

test("the Group tables are read for a day after the last group Game is completed, then no more", async () => {
  const run = await afterLastGroupGame();
  const readAt = async (hours: number, minutes = 0) => tablesRead(await fetchesAt(run, afterCompletion(hours, minutes)));

  for (let hour = 1; hour < 24; hour++) expect(await readAt(hour)).toBe(true);
  for (const hours of [24, 25, 48]) expect(await readAt(hours)).toBe(false);
  expect(tablesRead(await fetchesAt(restarted(run), afterCompletion(49)))).toBe(false);
});

test("with no read since the last group Game was completed, the Group tables are tried hourly until one succeeds", async () => {
  const run = await afterLastGroupGame();
  // As a poller that knew nothing of the tables would leave it.
  run.edge.db.delete(iihfFetches).where(eq(iihfFetches.url, GROUP_TABLES_URL)).run();
  run.edge.db.delete(groupTableRows).run();
  run.edge.serve(GROUP_TABLES_URL, "Nope", { status: 500 });
  const late = restarted(run);

  expect(await groupTableMinutes(late, afterCompletion(48), 61)).toEqual([0, 60]);
  expect(getGroupTables(run.edge)).toEqual([]);
  run.edge.serve(GROUP_TABLES_URL, fixture("iihf/781-standings.json"));
  expect(await groupTableMinutes(late, afterCompletion(49, 2), 180)).toEqual([58]);
  expect(getGroupTables(run.edge)).toHaveLength(2);
});

test("a read of the Group tables from before the last group Game was completed doesn't count as the final one", async () => {
  const run = await afterLastGroupGame();
  run.edge.db
    .update(iihfFetches)
    .set({ fetchedAt: new Date("2026-12-26T18:55:00Z") })
    .where(eq(iihfFetches.url, GROUP_TABLES_URL))
    .run();

  expect(await groupTableMinutes(restarted(run), afterCompletion(48), 90)).toEqual([0]);
});

test("Group tables that can't be read are logged and kept, and tried again when next due", async () => {
  const errors: string[] = [];
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  const run = { edge, poller: createPoller(edge, { log: () => {}, error: (line) => void errors.push(String(line)) }) };
  edge.serveGame(1, asGame1("in-play"));
  await fetchesAt(run, "2026-12-26T18:00:00Z");
  const before = getGroupTables(edge);
  edge.serve(GROUP_TABLES_URL, "Nope", { status: 500 });
  errors.length = 0;

  const fetched = await fetchesAt(run, "2026-12-26T18:05:00Z");

  expect(fetched).toEqual(only(GAME_1, lineupsUrl(1), GROUP_TABLES_URL));
  expect(errors).toEqual([expect.stringContaining("/standings: HTTP 500")]);
  expect(before).toHaveLength(2);
  expect(getGroupTables(edge)).toEqual(before);
  expect(await groupTableMinutes(run, "2026-12-26T18:06:00Z", 5)).toEqual([4]);
});

test("the Group tables aren't read during a pause, and are read when it ends", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));
  await fetchesAt(run, "2026-12-26T18:00:00Z");
  refuse(run.edge, GAME_1);
  await fetchesAt(run, "2026-12-26T18:04:00Z");

  expect(await groupTableMinutes(run, "2026-12-26T18:05:00Z", 3)).toEqual([]);
  run.edge.serveGame(1, asGame1("in-play"));
  expect(await groupTableMinutes(run, "2026-12-26T18:09:00Z", 5)).toEqual([0, 5]);
});

test("Group tables that keep being refused pause the scores once an hour, not each time the pause ends", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));
  await fetchesAt(run, "2026-12-26T18:00:00Z");
  refuse(run.edge, [GROUP_TABLES_URL]);

  const tables: number[] = [];
  const scoreless: number[] = [];
  for (let minute = 1; minute <= 70; minute++) {
    const fetched = await fetchesAt(run, new Date(Date.parse("2026-12-26T18:00:00Z") + minute * 60_000).toISOString());
    if (tablesRead(fetched)) tables.push(minute);
    if (!GAME_1.every((url) => fetched.includes(url))) scoreless.push(minute);
  }

  expect(tables).toEqual([5, 65]);
  expect(scoreless).toEqual([6, 7, 8, 9, 66, 67, 68, 69]);
});

test("refused Group tables hold back no score or lineup of the same tick", async () => {
  const run = beforeTheTournament();
  run.edge.serveGame(1, asGame1("in-play"));
  refuse(run.edge, [GROUP_TABLES_URL]);

  await fetchesAt(run, "2026-12-26T20:30:00Z");

  expect(run.edge.requests).toEqual(expect.arrayContaining([...GAME_1, ...GAME_2, lineupsUrl(1), lineupsUrl(2)]));
  expect(run.edge.requests.at(-1)).toBe(GROUP_TABLES_URL);
});
