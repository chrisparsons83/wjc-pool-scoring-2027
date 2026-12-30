import { expect, test } from "vitest";
import { getGroupTables } from "../src/games/stored-group-tables.ts";
import { GROUP_TABLES_URL } from "../src/iihf/score-source.ts";
import { getLastFetch } from "../src/iihf/last-fetch.ts";
import { syncGroupTables, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { createHarness, fixture } from "./harness.ts";

const countries = (rows: { country: string }[]) => rows.map(({ country }) => country);

test("both Group tables are stored as IIHF ranks them", async () => {
  const edge = createHarness();
  await syncGroupTables(edge);

  const tables = getGroupTables(edge);

  expect(tables.map(({ group }) => group)).toEqual(["A", "B"]);
  expect(countries(tables[0]!.rows)).toEqual(["USA", "Finland", "Sweden", "Slovakia", "Germany"]);
  expect(countries(tables[1]!.rows)).toEqual(["Czechia", "Canada", "Switzerland", "Norway", "Latvia"]);
  expect(tables[0]!.rows[1]).toEqual({
    group: "A",
    rank: 2,
    country: "Finland",
    gamesPlayed: 3,
    wins: 2,
    overtimeWins: 0,
    overtimeLosses: 1,
    losses: 0,
    goalsFor: 11,
    goalsAgainst: 6,
    points: 7,
  });
});

test("there are no Group tables before the first read", () => {
  expect(getGroupTables(createHarness())).toEqual([]);
});

test("a read replaces the tables, and a failed one leaves them", async () => {
  const edge = createHarness();
  await syncGroupTables(edge);
  const changed = JSON.parse(fixture("iihf/781-standings.json"));
  const [usa, finland] = changed.groups[0].rows;
  Object.assign(usa, { rank: 2 });
  Object.assign(finland, { rank: 1, points: 10 });
  changed.groups[0].rows.splice(0, 2, finland, usa);
  edge.serve(GROUP_TABLES_URL, JSON.stringify(changed));
  await syncGroupTables(edge);

  const after = getGroupTables(edge);
  expect(countries(after[0]!.rows)).toEqual(["Finland", "USA", "Sweden", "Slovakia", "Germany"]);
  expect(after[0]!.rows[0]).toMatchObject({ rank: 1, points: 10 });

  edge.serve(GROUP_TABLES_URL, "Nope", { status: 500 });
  await expect(syncGroupTables(edge)).rejects.toThrow("HTTP 500");
  expect(getGroupTables(edge)).toEqual(after);
});

test("reading the Group tables doesn't change the age of the data", async () => {
  const edge = createHarness();
  await syncGroupTables(edge);
  expect(getLastFetch(edge)).toBeNull();

  edge.setNow("2026-12-27T10:00:00Z");
  await syncSchedule(edge);
  edge.setNow("2026-12-27T10:05:00Z");
  await syncGroupTables(edge);

  expect(getLastFetch(edge)).toEqual(new Date("2026-12-27T10:00:00Z"));
});
