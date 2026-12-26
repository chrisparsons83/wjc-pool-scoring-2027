import { expect, test } from "vitest";
import type { GameDetails } from "../src/games/game.ts";
import {
  type FinalResult,
  type PickMatch,
  rankRosters,
  type ScoringFacts,
  toGoaltendingLines,
} from "../src/scoring/scoring.ts";

function game(number: number, details: Partial<GameDetails> = {}): GameDetails {
  const start = new Date("2026-12-26T18:00:00Z");
  const result = { home: "Canada", guest: "Sweden", homeScore: 1, guestScore: 0, extraTime: null };
  return { number, stage: "Group A", status: "completed", start, ...result, ...details };
}

function facts(given: Partial<ScoringFacts> = {}): ScoringFacts {
  const now = new Date("2026-12-28T18:00:00Z");
  return { games: [], playerLines: [], goaltendingLines: [], goalies: [], now, ...given };
}

/** A Pick's match and Country. Which Country makes no difference to a skater's points. */
const player = (playerId: string) => ({ match: { kind: "player", playerId } as PickMatch, country: "Canada" });
const goaltending = (country: string) => ({ match: { kind: "goaltending", country } as PickMatch, country });
const unmatched = { match: { kind: "unmatched" } as PickMatch, country: "Canada" };

/** What the two Countries' Goaltending Picks score from one Game, in home, guest order. */
function goaltendingScores(result: FinalResult) {
  const { home, guest } = result;
  const rows = rankRosters(
    [home, guest].map(({ country }) => ({ handle: country, picks: [goaltending(country)] })),
    facts({ games: [game(result.gameNumber)], goaltendingLines: toGoaltendingLines(result) }),
  );
  return [home, guest].map(({ country }) => {
    const { wins, shutouts, total } = rows.find((row) => row.handle === country)!;
    return { wins, shutouts, total };
  });
}

/** `goals` is the final score, which counts a shootout as one goal to its winner. */
function final(home: number, guest: number, { shootout = false } = {}): FinalResult {
  return {
    gameNumber: 1,
    home: { country: "Canada", goals: home },
    guest: { country: "Sweden", goals: guest },
    shootout,
  };
}

test("a goal is 1 and an assist is 1, the same for a forward and a defender", () => {
  const forward = { pos: "F", ...player("1") };
  const defender = { pos: "D", ...player("2") };

  const [row] = rankRosters(
    [{ handle: "duck", picks: [forward, defender] }],
    facts({
      games: [game(1), game(2)],
      playerLines: [
        { gameNumber: 1, playerId: "1", goals: 2, assists: 1 },
        { gameNumber: 2, playerId: "1", goals: 0, assists: 1 },
        { gameNumber: 1, playerId: "2", goals: 1, assists: 2 },
        // Nobody drafted this Player.
        { gameNumber: 1, playerId: "3", goals: 4, assists: 0 },
      ],
    }),
  );

  expect(row?.picks).toMatchObject([
    { pos: "F", goals: 2, assists: 2, total: 4 },
    { pos: "D", goals: 1, assists: 2, total: 3 },
  ]);
  expect(row).toMatchObject({ handle: "duck", goals: 3, assists: 4, wins: 0, shutouts: 0, total: 7 });
});

const lost = { wins: 0, shutouts: 0, total: 0 };

test.each([
  ["regulation", final(5, 2)],
  ["overtime", final(3, 2)],
  ["a shootout", final(3, 2, { shootout: true })],
])("a Goaltending win in %s is 1, and the loss is 0", (_, result) => {
  expect(goaltendingScores(result)).toEqual([{ wins: 1, shutouts: 0, total: 1 }, lost]);
});

// Who was in net isn't an input, so a shutout shared by two goalies can't be told apart from any other.
test("a shutout is the Country's, even if two goalies split the Game, and adds 1 to the win", () => {
  expect(goaltendingScores(final(0, 4))).toEqual([lost, { wins: 1, shutouts: 1, total: 2 }]);
});

test("in a 0–0 Game decided by a shootout both keep their shutout: the winner scores 2, the loser 1", () => {
  expect(goaltendingScores(final(1, 0, { shootout: true }))).toEqual([
    { wins: 1, shutouts: 1, total: 2 },
    { wins: 0, shutouts: 1, total: 1 },
  ]);
});

test("an unmatched Pick scores 0 and stays marked unmatched", () => {
  const [row] = rankRosters(
    [{ handle: "duck", picks: [unmatched, player("1")] }],
    facts({ games: [game(1)], playerLines: [{ gameNumber: 1, playerId: "1", goals: 1, assists: 0 }] }),
  );

  expect(row?.picks[0]).toMatchObject({ match: { kind: "unmatched" }, goals: 0, assists: 0, total: 0 });
  expect(row).toMatchObject({ total: 1 });
});

test("a skater scores while the Game is in play, but a win and a shutout wait for the final result", () => {
  const [row] = rankRosters(
    [{ handle: "duck", picks: [player("1"), goaltending("Canada")] }],
    facts({
      games: [game(1, { status: "inPlay" })],
      playerLines: [{ gameNumber: 1, playerId: "1", goals: 1, assists: 0 }],
      goaltendingLines: toGoaltendingLines(final(2, 0)),
    }),
  );

  expect(row?.picks.map((pick) => pick.total)).toEqual([1, 0]);
});

