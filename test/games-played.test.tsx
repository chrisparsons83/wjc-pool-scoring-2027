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

/** Each table's column headings, in the order they come in the page. */
function headings(html: string): string[][] {
  return [...html.matchAll(/<thead>.*?<\/thead>/gs)].map(([head]) =>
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

test("a figure with Games in progress has them in brackets, which a screen reader gets in words", () => {
  const [standings, ...rosters] = gamesPlayedCells(renderToString(<Leaderboard rows={[row]} />));

  expect(standings).toEqual(["5 (1)", "5, 1 in progress"]);
  const roster = [
    ["3 (1)", "3, 1 in progress"],
    ["2", "2"],
    ["—", "—"],
    ["0", "0"],
  ];
  // Expanded, then in the panel.
  expect(rosters).toEqual([...roster, ...roster]);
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
