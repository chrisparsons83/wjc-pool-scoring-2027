import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { DraftPage } from "../src/pools/draft-page.tsx";
import { type Pool, POOLS } from "../src/pools/pool.ts";
import { syncPlayers } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import {
  createHarness,
  draftLatvianToDuckInPoolD,
  editSheetRow,
  fixture,
  type Harness,
  readable,
  serveResults,
} from "./harness.ts";

const render = (edge: Harness, pool: Pool) => renderToString(<DraftPage board={getDraftBoard(edge, pool)} />);

/** The board's cell for a pick number: its tag, and the text a screen reader or viewer gets. */
function cell(html: string, number: string): { tag: string; text: string } {
  const [found] = [...html.matchAll(/(<td[^>]*>)(.*?)<\/td>/gs)].filter(([, , inner]) =>
    readable(inner!).trim().startsWith(number),
  );
  return { tag: found![1]!, text: readable(found![2]!).trim() };
}

test("/pool/{p}/draft renders for every Pool, before and after its sheet is synced", async () => {
  const edge = createHarness();
  for (const pool of POOLS) expect(readable(render(edge, pool))).toContain("No draft order yet.");

  await syncSheets(edge);

  for (const pool of POOLS) {
    const html = render(edge, pool);
    const size = pool === "d" || pool === "e" ? 10 : 8;
    expect(html.match(/<td/g)).toHaveLength(size * size);
    // Every cell is read out with its Manager and its Draft round.
    expect(html.match(/<th scope="col"/g)).toHaveLength(size + 1);
    expect(html.match(/<th scope="row"/g)).toHaveLength(size);
    expect(html).toMatch(/<div class="scroller" role="region" aria-label="Draft board" tabindex="0">/);
  }
});

test("a cell shows its pick number, Player, Country, position and points", async () => {
  const edge = createHarness();
  edge.servePlayers("CAN", [{ id: "1", givenName: "Landon", familyName: "DUPONT", position: "D" }]);
  await syncSheets(edge);
  await syncPlayers(edge);

  const html = render(edge, "a");

  expect(cell(html, "1.02")).toEqual({
    tag: '<td class="pos-D">',
    text: "1.02 Landon DuPont CAN Canada D 0 points",
  });
  // Drafted 13th overall, by the fourth Manager in the order.
  expect(cell(html, "2.05")).toEqual({
    tag: '<td class="pos-G">',
    text: "2.05 Team G Canada CAN Canada G 0 points",
  });
  // The USA's squad isn't published, so this one is awaiting it.
  expect(cell(html, "1.01").text).toBe("1.01 Ethan Wyttenbach USA USA F 0 points");

  edge.servePlayers("USA", [{ id: "2", givenName: "Somebody", familyName: "ELSE", position: "F" }]);
  await syncPlayers(edge);

  expect(cell(render(edge, "a"), "1.01").text).toBe("1.01 Ethan Wyttenbach USA USA F — not matched");
});

test("undrafted, conflicting, Eliminated and out-of-turn Picks each say so", async () => {
  const edge = createHarness();
  let sheet = fixture("sheets/a.csv");
  sheet = editSheetRow(sheet, "Brek Liske", { handle: "duck", draftPick: "34", drafted: "Yes" });
  sheet = editSheetRow(sheet, "Chase Reid", { handle: "", draftPick: "", drafted: "No" });
  sheet = editSheetRow(sheet, "Landon DuPont", { handle: "sprx" });
  edge.serveSheet("a", sheet);
  await syncSheets(edge);
  await serveResults(edge, 21);

  const html = render(edge, "a");

  expect(cell(html, "1.03")).toEqual({ tag: '<td class="outlined">', text: "1.03" });
  expect(cell(html, "5.02")).toEqual({ tag: '<td class="outlined">', text: "5.02 claimed twice" });
  expect(cell(html, "1.02").text).toMatch(/^1\.02 Landon DuPont picked by sprx CAN /);
  expect(cell(html, "8.07")).toEqual({
    tag: '<td class="outlined eliminated">',
    text: "8.07 Out Team G Germany GER Germany G 0 points",
  });
});

test("a 10×10 board marks an Eliminated Pick too", async () => {
  const edge = createHarness();
  draftLatvianToDuckInPoolD(edge);
  await syncSheets(edge);
  await serveResults(edge, 21);

  const eliminated = cell(render(edge, "d"), "2.04");

  expect(eliminated.tag).toBe('<td class="outlined eliminated">');
  expect(eliminated.text).toMatch(/^2\.04 Out Alberts Smits /);
});

test("the line on how old the data is waits for the Pool's first sheet read", async () => {
  const edge = createHarness();
  await serveResults(edge, 0);
  expect(readable(render(edge, "a"))).not.toContain("Updated");

  await syncSheets(edge, ["a"]);
  expect(readable(render(edge, "a"))).toContain("Updated");
  expect(readable(render(edge, "b"))).not.toContain("Updated");
});
