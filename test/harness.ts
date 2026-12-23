import { readFileSync } from "node:fs";
import { openDatabase } from "../src/db/database.ts";
import type { Edge } from "../src/edge.ts";
import { POOLS, type Pool } from "../src/pools/pool.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";

/** Reads a recorded payload from test/fixtures. */
export function fixture(path: string): string {
  return readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
}

export interface Harness extends Edge {
  /** Sets what a URL answers with from now on. */
  serve(url: string, body: string, init?: ResponseInit): void;
  /** Sets one Pool's Player List tab, given as CSV text. */
  serveSheet(pool: Pool, csv: string): void;
  /** Sets one Pool's Draftboard tab, given as CSV text. */
  serveDraftboard(pool: Pool, csv: string): void;
  /** Every URL fetched so far, in order. */
  requests: string[];
  setNow(iso: string): void;
}

/**
 * The system edge, faked: an in-memory database, a clock that only moves when told to, and a fetch
 * that serves recorded payloads. All five Pools start on their recorded sheets. A test runs the
 * real sync functions against it, then asserts on page view models.
 */
export function createHarness(): Harness {
  const responses = new Map<string, { body: string; init?: ResponseInit }>();
  const requests: string[] = [];
  let now = new Date("2026-12-22T18:00:00Z");

  const harness: Harness = {
    db: openDatabase(":memory:"),
    now: () => new Date(now),
    fetch: async (input) => {
      const url = input instanceof Request ? input.url : String(input);
      requests.push(url);
      const response = responses.get(url);
      if (!response) throw new Error(`No recorded payload for ${url}`);
      return new Response(response.body, response.init);
    },
    requests,
    serve: (url, body, init) => void responses.set(url, { body, init }),
    serveSheet: (pool, csv) => harness.serve(SHEET_URLS[pool].playerList, csv),
    serveDraftboard: (pool, csv) => harness.serve(SHEET_URLS[pool].draftboard, csv),
    setNow: (iso) => void (now = new Date(iso)),
  };

  for (const pool of POOLS) {
    harness.serveSheet(pool, fixture(`sheets/${pool}.csv`));
    harness.serveDraftboard(pool, fixture(`sheets/${pool}-draftboard.csv`));
  }
  return harness;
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
