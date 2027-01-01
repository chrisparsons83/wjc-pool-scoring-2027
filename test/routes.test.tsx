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
import { getGameView } from "../src/pools/game-view.ts";
import { PoolPage } from "../src/pools/pool-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getSchedule } from "../src/pools/schedule.ts";
import { SchedulePage } from "../src/pools/schedule-page.tsx";
import { syncGame, syncLineups, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { pageMeta } from "../src/ui/page-meta.ts";
import { POOLS } from "../src/pools/pool.ts";
import type { Edge } from "../src/edge.ts";
import {
  createHarness,
  draftLatvianToDuckInPoolD,
  readable,
  recordedGame,
  serveResults,
  syncWithGame10InPlay,
} from "./harness.ts";

test("/pool/{p} renders", async () => {
  const edge = createHarness();
  await syncSheets(edge);

  const html = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />);

  expect(html).toContain("christhrowsrocks");
});

/** The cells of one Player's row in each list of Picks in a page. */
function pickRows(html: string, name: string): string[] {
  return (html.match(/<tr[^>]*>.*?<\/tr>/g) ?? [])
    .filter((row) => /<td class="[^"]*\bpos\b/.test(row) && row.includes(name))
    .map((row) => readable(row).trim());
}

/** Every public page that lists Picks, rendered. Barrill drafted Boelius, a Finn, in Pool A. */
function pickPages(edge: Edge): string[] {
  return [
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />),
    renderToString(<GamePage page={getGameView(edge, 10)!} />),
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
      expect(row).toMatch(/ 0 0 – – 0\b/);
    }
  }

  edge.servePlayers("FIN", [{ id: "900", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  for (const html of pickPages(edge)) {
    for (const row of pickRows(html, "Lasse Boelius")) {
      expect(row.match(/not matched/g)).toHaveLength(1);
      expect(row).toMatch(/ — — – – —( |$)/);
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

test("/schedule renders each Game's state, with its row linking to the Game", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  await syncGame(edge, 26);

  const html = renderToString(<SchedulePage schedule={getSchedule(edge)} />);
  const rows = readable(html).split("\n");
  const row = (matchup: string) => rows.find((text) => text.includes(matchup) && !text.includes("World Juniors"))!;

  expect(row("Finland 5–0 Latvia")).toMatch(/Group B .*Live 2nd period $/);
  expect(row("Sweden 4–3 Finland")).toMatch(/SF .*Final \(SO\) $/);
  expect(row("Latvia 1–2 Canada")).toContain("Final (OT)");
  expect(links(html)).toContain("/game/10");
  expect(links(html).filter((href) => /\/pool\/.\/game/.test(href))).toEqual([]);
});

test("/schedule says nothing about anyone's Picks", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const [main] = /<main>.*<\/main>/s.exec(renderToString(<SchedulePage schedule={getSchedule(edge)} />))!;

  expect(readable(main)).toContain("Finland 5–0 Latvia");
  expect(readable(main)).not.toMatch(/\bpicks?\b|\bpts?\b/);
});

test("/schedule is headed Schedule, under All's tabs and switcher", () => {
  const html = renderToString(<SchedulePage schedule={getSchedule(createHarness())} />);

  expect(html).toContain("<h1>Schedule</h1>");
  expect(links(html)).toEqual([...switcher(""), ...subTabs]);
  expect(html).toContain('<a href="/schedule" aria-current="page">Schedule</a>');
  expect(html).toContain('<a href="/all" aria-current="page">All</a>');
});

test("/schedule marks today's date, on a day with Games", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  const marked = () => {
    const html = renderToString(<SchedulePage schedule={getSchedule(edge)} />);
    return [...html.matchAll(/aria-current="date"[^>]*>([^<]+)/g)].map((match) => match[1]);
  };

  // Before the tournament the page opens at the first day, which isn't today.
  expect(marked()).toEqual([]);
  // 05:30 UTC on Dec 29 is still Dec 28 in Alberta.
  edge.setNow("2026-12-29T05:30:00Z");
  expect(marked()).toEqual(["Monday, December 28"]);
});

test("/schedule renders undecided Games with IIHF's placeholders", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const text = readable(renderToString(<SchedulePage schedule={getSchedule(edge)} />));

  expect(text).toMatch(/Relegation game A5 vs B5/);
  expect(text).toContain("Saturday, December 26");
  // Before the Game, its start: the time alone when the date is the one the Game is listed under.
  expect(text).toMatch(/Czechia vs Norway 6:00 PM UTC/);
  expect(text).toMatch(/USA vs Germany Sun, Dec 27, 1:30 AM UTC/);
});

test("/game/{n} renders a Game in play, under All's header with the Schedule tab lit", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<GamePage page={getGameView(edge, 10)!} />);
  const text = readable(html);

  expect(readable(/<h1>.*?<\/h1>/.exec(html)![0]).trim()).toBe("Game 10");
  expect(text).toContain("Group B");
  expect(text).toContain("Finland 5–0 Latvia");
  expect(text).toContain("Live 2nd period");
  // The Stage follows the matchup, so it isn't a label over the heading.
  expect(text.indexOf("Group B")).toBeGreaterThan(text.indexOf("Finland 5–0 Latvia"));
  // The switcher leads to standings, and the lit tab back to the schedule.
  expect(links(/^.*?<main>/s.exec(html)![0])).toEqual([...switcher(""), ...subTabs]);
  expect(html).toContain('<a href="/schedule" aria-current="true">Schedule</a>');
});

