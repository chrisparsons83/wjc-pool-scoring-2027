import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { onTestFinished } from "vitest";
import { type Database, openDatabase } from "../src/db/database.ts";
import type { Edge } from "../src/edge.ts";
import { COUNTRIES, type CountryCode } from "../src/games/country.ts";
import { POOLS, type Pool } from "../src/pools/pool.ts";
import { countryPlayersUrl, gameUrls, GROUP_TABLES_URL, lineupsUrl, SCHEDULE_URL } from "../src/iihf/score-source.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";

/** Reads a recorded payload from test/fixtures. */
export function fixture(path: string): string {
  return readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
}

/** A page's HTML as the text a viewer reads, a list item to a line. */
export function readable(html: string): string {
  return html
    .replaceAll("<!-- -->", "")
    .replaceAll("</li>", "\n")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replace(/ +/g, " ");
}

/** One Game's two IIHF payloads, parsed, for a test to edit before serving. */
export interface GamePayloads {
  game: any;
  events: any;
}

export function recordedGame(name: string): GamePayloads {
  return {
    game: JSON.parse(fixture(`iihf/${name}.json`)),
    events: JSON.parse(fixture(`iihf/${name}-events.json`)),
  };
}

export interface PlayerEntry {
  id: string;
  givenName: string;
  familyName: string;
  position: "GK" | "D" | "F";
  dateOfBirth?: string;
  club?: string;
}

export interface Harness extends Edge {
  /** Sets what a URL answers with from now on. */
  serve(url: string, body: string, init?: ResponseInit): void;
  /** Sets one Pool's Player List tab, given as CSV text. */
  serveSheet(pool: Pool, csv: string): void;
  /** Sets one Pool's Draftboard tab, given as CSV text. */
  serveDraftboard(pool: Pool, csv: string): void;
  /** Sets the IIHF schedule to a recorded payload in test/fixtures/iihf. */
  serveSchedule(name: string): void;
  /** Sets both of one Game's IIHF payloads, from a recorded Game in test/fixtures/iihf or given as JSON. */
  serveGame(number: number, game: string | GamePayloads): void;
  /** Sets one Country's IIHF Players, as the payload's entries. */
  servePlayers(country: CountryCode, players: PlayerEntry[]): void;
  /** Sets one Game's lineups, as each side's IIHF Player ids, the home side first. A side with none isn't posted yet. */
  serveLineups(number: number, sides: Partial<Record<CountryCode, string[]>>): void;
  /** Every URL fetched so far, in order. */
  requests: string[];
  setNow(iso: string): void;
}

/**
 * The system edge, faked: an in-memory database, a clock that only moves when told to, and a fetch
 * that serves recorded payloads, answering 304 when the caller already has the ETag. All five Pools
 * start on their recorded sheets, and IIHF on four finished Games of the 2026 tournament with no
 * Players listed for any Country and no lineup posted for any Game. The Group tables are the 2027 tournament's, partway
 * through its Group Games. A test runs the real sync functions against it, then asserts on
 * page view models.
 */
export function createHarness(): Harness {
  const responses = new Map<string, { body: string; init?: ResponseInit }>();
  const requests: string[] = [];
  let now = new Date("2026-12-22T18:00:00Z");

  const harness: Harness = {
    db: openDatabase(":memory:"),
    now: () => new Date(now),
    playerOverrides: [],
    managerLinks: [],
    fetch: async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      requests.push(url);
      const response = responses.get(url) ?? (url.endsWith("/lineups") ? { body: lineupsPayload({}) } : undefined);
      if (!response) throw new Error(`No recorded payload for ${url}`);
      const etag = new Headers(response.init?.headers).get("etag");
      if (etag && new Headers(init?.headers).get("if-none-match") === etag) return new Response(null, { status: 304 });
      return new Response(response.body, response.init);
    },
    requests,
    serve: (url, body, init) => void responses.set(url, { body, init }),
    serveSheet: (pool, csv) => harness.serve(SHEET_URLS[pool].playerList, csv),
    serveDraftboard: (pool, csv) => harness.serve(SHEET_URLS[pool].draftboard, csv),
    serveSchedule: (name) => harness.serve(SCHEDULE_URL, fixture(`iihf/${name}.json`)),
    serveGame: (number, given) => {
      const { game, events } = typeof given === "string" ? recordedGame(given) : given;
      harness.serve(gameUrls(number).game, JSON.stringify(game));
      harness.serve(gameUrls(number).events, JSON.stringify(events));
    },
    servePlayers: (country, players) => harness.serve(countryPlayersUrl(country), JSON.stringify({ players })),
    serveLineups: (number, sides) => harness.serve(lineupsUrl(number), lineupsPayload(sides)),
    setNow: (iso) => void (now = new Date(iso)),
  };

  for (const pool of POOLS) {
    harness.serveSheet(pool, fixture(`sheets/${pool}.csv`));
    harness.serveDraftboard(pool, fixture(`sheets/${pool}-draftboard.csv`));
  }
  for (const country of Object.keys(COUNTRIES) as CountryCode[]) harness.servePlayers(country, []);
  harness.serveSchedule("37-schedule");
  harness.serve(GROUP_TABLES_URL, fixture("iihf/781-standings.json"));
  harness.serveGame(6, "overtime");
  harness.serveGame(10, "regulation");
  harness.serveGame(15, "regulation-15");
  harness.serveGame(26, "shootout");
  return harness;
}

