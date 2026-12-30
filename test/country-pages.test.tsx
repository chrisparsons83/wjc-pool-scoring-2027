import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { countriesChanges, countryChanges } from "../src/changes/changes.ts";
import { syncGame, syncGroupTables, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { CountriesPage } from "../src/pools/countries-page.tsx";
import { type CountriesView, getCountriesView } from "../src/pools/countries-view.ts";
import { CountryPage } from "../src/pools/country-page.tsx";
import { type CountryView, getCountryView } from "../src/pools/country-view.ts";
import { GamePage } from "../src/pools/game-page.tsx";
import { getGameView } from "../src/pools/game-view.ts";
import { isStandingsPage } from "../src/pools/pool.ts";
import { SchedulePage } from "../src/pools/schedule-page.tsx";
import { getSchedule } from "../src/pools/schedule.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import {
  createHarness,
  type Harness,
  type PlayerEntry,
  readable,
  serveResults,
  syncWithGame10InPlay,
} from "./harness.ts";

/** The figures highlighted while a page is rendered, by name. A server render has no earlier read to compare with. */
const highlighted = vi.hoisted(() => new Set<string>());
vi.mock("../src/changes/live-changes.tsx", () => ({
  useHighlight: () => (name: string) => ({ "data-changed": highlighted.has(name) ? "on" : undefined }),
}));

const countriesHtml = (edge: Harness) => renderToString(<CountriesPage page={getCountriesView(edge)} />);
const countryHtml = (edge: Harness, code: "CAN" | "FIN" | "LAT" = "FIN") =>
  renderToString(<CountryPage page={getCountryView(edge, code)} />);
const main = (html: string) => /<main>.*<\/main>/s.exec(html)![0];
/** Each table row as it reads, without a tooltip's words. */
const rows = (html: string) =>
  [...html.replace(/<span[^>]*role="tooltip"[^>]*>.*?<\/span>/gs, "").matchAll(/<tr[^>]*>.*?<\/tr>/gs)].map(([row]) =>
    readable(row).trim().replace(/ ,/g, ","),
  );
const links = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map(([, href]) => href);

/** Finland's squad: a drafted skater, two undrafted ones and a goalie. */
const FINNS: PlayerEntry[] = [
  { id: "3140097", givenName: "Oliver", familyName: "SUVANTO", position: "F" }, // 2 assists
  { id: "3141074", givenName: "Mikko", familyName: "HAKALA", position: "F" }, // a goal
  { id: "4", givenName: "Arttu", familyName: "AALTO", position: "D" },
  { id: "1", givenName: "Petteri", familyName: "RIMPINEN", position: "GK" },
];

/** Partway through Finland v Latvia, with a squad for Finland. */
async function finlandInPlay(): Promise<Harness> {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", FINNS);
  await syncPlayers(edge);
  return edge;
}

test("/countries is headed Countries, under All's tabs and switcher", () => {
  const html = countriesHtml(createHarness());

  expect(html).toContain("<h1>Countries</h1>");
  expect(html).toMatch(/<header class="[^"]*\bstrip\b/);
  expect(html).toContain('<a href="/schedule">Schedule</a><a href="/countries" aria-current="page">Countries</a>');
  expect(html).toContain('<a href="/all" aria-current="page">All</a>');
  expect(readable(main(html))).toContain("No group tables yet.");
  expect(html).not.toContain("<table");
});

test("/countries has a table for each Group, with each Country linking to its page", async () => {
  const edge = createHarness();
  await syncGroupTables(edge);

  const html = main(countriesHtml(edge));

  expect(html).not.toContain("No group tables yet.");
  expect([...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(([, heading]) => readable(heading!))).toEqual(["Group A", "Group B"]);
  const [headings, usa, finland] = rows(html);
  expect(headings).toBe("Rank Country GP W OTW OTL L GF GA Pts");
  expect(usa).toBe("1 USA 3 2 1 0 0 12 7 8");
  expect(finland).toBe("2 Finland 3 2 0 1 0 11 6 7");
  const codes = ["usa", "fin", "swe", "svk", "ger", "cze", "can", "sui", "nor", "lat"];
  expect(links(html)).toEqual(codes.map((code) => `/country/${code}`));
  expect(html).not.toContain(">Out<");
});

test("/countries dims and tags an Eliminated Country", async () => {
  const edge = createHarness();
  await syncGroupTables(edge);
  await serveResults(edge, 21);

  const dimmed = main(countriesHtml(edge)).match(/<tr class="eliminated">.*?<\/tr>/gs)!;

  expect(dimmed.map((row) => rows(row)[0])).toEqual([
    "5 Germany Out 2 0 0 0 2 5 11 0",
    "5 Latvia Out 2 0 0 0 2 2 12 0",
  ]);
});

test("/country/{code} is headed with the Country's name, with the Countries tab lit and leading back", async () => {
  const html = countryHtml(await finlandInPlay());

  expect(html).toContain("<h1>Finland</h1>");
  expect(html).toMatch(/<header class="[^"]*\bstrip\b/);
  expect(html).toContain('<a href="/countries" aria-current="true">Countries</a>');
});

