import { useId, useLayoutEffect, useRef, useState } from "react";

interface Props {
  heading: string;
  /** What the column holds. */
  tip: string;
  className?: string;
}

/**
 * A column heading with a box of text saying what the column holds, opened by a tap, a mouse over it or keyboard
 * focus. The column is announced as `heading` alone, and the heading's button as described by `tip`.
 */
export function TipHeading({ heading, tip, className }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const popover = box.current!;
    // The top layer, where neither a scrolling box nor a pinned column cuts it off.
    popover.showPopover();
    const place = () => placeBy(popover, button.current!);
    place();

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
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      popover.hidePopover();
    };
  }, [open]);

  return (
    <th scope="col" className={className} aria-label={heading}>
      {/* The box is inside, so the pointer can move onto it without leaving. A finger's comings and goings are
          left to its taps. */}
      <span
        ref={wrapper}
        onPointerEnter={(event) => event.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(event) => event.pointerType === "mouse" && setOpen(false)}
      >
        {/* A click only ever opens it, so that a tap, which focuses the button and then clicks it, leaves it open. */}
        <button
          ref={button}
          type="button"
          className="tip-trigger"
          aria-describedby={tipId}
          onClick={() => setOpen(true)}
          onFocus={() => setOpen(true)}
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

/** Centres the box under a heading, or over it where there's no room under, and keeps it on the screen. */
function placeBy(box: HTMLElement, heading: HTMLElement) {
  const at = heading.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const centred = at.left + at.width / 2 - box.offsetWidth / 2;
  const below = at.bottom + GAP;
  box.style.left = `${Math.max(MARGIN, Math.min(centred, clientWidth - box.offsetWidth - MARGIN))}px`;
  box.style.top = `${below + box.offsetHeight <= clientHeight ? below : at.top - GAP - box.offsetHeight}px`;
}