/** The row of links to the Games either side, which starts a Game page's main content, as [address, words]. */
function neighbourLinks(edge: Edge, number: number): [string, string][] {
  const html = renderToString(<GamePage page={getGameView(edge, number)!} />);
  const [, row] = /<main><nav [^>]*aria-label="Previous and next games"[^>]*>(.*?)<\/nav>/s.exec(html)!;
  return [...row!.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(([, href, words]) => [href!, words!]);
}

test("/game/{n} starts with links to the previous and next Games, decided or not", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  const either = (previous: number, next: number) => [
    [`/game/${previous}`, "Previous game"],
    [`/game/${next}`, "Next game"],
  ];

  expect(neighbourLinks(edge, 5)).toEqual(either(4, 6));
  // The Countries of a quarterfinal aren't known yet.
  expect(neighbourLinks(edge, 22)).toEqual(either(21, 23));
});

test("/game/{n} has only a Next game link on the first Game, and only a Previous game link on the last", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  expect(neighbourLinks(edge, 1)).toEqual([["/game/2", "Next game"]]);
  expect(neighbourLinks(edge, 29)).toEqual([["/game/28", "Previous game"]]);
});

/** Each Country's table on a Game page. */
function countryTables(html: string): string[] {
  return [...html.matchAll(/<table class="picks">.*?<\/table>/gs)].map(([table]) => table);
}

test("/game/{n} gives each Player's Managers and Pick numbers in a line for phones, and by Pool in columns", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const [finland] = countryTables(renderToString(<GamePage page={getGameView(edge, 10)!} />));
  const row = pickRows(finland!, "Juho Piiparinen");

  expect(row).toHaveLength(1);
  // Overall picks 50 and 26, in Pools of 8.
  expect(row[0]!.replace(/ ,/g, ",")).toBe(
    "D Juho Piiparinen B goodleftundone 7.02, C mr email 4.02 0 0 – – 0 – goodleftundone 7.02 mr email 4.02 – –",
  );
  // Overall pick 8, in a Pool of 10.
  expect(pickRows(finland!, "Lasse Boelius")[0]).toMatch(/D barrill 1\.08 0 0/);
  expect(readable(finland!)).toMatch(/Pos Player G A W SO Pts Pool A Pool B Pool C Pool D Pool E /);
});

test("/game/{n} starts with managers shown, and a checkbox to hide them", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<GamePage page={getGameView(edge, 10)!} />);

  const [label] = /<label[^>]*>.*?<\/label>/.exec(html)!;
  expect(readable(label).trim()).toBe("Show managers");
  expect(label).toMatch(/type="checkbox"[^>]*checked=""/);
  expect(html).not.toContain("hide-managers");
});

test("/game/{n} links to the other Games in play, and not to its own", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const gameLinks = (number: number) => {
    const html = renderToString(<GamePage page={getGameView(edge, number)!} />);
    return links(/<div class="bar">.*?<main>/s.exec(html)![0]).filter((href) => href.includes("/game/"));
  };

  expect(gameLinks(15)).toEqual(["/game/10"]);
  expect(gameLinks(10)).toEqual([]);
});

test("/game/{n} says so for a Country nobody drafted from", async () => {
  const edge = createHarness();
  // No sheet is synced, so nobody has a Pick.
  await syncSchedule(edge);

  const text = readable(renderToString(<GamePage page={getGameView(edge, 10)!} />));

  expect(text).toContain("No players drafted from Finland.");
  expect(text).toContain("No players drafted from Latvia.");
});

