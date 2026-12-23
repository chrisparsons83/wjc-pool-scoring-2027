import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { DraftPage } from "../src/pools/draft-page.tsx";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { type Pool, POOLS } from "../src/pools/pool.ts";
import { syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { refreshesItself } from "../src/ui/use-live-refresh.ts";
import { createHarness, editSheetRow, fixture, type Harness, readable, serveResults, syncWithGame10InPlay } from "./harness.ts";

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

test("the Draft tab refreshes itself during its own Pool's draft or a live Game, and no other page does for a draft", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);

  // Pool A is recorded with every Pick made, and Pool D partway through.
  expect(refreshesItself(getDraftBoard(edge, "d"))).toBe(true);
  expect(refreshesItself(getDraftBoard(edge, "a"))).toBe(false);
  expect(refreshesItself(getPoolLeaderboard(edge, "d"))).toBe(false);
  edge.setNow("2026-12-26T18:00:00Z");
  expect(refreshesItself(getDraftBoard(edge, "d"))).toBe(false);

  const during = createHarness();
  await syncWithGame10InPlay(during);
  expect(refreshesItself(getDraftBoard(during, "a"))).toBe(true);
});
