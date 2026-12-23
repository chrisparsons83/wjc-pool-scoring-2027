import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { CheckPageView } from "../src/checks/check-page-view.tsx";
import { getCheckPage } from "../src/checks/check-page.ts";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { ManagerPageView } from "../src/managers/manager-page-view.tsx";
import { FormatRankingPage } from "../src/pools/format-ranking-page.tsx";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { OverviewPage } from "../src/pools/overview-page.tsx";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { DraftPage } from "../src/pools/draft-page.tsx";
import { GamePage } from "../src/pools/game-page.tsx";
import { getPoolGame } from "../src/pools/pool-game.ts";
import { PoolPage } from "../src/pools/pool-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getPoolSchedule } from "../src/pools/pool-schedule.ts";
import { SchedulePage } from "../src/pools/schedule-page.tsx";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { pageMeta } from "../src/ui/page-meta.ts";
import type { Edge } from "../src/edge.ts";
import { createHarness, readable, recordedGame, serveResults, syncWithGame10InPlay } from "./harness.ts";

test("/pool/{p} renders", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("christhrowsrocks");
});

/** The cells of one Player's row in each list of Picks in a page. */
function pickRows(html: string, name: string): string[] {
  return (html.match(/<tr[^>]*>.*?<\/tr>/g) ?? [])
    .filter((row) => row.includes('class="pos"') && row.includes(name))
    .map((row) => readable(row).trim());
}

/** Every public page that lists Picks, rendered. Barrill drafted Boelius, a Finn, in Pool A. */
function pickPages(edge: Edge): string[] {
  return [
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />),
    renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />),
    renderToString(<ManagerPageView page={getManagerPage(edge, "barrill")!} />),
  ];
}

test("every page that lists Picks shows 0s for one awaiting its squad, and \"not matched\" once it's unmatched", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  for (const html of pickPages(edge)) {
    const rows = pickRows(html, "Lasse Boelius");
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).not.toContain("not matched");
      expect(row).toMatch(/0 0 – – 0$/);
    }
  }

  edge.servePlayers("FIN", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  for (const html of pickPages(edge)) {
    for (const row of pickRows(html, "Lasse Boelius")) {
      expect(row).toContain("not matched");
      expect(row).toMatch(/— — – – —$/);
    }
  }
});

test("/check renders its unmatched Players", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  edge.servePlayers("FIN", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  const html = renderToString(<CheckPageView page={getCheckPage(edge)} />);

  expect(html).toContain("Probably cut");
  expect(html).toContain("Lasse Boelius");
  expect(html).toContain("No draft pick is claimed twice.");
});

test("/pool/{p} renders a Game in play, with times that don't depend on the viewer", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain(">Live</span>");
  expect(html).toContain("2nd period");
  expect(html).toContain("10:45 PM UTC");
});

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
  const row = (matchup: string) => rows.find((text) => text.includes(matchup) && !text.includes("World Juniors"))!;

  expect(row("Finland 5–0 Latvia")).toMatch(/Group B .*Live 2nd period .*8 picks, \+0 pts/);
  expect(row("Sweden 4–3 Finland")).toMatch(/SF .*Final \(SO\) .*17 picks, \+1 pt\b/);
  expect(row("Latvia 1–2 Canada")).toContain("Final (OT)");
  expect(links(html)).toContain("/pool/a/game/10");
});

test("/pool/{p}/schedule marks today's date, on a day with Games", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  const marked = () => {
    const html = renderToString(<SchedulePage schedule={getPoolSchedule(edge, "a")} />);
    return [...html.matchAll(/aria-current="date"[^>]*>([^<]+)/g)].map((match) => match[1]);
  };

  // Before the tournament the page opens at the first day, which isn't today.
  expect(marked()).toEqual([]);
  // 05:30 UTC on Dec 29 is still Dec 28 in Alberta.
  edge.setNow("2026-12-29T05:30:00Z");
  expect(marked()).toEqual(["Monday, December 28"]);
});

test("/pool/{p}/schedule renders undecided Games with IIHF's placeholders", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const text = readable(renderToString(<SchedulePage schedule={getPoolSchedule(edge, "a")} />));

  // Nothing to count until both sides are known.
  expect(text).toMatch(/Relegation game A5 vs B5/);
  expect(text.split("\n").find((row) => row.includes("A5 vs B5"))).not.toContain("picks");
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
  expect(text).toContain("Live 2nd period");
  // The Stage follows the matchup, so it isn't a label over the heading.
  expect(text.indexOf("Group B")).toBeGreaterThan(text.indexOf("Finland 5–0 Latvia"));
  expect(text).toContain("Team G Finland barrill, Pool A");
  // Managers with nothing in the Game aren't listed. The header names tgmills, so only look below it.
  expect(readable(/<main>.*<\/main>/s.exec(html)![0])).not.toContain("tgmills");
  // The switcher keeps the Game, and the tabs lead back to the schedule.
  expect(links(html)).toEqual([
    ...["a", "b", "c", "d", "e"].map((pool) => `/pool/${pool}/game/10`),
    "/all",
    "/pool/a",
    "/pool/a/schedule",
    "/pool/a/draft",
  ]);
});