test("/game/{n} dims and tags a Scratched Player, and no other page does", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", [{ id: "901", givenName: "Matias", familyName: "VANHANEN", position: "F" }]);
  await syncPlayers(edge);
  edge.serveLineups(10, { FIN: ["1"] });
  await syncLineups(edge, 10);

  const html = renderToString(<GamePage page={getGameView(edge, 10)!} />);

  const rows = html.match(/<tr class="scratched">.*?<\/tr>/g)!;
  expect(rows).toHaveLength(1);
  expect(readable(rows[0]!)).toMatch(/^ F Matias Vanhanen Scratched A /);
  expect(html.match(/Scratched/g)).toHaveLength(1);
  const others = pickPages(edge).filter((page) => page !== html);
  expect(others.length).toBeGreaterThan(0);
  for (const page of others) expect(page).not.toContain("Scratched");
});

test("/game/{n} says which Country's lineup isn't posted yet, until the Game starts", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);
  const sections = () =>
    renderToString(<GamePage page={getGameView(edge, 1)!} />).match(/<section id="[^"]*" class="country-players.*?<\/section>/gs)!;
  const line = "Lineup not posted yet.";
  expect(sections().map((text) => text.includes(line))).toEqual([true, true]);

  edge.serveLineups(1, { CZE: ["1"], NOR: [] });
  await syncLineups(edge, 1);

  expect(sections().map((text) => text.includes(line))).toEqual([false, true]);
});

test("/game/{n} renders an undecided Game", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const html = renderToString(<GamePage page={getGameView(edge, 21)!} />);
  const text = readable(html);

  expect(text).toContain("Relegation game");
  expect(text).toContain("A5 vs B5");
  expect(text).toContain("Matchup not yet decided.");
  expect(html).not.toContain("<button");
  expect(text).not.toContain("Goals");
});

/** A Game page's text, below its header. */
function gameText(edge: Edge, number: number): string {
  const html = renderToString(<GamePage page={getGameView(edge, number)!} />);
  return readable(/<main>.*<\/main>/s.exec(html)![0]);
}

test("/game/{n} lists each goal, with its scorer and assisters and no Managers", async () => {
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
    /^4–0 FIN Finland Luca Santala 2nd period, 1:37\. Assists: Oliver Suvanto, Aatu Testaman$/,
  );
  expect(lines[2]).toMatch(/^3–0 FIN Finland Scorer not announced yet 1st period, 19:16$/);
  expect(lines[3]).toMatch(/^2–0 FIN Finland Unknown player 1st period, 14:19$/);
  expect(lines[4]).toMatch(/1st period, 4:11\. Assist: Oliver Suvanto$/);
});

test("/game/{n} says who won a shootout above the goals, and when there are none yet", async () => {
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

test("/game/{n} has no Goals section before the start, and none of overtime's goals as a shootout", async () => {
  const edge = createHarness();
  await syncGame(edge, 6);
  expect(gameText(edge, 6)).toMatch(/Goals\s+1–2 CAN .*Overtime, 0:44/);
  expect(gameText(edge, 6)).not.toContain("shootout");

  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  expect(gameText(edge, 1)).not.toContain("Goals");
});

test("/game/{n} has a list of Players and a button for each Country, the first chosen", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<GamePage page={getGameView(edge, 10)!} />);

  const label = (part: string) => readable(part).trim();
  const buttons = [...html.matchAll(/<button[^>]*aria-pressed="(\w+)"[^>]*>(.*?)<\/button>/g)];
  expect(buttons.map(([, pressed, content]) => [pressed, label(content!)])).toEqual([
    ["true", "Finland"],
    ["false", "Latvia"],
  ]);
  const lists = [...html.matchAll(/<section[^>]*class="country-players[^"]*".*?<\/section>/gs)].map(([list]) => list);
  expect(lists.map((list) => /<h2[^>]*>(.*?)<\/h2>/.exec(list)![1]).map((heading) => label(heading!))).toEqual([
    "Finland",
    "Latvia",
  ]);
  expect(readable(lists[1]!)).toContain("Rudolfs Berzkalns");
});

test("a Game in play links to its page from every page that shows it", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const pages = [
    ...standingsPages(edge),
    renderToString(<SchedulePage schedule={getSchedule(edge)} />),
    renderToString(<DraftPage board={getDraftBoard(edge, "b")} />),
    renderToString(<ManagerPageView page={getManagerPage(edge, "duck")!} />),
  ];

  for (const html of pages) expect(links(/<div class="bar">.*?<main>/s.exec(html)![0])).toContain("/game/10");
});

