import { expect, test } from "vitest";
import type { GameDetails, Stage } from "../src/games/game.ts";
import { eliminatedCountries } from "../src/scoring/elimination.ts";
import { type PickMatch, rankRosters } from "../src/scoring/scoring.ts";

/** Games 1–29 as the 2027 schedule numbers them, with how each knockout Game turns out. The home side wins. */
const TOURNAMENT: [stage: Stage, home: string, guest: string][] = [
  ["Group B", "Czechia", "Norway"],
  ["Group A", "Sweden", "Finland"],
  ["Group B", "Canada", "Switzerland"],
  ["Group A", "USA", "Germany"],
  ["Group B", "Latvia", "Czechia"],
  ["Group A", "Slovakia", "Sweden"],
  ["Group B", "Switzerland", "Norway"],
  ["Group A", "Germany", "Finland"],
  ["Group A", "Slovakia", "USA"],
  ["Group B", "Canada", "Latvia"],
  ["Group B", "Switzerland", "Czechia"],
  ["Group A", "Finland", "USA"],
  ["Group B", "Norway", "Canada"],
  ["Group A", "Sweden", "Germany"],
  ["Group B", "Norway", "Latvia"],
  ["Group A", "Germany", "Slovakia"],
  ["Group B", "Latvia", "Switzerland"],
  ["Group A", "Finland", "Slovakia"],
  ["Group B", "Czechia", "Canada"],
  ["Group A", "USA", "Sweden"],
  ["Relegation game", "Germany", "Latvia"],
  ["Quarterfinal", "Sweden", "Switzerland"],
  ["Quarterfinal", "Canada", "Slovakia"],
  ["Quarterfinal", "USA", "Norway"],
  ["Quarterfinal", "Czechia", "Finland"],
  ["Semifinal", "Sweden", "Czechia"],
  ["Semifinal", "Canada", "USA"],
  ["Bronze medal game", "Czechia", "USA"],
  ["Gold medal game", "Sweden", "Canada"],
];

const COUNTRIES = [...new Set(TOURNAMENT.flatMap(([, home, guest]) => [home, guest]))];

/** The last Game that has to be over before IIHF can name a Game's sides. */
const DECIDED_AFTER: Partial<Record<Stage, number>> = {
  "Relegation game": 20,
  Quarterfinal: 20,
  Semifinal: 25,
  "Bronze medal game": 27,
  "Gold medal game": 27,
};

/**
 * The schedule once Games 1 to `played` are completed. A later Game's sides are IIHF's placeholders
 * until they're decided, or, with `namedLate`, until the Game has been played.
 */
function after(played: number, { namedLate = false } = {}): GameDetails[] {
  return TOURNAMENT.map(([stage, home, guest], index) => {
    const number = index + 1;
    const completed = number <= played;
    const decidedAfter = DECIDED_AFTER[stage];
    const named = completed || decidedAfter === undefined || (!namedLate && played >= decidedAfter);
    return {
      number,
      stage,
      status: completed ? "completed" : "scheduled",
      start: new Date("2026-12-26T18:00:00Z"),
      home: named ? home : "TBD",
      guest: named ? guest : "TBD",
      homeScore: completed ? 3 : 0,
      guestScore: completed ? 2 : 0,
      extraTime: null,
    };
  });
}

const eliminated = (games: GameDetails[]) => [...eliminatedCountries(games)].sort();

/** Which Countries are Eliminated once Games 1 to the given number are completed. */
const ELIMINATED_AFTER: [played: number, countries: string[]][] = [
  [0, []],
  [1, []],
  [19, []],
  [20, []],
  [21, ["Germany", "Latvia"]],
  [22, ["Germany", "Latvia", "Switzerland"]],
  [23, ["Germany", "Latvia", "Slovakia", "Switzerland"]],
  [24, ["Germany", "Latvia", "Norway", "Slovakia", "Switzerland"]],
  [25, ["Finland", "Germany", "Latvia", "Norway", "Slovakia", "Switzerland"]],
  // Both Semifinal losers still have the Bronze medal game.
  [26, ["Finland", "Germany", "Latvia", "Norway", "Slovakia", "Switzerland"]],
  [27, ["Finland", "Germany", "Latvia", "Norway", "Slovakia", "Switzerland"]],
  [28, ["Czechia", "Finland", "Germany", "Latvia", "Norway", "Slovakia", "Switzerland", "USA"]],
  [29, [...COUNTRIES].sort()],
];

test.each(ELIMINATED_AFTER)("after Game %i, the Countries with no more Games are Eliminated", (played, countries) => {
  expect(eliminated(after(played))).toEqual(countries);
});

test.each(ELIMINATED_AFTER)(
  "after Game %i, the same are Eliminated when IIHF names a Game's sides only once it's played",
  (played, countries) => {
    expect(eliminated(after(played, { namedLate: true }))).toEqual(countries);
  },
);

test("the loser of a completed Game is whoever scored less, whichever side they're listed on", () => {
  const games = after(22).map((game) => (game.number === 22 ? { ...game, homeScore: 1, guestScore: 2 } : game));

  expect(eliminated(games)).toEqual(["Germany", "Latvia", "Sweden"]);
});

test("a knockout Game still in play eliminates neither Country", () => {
  const games = after(21).map((game) =>
    game.number === 22 ? { ...game, status: "inPlay" as const, homeScore: 0, guestScore: 4 } : game,
  );

  expect(eliminated(games)).toEqual(["Germany", "Latvia"]);
});

test("nobody is Eliminated before the schedule is known", () => {
  expect(eliminated([])).toEqual([]);
});

test("Left counts the Picks whose Country is still playing, Goaltending and unmatched ones too", () => {
  const unmatched: PickMatch = { kind: "unmatched" };
  const picks = [
    { country: "Germany", match: { kind: "player", playerId: "1" } as PickMatch },
    { country: "Germany", match: { kind: "goaltending", country: "Germany" } as PickMatch },
    { country: "Latvia", match: unmatched },
    { country: "Canada", match: { kind: "player", playerId: "2" } as PickMatch },
    { country: "Sweden", match: { kind: "goaltending", country: "Sweden" } as PickMatch },
    { country: "USA", match: unmatched },
  ];

  const [row] = rankRosters([{ handle: "duck", picks }], {
    games: after(21),
    playerLines: [{ gameNumber: 4, playerId: "1", goals: 2, assists: 0 }],
    goaltendingLines: [],
    lineups: [],
    goalies: [],
    now: new Date("2027-01-02T18:00:00Z"),
  });

  expect(row?.left).toBe(3);
  expect(row?.picks.map((pick) => pick.eliminated)).toEqual([true, true, true, false, false, false]);
  // An Eliminated Pick keeps its points.
  expect(row).toMatchObject({ total: 2 });
});

test("Left is nothing to do with rank", () => {
  const rows = rankRosters(
    [
      { handle: "allen", picks: [{ country: "Germany", match: { kind: "unmatched" } as PickMatch }] },
      { handle: "barrill", picks: [{ country: "Canada", match: { kind: "unmatched" } as PickMatch }] },
    ],
    { games: after(21), playerLines: [], goaltendingLines: [], lineups: [], goalies: [], now: new Date("2027-01-02T18:00:00Z") },
  );

  expect(rows.map(({ rank, handle, left }) => [rank, handle, left])).toEqual([
    ["T-1", "allen", 0],
    ["T-1", "barrill", 1],
  ]);
});