function lineupsPayload(sides: Partial<Record<CountryCode, string[]>>): string {
  const [home, guest] = Object.entries(sides);
  const entries = (side: [string, string[]] | undefined) => (side?.[1] ?? []).map((playerId) => ({ playerId }));
  return JSON.stringify({
    homeTeamCode: home?.[0] ?? "A5",
    guestTeamCode: guest?.[0] ?? "B5",
    home: entries(home),
    guest: entries(guest),
  });
}

/**
 * Edits one row of a recorded sheet, found by the Player it names now. Only the given columns
 * change.
 */
export function editSheetRow(
  csv: string,
  player: string,
  changes: Partial<Record<"handle" | "draftPick" | "drafted" | "player" | "pos" | "country", string>>,
): string {
  const columns = { handle: 1, draftPick: 2, drafted: 3, player: 4, pos: 5, country: 6 };
  const lines = csv.split("\r\n");
  const index = lines.findIndex((line) => line.split(",")[columns.player] === player);
  if (index === -1) throw new Error(`No row for ${player}`);
  const cells = lines[index]!.split(",");
  for (const [name, value] of Object.entries(changes)) {
    cells[columns[name as keyof typeof columns]] = value;
  }
  return lines.with(index, cells.join(",")).join("\r\n");
}

/**
 * Gives duck a Latvian in Pool D, as the 14th pick. The recorded 10×10 sheets have no Pick from a Country that
 * `serveResults` leaves Eliminated.
 */
export function draftLatvianToDuckInPoolD(edge: Harness): void {
  const picked = { handle: "duck", draftPick: "14", drafted: "Yes" };
  edge.serveSheet("d", editSheetRow(fixture("sheets/d.csv"), "Alberts Smits", picked));
}

/**
 * Syncs the sheets and the schedule partway through Game 10 of the 2026 tournament, which started
 * at 21:30 and is in its 2nd period.
 */
export async function syncWithGame10InPlay(edge: Harness): Promise<void> {
  edge.setNow("2025-12-28T22:45:00Z");
  await syncSheets(edge);
  await syncSchedule(edge);
  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);
}

/**
 * Partway through Game 10, Finland v Latvia, with the given squad published for Finland alone and no
 * lineup. The schedule already has Finland's Game 26 completed.
 */
export async function finlandInPlay(squad: PlayerEntry[]): Promise<Harness> {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  edge.servePlayers("FIN", squad);
  await syncPlayers(edge);
  return edge;
}

/**
 * Syncs the 2027 schedule with Games 1 to `played` completed, each won by its home side. Knockout
 * Games not yet reached keep IIHF's placeholders.
 */
export async function serveResults(edge: Harness, played: number): Promise<void> {
  const schedule = JSON.parse(fixture("iihf/781-schedule.json"));
  const countries: Record<number, [string, string]> = {
    21: ["GER", "LAT"],
    22: ["SWE", "SUI"],
    23: ["CAN", "SVK"],
    24: ["USA", "NOR"],
    25: ["CZE", "FIN"],
    26: ["SWE", "CZE"],
    27: ["CAN", "USA"],
    28: ["CZE", "USA"],
    29: ["SWE", "CAN"],
  };
  for (const game of schedule.games) {
    if (game.number <= 21 || game.number <= played) {
      const [home, guest] = countries[game.number] ?? [game.homeTeamCode, game.guestTeamCode];
      Object.assign(game, { homeTeamCode: home, guestTeamCode: guest });
    }
    if (game.number <= played) Object.assign(game, { status: "completed", homeScore: 3, guestScore: 2 });
  }
  edge.serve(SCHEDULE_URL, JSON.stringify(schedule));
  await syncSchedule(edge);
}

/**
 * A database that was filled by `fill` when it had only the migrations before number `migration`, then
 * brought up to date.
 */
export function databaseUpgradedFrom(migration: number, fill: (client: BetterSqlite3.Database) => void): Database {
  const folder = mkdtempSync(join(tmpdir(), "wjc-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const migrations = join(folder, "drizzle");
  cpSync("drizzle", migrations, { recursive: true });
  const journalFile = join(migrations, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalFile, "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx < migration);
  writeFileSync(journalFile, JSON.stringify(journal));

  const path = join(folder, "wjc.sqlite");
  const client = new BetterSqlite3(path);
  migrate(drizzle({ client }), { migrationsFolder: migrations });
  fill(client);
  client.close();
  return openDatabase(path);
}