const switcher = (view: "" | "/draft") => [..."abcde"].map((pool) => `/pool/${pool}${view}`).concat("/all");
const subTabs = ["/all", "/all/8x8", "/all/10x10", "/schedule", "/countries"];

test("a Pool's Schedule tab leads to the one schedule, and the rest keep the viewer on the same page type", async () => {
  const edge = createHarness();

  const standings = links(renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "b")} />));
  const draft = links(renderToString(<DraftPage board={getDraftBoard(edge, "b")} />));

  const tabs = ["/pool/b", "/schedule", "/pool/b/draft"];
  expect(standings).toEqual([...switcher(""), ...tabs]);
  expect(draft).toEqual([...switcher("/draft"), ...tabs]);
});

test("/all renders each Pool's table under its format, linking to the Pools and combined rankings", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const html = renderToString(<OverviewPage overview={getOverview(edge)} />);

  expect(links(html)).toEqual([
    // The switcher leads to each Pool's standings.
    ...switcher(""),
    ...subTabs,
    "/game/10",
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

/** The rows of each Pool's table on All Pools, as their cells' HTML. */
function overviewTables(html: string): { body: string[]; foot: string[] }[] {
  const rowsIn = (section: string) => [...section.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map(([, cells]) => cells!);
  return [...html.matchAll(/<table class="compact">.*?<\/table>/gs)].map(([table]) => ({
    body: rowsIn(/<tbody>(.*?)<\/tbody>/s.exec(table)?.[1] ?? ""),
    foot: rowsIn(/<tfoot>(.*?)<\/tfoot>/s.exec(table)?.[1] ?? ""),
  }));
}

test("each Pool's table on /all ends with a Pool total row, with no rank, showing 0s before any points", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);

  const tables = overviewTables(renderToString(<OverviewPage overview={getOverview(edge)} />));

  expect(tables).toHaveLength(5);
  for (const { foot } of tables) {
    expect(foot).toEqual([
      '<td class="rank"></td><th scope="row" class="name">Pool total</th><td class="number">0</td><td class="number total">0</td>',
    ]);
  }
});

test("the Pool total row has Left only in an 8×8 Pool's table", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await serveResults(edge, 21);
  const overview = getOverview(edge);

  const tables = overviewTables(renderToString(<OverviewPage overview={overview} />));

  const pools = overview.formats.flatMap(({ format, pools }) =>
    pools.map(({ totals }) => ({ format, totals })),
  );
  for (const [index, { body, foot }] of tables.entries()) {
    const { format, totals } = pools[index]!;
    const { left, today, total } = totals;
    expect(left).toBeGreaterThan(0);
    // The same columns as a Roster's row.
    expect(foot[0]!.match(/<t[dh]/g)).toHaveLength(body[0]!.match(/<td/g)!.length);
    if (format === "8x8") {
      expect(readable(foot[0]!).trim().split(/\s+/)).toEqual(["Pool", "total", `${left}`, `${today}`, `${total}`]);
    } else {
      expect(readable(foot[0]!).trim().split(/\s+/)).toEqual(["Pool", "total", `${today}`, `${total}`]);
    }
  }
});

test("a Pool with no Managers says so on /all, with no table and no Pool total row", async () => {
  // No sheet has been read, so no Pool has a Manager.
  const edge = createHarness();

  const html = readable(renderToString(<OverviewPage overview={getOverview(edge)} />));

  expect(html.match(/No managers yet\./g)).toHaveLength(5);
  expect(html).not.toContain("Pool total");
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
  // Alike but for the ids React makes up, which tell one tooltip from another.
  const alike = (page: string) => drillIn(page, "tomjane").replace(/_R_\w+_/g, "id");
  expect(alike(html)).toBe(alike(onPoolPage));
});

test("every Roster starts with a Pick column, giving each Pick's number, then has Pos before the Player", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const pages = [
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "a")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "8x8")} />),
    renderToString(<ManagerPageView page={getManagerPage(edge, "barrill")!} />),
  ];

  for (const html of pages) {
    const lists = [...html.matchAll(/<table class="picks">.*?<\/table>/gs)].map(([list]) => list);
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(readable(list)).toMatch(/^\s*Pick Pos Player /);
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

/** The column headings of every table in a page, in order. */
function tableHeadings(html: string): string[][] {
  return [...html.matchAll(/<thead>(.*?)<\/thead>/gs)].map(([, head]) => headingsOf(head!));
}

/** The column headings in one thead's HTML. */
function headingsOf(head: string): string[] {
  // A heading with a tooltip has its words inside a button, and names itself.
  return [...head.matchAll(/<th ([^>]*)>([^<]*)</g)].map(
    ([, attributes, text]) => /aria-label="([^"]*)"/.exec(attributes!)?.[1] ?? text!,
  );
}

