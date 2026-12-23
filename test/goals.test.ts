import { expect, test } from "vitest";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolGame } from "../src/pools/pool-game.ts";
import type { Pool } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness, recordedGame, syncWithGame10InPlay } from "./harness.ts";

/** One Game's goals as Pool A's page has them, each as its score, period, time and Country. */
function goalsOf(edge: Harness, number: number) {
  return getPoolGame(edge, "a", number)!.goals?.map(({ homeScore, guestScore, period, time, country }) => [
    `${homeScore}–${guestScore}`,
    period,
    time,
    country,
  ]);
}

test("goals are listed newest first, each with the score after it and its time into the period", async () => {
  const edge = createHarness();
  await syncGame(edge, 6); // Latvia 1–2 Canada in overtime

  expect(goalsOf(edge, 6)).toEqual([
    ["1–2", "OT", "0:44", "Canada"],
    ["1–1", "3", "18:02", "Latvia"],
    ["0–1", "2", "2:22", "Canada"],
  ]);
});

test("shootout attempts and the shootout winner aren't listed as goals", async () => {
  const edge = createHarness();
  await syncGame(edge, 26);

  expect(goalsOf(edge, 26)!.map(([score]) => score)).toEqual(["3–3", "3–2", "2–2", "2–1", "1–1", "1–0"]);

  edge.serveGame(26, "scoreless-shootout");
  await syncGame(edge, 26);
  expect(goalsOf(edge, 26)).toEqual([]);
});

test("a Game has no list of goals until it starts, nor while its Countries are undecided", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);

  expect(goalsOf(edge, 1)).toBeUndefined();
  expect(goalsOf(edge, 21)).toBeUndefined();
});

test("a goal that IIHF corrects or takes away is corrected or gone after the next sync", async () => {
  const edge = createHarness();
  await syncGame(edge, 6);
  const corrected = recordedGame("overtime");
  const goals = corrected.events.events.filter((event: any) => event.type === "goal");
  Object.assign(goals[0], { time: "23:05", playerId: "3137762", assistIds: [] });
  corrected.events.events = corrected.events.events.filter((event: any) => event !== goals[1]);
  edge.serveGame(6, corrected);

  await syncGame(edge, 6);

  expect(goalsOf(edge, 6)).toEqual([
    ["1–2", "OT", "0:44", "Canada"],
    ["0–1", "2", "3:05", "Canada"],
  ]);
  expect(getPoolGame(edge, "a", 6)!.goals![1]!.assists).toEqual([]);
});

/** The goal that made it 1–0 in Finland v Latvia, scored by 3135998 and assisted by 3140097. */
function firstGoal(edge: Harness, pool: Pool) {
  const { scorer, assists } = getPoolGame(edge, pool, 10)!.goals!.at(-1)!;
  return { scorer, assists };
}

test("a Player drafted in the Pool has that Pool's Handle, and no other Pool's", async () => {
  const edge = createHarness();
  edge.playerOverrides = [
    { country: "Finland", sheetName: "Luca Santala", iihfPlayerId: "3135998" }, // Pool A only
    { country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" },
  ];
  await syncWithGame10InPlay(edge);

  expect(firstGoal(edge, "a")).toEqual({
    scorer: { name: "Luca Santala", handle: "duck" },
    assists: [{ name: "Oliver Suvanto", handle: "sprx" }],
  });
  expect(firstGoal(edge, "b")).toEqual({
    scorer: { name: "Luca Santala", handle: null },
    assists: [{ name: "Oliver Suvanto", handle: "juno" }],
  });
});

test("a name is this Pool's spelling, then another Pool's, then IIHF's, and failing those unknown", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  expect(firstGoal(edge, "a").scorer).toEqual({ name: "Unknown player", handle: null });

  edge.servePlayers("FIN", [{ id: "3135998", givenName: "Jean-Luc", familyName: "O'SANTALA-MÄKI", position: "F" }]);
  await syncPlayers(edge);
  expect(firstGoal(edge, "a").scorer).toEqual({ name: "Jean-Luc O'Santala-Mäki", handle: null });

  // Drafted in Pool B, whose sheet has a note beside the name.
  edge.playerOverrides = [{ country: "Finland", sheetName: "Juho Piiparinen", iihfPlayerId: "3135998" }];
  edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Juho Piiparinen", { player: "Juho Piiparinen (inj)" }));
  edge.serveSheet("c", editSheetRow(fixture("sheets/c.csv"), "Juho Piiparinen", { player: "Juho  PIIPARINEN" }));
  await syncSheets(edge);
  expect(firstGoal(edge, "a").scorer).toEqual({ name: "Juho Piiparinen", handle: null });
  expect(firstGoal(edge, "c").scorer).toEqual({ name: "Juho  PIIPARINEN", handle: "mr email" });
});

test("a goal is listed before IIHF says who scored it, and filled in later", async () => {
  const edge = createHarness();
  const early = recordedGame("in-play");
  const first = early.events.events.find((event: any) => event.type === "goal");
  delete first.playerId;
  delete first.assistIds;
  await syncWithGame10InPlay(edge);
  edge.serveGame(10, early);
  await syncGame(edge, 10);
  expect(firstGoal(edge, "a")).toEqual({ scorer: null, assists: [] });

  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);
  expect(firstGoal(edge, "a")).toMatchObject({ scorer: { name: "Unknown player" }, assists: [{}] });
});
