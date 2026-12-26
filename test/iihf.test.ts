import { expect, test } from "vitest";
import { countryPlayersUrl, gameUrls, readCountryPlayers, SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { rankRosters } from "../src/scoring/scoring.ts";
import { getScoringFacts } from "../src/scoring/stored-facts.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, fixture, type Harness, recordedGame } from "./harness.ts";

/** Pool A's Rosters each hold one Goaltending Pick: every Country but Norway and Latvia. */
async function poolA(): Promise<Harness> {
  const edge = createHarness();
  await syncSheets(edge);
  return edge;
}

/** What Pool A's Manager of one Country's Goaltending has scored. */
function goaltending(edge: Harness, country: string) {
  const row = getPoolLeaderboard(edge, "a").rows.find(({ roster }) =>
    roster.some((pick) => pick.pos === "G" && pick.country === country),
  )!;
  return { wins: row.wins, shutouts: row.shutouts, total: row.total };
}

/** What a Pick of one IIHF Player has scored, whether or not any sheet names them. */
function skater(edge: Harness, playerId: string) {
  const roster = { handle: "duck", picks: [{ match: { kind: "player" as const, playerId }, country: "Sweden" }] };
  const { goals, assists } = rankRosters([roster], getScoringFacts(edge))[0]!;
  return { goals, assists };
}

test("Goaltending Picks score their Country's wins and shutouts, and the Rosters are ranked on them", async () => {
  const edge = await poolA();

  await syncSchedule(edge);
  for (const number of [6, 10, 15, 26]) await syncGame(edge, number);

  const { rows } = getPoolLeaderboard(edge, "a");
  expect(rows.map(({ rank, handle, wins, shutouts, total }) => [rank, handle, wins, shutouts, total])).toEqual([
    ["T-1", "barrill", 1, 1, 2], // Finland: 8–0, then lost a shootout
    ["T-1", "sprx", 1, 1, 2], // Switzerland: 4–0
    ["T-3", "2slow", 1, 0, 1], // Canada: 2–1 in overtime
    ["T-3", "tgmills", 1, 0, 1], // Sweden: 4–3 in a shootout
    ["T-5", "bobrovsky", 0, 0, 0],
    ["T-5", "christhrowsrocks", 0, 0, 0],
    ["T-5", "duck", 0, 0, 0],
    ["T-5", "nickfrompitt", 0, 0, 0],
  ]);
});

test("the drill-in gives a Goaltending Pick its wins, shutouts and points, and 0s when no goalie has a goal or assist", async () => {
  const edge = await poolA();

  await syncGame(edge, 10);

  const barrill = getPoolLeaderboard(edge, "a").rows.find((row) => row.handle === "barrill")!;
  expect(barrill.roster.find((pick) => pick.pos === "G")).toMatchObject({
    name: "Team G Finland",
    wins: 1,
    shutouts: 1,
    goals: 0,
    assists: 0,
    total: 2,
  });
  expect(barrill.roster.find((pick) => pick.pos === "F")).toMatchObject({ wins: null, shutouts: null });
});

test("a goalie's goals and assists score for their Country's Goaltending from when they're stored", async () => {
  const edge = await poolA();
  edge.servePlayers("FIN", [
    { id: "3135998", givenName: "Petteri", familyName: "RIMPINEN", position: "GK" }, // 2 goals
    { id: "3140097", givenName: "Kim", familyName: "SAARINEN", position: "GK" }, // 2 assists
    { id: "3141074", givenName: "Max", familyName: "WESTERGARD", position: "F" }, // a goal
  ]);
  await syncPlayers(edge);
  const finland = () =>
    getPoolLeaderboard(edge, "a")
      .rows.flatMap(({ roster }) => roster)
      .find(({ name }) => name === "Team G Finland");

  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);
  expect(finland()).toMatchObject({ goals: 2, assists: 2, wins: 0, shutouts: 0, total: 4 });

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);
  expect(finland()).toMatchObject({ goals: 2, assists: 2, wins: 1, shutouts: 1, total: 6 });
});

test("Today counts only the Games on the current Mountain Time day", async () => {
  const edge = await poolA();
  await syncGame(edge, 10); // Finland, Dec 28
  await syncGame(edge, 15); // Switzerland, Dec 30

  edge.setNow("2025-12-31T05:30:00Z"); // Still Dec 30 in Alberta

  const { rows } = getPoolLeaderboard(edge, "a");
  expect(rows.slice(0, 2).map(({ handle, today, total }) => [handle, today, total])).toEqual([
    ["barrill", 0, 2],
    ["sprx", 2, 2],
  ]);
});

test("a shutout counts for a Country whose goalies split the Game", async () => {
  const edge = await poolA();
  edge.serveGame(10, "split-goalies");

  await syncGame(edge, 10);

  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 1, total: 2 });
});

