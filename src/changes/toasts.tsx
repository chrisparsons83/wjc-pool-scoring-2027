import { type MouseEvent, useLayoutEffect, useRef, useState } from "react";
import { allowsMotion } from "../ui/motion.ts";
import type { ToastBatch } from "./toast-batch.ts";
import { afterVisibleFor } from "./visible-time.ts";

const STAY_MS = 8_000;
const SLIDE_MS = 250;

/** One batch of toasts at a time, until its time is up or a viewer has closed each of them. */
export function Toasts({
  batch,
  onDone,
}: {
  /** `id` tells it from the batch before, which may read the same. */
  batch: { id: number; toasts: ToastBatch } | undefined;
  onDone: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  /** Whether the pointer last over them was a finger, whose tap leaves a hover behind. */
  const isTouched = useRef(false);
  const [closed, setClosed] = useState<{ id: number; indexes: number[] }>();
  const closedHere = closed && closed.id === batch?.id ? closed.indexes : [];
  const isSharedName = (name: string) => batch!.toasts.shown.filter((toast) => toast.name === name).length > 1;

  useLayoutEffect(() => {
    if (!batch) return;
    if (allowsMotion()) {
      list.current?.animate([{ transform: "translateY(calc(100% + 1rem))" }, { transform: "none" }], {
        duration: SLIDE_MS,
        easing: "ease-out",
      });
    }
    const isHeld = () => {
      const isHovered = !isTouched.current && !!list.current?.matches(":hover");
      return isHovered || !!list.current?.contains(document.activeElement);
    };
    return afterVisibleFor(STAY_MS, onDone, { document, isHeld });
  }, [batch?.id]);

  const close = (index: number, { currentTarget }: MouseEvent<HTMLButtonElement>) => {
    const indexes = [...closedHere, index];
    if (!batch || indexes.length >= batch.toasts.shown.length) return onDone();
    // Closing one from the keyboard moves on to another, rather than losing its place. After a mouse, it
    // would hold the rest open.
    if (currentTarget.matches(":focus-visible")) {
      const buttons = [...(list.current?.querySelectorAll("button") ?? [])];
      const at = buttons.indexOf(currentTarget);
      (buttons[at + 1] ?? buttons[at - 1])?.focus();
    }
    setClosed({ id: batch.id, indexes });
  };

  return (
    <>
      {/* What a screen reader announces, without the buttons. It's always there, as one only watches what it knows. */}
      <div className="visually-hidden" aria-live="polite">
        {batch && (
          <div key={batch.id}>
            {batch.toasts.shown.map(({ name, text }, index) => (
              // By place, as a sheet can list one name on two Picks.
              <p key={index}>{`${name} ${text}`}</p>
            ))}
            {batch.toasts.more > 0 && <p>and {batch.toasts.more} more</p>}
          </div>
        )}
      </div>
      {batch && (
        <ul
          ref={list}
          className="toasts"
          aria-label={batch.toasts.label}
          onPointerOver={({ pointerType }) => void (isTouched.current = pointerType === "touch")}
        >
          {batch.toasts.shown.map(
            ({ name, text }, index) =>
              !closedHere.includes(index) && (
                // By place, so a batch that takes over from another keeps a keyboard's focus where it was.
                <li key={index}>
                  <p>
                    <strong>{name}</strong> {text}
                  </p>
                  <button type="button" onClick={(event) => close(index, event)}>
                    {/* Two can share a name, and then only the rest says which one this closes. */}
                    Close<span className="visually-hidden"> {isSharedName(name) ? `${name}, ${text}` : name}</span>
                  </button>
                </li>
              ),
          )}
          {batch.toasts.more > 0 && (
            <li>
              <p>and {batch.toasts.more} more</p>
            </li>
          )}
        </ul>
      )}
    </>
  );
}
