import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const styles = readFileSync("src/styles.css", "utf8");

/** The body of the first rule whose selector is exactly `selector`, or "" if there isn't one. */
function ruleBody(selector: string): string {
  const start = styles.indexOf(`\n${selector} {`);
  if (start === -1) return "";
  return styles.slice(start, styles.indexOf("}", start));
}

/** A link to a Game page: a Game in play in a Pool's bar, or a schedule row (issue #60). */
const LINK = ":is(.live-games, .schedule) a";

test("a link to a Game page has no underline of its own", () => {
  expect(ruleBody(LINK)).toContain("text-decoration: none;");
});

test("its sides are underlined in 1px aqua at rest, for touch screens", () => {
  expect(ruleBody(`${LINK} .side`)).toContain("text-decoration: underline 1px var(--aqua);");
});

test("on hover the underline under its sides is 2px ink", () => {
  expect(ruleBody(`${LINK}:hover .side`)).toContain("text-decoration: underline 2px var(--ink);");
});
