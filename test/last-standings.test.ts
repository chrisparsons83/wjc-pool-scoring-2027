import { afterEach, expect, test, vi } from "vitest";
import { lastStandings, rememberStandings } from "../src/pools/last-standings.ts";

/** A browser's storage, holding what's given. */
function stubStorage(entries: Record<string, string> = {}): void {
  const stored = new Map(Object.entries(entries));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
}

afterEach(() => void vi.unstubAllGlobals());

test("a first visit opens Pool A", () => {
  stubStorage();

  expect(lastStandings()).toBe("a");
});

test("the standings page viewed last is remembered, the All pages included", () => {
  stubStorage();

  for (const page of ["c", "all", "8x8", "10x10", "e"] as const) {
    rememberStandings(page);
    expect(lastStandings()).toBe(page);
  }
});

test("a Pool remembered before there were All pages is still opened", () => {
  stubStorage({ lastPool: "d" });

  expect(lastStandings()).toBe("d");
});

test("something that's no standings page opens Pool A", () => {
  stubStorage({ lastPool: "schedule" });

  expect(lastStandings()).toBe("a");
});

test("a browser that blocks storage opens Pool A", () => {
  const blocked = () => {
    throw new Error("SecurityError");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });

  rememberStandings("all");

  expect(lastStandings()).toBe("a");
});