test("/country/{code} starts with its place in its Group, and Out once Eliminated, with no row dimmed", async () => {
  const edge = createHarness();
  await serveResults(edge, 20);
  const start = () => readable(main(countryHtml(edge, "LAT"))).trim();
  expect(start()).not.toMatch(/Group|Out/);

  await syncGroupTables(edge);
  expect(start()).toMatch(/^5th in Group B Squad not published yet\./);

  await serveResults(edge, 21);
  expect(start()).toMatch(/^5th in Group B Out /);
  expect(countryHtml(edge, "LAT")).not.toContain('class="eliminated"');
  expect(readable(main(countryHtml(edge, "CAN"))).trim()).toMatch(/^2nd in Group B /);
});

test("/country/{code} gives each row's figures, with who drafted them in a line for phones and by Pool in columns", async () => {
  const html = countryHtml(await finlandInPlay());
  const listed = rows(html);
  const row = (name: string) => listed.find((text) => text.includes(name));

  expect(listed[0]).toBe("Pos Player GP G A W SO Pts Pool A Pool B Pool C Pool D Pool E");
  expect(row("Oliver Suvanto")).toBe(
    "F Oliver Suvanto A sprx 5.06, B juno 4.06, C hannibal 5.01 1 0 2 – – 2 sprx 5.06 juno 4.06 hannibal 5.01 – –",
  );
  expect(row("Mikko Hakala")).toBe("F Mikko Hakala 1 1 0 – – 1 – – – – –");
  expect(row("Petteri Rimpinen")).toBe("G Petteri Rimpinen – 0 0 – – 0 – – – – –");
  expect(row("Lasse Boelius")).toMatch(/ not matched — — — – – — barrill 3\.05 /);
  expect(row("Team G Finland")).toMatch(/ 2 0 0 0 0 0 barrill 5\.05 /);
  // An undrafted Player has no line of Managers at all.
  expect(/<tr[^>]*>(?:(?!<\/tr>).)*Mikko Hakala.*?<\/tr>/s.exec(html)![0]).not.toContain("drafted-by");
});

test("/country/{code} starts with managers shown, and a checkbox to hide them", async () => {
  const html = countryHtml(await finlandInPlay());

  const [label] = /<label[^>]*>.*?<\/label>/.exec(html)!;
  expect(readable(label).trim()).toBe("Show managers");
  expect(label).toMatch(/type="checkbox"[^>]*checked=""/);
  expect(html).not.toContain("hide-managers");
});

test("/country/{code} says so while the squad isn't published", async () => {
  const edge = await finlandInPlay();
  const line = "Squad not published yet.";

  expect(countryHtml(edge)).not.toContain(line);
  expect(countryHtml(edge, "LAT")).toContain(line);
  expect(rows(countryHtml(edge, "LAT")).at(-1)).toMatch(/^G Team G Latvia /);
});

/** The links in a Game page's summary. */
const summaryLinks = (edge: Harness, number: number) =>
  links(/<section class="game-summary">.*?<\/section>/s.exec(renderToString(<GamePage page={getGameView(edge, number)!} />))![0]);

test("a Game page's summary links to its two Countries, and not to an undecided side", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  expect(summaryLinks(edge, 1)).toEqual(["/country/cze", "/country/nor"]);
  expect(summaryLinks(edge, 21)).toEqual([]);
});

test("the schedule's rows and live scores link to the Game alone", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const schedule = renderToString(<SchedulePage schedule={getSchedule(edge)} />);
  const bar = /<div class="bar">.*?<main>/s.exec(renderToString(<GamePage page={getGameView(edge, 15)!} />))![0];

  for (const html of [schedule, bar]) {
    expect(links(html)).toContain("/game/10");
    expect(links(html).filter((href) => href!.startsWith("/country/"))).toEqual([]);
  }
});

test("neither page is one the home address goes to", () => {
  expect(isStandingsPage("countries")).toBe(false);
  expect(isStandingsPage("can")).toBe(false);
});

const sorted = (highlights: Set<string>) => [...highlights].sort();

