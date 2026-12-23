const TICK_MS = 250;

interface Viewing {
  document: { visibilityState: DocumentVisibilityState };
  /** Whether a viewer is holding the time where it is. */
  isHeld?: () => boolean;
}

/**
 * Calls `done` once the page has been visible, and not held, for `ms` in all. Gives back a function that
 * stops it. It counts ticks rather than reading the clock, as a phone can freeze a page while it's away.
 */
export function afterVisibleFor(ms: number, done: () => void, { document, isHeld = () => false }: Viewing): () => void {
  let left = ms;
  const timer = setInterval(() => {
    if (document.visibilityState === "hidden" || isHeld()) return;
    left -= TICK_MS;
    if (left > 0) return;
    clearInterval(timer);
    done();
  }, TICK_MS);
  return () => clearInterval(timer);
}
