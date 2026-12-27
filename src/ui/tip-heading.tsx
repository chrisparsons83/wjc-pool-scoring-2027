import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

interface Props {
  heading: string;
  /** What the column holds. */
  tip: string;
}

/**
 * The heading of a column of figures, with a box of text saying what the column holds, opened by a tap, a mouse
 * over it or keyboard focus. The column is announced as `heading` alone, and the heading's button as described
 * by `tip`.
 */
export function TipHeading({ heading, tip }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLSpanElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = () => {
    clearTimeout(closing.current);
    setOpen(true);
  };
  useEffect(() => () => clearTimeout(closing.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const popover = box.current!;
    // The top layer, where neither a scrolling box nor a pinned column cuts it off. A browser too old to have
    // one still shows the box, which is fixed in place and no longer hidden.
    popover.showPopover?.();
    const place = () => placeBy(popover, button.current!);
    place();
    // Once its heading has scrolled off the screen the box would be too, so it closes. Only on a move: focus
    // opens it before the browser has scrolled the button into view.
    const follow = () => {
      const { top, bottom } = button.current!.getBoundingClientRect();
      if (bottom <= 0 || top >= document.documentElement.clientHeight) setOpen(false);
      else place();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    // A tap or click elsewhere. A finger that starts to scroll has its pointer cancelled, and never gets here.
    const onPointerUp = (event: PointerEvent) => {
      if (!wrapper.current!.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerup", onPointerUp);
    // Captured, to hear the boxes around the heading scroll as well as the page.
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
      popover.hidePopover?.();
    };
  }, [open]);

  return (
    <th scope="col" className="number" aria-label={heading}>
      {/* The box is inside, so a pointer on it hasn't left. It's much wider than the heading, so a mouse on its way
          there can stray off both, and has a moment to arrive. A finger's comings and goings are left to its
          taps. */}
      <span
        ref={wrapper}
        onPointerEnter={(event) => event.pointerType === "mouse" && show()}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") closing.current = setTimeout(() => setOpen(false), LEAVE_MS);
        }}
      >
        {/* A click only ever opens it, so that a tap, which focuses the button and then clicks it, leaves it open. */}
        <button
          ref={button}
          type="button"
          className="tip-trigger"
          aria-describedby={tipId}
          onClick={show}
          onFocus={show}
          onBlur={() => setOpen(false)}
        >
          {heading}
        </button>
        {/* Pressing on the box leaves focus on the button. */}
        <span
          ref={box}
          id={tipId}
          role="tooltip"
          popover="manual"
          hidden={!open}
          className="tip-box"
          onMouseDown={(event) => event.preventDefault()}
        >
          {tip}
        </span>
      </span>
    </th>
  );
}

/** Between the heading's words and the box. Within the button's target, so a mouse can cross to the box. */
const GAP = 8;
/** What the box keeps between itself and the sides of the screen. */
const MARGIN = 8;
/** How long a mouse that has left has to get back, to the heading or the box, before the box closes. */
const LEAVE_MS = 300;

/** Centres the box under a heading's button, or over it where there's no room under, within the screen's sides. */
function placeBy(box: HTMLElement, trigger: HTMLElement) {
  const at = trigger.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const centred = at.left + at.width / 2 - box.offsetWidth / 2;
  const below = at.bottom + GAP;
  box.style.left = `${Math.max(MARGIN, Math.min(centred, clientWidth - box.offsetWidth - MARGIN))}px`;
  box.style.top = `${below + box.offsetHeight <= clientHeight ? below : at.top - GAP - box.offsetHeight}px`;
}
