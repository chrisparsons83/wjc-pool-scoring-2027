import { createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LiveRead } from "../ui/use-live-refresh.ts";
import type { Changes } from "./changes.ts";
import type { ToastBatch } from "./scoring-toasts.ts";
import { Toasts } from "./toasts.tsx";
import { afterVisibleFor } from "./visible-time.ts";

const HOLD_MS = 10_000;
/** Covers the stylesheet's fade, which is shorter. */
const FADE_MS = 1_000;

/** A highlighted figure's state, with the read that changed it. */
type Highlight = { read: unknown; phase: "on" | "fading" };

/** By the figure's name. */
type Highlights = ReadonlyMap<string, Highlight>;

const NO_HIGHLIGHTS: Highlights = new Map();

const HighlightsContext = createContext(NO_HIGHLIGHTS);

/**
 * Gives a function that takes a figure's name, from `changes.ts`, and gives back the attribute for the
 * element that shows it. The stylesheet highlights the element by it.
 */
export function useHighlight(): (name: string) => { "data-changed"?: Highlight["phase"] } {
  const highlights = useContext(HighlightsContext);
  return (name) => ({ "data-changed": highlights.get(name)?.phase });
}

/**
 * Highlights what each new read of a page's data changed, and shows its toasts. A page's first data
 * changes nothing. Key it by what the page is of, so nothing carries over to another.
 */
export function LiveChanges<T>({
  live: { data, previous },
  changesIn,
  children,
}: {
  live: LiveRead<T>;
  changesIn: (before: T, after: T) => Changes;
  children: ReactNode;
}) {
  const [highlights, setHighlights] = useState(NO_HIGHLIGHTS);
  const [batch, setBatch] = useState<{ id: number; toasts: ToastBatch }>();
  const batches = useRef(0);
  const waits = useRef(new Set<() => void>());

  /** Does it after `ms` in view, unless the page has gone by then. */
  const after = (ms: number, action: () => void) => {
    const stop = afterVisibleFor(
      ms,
      () => {
        waits.current.delete(stop);
        action();
      },
      { document },
    );
    waits.current.add(stop);
  };

  // Before the browser paints, so new figures are never seen without their highlight.
  useLayoutEffect(() => {
    if (!previous) {
      setHighlights(NO_HIGHLIGHTS);
      setBatch(undefined);
      return;
    }
    const { highlights: names, toasts } = changesIn(previous, data);
    if (toasts) setBatch({ id: ++batches.current, toasts });
    if (names.size === 0) return;

    setHighlights((shown) => {
      const next = new Map(shown);
      for (const name of names) next.set(name, { read: data, phase: "on" });
      return next;
    });
    // A figure that a later read changed again is left to that read's own time.
    const isOurs = ({ read }: Highlight) => read === data;
    after(HOLD_MS, () =>
      setHighlights((shown) => {
        const next = new Map(shown);
        for (const [name, one] of shown) if (isOurs(one)) next.set(name, { ...one, phase: "fading" });
        return next;
      }),
    );
    after(HOLD_MS + FADE_MS, () => setHighlights((shown) => new Map([...shown].filter(([, one]) => !isOurs(one)))));
  }, [previous, data]);

  useEffect(
    () => () => {
      for (const stop of waits.current) stop();
    },
    [],
  );

  return (
    <HighlightsContext value={highlights}>
      {children}
      <Toasts batch={batch} onDone={() => setBatch(undefined)} />
    </HighlightsContext>
  );
}