/** Two Canadian goalies and a Swedish one, by IIHF id. */
const goalies = [
  { id: "31", country: "Canada" },
  { id: "32", country: "Canada" },
  { id: "33", country: "Sweden" },
];

test("a goalie's assist in a shutout win gives every G Pick of their Country 3", () => {
  const rows = rankRosters(
    ["duck", "sprx"].map((handle) => ({ handle, picks: [goaltending("Canada")] })),
    facts({
      games: [game(1)],
      goalies,
      playerLines: [{ gameNumber: 1, playerId: "31", goals: 0, assists: 1 }],
      goaltendingLines: toGoaltendingLines(final(2, 0)),
    }),
  );

  const scored = { goals: 0, assists: 1, wins: 1, shutouts: 1, total: 3 };
  expect(rows).toMatchObject([
    { handle: "duck", ...scored },
    { handle: "sprx", ...scored },
  ]);
});

test("the goals and assists of a Country's goalies add up, without its skaters' or another Country's goalies'", () => {
  const [row] = rankRosters(
    [{ handle: "duck", picks: [goaltending("Canada"), goaltending("Sweden"), player("1")] }],
    facts({
      games: [game(1)],
      goalies,
      playerLines: [
        { gameNumber: 1, playerId: "31", goals: 1, assists: 1 },
        { gameNumber: 1, playerId: "32", goals: 0, assists: 1 },
        { gameNumber: 1, playerId: "1", goals: 4, assists: 0 },
      ],
    }),
  );

  expect(row?.picks).toMatchObject([
    { goals: 1, assists: 2, total: 3 },
    { goals: 0, assists: 0, total: 0 },
    { goals: 4, assists: 0, total: 4 },
  ]);
  expect(row).toMatchObject({ goals: 5, assists: 2, total: 7 });
});

test("a goalie's goal counts while the Game is in play, towards Today too, before any win or shutout does", () => {
  const [row] = rankRosters(
    [{ handle: "duck", picks: [goaltending("Canada")] }],
    facts({
      now: new Date("2026-12-26T19:00:00Z"),
      games: [game(1, { status: "inPlay" })],
      goalies,
      playerLines: [{ gameNumber: 1, playerId: "31", goals: 1, assists: 0 }],
      goaltendingLines: toGoaltendingLines(final(1, 0)),
    }),
  );

  expect(row).toMatchObject({ goals: 1, wins: 0, shutouts: 0, today: 1, total: 1 });
});

/** Ranks one-Pick Rosters, each given as its Handle, what that Pick has scored, and its Pool. */
function rankScorers(...scorers: [handle: string, goals: number, pool?: string][]) {
  return rankRosters(
    scorers.map(([handle, , pool = "a"]) => ({ pool, handle, picks: [player(handle)] })),
    facts({
      games: [game(1)],
      playerLines: scorers.map(([handle, goals]) => ({ gameNumber: 1, playerId: handle, goals, assists: 0 })),
    }),
  );
}

test("Managers level on points share a rank and are listed alphabetically by Handle", () => {
  const rows = rankScorers(["tgmills", 1], ["sprx", 3], ["duck", 5], ["barrill", 3]);

  expect(rows.map(({ rank, handle, total }) => [rank, handle, total])).toEqual([
    ["1", "duck", 5],
    ["T-2", "barrill", 3],
    ["T-2", "sprx", 3],
    ["4", "tgmills", 1],
  ]);
});

test("Rosters from several Pools rank together, each keeping its Pool", () => {
  const rows = rankScorers(["duck", 2, "a"], ["hannibal", 4, "c"], ["allen", 2, "b"]);

  expect(rows.map(({ rank, handle, pool }) => [rank, handle, pool])).toEqual([
    ["1", "hannibal", "c"],
    ["T-2", "allen", "b"],
    ["T-2", "duck", "a"],
  ]);
});

// Both of these Games start on 27 December UTC, but only the second is on the 27th in Mountain Time.
const lateOnThe26th = game(1, { start: new Date("2026-12-27T02:00:00Z") });
const onThe27th = game(2, { start: new Date("2026-12-27T21:00:00Z") });

test.each([
  ["the evening of the 26th, already the 27th in UTC", "2026-12-27T04:00:00Z", 3],
  ["the evening of the 27th, already the 28th in UTC", "2026-12-28T03:00:00Z", 2],
])("Today is the Mountain Time day: %s", (_, now, today) => {
  const [row] = rankRosters(
    [{ handle: "duck", picks: [player("1"), goaltending("Canada")] }],
    facts({
      now: new Date(now),
      games: [lateOnThe26th, onThe27th],
      playerLines: [{ gameNumber: 1, playerId: "1", goals: 3, assists: 0 }],
      goaltendingLines: toGoaltendingLines({ ...final(3, 0), gameNumber: 2 }),
    }),
  );

  expect(row).toMatchObject({ today, total: 5 });
});
