import { useEffect, useState } from "react";

const REFRESH_MS = 60_000;

/**
 * Asks the server rather than the browser's cache, which would otherwise answer with its stale copy
 * and leave every refresh a minute behind.
 */
export const fetchPastBrowserCache: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-cache" });

/** What a page's data says about whether more is on the way. */
interface Refreshable {
  liveGames: unknown[];
  /** Only the Draft tab's data has this: whether that Pool is still drafting. */
  draftLive?: boolean;
}

/** Whether a page reads its data again every minute. */
export function refreshesItself({ liveGames, draftLive = false }: Refreshable): boolean {
  return liveGames.length > 0 || draftLive;
}

/**
 * What a page was loaded with, read again every minute while `refreshesItself` says to. A read that
 * fails leaves the page as it was, to be tried again the next minute: a phone losing signal
 * shouldn't swap the standings for an error.
 */
export function useLiveRefresh<T extends Refreshable>(loaded: T, reload: () => Promise<T>): T {
  const [refreshed, setRefreshed] = useState<{ from: T; data: T }>();
  // Anything read for an earlier load is dropped.
  const data = refreshed?.from === loaded ? refreshed.data : loaded;
  const live = refreshesItself(data);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      reload().then(
        (next) => setRefreshed({ from: loaded, data: next }),
        (error: unknown) => console.warn(error),
      );
    }, REFRESH_MS);
    return () => clearInterval(timer);
    // `reload` is new on every render, but only reads something else when `loaded` has changed.
  }, [live, loaded]);

  return data;
}
