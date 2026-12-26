import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const styles = readFileSync("src/styles.css", "utf8");

/** The stylesheet's rules for phones: its block inside `max-width: 40rem`. */
const phoneStart = styles.indexOf("@media (max-width: 40rem) {");
if (phoneStart === -1) throw new Error("styles.css has no block for phones");
const phone = styles.slice(phoneStart, styles.indexOf("\n}\n", phoneStart));

/** The body of the rule in the phone block whose selector is exactly `selector`, or "" if there isn't one. */
function phoneRuleBody(selector: string): string {
  const start = phone.indexOf(`\n  ${selector} {`);
  if (start === -1) return "";
  return phone.slice(start, phone.indexOf("}", start));
}

/** Every table of standings: a Pool's, a combined ranking's and a Manager's, and the All Pools tables (issue #78). */
const RANK = ":is(.leaderboard, .compact) > * > tr > :is(th, td).rank";
const TOTAL = ":is(.leaderboard, .compact) > * > tr > :is(th, td).total";

/** The first and last cells of a Roster's rows, expanded or in the panel, and not on a Game page. */
const FIRST_PICK = ":is(.drill-in, .roster-panel) .picks tr > :first-child";
const LAST_PICK = ":is(.drill-in, .roster-panel) .picks tr > :last-child";

test("Rank and the first cell of a Roster's row have 0.75rem at the table's left edge", () => {
  expect(styles).toContain(`\n${RANK},\n${FIRST_PICK} {\n  padding-left: 0.75rem;\n}`);
});

test("Total and the last cell of a Roster's row have 0.75rem at the table's right edge", () => {
  expect(styles).toContain(`\n${TOTAL},\n${LAST_PICK} {\n  padding-right: 0.75rem;\n}`);
});

test("that room comes after every width's own padding, so it wins at every width", () => {
  expect(styles.indexOf(`\n${RANK},`)).toBeGreaterThan(styles.lastIndexOf("@media (min-width: 900px)"));
});

test("on a phone, standings and the Pool names over them run through the gutter to the screen's edges", () => {
  const rule = phoneRuleBody(".scroller:has(> :is(.leaderboard, .compact)),\n  .format h3,\n  .roster-section h2");
  expect(rule).toContain("margin-inline: calc(-1 * var(--gutter));");
});
