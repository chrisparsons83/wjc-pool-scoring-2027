import { expect, test } from "vitest";
import { pickNumber } from "../src/pools/draft-order.ts";
import type { Pool } from "../src/pools/pool.ts";

test.each<[Pool, number, string]>([
  ["a", 1, "1.01"],
  ["a", 8, "1.08"],
  ["b", 9, "2.01"],
  ["c", 12, "2.04"],
  ["a", 64, "8.08"],
  ["d", 1, "1.01"],
  ["d", 10, "1.10"],
  ["e", 11, "2.01"],
  ["d", 100, "10.10"],
])("in Pool %s, overall pick %i is pick number %s", (pool, draftPick, expected) => {
  expect(pickNumber(pool, draftPick)).toBe(expected);
});
