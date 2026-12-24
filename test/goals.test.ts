import { expect, test } from "vitest";
import { syncGame, syncPlayers, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness, recordedGame, syncWithGame10InPlay } from "./harness.ts";

/** One Game's goals as its page has them, each as its score, period, time and Country. */
function goalsOf(edge: Harness, number: number) {
  return getGameView(edge, number)!.goals?.map(({ homeScore, guestScore, period, time, country }) => [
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
  expect(getGameView(edge, 6)!.goals![1]!.assists).toEqual([]);
});

/** The goal that made it 1–0 in Finland v Latvia, scored by 3135998 and assisted by 3140097. */
function firstGoal(edge: Harness) {
  const { scorer, assists } = getGameView(edge, 10)!.goals!.at(-1)!;
  return { scorer, assists };
}

test("a name is as the first Pool to draft the Player spells it, whichever Pool that is, and no Manager is named", async () => {
  const edge = createHarness();
  edge.playerOverrides = [
    { country: "Finland", sheetName: "Paavo Fugleberg", iihfPlayerId: "3135998" }, // Pool B only
    { country: "Finland", sheetName: "Oliver Suvanto", iihfPlayerId: "3140097" },
  ];
  // Drafted in Pools A, B and C, each with its own spelling. Pool A's has a note beside the name.
  edge.serveSheet("a", editSheetRow(fixture("sheets/a.csv"), "Oliver Suvanto", { player: "Olivér Suvanto (inj)" }));
  edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Oliver Suvanto", { player: "OLIVER SUVANTO" }));
  await syncWithGame10InPlay(edge);

  expect(firstGoal(edge)).toEqual({ scorer: "Paavo Fugleberg", assists: ["Olivér Suvanto"] });
});

test("a Player nobody drafted has IIHF's name, and failing that is unknown", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  expect(firstGoal(edge).scorer).toBe("Unknown player");

  edge.servePlayers("FIN", [{ id: "3135998", givenName: "Jean-Luc", familyName: "O'SANTALA-MÄKI", position: "F" }]);
  await syncPlayers(edge);
  expect(firstGoal(edge).scorer).toBe("Jean-Luc O'Santala-Mäki");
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
  expect(firstGoal(edge)).toEqual({ scorer: null, assists: [] });

  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);
  expect(firstGoal(edge)).toEqual({ scorer: "Unknown player", assists: ["Unknown player"] });
});