test("a changed figure in a Group table is highlighted, but not rank, GP or a row new to the page, and nothing is announced", async () => {
  const edge = createHarness();
  const empty = getCountriesView(edge);
  await syncGroupTables(edge);
  const before = getCountriesView(edge);
  const after: CountriesView = structuredClone(before);
  const [usa, finland] = after.groups[0]!.rows;
  Object.assign(finland!, { rank: 1, gamesPlayed: 4, wins: 3, goalsFor: 15, goalsAgainst: 7, points: 10 });
  Object.assign(usa!, { rank: 2 });
  after.groups[0]!.rows.splice(0, 2, finland!, usa!);

  const found = countriesChanges(before, after);

  expect(sorted(found.highlights)).toEqual([
    "country Finland goalsAgainst",
    "country Finland goalsFor",
    "country Finland points",
    "country Finland wins",
  ]);
  expect(found.toasts).toBeNull();
  expect(countriesChanges(empty, before)).toEqual({ highlights: new Set(), toasts: null });
});

/** The figures a page's cells show as highlighted, given those that changed. */
function shownAsChanged(changed: Set<string>, render: () => string): string[] {
  for (const name of changed) highlighted.add(name);
  try {
    return [...render().matchAll(/<td[^>]*data-changed="on"[^>]*>(.*?)<\/td>/g)].map(([, figure]) => readable(figure!));
  } finally {
    highlighted.clear();
  }
}

test("both pages show each changed figure highlighted in its own cell", async () => {
  const edge = await finlandInPlay();
  await syncGroupTables(edge);

  const inGroupTable = ["wins", "goalsFor", "goalsAgainst", "points"].map((figure) => `country Finland ${figure}`);
  expect(shownAsChanged(new Set(inGroupTable), () => countriesHtml(edge))).toEqual(["2", "11", "6", "7"]);

  const { id } = getCountryView(edge, "FIN").players.find(({ name }) => name === "Oliver Suvanto")!;
  const onCountryPage = ["goals", "assists", "total"].map((figure) => `player ${id} ${figure}`);
  expect(shownAsChanged(new Set(onCountryPage), () => countryHtml(edge))).toEqual(["0", "2", "2"]);
});

test("points scored are highlighted on a Country's page, for drafted and undrafted alike", async () => {
  const edge = createHarness();
  edge.servePlayers("FIN", FINNS);
  await syncSheets(edge);
  await syncPlayers(edge);
  const before = getCountryView(edge, "FIN");
  await syncWithGame10InPlay(edge);
  const after = getCountryView(edge, "FIN");

  const { highlights } = countryChanges(before, after);

  const id = (name: string) => after.players.find((row) => row.name === name)!.id;
  expect(sorted(highlights)).toEqual(
    expect.arrayContaining([
      `player ${id("Oliver Suvanto")} assists`,
      `player ${id("Oliver Suvanto")} total`,
      `player ${id("Mikko Hakala")} goals`,
      `player ${id("Mikko Hakala")} total`,
    ]),
  );
});

test("a win and a shutout are highlighted in a Country's Goaltending, but never GP, and nothing is announced", async () => {
  const edge = await finlandInPlay();
  const before = getCountryView(edge, "FIN");
  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);
  const after = getCountryView(edge, "FIN");
  after.players = after.players.map((row) => ({ ...row, gamesPlayed: row.gamesPlayed && row.gamesPlayed + 1 }));

  const { highlights, toasts } = countryChanges(before, after);

  const goaltending = after.players.find(({ name }) => name === "Team G Finland")!.id;
  expect(sorted(highlights)).toEqual(
    expect.arrayContaining([`player ${goaltending} shutouts`, `player ${goaltending} total`, `player ${goaltending} wins`]),
  );
  expect(sorted(highlights).filter((name) => /gamesPlayed/.test(name))).toEqual([]);
  expect(toasts).toBeNull();
});

const scoring = (view: CountryView, name: string, changes: object): CountryView => ({
  ...view,
  players: view.players.map((row) => (row.name === name ? { ...row, ...changes } : row)).reverse(),
});

test("a row keeps its highlights' names when rows change places or its Player is drafted, and a new row has none", async () => {
  const edge = await finlandInPlay();
  const before = getCountryView(edge, "FIN");
  const hakala = before.players.find(({ name }) => name === "Mikko Hakala")!;

  const moved = countryChanges(before, scoring(before, "Mikko Hakala", { goals: 2, total: 2 }));
  expect(sorted(moved.highlights)).toEqual([`player ${hakala.id} goals`, `player ${hakala.id} total`]);

  const drafted = countryChanges(before, scoring(before, "Mikko Hakala", { id: "Finland|mikko hakala", goals: 2, total: 2 }));
  expect(sorted(drafted.highlights)).toEqual(["player Finland|mikko hakala goals", "player Finland|mikko hakala total"]);

  const without = { ...before, players: before.players.filter(({ id }) => id !== hakala.id) };
  expect(sorted(countryChanges(without, before).highlights)).toEqual([]);
});
