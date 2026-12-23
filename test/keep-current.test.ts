import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DUE_NOW } from "../src/games/stored-games.ts";
import { keepCurrent } from "../src/ui/keep-current.ts";

interface Data {
  refreshFrom: Date | null;
  draftLive?: boolean;
  /** Which read this came from, 0 being what the page was loaded with. */
  read: number;
}

const START = new Date("2026-12-26T18:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T17:55:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/**
 * A page as the browser has it, loaded now. Each read gives back the next number and the same
 * `refreshFrom`, unless `answer` says otherwise.
 */
function openPage(refreshFrom: Date | null, draftLive?: boolean) {
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  const loaded: Data = { refreshFrom, draftLive, read: 0 };
  /** When each read was made, as "18:00:00". */
  const reads: string[] = [];
  const page = {
    reads,
    /** What the page is showing. */
    shown: loaded,
    answer: async (read: number): Promise<Data> => ({ refreshFrom, read }),
    stop: () => {},
    hide() {
      document.visibilityState = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    },
    show() {
      document.visibilityState = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    },
    /** As the browser does when it brings a page back from the back/forward cache. */
    restore: () => void window.dispatchEvent(new Event("pageshow")),
    reconnect: () => void window.dispatchEvent(new Event("online")),
  };
  page.stop = keepCurrent(
    loaded,
    () => {
      reads.push(new Date().toISOString().slice(11, 19));
      return page.answer(reads.length);
    },
    (data) => void (page.shown = data),
    { window, document },
  );
  return page;
}

/** Lets the clock run to a time on Dec 26, as "18:00:00". */
async function runTo(time: string) {
  await vi.advanceTimersByTimeAsync(Date.parse(`2026-12-26T${time}Z`) - Date.now());
}

test("a page loaded before a start makes no request until then, and reads every 60s from it", async () => {
  const page = openPage(START);

  await runTo("17:59:59");
  expect(page.reads).toEqual([]);

  await runTo("18:02:00");
  expect(page.reads).toEqual(["18:00:00", "18:01:00", "18:02:00"]);
  expect(page.shown.read).toBe(3);
});

test("a page that's due already first reads a minute after it loaded", async () => {
  const page = openPage(DUE_NOW);

  await runTo("17:57:00");

  expect(page.reads).toEqual(["17:56:00", "17:57:00"]);
});

test("the timed reads stop once the data says no more are coming", async () => {
  const page = openPage(DUE_NOW);
  page.answer = async (read) => ({ refreshFrom: null, read });

  await runTo("19:00:00");

  expect(page.reads).toEqual(["17:56:00"]);
});

test("the timed reads go by the latest data's start, not the one the page loaded with", async () => {
  const page = openPage(DUE_NOW);
  page.answer = async (read) => ({ refreshFrom: START, read });

  await runTo("18:00:00");

  expect(page.reads).toEqual(["17:56:00", "18:00:00"]);
});

test("a page showing a live draft reads every 60s before any Game is due, until the draft ends", async () => {
  const page = openPage(START, true);
  page.answer = async (read) => ({ refreshFrom: START, draftLive: read < 2, read });

  await runTo("17:59:59");

  expect(page.reads).toEqual(["17:56:00", "17:57:00"]);
});

test("a page no longer shown to anyone's data is left alone once stopped", async () => {
  const page = openPage(DUE_NOW);

  page.stop();
  await runTo("18:30:00");

  expect(page.reads).toEqual([]);
});

const returns = {
  "becoming visible": (page: ReturnType<typeof openPage>) => {
    page.hide();
    page.show();
  },
  "being restored from the back/forward cache": (page: ReturnType<typeof openPage>) => page.restore(),
  "coming back online": (page: ReturnType<typeof openPage>) => page.reconnect(),
};

for (const [name, comeBack] of Object.entries(returns)) {
  test(`${name} reads at once if the last read was over a minute ago, with no Game on`, async () => {
    const page = openPage(null);

    await runTo("17:56:00");
    comeBack(page);
    expect(page.reads).toEqual([]);

    await runTo("17:56:01");
    comeBack(page);
    expect(page.reads).toEqual(["17:56:01"]);
  });
}

test("several of these together make one request, even before it's answered", async () => {
  const page = openPage(null);
  page.answer = () => new Promise(() => {});
  await runTo("18:00:00");

  for (const comeBack of Object.values(returns)) comeBack(page);

  expect(page.reads).toEqual(["18:00:00"]);
});

test("returning sooner than a minute after a read makes none", async () => {
  const page = openPage(DUE_NOW);
  await runTo("17:56:30");

  returns["becoming visible"](page);

  expect(page.reads).toEqual(["17:56:00"]);
});

test("the timer carries on from a read made on return", async () => {
  const page = openPage(DUE_NOW);
  page.hide();
  await runTo("18:00:30");

  page.show();
  await runTo("18:01:30");

  expect(page.reads).toEqual(["18:00:30", "18:01:30"]);
});

test("a hidden page makes no requests", async () => {
  const page = openPage(DUE_NOW);
  page.hide();

  await runTo("19:00:00");
  page.reconnect();
  page.restore();

  expect(page.reads).toEqual([]);
});

test("a failed read leaves the page as it was, and the timer tries again", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = openPage(DUE_NOW);
  page.answer = async () => Promise.reject(new Error("no signal"));

  await runTo("17:56:00");
  expect(page.shown.read).toBe(0);
  expect(warn).toHaveBeenCalledOnce();

  page.answer = async (read) => ({ refreshFrom: DUE_NOW, read });
  await runTo("17:57:00");
  expect(page.reads).toEqual(["17:56:00", "17:57:00"]);
  expect(page.shown.read).toBe(2);
});

test("a read that failed on return is tried again at the next return", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = openPage(null);
  page.answer = async () => Promise.reject(new Error("no signal"));
  await runTo("18:00:00");
  page.reconnect();
  await runTo("18:00:05");

  page.reconnect();

  expect(page.reads).toEqual(["18:00:00", "18:00:05"]);
});

test("an answer that isn't the page's data, like a Wi-Fi sign-in page, is a failed read", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = openPage(DUE_NOW);
  // Start resolves with the Response itself when a 200 isn't its own.
  page.answer = async () => new Response("<h1>Sign in</h1>") as unknown as Data;

  await runTo("17:56:00");

  expect(page.shown.read).toBe(0);
});

test("a read that never answers doesn't hold up the next, and one answering late is dropped", async () => {
  const page = openPage(DUE_NOW);
  let answerFirst = (_: Data) => {};
  page.answer = () => new Promise((resolve) => void (answerFirst = resolve));
  await runTo("17:56:00");
  page.answer = async (read) => ({ refreshFrom: DUE_NOW, read });

  await runTo("17:57:00");
  answerFirst({ refreshFrom: null, read: 1 });
  await runTo("17:58:00");

  expect(page.reads).toEqual(["17:56:00", "17:57:00", "17:58:00"]);
  expect(page.shown.read).toBe(3);
});