test("a 0–0 Game decided by a shootout is a shutout for both Countries and a win for one", async () => {
  const edge = await poolA();
  edge.serveGame(26, "scoreless-shootout");

  await syncGame(edge, 26);

  expect(goaltending(edge, "Sweden")).toEqual({ wins: 1, shutouts: 1, total: 2 });
  expect(goaltending(edge, "Finland")).toEqual({ wins: 0, shutouts: 1, total: 1 });
});

test("a Game in play gives skaters their points at once, and Goaltending its win and shutout only when it's completed", async () => {
  const edge = await poolA();
  edge.serveGame(10, "in-play");

  await syncGame(edge, 10);
  expect(goaltending(edge, "Finland")).toEqual({ wins: 0, shutouts: 0, total: 0 });
  expect(skater(edge, "3135998")).toEqual({ goals: 2, assists: 0 });

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);
  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 1, total: 2 });
  expect(skater(edge, "3137823")).toEqual({ goals: 1, assists: 2 });
});

test("shootout attempts and the shootout winner aren't goals", async () => {
  const edge = await poolA();

  await syncGame(edge, 26);

  // Took four attempts and scored the winner; his one point in play was an assist.
  expect(skater(edge, "3138791")).toEqual({ goals: 0, assists: 1 });
});

test("a Game that hasn't started scores nothing", async () => {
  const edge = await poolA();
  edge.serveSchedule("781-schedule");
  edge.serveGame(1, "scheduled");

  // The schedule also has knockout Games whose Countries are still placeholders.
  await syncSchedule(edge);
  await syncGame(edge, 1);

  const { rows } = getPoolLeaderboard(edge, "a");
  expect(rows.map(({ rank, total }) => [rank, total])).toEqual(rows.map(() => ["T-1", 0]));
});

test("a completed Game whose Countries are still placeholders keeps its skaters' points", async () => {
  const edge = await poolA();
  const undecided = recordedGame("shootout");
  Object.assign(undecided.game, { homeTeamCode: "SF", guestTeamCode: "SF" });
  edge.serveGame(26, undecided);

  await syncGame(edge, 26);
  expect(skater(edge, "3138791")).toEqual({ goals: 0, assists: 1 });
  expect(goaltending(edge, "Sweden")).toEqual({ wins: 0, shutouts: 0, total: 0 });

  edge.serveGame(26, "shootout");
  await syncGame(edge, 26);
  expect(goaltending(edge, "Sweden")).toEqual({ wins: 1, shutouts: 0, total: 1 });
});

test("each Game is stored with its Stage, Countries or placeholders, score, extra time and period", async () => {
  const edge = createHarness();
  const stored = (number: number) => getScoringFacts(edge).games.find((game) => game.number === number);
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  for (const number of [6, 10, 26]) await syncGame(edge, number);

  expect(stored(29)).toMatchObject({
    stage: "Gold medal game",
    status: "scheduled",
    start: new Date("2027-01-06T01:30:00Z"),
    home: "WSF",
    guest: "WSF",
    period: null,
  });
  expect(stored(6)).toMatchObject({
    stage: "Group B",
    home: "Latvia",
    guest: "Canada",
    homeScore: 1,
    guestScore: 2,
    extraTime: "OT",
    period: "OT",
  });
  expect(stored(10)).toMatchObject({ status: "completed", homeScore: 8, guestScore: 0, extraTime: null, period: "3" });
  expect(stored(26)).toMatchObject({ homeScore: 4, guestScore: 3, extraTime: "SO", period: "GWS" });
});

test("a completed Game fetched again with corrected stats replaces its old stat lines", async () => {
  const edge = await poolA();
  await syncGame(edge, 10);
  const corrected = recordedGame("regulation");
  // Finland's first goal goes to another Player with no assist, and Latvia is given a goal.
  Object.assign(corrected.events.events.find((event: any) => event.type === "goal"), {
    playerId: "3140107",
    assistIds: [],
  });
  corrected.game.state.guestScore = 1;
  edge.serveGame(10, corrected);

  expect(skater(edge, "3135998")).toEqual({ goals: 2, assists: 0 });
  expect(skater(edge, "3140097")).toEqual({ goals: 0, assists: 2 });
  await syncGame(edge, 10);

  expect(skater(edge, "3135998")).toEqual({ goals: 1, assists: 0 });
  expect(skater(edge, "3140097")).toEqual({ goals: 0, assists: 1 });
  expect(skater(edge, "3140107")).toEqual({ goals: 2, assists: 1 });
  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 0, total: 1 });
});

