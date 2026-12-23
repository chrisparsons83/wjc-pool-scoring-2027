import { useEffect, useState } from "react";
import { keepCurrent, type Refreshable } from "./keep-current.ts";

/** Asks the server rather than trusting the browser's cache, so a read is never an old copy of its own. */
export const fetchPastBrowserCache: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-cache" });

/** What a page was loaded with, kept current as `keepCurrent` says. */
export function useLiveRefresh<T extends Refreshable>(loaded: T, reload: () => Promise<T>): T {
  const [refreshed, setRefreshed] = useState<{ from: T; data: T }>();
  // Anything read for an earlier load is dropped.
  const data = refreshed?.from === loaded ? refreshed.data : loaded;

  useEffect(
    () => keepCurrent(loaded, reload, (data) => setRefreshed({ from: loaded, data }), { window, document }),
    // `reload` is new on every render, but only reads something else when `loaded` has changed.
    [loaded],
  );

  return data;
}
