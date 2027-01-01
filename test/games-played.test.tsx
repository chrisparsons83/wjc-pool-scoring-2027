import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { standingsChanges } from "../src/changes/changes.ts";
import { ManagerPageView } from "../src/managers/manager-page-view.tsx";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { getOverview } from "../src/pools/all-pools.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { DraftPage } from "../src/pools/draft-page.tsx";
import { GamePage } from "../src/pools/game-page.tsx";
import { getGameView } from "../src/pools/game-view.ts";
import { Leaderboard } from "../src/pools/leaderboard.tsx";
import { OverviewPage } from "../src/pools/overview-page.tsx";
import { syncGame, syncLineups, syncPlayers } from "../src/iihf/sync-iihf.ts";
import { getPoolLeaderboard, type LeaderboardRow } from "../src/pools/pool-leaderboard.ts";
import { goaltending, roster, skater } from "./changes.ts";
import { createHarness, type Harness, type PlayerEntry, syncWithGame10InPlay } from "./harness.ts";

const SUVANTO = "3140097"; // 2 assists in Finland v Latvia
const VANHANEN = "901";
const BOELIUS = "902";

const FINNS: PlayerEntry[] = [
  { id: SUVANTO, givenName: "Oliver", familyName: "SUVANTO", position: "F" },
  { id: VANHANEN, givenName: "Matias", familyName: "VANHANEN", position: "F" },
  { id: BOELIUS, givenName: "Lasse", familyName: "BOELIUS", position: "D" },
];

/**
 * Partway through Game 10, Finland v Latvia, with a squad published for Finland alone and no lineup. The schedule
 * already has Finland's Game 26 completed, which only its Goaltending counts.
 */
async function finlandInPlay(): Promise<Harness> {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", FINNS);
  await syncPlayers(edge);
  return edge;
}

/** Each drafted Finn's games played and in progress, as the standings have them. */
function finns(edge: Harness) {
  const picks = (["a", "b", "c", "d", "e"] as const)
    .flatMap((pool) => getPoolLeaderboard(edge, pool).rows)
    .flatMap(({ roster }) => roster)
    .filter(({ country, matchedTo }) => country === "Finland" && matchedTo);
  return Object.fromEntries(
    picks.map(({ name, gamesPlayed, gamesInProgress }) => [name, [gamesPlayed, gamesInProgress]]),
  );
}

test("a started Game with no stored lineup counts for Goaltending and skaters with a point, then for all in it", async () => {
  const edge = await finlandInPlay();
  expect(finns(edge)).toMatchObject({
    "Team G Finland": [2, 1],
    "Oliver Suvanto": [1, 1],
    "Matias Vanhanen": [0, 0],
    "Lasse Boelius": [0, 0],
  });

  edge.serveLineups(10, { FIN: [VANHANEN] });
  await syncLineups(edge, 10);
  expect(finns(edge)).toMatchObject({ "Matias Vanhanen": [1, 1], "Lasse Boelius": [0, 0] });

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);
  expect(finns(edge)).toMatchObject({ "Team G Finland": [2, 0], "Matias Vanhanen": [1, 0] });
});

test("a Roster's row has its Picks' games played added up, with an unmatched Pick and an awaiting one adding none", async () => {
  const edge = await finlandInPlay();
  const rows = (["a", "b", "c", "d", "e"] as const).flatMap((pool) => getPoolLeaderboard(edge, pool).rows);
  const total = (row: LeaderboardRow, figure: "gamesPlayed" | "gamesInProgress") =>
    row.roster.reduce((sum, pick) => sum + pick[figure], 0);

  for (const row of rows) {
    expect([row.gamesPlayed, row.gamesInProgress]).toEqual([total(row, "gamesPlayed"), total(row, "gamesInProgress")]);
    for (const pick of row.roster.filter((pick) => pick.matchedTo === null)) expect(pick.gamesPlayed).toBe(0);
  }
  expect(rows.some((row) => row.gamesPlayed > 0)).toBe(true);
});

/** Each table's column headings as they read, without any tooltip's words, in the order they come in the page. */
function headings(html: string): string[][] {
  const shown = html.replace(/<span[^>]*role="tooltip"[^>]*>.*?<\/span>/gs, "");
  return [...shown.matchAll(/<thead>.*?<\/thead>/gs)].map(([head]) =>
    [...head.matchAll(/<th[^>]*>(.*?)<\/th>/gs)].map(([, heading]) => heading!.replace(/<[^>]+>|<!-- -->/g, "")),
  );
}

/** A cell's text as it looks, and as a screen reader has it. */
function seenAndHeard(cell: string): [seen: string, heard: string] {
  const text = (html: string) => html.replaceAll("<!-- -->", "").replace(/<[^>]+>/g, "");
  const without = (pattern: RegExp) => text(cell.replace(pattern, ""));
  return [
    without(/<span class="visually-hidden">.*?<\/span>/gs),
    without(/<span aria-hidden="true">.*?<\/span>/gs),
  ];
}