test("/pool/{p}/game/{n} links to the other Games in play, and not to its own", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const gameLinks = (number: number) => {
    const html = renderToString(<GamePage page={getPoolGame(edge, "a", number)!} />);
    return links(/<div class="bar">.*?<main>/s.exec(html)![0]).filter((href) => href.includes("/game/"));
  };

  expect(gameLinks(15)).toEqual(["/pool/a/game/10"]);
  expect(gameLinks(10)).toEqual([]);
});

test("/pool/{p}/game/{n} says so for a Country the Pool has no Players from", async () => {
  const edge = createHarness();
  // No sheet is synced, so nobody has a Pick.
  await syncSchedule(edge);

  const text = readable(renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />));

  expect(text).toContain("No players from Pool A on Finland.");
  expect(text).toContain("No players from Pool A on Latvia.");
});

test("/pool/{p}/game/{n} renders an undecided Game", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const html = renderToString(<GamePage page={getPoolGame(edge, "a", 21)!} />);
  const text = readable(html);

  expect(text).toContain("Relegation game");
  expect(text).toContain("A5 vs B5");
  expect(text).toContain("Matchup not yet decided.");
  expect(html).not.toContain("<button");
  expect(text).not.toContain("Goals");
});

/** A Game page's text for Pool A, below its header. */
function gameText(edge: Edge, number: number): string {
  const html = renderToString(<GamePage page={getPoolGame(edge, "a", number)!} />);
  return readable(/<main>.*<\/main>/s.exec(html)![0]);
}

test("/pool/{p}/game/{n} lists each goal, with its scorer, assisters and their Managers", async () => {
  const edge = createHarness();
  edge.playerOverrides = [
    { country: "Finland", sheetName: "Luca Santala", iihfPlayerId: "3135998" },
    { country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" },
  ];
  edge.servePlayers("FIN", [{ id: "3131461", givenName: "Aatu", familyName: "TESTAMAN", position: "D" }]);
  const game = recordedGame("in-play");
  const goals = game.events.events.filter((event: any) => event.type === "goal");
  goals[1].assistIds = [];
  delete goals[2].playerId;
  delete goals[2].assistIds;
  await syncWithGame10InPlay(edge);
  await syncPlayers(edge);
  edge.serveGame(10, game);
  await syncGame(edge, 10);

  const text = gameText(edge, 10);

  expect(text.indexOf("Goals")).toBeGreaterThan(text.indexOf("Group B"));
  expect(text.indexOf("Goals")).toBeLessThan(text.indexOf("Team G Finland"));
  const lines = text.slice(text.indexOf("Goals"), text.lastIndexOf("\n")).split("\n").map((line) => line.trim());
  expect(lines).toHaveLength(5);
  expect(lines[1]).toMatch(
    /^4–0 FIN Finland Luca Santala \(duck\) 2nd period, 1:37\. Assists: Oliver Suvanto \(sprx\), Aatu Testaman$/,
  );
  expect(lines[2]).toMatch(/^3–0 FIN Finland Scorer not announced yet 1st period, 19:16$/);
  expect(lines[3]).toMatch(/^2–0 FIN Finland Unknown player 1st period, 14:19$/);
  expect(lines[4]).toMatch(/1st period, 4:11\. Assist: Oliver Suvanto \(sprx\)$/);
});

test("/pool/{p}/game/{n} says who won a shootout above the goals, and when there are none yet", async () => {
  const edge = createHarness();
  await syncGame(edge, 26);
  expect(gameText(edge, 26)).toMatch(/Goals Sweden won the shootout\s+3–3 FIN/);
  // The goals, and not the winner's extra one.
  expect(gameText(edge, 26)).not.toMatch(/4–3 (SWE|FIN)/);

  edge.serveGame(26, "scoreless-shootout");
  await syncGame(edge, 26);
  expect(gameText(edge, 26)).toContain("Goals Sweden won the shootout");
  expect(gameText(edge, 26)).not.toContain("No goals yet");

  // Still being decided, so nobody has won it.
  const undecided = recordedGame("scoreless-shootout");
  undecided.game.state.status = "inPlay";
  edge.serveGame(26, undecided);
  await syncGame(edge, 26);
  expect(gameText(edge, 26)).toContain("Goals No goals yet");
  expect(gameText(edge, 26)).not.toContain("won the shootout");
});

test("/pool/{p}/game/{n} has no Goals section before the start, and none of overtime's goals as a shootout", async () => {
  const edge = createHarness();
  await syncGame(edge, 6);
  expect(gameText(edge, 6)).toMatch(/Goals\s+1–2 CAN .*Overtime, 0:44/);
  expect(gameText(edge, 6)).not.toContain("shootout");

  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  expect(gameText(edge, 1)).not.toContain("Goals");
});

test("/pool/{p}/game/{n} has a list of Picks and a button for each Country, the first chosen", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />);

  // The Country's name is in an element of its own, so `readable` puts a space after it.
  const label = (part: string) => readable(part).trim().replace(" ,", ",");
  const buttons = [...html.matchAll(/<button[^>]*aria-pressed="(\w+)"[^>]*>(.*?)<\/button>/g)];
  expect(buttons.map(([, pressed, content]) => [pressed, label(content!)])).toEqual([
    ["true", "Finland, 7 picks"],
    ["false", "Latvia, 1 pick"],
  ]);
  const lists = [...html.matchAll(/<section[^>]*class="country-picks[^"]*".*?<\/section>/gs)].map(([list]) => list);
  expect(lists.map((list) => /<h2[^>]*>(.*?)<\/h2>/.exec(list)![1]).map((heading) => label(heading!))).toEqual([
    "Finland, 7 picks",
    "Latvia, 1 pick",
  ]);
  // Every row would repeat it, so neither list has a Country column.
  for (const list of lists) expect(headings(list)).toEqual(["Pick", "Player", "G", "A", "W", "SO", "Pts"]);
  expect(readable(lists[1]!)).toContain("Rudolfs Berzkalns barrill, Pool A");
});

