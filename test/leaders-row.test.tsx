import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { OverviewPage } from "../src/pools/overview-page.tsx";
import { Leaderboard } from "../src/pools/leaderboard.tsx";
import type { LeaderboardRow } from "../src/pools/pool-leaderboard.ts";

type Standing = [rank: string, handle: string, total: number];

function row([rank, handle, total]: Standing): LeaderboardRow {
  const figures = { goals: total, assists: 0, wins: 0, shutouts: 0, today: 0, gamesPlayed: 0, gamesInProgress: 0, left: null };
  return { pool: "a", rank, handle, total, ...figures, alsoIn: null, roster: [] };
}

/** The Handles on highlighted rows. */
function highlighted(html: string): string[] {
  const rows = html.match(/<tr[^>]*class="[^"]*\bleader\b[^"]*".*?<\/tr>/gs) ?? [];
  return rows.map((text) => /class="name">(?:<button[^>]*>)?([^<]+)/.exec(text)![1]!);
}

test.each<[string, Standing[], string[]]>([
  ["nobody while every Total is 0", [["T-1", "duck", 0], ["T-1", "sprx", 0]], []],
  ["the one leader", [["1", "duck", 9], ["2", "sprx", 8]], ["duck"]],
  ["everyone tied for first", [["T-1", "duck", 9], ["T-1", "sprx", 9], ["3", "juno", 2]], ["duck", "sprx"]],
])("standings highlight %s", (_, standings, leaders) => {
  const rows = standings.map(row);
  const totals = { left: null, today: 0, total: rows.reduce((sum, { total }) => sum + total, 0) };
  const overview = { formats: [{ format: "8x8" as const, pools: [{ pool: "a" as const, rows, totals }] }] };
  const fresh = { readAt: new Date(), updatedAt: null, liveGames: [], firstGameStart: null, refreshFrom: null };

  expect(highlighted(renderToString(<Leaderboard rows={rows} />))).toEqual(leaders);
  expect(highlighted(renderToString(<Leaderboard rows={rows} showPool />))).toEqual(leaders);
  expect(highlighted(renderToString(<OverviewPage overview={{ ...overview, ...fresh }} />))).toEqual(leaders);
});
