import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const styles = readFileSync("src/styles.css", "utf8");

/** The stylesheet's rules for phones: its block inside `max-width: 40rem`. */
const phone = styles.slice(styles.indexOf("@media (max-width: 40rem) {"), styles.indexOf("\n}\n", styles.indexOf("@media (max-width: 40rem) {")));

/** The body of the rule in the phone block whose selector is exactly `selector`, or "" if there isn't one. */
function phoneRuleBody(selector: string): string {
  const start = phone.indexOf(`\n  ${selector} {`);
  if (start === -1) return "";
  return phone.slice(start, phone.indexOf("}", start));
}

/** Every table of standings: a Pool's, a combined ranking's and a Manager's, and the All Pools tables (issue #78). */
const RANK = ":is(.leaderboard, .compact) > * > tr > :is(th, td).rank";
const TOTAL = ":is(.leaderboard, .compact) > * > tr > :is(th, td).total";

test("on a phone, Rank keeps room from the table's left edge, as the leader's fill runs to it", () => {
  expect(phoneRuleBody(RANK)).toContain("padding-left: 0.5rem;");
});

test("on a phone, Total keeps room from the table's right edge, as the leader's fill runs to it", () => {
  expect(phoneRuleBody(TOTAL)).toContain("padding-right: 0.5rem;");
});

test("that room comes after the 2px inside each cell, so it isn't overridden by it", () => {
  const inner = phone.indexOf("\n  .leaderboard > * > tr > :is(th, td:not(.drill-in)) {");
  expect(inner).toBeGreaterThan(-1);
  expect(phone.indexOf(`\n  ${RANK} {`)).toBeGreaterThan(inner);
  expect(phone.indexOf(`\n  ${TOTAL} {`)).toBeGreaterThan(inner);
});