test("the leaderboard's Live lines link to the Pool's page for the Game", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "b")} />);

  expect(links(html)).toContain("/pool/b/game/10");
});

const switcher = (view: "" | "/schedule" | "/draft") => [..."abcde"].map((pool) => `/pool/${pool}${view}`).concat("/all");
const subTabs = ["/all", "/all/8x8", "/all/10x10"];

test("the tabs and switcher keep the viewer on the same page type", async () => {
  const edge = createHarness();

  const standings = links(renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "b")} />));
  const schedule = links(renderToString(<SchedulePage schedule={getPoolSchedule(edge, "b")} />));

  const draft = links(renderToString(<DraftPage board={getDraftBoard(edge, "b")} />));

  const tabs = ["/pool/b", "/pool/b/schedule", "/pool/b/draft"];
  expect(standings).toEqual([...switcher(""), ...tabs]);
  expect(schedule).toEqual([...switcher("/schedule"), ...tabs]);
  expect(draft).toEqual([...switcher("/draft"), ...tabs]);
});

test("/all renders each Pool's table under its format, linking to the Pools and combined rankings", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<OverviewPage overview={getOverview(edge)} />);

  expect(links(html)).toEqual([
    // The switcher leads to each Pool's standings, and the sub-tabs have no Schedule among them.
    ...switcher(""),
    ...subTabs,
    "/all/8x8",
    "/pool/a",
    "/pool/b",
    "/pool/c",
    "/all/10x10",
    "/pool/d",
    "/pool/e",
  ]);
  expect(readable(html)).toContain("Live FIN Finland 5–0 LAT Latvia 2nd period");
  expect(html).toContain("christhrowsrocks");
  // Rows don't expand here.
  expect(html).not.toContain("<button");
});

/** The drill-in under one Manager's row. */
function drillIn(html: string, handle: string): string {
  const row = html.slice(html.indexOf(`>${handle}</button>`));
  return row.slice(row.indexOf("<table"), row.indexOf("</table>"));
}

test("/all/{format} renders each Roster with its Pool, and the Pool page's drill-in", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "10x10")} />);

  const navigation = [...switcher(""), ...subTabs];
  expect(links(html).slice(0, navigation.length)).toEqual(navigation);
  // One chip for each of the 20 Rosters of Pools D and E.
  const chips = links(html).slice(navigation.length);
  expect(chips.filter((href) => href === "/pool/d")).toHaveLength(10);
  expect(chips.filter((href) => href === "/pool/e")).toHaveLength(10);
  const onPoolPage = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "e")} />);
  expect(drillIn(html, "tomjane")).toContain("Team G Canada");
  expect(drillIn(html, "tomjane")).toBe(drillIn(onPoolPage, "tomjane"));
});