/** The column headings of a page's first table. */
function headings(html: string): string[] {
  return tableHeadings(html)[0] ?? [];
}

/** How many columns each expanded row spans. */
function expansionSpans(html: string): number[] {
  return [...html.matchAll(/<td colSpan="(\d+)" class="drill-in">/g)].map(([, span]) => Number(span));
}

test("standings pages add Left to 8×8 tables only, and expanded rows span the table in both formats", async () => {
  const edge = createHarness();
  draftLatvianToDuckInPoolD(edge);
  await syncSheets(edge);
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  const before = [
    ...standingsPages(edge),
    renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "d")} />),
    renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "10x10")} />),
  ];
  for (const html of before) expect(readable(html)).not.toMatch(/\bLeft\b|\bOut\b/);

  // The Relegation game, finished, is the first Game to leave a Country Eliminated.
  await serveResults(edge, 21);
  const [pool, ranking, overview] = standingsPages(edge) as [string, string, string];
  const poolD = renderToString(<PoolPage leaderboard={getPoolLeaderboard(edge, "d")} />);
  const ranking10 = renderToString(<FormatRankingPage ranking={getFormatRanking(edge, "10x10")} />);

  expect(headings(pool)).toEqual(["Rank", "Manager", "GP", "G", "A", "W", "SO", "Today", "Left", "Total"]);
  expect(headings(ranking)).toEqual(["Rank", "Manager", "Pool", "GP", "G", "A", "W", "SO", "Left", "Today", "Total"]);
  expect(headings(poolD)).toEqual(["Rank", "Manager", "G", "A", "W", "SO", "Today", "Total"]);
  expect(headings(ranking10)).toEqual(["Rank", "Manager", "Pool", "G", "A", "W", "SO", "Today", "Total"]);
  expect(readable(poolD)).not.toContain("Left");
  expect(readable(ranking10)).not.toContain("Left");
  expect(tableHeadings(overview)).toEqual([
    ["Rank", "Manager", "Left", "Today", "Total"],
    ["Rank", "Manager", "Left", "Today", "Total"],
    ["Rank", "Manager", "Left", "Today", "Total"],
    ["Rank", "Manager", "Today", "Total"],
    ["Rank", "Manager", "Today", "Total"],
  ]);
  for (const html of [pool, ranking]) {
    expect(drillIn(html, "duck")).toContain(">Out</span>");
    expect(drillIn(html, "sprx")).not.toContain(">Out</span>");
  }
  // 10×10 leaves Left out, but still says which Picks are done.
  for (const html of [poolD, ranking10]) {
    expect(drillIn(html, "duck")).toContain(">Out</span>");
    expect(drillIn(html, "zodiac")).not.toContain(">Out</span>");
  }
  // Expanded rows still span the whole table in both formats.
  for (const html of [pool, ranking, poolD, ranking10]) {
    expect(expansionSpans(html)).toEqual(Array(expansionSpans(html).length).fill(headings(html).length));
  }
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
  draftLatvianToDuckInPoolD(edge);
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
  const sections = [...later.matchAll(/<section[^>]*class="roster-section".*?<\/section>/gs)].map(([section]) =>
    section!,
  );
  expect(sections).toHaveLength(2);
  expect(sections.map(headings)).toEqual([
    ["Rank", "Manager", "Left", "Today", "Total"],
    ["Rank", "Manager", "Today", "Total"],
  ]);
  expect(sections[0]).toContain(">Out</span>");
  expect(sections[1]).toContain(">Out</span>");
  for (const section of sections) {
    expect(expansionSpans(section)).toEqual(Array(expansionSpans(section).length).fill(headings(section).length));
  }
});

test("every page with a header names the site for tgmills, as text and not a link", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const pages = [
    ...standingsPages(edge),
    renderToString(<SchedulePage schedule={getSchedule(edge)} />),
    renderToString(<GamePage page={getGameView(edge, 10)!} />),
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
