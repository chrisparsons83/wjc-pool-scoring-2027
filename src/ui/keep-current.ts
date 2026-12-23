const REFRESH_MS = 60_000;
/** How often to see whether a read is due. A short tick rather than one long timer, which a sleeping computer delays. */
const TICK_MS = 1_000;

/** What a page's data says about when more is on the way. */
export interface Refreshable {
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
 * `refreshesItself` says to, and at once when a viewer comes back to data over a minute old. Nothing is read while
 * the page is hidden. A read that fails leaves the data as it was: a phone losing signal shouldn't
 * swap the standings for an error. Gives back a function that stops it all.
 */
export function keepCurrent<T extends Refreshable>(
  loaded: T,
  read: () => Promise<T>,
  onRead: (data: T) => void,
  { window, document }: Browser,
): () => void {
  let data = loaded;
  /** When the data on the page was read. */
  let readAt = Date.now();
  /** When a read was last started, however it went. */
  let triedAt = readAt;
  /** The number of the read now awaited. Null when none is. An earlier one's answer is dropped. */
  let awaited: number | null = null;
  let started = 0;

  function readAgain() {
    const number = ++started;
    awaited = number;
    triedAt = Date.now();
    read().then(
      (next) => {
        if (awaited !== number) return;
        awaited = null;
        // Start resolves with the Response itself when a 200 isn't its own, as from a Wi-Fi sign-in page.
        if (next instanceof Response) return console.warn(`Not the page's data: ${next.url}`);
        data = next;
        readAt = Date.now();
        onRead(next);
      },
      (error: unknown) => {
        if (awaited === number) awaited = null;
        console.warn(error);
      },
    );
  }

  const isHidden = () => document.visibilityState === "hidden";

  const timer = setInterval(() => {
    const now = Date.now();
    if (!isHidden() && now - triedAt >= REFRESH_MS && refreshesItself(data, new Date(now))) readAgain();
  }, TICK_MS);

  function catchUp() {
    const now = Date.now();
    // Coming back fires several events at once. A read unanswered for a minute is given up on.
    const isReading = awaited !== null && now - triedAt < REFRESH_MS;
    if (!isHidden() && !isReading && now - readAt > REFRESH_MS) readAgain();
  }

  const events = [
    [document, "visibilitychange"],
    [window, "pageshow"],
    [window, "online"],
  ] as const;
  for (const [target, event] of events) target.addEventListener(event, catchUp);

  return () => {
    awaited = null;
    clearInterval(timer);
    for (const [target, event] of events) target.removeEventListener(event, catchUp);
  };
}
