import { useEffect, useState } from "react";
import { keepCurrent, type Refreshable } from "./keep-current.ts";

/** Asks the server rather than trusting the browser's cache, so a read is never an old copy of its own. */
export const fetchPastBrowserCache: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-cache" });

/** A page's data, and what it was showing until the newest read replaced it. */
export interface LiveRead<T> {
  data: T;
  /** Left out while the page shows what it was loaded with. */
  previous?: T;
}

/** What a page was loaded with, kept current as `keepCurrent` says. */
export function useLiveRefresh<T extends Refreshable>(loaded: T, reload: () => Promise<T>): LiveRead<T> {
  const [refreshed, setRefreshed] = useState<{ from: T; data: T; previous: T }>();

  const show = (data: T) =>
    setRefreshed((shown) => ({ from: loaded, data, previous: shown?.from === loaded ? shown.data : loaded }));

  useEffect(
    () => keepCurrent(loaded, reload, show, { window, document }),
    // `reload` is new on every render, but only reads something else when `loaded` has changed.
    [loaded],
  );

  // Anything read for an earlier load is dropped.
  return refreshed?.from === loaded ? refreshed : { data: loaded };
}
