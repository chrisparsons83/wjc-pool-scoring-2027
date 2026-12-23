import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/** The body of the first rule whose selector is exactly `selector`, or "" if there isn't one. */
function ruleBody(styles: string, selector: string): string {
  const start = styles.indexOf(`${selector} {`);
  if (start === -1) return "";
  return styles.slice(start, styles.indexOf("}", start));
}

// Touch screens have no hover, so a link to a Game shows its underline at rest (issue #60).
test("a Game in play in a Pool's bar is underlined at rest, not only on hover", () => {
  const styles = readFileSync("src/styles.css", "utf8");

  expect(ruleBody(styles, ".live-games a")).toContain("text-decoration: underline");
  expect(ruleBody(styles, ".live-games a")).not.toContain("text-decoration: none");
});

test("a schedule row's matchup is underlined at rest, not only on hover", () => {
  const styles = readFileSync("src/styles.css", "utf8");

  expect(ruleBody(styles, ".schedule a .matchup")).toContain("text-decoration: underline");
  expect(styles).not.toContain(".schedule a:hover .matchup");
});