test("a 304 leaves the stored data unchanged but counts as a successful fetch", async () => {
  const edge = await poolA();
  const { game, events } = gameUrls(10);
  const headers = { etag: '"1"' };
  const recorded = recordedGame("regulation");
  edge.serve(game, JSON.stringify(recorded.game), { headers });
  edge.serve(events, JSON.stringify(recorded.events), { headers });
  edge.serve(SCHEDULE_URL, fixture("iihf/37-schedule.json"), { headers });
  await syncSchedule(edge);
  await syncGame(edge, 10);
  const before = getPoolLeaderboard(edge, "a");
  expect(before.rows[0]).toMatchObject({ handle: "barrill", total: 2 });

  // Under the same ETag these bodies are never sent: reading one would fail.
  for (const url of [game, events, SCHEDULE_URL]) edge.serve(url, "not sent", { headers });
  edge.setNow("2026-12-22T18:05:00Z");
  await syncSchedule(edge);
  await syncGame(edge, 10);

  const after = getPoolLeaderboard(edge, "a");
  expect(after).toEqual({ ...before, readAt: edge.now(), updatedAt: new Date("2026-12-22T18:05:00Z") });
  expect(skater(edge, "3135998")).toEqual({ goals: 2, assists: 0 });
});

test("the leaderboard says when IIHF was last fetched successfully", async () => {
  const edge = await poolA();
  expect(getPoolLeaderboard(edge, "a").updatedAt).toBeNull();

  await syncSchedule(edge);
  expect(getPoolLeaderboard(edge, "a").updatedAt).toEqual(new Date("2026-12-22T18:00:00Z"));

  edge.setNow("2026-12-22T18:05:00Z");
  await syncGame(edge, 10);
  expect(getPoolLeaderboard(edge, "a").updatedAt).toEqual(new Date("2026-12-22T18:05:00Z"));
});

test("a Game's result and its stat lines can change separately, the other answering 304", async () => {
  const edge = await poolA();
  const urls = gameUrls(10);
  const { game, events } = recordedGame("regulation");
  edge.serve(urls.game, JSON.stringify(game), { headers: { etag: '"1"' } });
  edge.serve(urls.events, JSON.stringify(events), { headers: { etag: '"1"' } });
  await syncGame(edge, 10);

  game.state.guestScore = 1;
  edge.serve(urls.game, JSON.stringify(game), { headers: { etag: '"2"' } });
  await syncGame(edge, 10);
  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 0, total: 1 });
  expect(skater(edge, "3135998")).toEqual({ goals: 2, assists: 0 });

  edge.serve(urls.events, JSON.stringify({ ...events, events: [] }), { headers: { etag: '"2"' } });
  await syncGame(edge, 10);
  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 0, total: 1 });
  expect(skater(edge, "3135998")).toEqual({ goals: 0, assists: 0 });
});

test("a failed fetch of either half of a Game changes nothing", async () => {
  const edge = await poolA();
  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);
  const before = getPoolLeaderboard(edge, "a");

  edge.setNow("2026-12-22T18:05:00Z");
  edge.serveGame(10, "regulation");
  edge.serve(gameUrls(10).events, "The request is blocked.", { status: 403 });

  await expect(syncGame(edge, 10)).rejects.toThrow("HTTP 403");
  expect(getPoolLeaderboard(edge, "a")).toEqual({ ...before, readAt: edge.now() });
  expect(skater(edge, "3137823")).toEqual({ goals: 0, assists: 1 });
});

test("a schedule older than a Game's own payload doesn't take back its result", async () => {
  const edge = await poolA();
  await syncGame(edge, 10);
  const stale = JSON.parse(fixture("iihf/37-schedule.json"));
  Object.assign(stale.games.find((game: any) => game.number === 10), { status: "inPlay", homeScore: 5 });
  edge.serve(SCHEDULE_URL, JSON.stringify(stale));

  await syncSchedule(edge);

  expect(goaltending(edge, "Finland")).toEqual({ wins: 1, shutouts: 1, total: 2 });
});

test("a Country's IIHF Players each have an id, name, position, birth date and club", async () => {
  const edge = createHarness();
  edge.serve(countryPlayersUrl("SWE"), fixture("iihf/country-players.json"));

  const { changed } = await readCountryPlayers({ fetch: edge.fetch, etagOf: () => null }, "SWE");

  expect(changed?.slice(0, 2)).toEqual([
    { id: "3137621", familyName: "LIV", givenName: "Herman", pos: "G", birthDate: "2006-09-02", club: "Orebro HK" },
    {
      id: "3137604",
      familyName: "OHRQVIST",
      givenName: "Felix",
      pos: "D",
      birthDate: "2006-07-24",
      club: "Linkoping HC",
    },
  ]);
  expect(changed?.[2]?.pos).toBe("F");
});