/** Every GP cell in the page, seen and heard. */
function gamesPlayedCells(html: string): [string, string][] {
  return [...html.matchAll(/<td[^>]*class="number games-played"[^>]*>(.*?)<\/td>/gs)].map(([, cell]) =>
    seenAndHeard(cell!),
  );
}

const picks = [
  skater("In Progress", { draftPick: 1, gamesPlayed: 3, gamesInProgress: 1 }),
  skater("Between Games", { draftPick: 2, gamesPlayed: 2 }),
  skater("Not Matched", { draftPick: 3, unmatched: true, matchedTo: null }),
  skater("Awaiting Squad", { draftPick: 4, matchedTo: null }),
];
const row = roster("chrisp", picks);

test("GP is just before G in standings, a combined ranking and a Roster's Picks, expanded or in the panel", () => {
  const [standings, ...rosters] = headings(renderToString(<Leaderboard rows={[row]} />));
  expect(standings).toEqual(["Rank", "Manager", "GP", "G", "A", "W", "SO", "Today", "Total"]);
  expect(rosters).toHaveLength(2);
  for (const columns of rosters) {
    expect(columns).toEqual(["Pick", "Pos", "Player", "Country", "GP", "G", "A", "W", "SO", "Pts"]);
  }

  const [ranking] = headings(renderToString(<Leaderboard rows={[row]} showPool />));
  expect(ranking).toEqual(["Rank", "Manager", "Pool", "GP", "G", "A", "W", "SO", "Today", "Total"]);
});

const PICK_COLUMNS = ["Pick", "Pos", "Player", "Country", "GP", "G", "A", "W", "SO", "Pts"];

/** How many columns each expanded row spans. */
function expansionSpans(html: string): number[] {
  return [...html.matchAll(/<td colSpan="(\d+)" class="drill-in">/g)].map(([, span]) => Number(span));
}

test("10×10 standings and their combined ranking have no GP or Left, even with a Left count, but their lists of Picks do", () => {
  for (const pool of ["d", "e"] as const) {
    for (const left of [null, 3]) {
      const rows = [roster("chrisp", picks, { pool, left })];
      for (const showPool of [false, true]) {
        const html = renderToString(<Leaderboard rows={rows} showPool={showPool} />);
        const [standings, ...rosters] = headings(html);
        expect(standings).not.toContain("GP");
        expect(standings).not.toContain("Left");
        expect(rosters).toEqual([PICK_COLUMNS, PICK_COLUMNS]);
        // The Picks' GP cells only: the row has none, nor a count of Games in progress.
        expect(gamesPlayedCells(html)).toHaveLength(2 * picks.length);
        expect(expansionSpans(html)).toEqual([standings!.length]);
      }
    }
  }
});

test("an 8×8 expanded row spans the standings' columns, GP and Left among them", () => {
  for (const showPool of [false, true]) {
    const rows = [roster("chrisp", picks, { left: 7 })];
    const html = renderToString(<Leaderboard rows={rows} showPool={showPool} />);
    const [standings] = headings(html);
    expect(standings).toContain("GP");
    expect(standings).toContain("Left");
    expect(expansionSpans(html)).toEqual([standings!.length]);
  }
});

test("a list of Picks has only the number in GP, with a Game in progress or not", () => {
  const [, ...rosters] = gamesPlayedCells(renderToString(<Leaderboard rows={[row]} />));

  const roster = [
    ["3", "3"],
    ["2", "2"],
    ["—", "—"],
    ["0", "0"],
  ];
  // Expanded, then in the panel.
  expect(rosters).toEqual([...roster, ...roster]);
});

const between = skater("Between Games", { gamesPlayed: 3 });

/** The standings' own GP cells, leaving out those of the Picks, expanded or in the panel. */
function standingsCells(html: string): [string, string][] {
  const outsidePicks = html.replace(/<table class="picks">.*?<\/table>/gs, "");
  return gamesPlayedCells(outsidePicks);
}

test("while one Roster has a Pick in a Game, every row has its count in brackets, (0) included", () => {
  const rows = [
    roster("chrisp", picks),
    roster("tgmills", [between]),
    // Its only Pick's Country is Eliminated: no exception. Standings have no more of a Scratched one than its 0.
    roster("zodiac", [skater("Gone Home", { eliminated: true })]),
  ];

  for (const showPool of [false, true]) {
    expect(standingsCells(renderToString(<Leaderboard rows={rows} showPool={showPool} />))).toEqual([
      ["5 (1)", "5, 1 in progress"],
      ["3 (0)", "3, 0 in progress"],
      ["0 (0)", "0, 0 in progress"],
    ]);
  }
});

test("with no Pick of the table's Rosters in a Game, no row has brackets", () => {
  const rows = [roster("chrisp", [between]), roster("tgmills", [])];

  expect(standingsCells(renderToString(<Leaderboard rows={rows} />))).toEqual([
    ["3", "3"],
    ["0", "0"],
  ]);
});

test("a combined ranking decides from all its own rows, whichever Pool has the Pick in a Game", () => {
  const rows = [
    roster("chrisp", [between]),
    roster("tgmills", [between], { pool: "b" }),
    roster("zodiac", picks, { pool: "c" }),
  ];

  expect(standingsCells(renderToString(<Leaderboard rows={rows} showPool />)).map(([seen]) => seen)).toEqual([
    "3 (0)",
    "3 (0)",
    "5 (1)",
  ]);
});