test("every list of Picks starts with a Pick column, giving each Pick's number", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const pages = [
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />),
    renderToString(<ManagerPageView page={getManagerPage(edge, "barrill")!} />),
    renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />),
  ];

  for (const html of pages) {
    const lists = [...html.matchAll(/<table class="picks">.*?<\/table>/gs)].map(([list]) => list);
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(readable(list)).toMatch(/^\s*Pick Player /);
      const rows = [...list.matchAll(/<tr[^>]*><td[^>]*>([^<]*)</g)].map(([, first]) => first);
      for (const first of rows) expect(first).toMatch(/^\d+\.\d\d$/);
    }
  }
  // Overall pick 2 of Pool A, and overall pick 15, the second from last of the second Draft round.
  const duck = readable(drillIn(pages[0]!, "duck"));
  expect(duck).toMatch(/1\.02 D Landon DuPont/);
  expect(duck).toMatch(/2\.07 F Wyatt Cullen/);
});

/** Every standings page, rendered. */
function standingsPages(edge: Edge): string[] {
  return [
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />),
    renderToString(<OverviewPage overview={getOverview(edge)} />),
  ];
}

/** The column headings of a page's first table. */
function headings(html: string): string[] {
  const head = html.slice(html.indexOf("<thead"), html.indexOf("</thead>"));
  return [...head.matchAll(/<th [^>]*>([^<]*)</g)].map((match) => match[1]!);
}

test("standings pages add the Left column and mark Eliminated Picks once a Country is Eliminated", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const before = standingsPages(edge);
  for (const html of before) expect(readable(html)).not.toMatch(/\bLeft\b|\bOut\b/);

  // The Relegation game, finished, is the first Game to leave a Country Eliminated.
  await serveResults(edge, 21);
  const [pool, ranking, overview] = standingsPages(edge) as [string, string, string];

  expect(headings(pool)).toEqual(["Rank", "Manager", "G", "A", "W", "SO", "Today", "Left", "Total"]);
  expect(headings(ranking)).toEqual(["Rank", "Manager", "Pool", "G", "A", "W", "SO", "Left", "Today", "Total"]);
  expect(headings(overview)).toEqual(["Rank", "Manager", "Left", "Today", "Total"]);
  for (const html of [pool, ranking]) {
    expect(drillIn(html, "duck")).toContain(">Out</span>");
    expect(drillIn(html, "sprx")).not.toContain(">Out</span>");
  }
  // The Roster still spans the whole table.
  expect(pool).toContain(`colSpan="${headings(pool).length}"`);
});

/** Everything a Manager's row expands to. */
function drillInPanel(html: string, handle: string): string {
  const row = html.slice(html.indexOf(`>${handle}</button>`));
  return row.slice(row.indexOf('class="drill-in-panel"'), row.indexOf('class="manager"'));
}

test("a drill-in points to the Manager's page when they're in another Pool, and no other name is a link", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const pool = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);
  const ranking = renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />);

  for (const html of [pool, ranking]) {
    expect(readable(drillInPanel(html, "duck"))).toContain("Also in Pool D");
    expect(links(drillInPanel(html, "duck"))).toEqual(["/manager/duck"]);
    expect(drillInPanel(html, "duck")).not.toContain("→");
    // No partner, so nothing is said.
    expect(drillInPanel(html, "nickfrompitt")).not.toContain("Also in");
  }
});

test("/manager/{slug} renders a section per Roster, each expanding to its Picks", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<ManagerPageView page={getManagerPage(edge, "duck")!} />);

  expect(html).toContain("<h1>duck</h1>");
  expect(headings(html)).toEqual(["Rank", "Manager", "Today", "Total"]);
  expect(readable(html)).toMatch(/Pool A .*Pool D /s);
  expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
  expect(html).toContain("Vladimír Dravecký");
  expect(html).not.toContain("Also in");
  // The switcher leads away, and marks no Pool as this page.
  expect(links(html)).toEqual([...switcher(""), "/pool/a", "/pool/d"]);
  expect(html).not.toContain("aria-current");

  // The first finished Relegation game leaves a Country Eliminated.
  await serveResults(edge, 21);
  const later = renderToString(<ManagerPageView page={getManagerPage(edge, "duck")!} />);
  expect(headings(later)).toEqual(["Rank", "Manager", "Left", "Today", "Total"]);
  expect(later).toContain(">Out</span>");
});

test("every page with a header names the site for tgmills, as text and not a link", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const pages = [
    ...standingsPages(edge),
    renderToString(<SchedulePage schedule={getPoolSchedule(edge, "a")} />),
    renderToString(<GamePage page={getPoolGame(edge, "a", 10)!} />),
    renderToString(<DraftPage board={getDraftBoard(edge, "a")} />),
    renderToString(<ManagerPageView page={getManagerPage(edge, "duck")!} />),
  ];

  for (const html of pages) {
    expect(html).toMatch(/<p [^>]*>tgmills&#x27;s World Juniors 2027 Pools</);
  }
});

test("a page's title ends with the site's short name, in the tab and in a link preview", () => {
  expect(pageMeta("Pool A")).toEqual([
    { title: "Pool A | tgmills's WJC Pools" },
    { property: "og:title", content: "Pool A | tgmills's WJC Pools" },
  ]);
});
