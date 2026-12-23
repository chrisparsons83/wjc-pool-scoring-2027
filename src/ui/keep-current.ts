const REFRESH_MS = 60_000;
/** How often to see whether a read is due. A short tick rather than one long timer, which a sleeping computer delays. */
const TICK_MS = 1_000;

/** What a page's data says about when more is on the way. */
export interface Refreshable {
  /** When the server read it, by the server's clock. */
  readAt: Date;
  /** From when its Games have the page read its data every minute, by the viewer's clock. Null if they won't. */
  refreshFrom: Date | null;
  /** Whether a draft the page shows is live. Absent from a page that doesn't refresh for one. */
  draftLive?: boolean;
}

/** Whether a page showing this data reads it again every minute, as of now. */
export function refreshesItself({ refreshFrom, draftLive = false }: Refreshable, now: Date): boolean {
  return draftLive || (refreshFrom !== null && now >= refreshFrom);
}

/** The parts of the browser that say whether, and when, a viewer is looking. */
export interface Browser {
  window: EventTarget;
  document: EventTarget & { visibilityState: DocumentVisibilityState };
}

/**
 * Reads a page's data again as it falls due, handing each new read to `onRead`: every minute while
 * `refreshesItself` says to, and at once when a viewer comes back to data over a minute old, as they also do when
 * the browser loads the page from a copy it kept. Nothing is read while the page is hidden. A read that fails leaves
 * the data as it was: a phone losing signal shouldn't swap the standings for an error. Gives back a function that
 * stops it all.
 */
export function keepCurrent<T extends Refreshable>(
  loaded: T,
  read: () => Promise<T>,
  onRead: (data: T) => void,
  { window, document }: Browser,
): () => void {
  let data = loaded;
  /** When the data on the page was read. A viewer's slow clock mustn't put that ahead of now. */
  let readAt = Math.min(loaded.readAt.getTime(), Date.now());
  /** When a read was last started, however it went. */
  let triedAt = Date.now();
  /** The number of the newest read started. */
  let started = 0;
  /** The number of the read whose answer the page shows, 0 being what it was loaded with. */
  let shown = 0;
  /** Whether the newest read is still unanswered. */
  let isAwaited = false;
  /** Whether the device has come back online since the newest read started. */
  let isReconnected = false;
  let isStopped = false;

  function readAgain() {
    const number = ++started;
    isAwaited = true;
    isReconnected = false;
    triedAt = Date.now();
    read().then(
      (next) => {
        // TanStack Start resolves with the Response itself when a 200 isn't its own, as from a Wi-Fi sign-in page.
        if (next instanceof Response) return fail(number, `Not the page's data: ${next.url}`);
        // A slow answer is still news, unless a later read's has landed first.
        if (isStopped || number < shown) return;
        if (number === started) isAwaited = false;
        shown = number;
        data = next;
        readAt = Date.now();
        onRead(next);
      },
      (error: unknown) => fail(number, error),
    );
  }

  function fail(number: number, reason: unknown) {
    console.warn(reason);
    if (isStopped || number !== started) return;
    isAwaited = false;
    // The network came back while this read was out, too late for it.
    if (isReconnected) catchUp();
  }

  const isHidden = () => document.visibilityState === "hidden";

  const timer = setInterval(() => {
    const now = Date.now();
    if (!isHidden() && now - triedAt >= REFRESH_MS && refreshesItself(data, new Date(now))) readAgain();
  }, TICK_MS);

  function catchUp() {
    const now = Date.now();
    // Coming back fires several events at once. A read unanswered for a minute is no longer waited for.
    const isReading = isAwaited && now - triedAt < REFRESH_MS;
    if (!isHidden() && !isReading && now - readAt > REFRESH_MS) readAgain();
  }

  function reconnect() {
    isReconnected = true;
    catchUp();
  }

  const events = [
    [document, "visibilitychange", catchUp],
    [window, "pageshow", catchUp],
    [window, "online", reconnect],
  ] as const;
  for (const [target, event, listener] of events) target.addEventListener(event, listener);
  catchUp();

  return () => {
    isStopped = true;
    clearInterval(timer);
    for (const [target, event, listener] of events) target.removeEventListener(event, listener);
  };
}
