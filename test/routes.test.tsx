import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { CheckPageView } from "../src/checks/check-page-view.tsx";
import { getCheckPage } from "../src/checks/check-page.ts";
import { GamePage } from "../src/pools/game-page.tsx";
import { getPoolGame } from "../src/pools/pool-game.ts";
import { PoolPage } from "../src/pools/pool-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getPoolSchedule } from "../src/pools/pool-schedule.ts";
import { SchedulePage } from "../src/pools/schedule-page.tsx";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, syncWithGame10InPlay } from "./harness.ts";

test("/pool/{p} renders", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("christhrowsrocks");
  // No IIHF Players are synced, so every skater is unmatched.
  expect(html).toContain("not matched");
});

test("/check renders its unmatched Picks", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<CheckPageView page={getCheckPage(edge)} />);

  expect(html).toContain("Unmatched Picks");
  // No IIHF Players are synced, so every drafted skater is unmatched.
  expect(html).toContain("Lasse Boelius");
  expect(html).toContain("No Draft Pick is claimed twice.");
});

test("/pool/{p} renders a Game in play, with times that don't depend on the viewer", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("● LIVE");
  expect(html).toContain("2nd period");
  expect(html).toContain("10:45 PM UTC");
});

/** A page's HTML as the text a viewer reads, a Game's row to a line. */
function readable(html: string): string {
  return html
    .replaceAll("<!-- -->", "")
    .replaceAll("</li>", "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/ +/g, " ");
}

/** Every link in a page, in order. */
function links(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]!);
}

test("/pool/{p}/schedule renders each Game's state, with its row linking to the Game", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  await syncGame(edge, 26);

  const html = renderToString(<SchedulePage schedule={getPoolSchedule(edge, "a")} />);
  const rows = readable(html).split("\n");
  const row = (matchup: string) => rows.find((text) => text.includes(matchup))!;

  expect(row("Finland 5–0 Latvia")).toMatch(/Group B .*● LIVE 2nd period .*8 picks · \+0 pts/);
  expect(row("Sweden 4–3 Finland")).toMatch(/SF .*Final \(SO\) .*17 picks · \+1 pt\b/);
  expect(row("Latvia 1–2 Canada")).toContain("Final (OT)");
  expect(links(html)).toContain("/pool/a/game/10");
});

test("/pool/{p}/schedule renders undecided Games with IIHF's placeholders", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const text = readable(renderToString(<SchedulePage schedule={getPoolSchedule(edge, "a")} />));

  expect(text).toMatch(/Relegation game A5 vs B5 .*– picks/);
  expect(text).toContain("Saturday, December 26");
  // Before the Game, its start: the time alone when the date is the one the Game is listed under.
  expect(text).toMatch(/Czechia vs Norway 6:00 PM UTC/);
  expect(text).toMatch(/USA vs Germany Sun, Dec 27, 1:30 AM UTC/);
});

test("/pool/{p}/game/{n} renders a Game in play, with each of the Pool's Picks and its Manager", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />);
  const text = readable(html);

  expect(text).toContain("Group B");
  expect(text).toContain("Finland 5–0 Latvia");
  expect(text).toContain("● LIVE 2nd period");
  expect(text).toContain("Finland Goaltending barrill · Pool A");
  // Managers with nothing in the Game aren't listed.
  expect(text).not.toContain("tgmills");
  // The switcher keeps the Game, and the tabs lead back to the schedule.
  expect(links(html)).toEqual([
    ...["a", "b", "c", "d", "e"].map((pool) => `/pool/${pool}/game/10`),
    "/pool/a",
    "/pool/a/schedule",
  ]);
});

test("/pool/{p}/game/{n} says so when the Pool has no Players in the Game", async () => {
  const edge = createHarness();
  // No sheet is synced, so nobody has a Pick.
  await syncSchedule(edge);

  const text = readable(renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />));

  expect(text).toContain("No Players from Pool A in this Game.");
});

test("/pool/{p}/game/{n} renders an undecided Game", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const text = readable(renderToString(<GamePage page={getPoolGame(edge, "a", 21)!} />));

  expect(text).toContain("Relegation game");
  expect(text).toContain("A5 vs B5");
  expect(text).toContain("Matchup not yet decided");
});

test("the leaderboard's LIVE chips link to the Pool's page for the Game", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "b")} />);

  expect(links(html)).toContain("/pool/b/game/10");
});

test("the tabs and switcher keep the viewer on the same page type", async () => {
  const edge = createHarness();

  const standings = links(renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "b")} />));
  const schedule = links(renderToString(<SchedulePage schedule={getPoolSchedule(edge, "b")} />));

  const tabs = ["/pool/b", "/pool/b/schedule"];
  expect(standings).toEqual(["/pool/a", "/pool/b", "/pool/c", "/pool/d", "/pool/e", ...tabs]);
  expect(schedule).toEqual([...["a", "b", "c", "d", "e"].map((pool) => `/pool/${pool}/schedule`), ...tabs]);
});