/** The words of each listed Pick's name cell: the name, then anything said about them after it. */
function nameCells(html: string): string[] {
  return [...html.matchAll(/<td class="pos">.*?<\/td><td>(.*?)<\/td>/gs)].map(([, cell]) =>
    cell!
      .replaceAll("<!-- -->", "")
      .replace(/<[^>]+>/g, " ")
      .replace(/ +/g, " ")
      .trim(),
  );
}

test("a Pick in a Game in progress has the Live tag after its name, in both formats, and no other does", () => {
  const listed = [
    ...picks,
    goaltending("Canada", { draftPick: 5, gamesPlayed: 1, gamesInProgress: 1 }),
    skater("Gone Home", { draftPick: 6, gamesPlayed: 4, eliminated: true }),
  ];
  const names = [
    "In Progress Live",
    "Between Games",
    "Not Matched not matched",
    "Awaiting Squad",
    "Team G Canada Live",
    "Gone Home Out",
  ];

  for (const pool of ["a", "d"] as const) {
    const html = renderToString(<Leaderboard rows={[roster("chrisp", listed, { pool })]} />);
    // Expanded, then in the panel.
    expect(nameCells(html)).toEqual([...names, ...names]);
    expect(html.match(/<span class="live-tag">Live<\/span>/g)).toHaveLength(4);
  }
});

const STANDINGS_TIP = "Games played. The number in parentheses is how many picks are in a game right now.";
const PICKS_TIP = "Games played.";

/**
 * What each GP heading in the page tells a screen reader about itself: the words of the tooltip that its button is
 * described by. Fails for a heading that isn't announced as "GP", or has no button or tooltip.
 */
function gamesPlayedTips(html: string): string[] {
  const found = [...html.matchAll(/<th[^>]*aria-label="GP"[^>]*>(.*?)<\/th>/gs)].map(([, cell]) => {
    const id = /<button[^>]*aria-describedby="([^"]+)"[^>]*>GP<\/button>/.exec(cell!)![1]!;
    return new RegExp(`<span[^>]*id="${id}"[^>]*role="tooltip"[^>]*>(.*?)</span>`).exec(cell!)![1]!;
  });
  expect(found).toHaveLength(headings(html).flat().filter((heading) => heading === "GP").length);
  return found;
}

test("every GP heading has a tooltip saying what the numbers mean in its kind of table", () => {
  for (const showPool of [false, true]) {
    const eightByEight = renderToString(<Leaderboard rows={[row]} showPool={showPool} />);
    // The standings, then the Picks expanded and in the panel.
    expect(gamesPlayedTips(eightByEight)).toEqual([STANDINGS_TIP, PICKS_TIP, PICKS_TIP]);

    const rows = [roster("chrisp", picks, { pool: "d" })];
    const tenByTen = renderToString(<Leaderboard rows={rows} showPool={showPool} />);
    expect(gamesPlayedTips(tenByTen)).toEqual([PICKS_TIP, PICKS_TIP]);
  }
});

test("a closed tooltip is hidden, in a browser without popovers too", () => {
  const boxes = [...renderToString(<Leaderboard rows={[row]} />).matchAll(/<span[^>]*role="tooltip"[^>]*>/g)];

  expect(boxes).toHaveLength(3);
  for (const [box] of boxes) expect(box).toContain('hidden=""');
});

test("each GP tooltip on a page has its own id", () => {
  const rows = [row, roster("tgmills", picks)];
  const html = renderToString(<Leaderboard rows={rows} />);
  const ids = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map(([, id]) => id);

  // The standings' one, then each Roster's Picks expanded, and the first's in the panel.
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
});

test("a change in GP alone is neither highlighted nor announced", () => {
  const picks = (given: Parameters<typeof skater>[1]) => [
    skater("Gavin McKenna", given),
    goaltending("Canada", { draftPick: 2, ...given }),
  ];
  const standings = (given: Parameters<typeof skater>[1]) => ({ rows: [roster("chrisp", picks(given))], liveGames: [] });

  const found = standingsChanges(standings({}), standings({ gamesPlayed: 1, gamesInProgress: 1 }));

  expect(found).toEqual({ highlights: new Set(), toasts: null });
});

test("GP isn't on All Pools, a Game page, the draft board or a Manager page's summary of a Roster", async () => {
  const edge = await finlandInPlay();
  const manager = getManagerPage(edge, "tgmills")!;
  const without = [
    <OverviewPage overview={getOverview(edge)} />,
    <GamePage page={getGameView(edge, 10)!} />,
    <DraftPage board={getDraftBoard(edge, "a")} />,
  ];

  for (const page of without) expect(headings(renderToString(page)).flat()).not.toContain("GP");

  // Each Roster has its summary and then its Picks.
  const columns = headings(renderToString(<ManagerPageView page={manager} />));
  expect(columns).toHaveLength(2 * manager.rosters.length);
  expect(columns.map((headings) => headings.includes("GP"))).toEqual(manager.rosters.flatMap(() => [false, true]));
});
