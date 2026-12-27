import { existsSync, readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { COUNTRIES } from "../src/games/country.ts";
import type { ShownGame } from "../src/games/game.ts";
import type { RosterPick } from "../src/pools/pool-leaderboard.ts";
import { PickRow } from "../src/pools/pick-table.tsx";
import { Matchup } from "../src/ui/game-summary.tsx";
import { LiveGames } from "../src/ui/live-games.tsx";

/** What a screen reader says: the text, less anything hidden from it. */
function spoken(html: string): string {
  return html
    .replaceAll("<!-- -->", "")
    .replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>[^<]*<\/\1>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/ +/g, " ")
    .trim();
}

/** The Countries whose flags are drawn, in order. */
function flags(html: string): string[] {
  return [...html.matchAll(/class="flag flag-(\w+)"/g)].map((match) => match[1]!);
}

const pick: RosterPick = {
  pool: "a",
  draftPick: 1,
  name: "Lars Steiner",
  pos: "F",
  country: "Switzerland",
  unmatched: false,
  matchedTo: null,
  goals: 2,
  assists: 1,
  wins: null,
  shutouts: null,
  total: 3,
  eliminated: false,
  gamesPlayed: 0,
  gamesInProgress: 0,
};

const game: ShownGame = {
  number: 25,
  stage: "Quarterfinal",
  status: "scheduled",
  start: new Date("2027-01-02T18:00:00Z"),
  home: "Czechia",
  guest: "QF",
  homeScore: 0,
  guestScore: 0,
  extraTime: null,
  period: null,
};

test("a listed Pick shows its Country's flag and IIHF code, and is read out with the full name", () => {
  const html = renderToString(<PickRow pick={pick} />);

  expect(flags(html)).toEqual(["SUI"]);
  expect(html).toContain('<span aria-hidden="true">SUI</span>');
  expect(spoken(html)).toBe("1.01 F Lars Steiner Switzerland 0 2 1 – – 3");
});

test("a G Pick with no goals or assists shows 0 under G and A, not a dash", () => {
  const goaltending: RosterPick = {
    ...pick,
    pos: "G",
    name: "Team G Switzerland",
    goals: 0,
    assists: 0,
    wins: 2,
    shutouts: 1,
    total: 3,
  };
  const html = renderToString(<PickRow pick={goaltending} />);

  expect(spoken(html)).toBe("1.01 G Team G Switzerland Switzerland 0 0 0 2 1 3");
  expect(html).not.toContain("–");
});

test("a Game's Countries keep their full names beside their flags, and an undecided side has no flag", () => {
  const html = renderToString(<Matchup game={game} />);

  expect(flags(html)).toEqual(["CZE"]);
  expect(spoken(html)).toBe("Czechia vs QF");
});

test("a Game in play shows both flags and codes, and is read out with the full names", () => {
  const live = { number: 27, home: "Canada", guest: "Finland", homeScore: 2, guestScore: 1, period: "2" };
  const html = renderToString(<LiveGames games={[live]} />);

  expect(flags(html)).toEqual(["CAN", "FIN"]);
  expect(spoken(html)).toBe("Live Canada 2–1 Finland 2nd period");
});

test("every Country in the tournament has a flag drawn for it", () => {
  const styles = readFileSync("src/styles.css", "utf8");

  for (const code of Object.keys(COUNTRIES)) {
    const file = new RegExp(`\\.flag-${code} \\{\\s*background-image: url\\("\\./([^"]+)"\\)`).exec(styles)?.[1];
    expect(file && existsSync(`src/${file}`), code).toBe(true);
  }
});
