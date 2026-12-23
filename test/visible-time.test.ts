import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { afterVisibleFor } from "../src/changes/visible-time.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Waits out 8 seconds on a page a viewer may leave, or hold open. */
function wait() {
  const document = { visibilityState: "visible" as DocumentVisibilityState };
  const viewer = { document, isHolding: false, isDone: false, stop: () => {} };
  viewer.stop = afterVisibleFor(8_000, () => void (viewer.isDone = true), {
    document,
    isHeld: () => viewer.isHolding,
  });
  return viewer;
}

test("time in view counts", () => {
  const viewer = wait();

  vi.advanceTimersByTime(7_500);
  expect(viewer.isDone).toBe(false);
  vi.advanceTimersByTime(1_000);
  expect(viewer.isDone).toBe(true);
});

test("time away doesn't count, however long", () => {
  const viewer = wait();
  vi.advanceTimersByTime(3_000);

  viewer.document.visibilityState = "hidden";
  vi.advanceTimersByTime(600_000);
  viewer.document.visibilityState = "visible";
  vi.advanceTimersByTime(4_500);
  expect(viewer.isDone).toBe(false);
  vi.advanceTimersByTime(1_000);
  expect(viewer.isDone).toBe(true);
});

test("a phone that froze the page while it was away hasn't used the time up", () => {
  const viewer = wait();
  vi.advanceTimersByTime(3_000);

  // No timer runs on a frozen page, though the clock moves on.
  vi.setSystemTime(Date.now() + 600_000);
  vi.advanceTimersByTime(4_500);
  expect(viewer.isDone).toBe(false);
});

test("time held open doesn't count", () => {
  const viewer = wait();

  viewer.isHolding = true;
  vi.advanceTimersByTime(60_000);
  expect(viewer.isDone).toBe(false);
  viewer.isHolding = false;
  vi.advanceTimersByTime(8_500);
  expect(viewer.isDone).toBe(true);
});

test("nothing happens once it's stopped", () => {
  const viewer = wait();

  viewer.stop();
  vi.advanceTimersByTime(60_000);
  expect(viewer.isDone).toBe(false);
});
