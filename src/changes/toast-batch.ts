/** News of one Player, or one Country's Goaltending: new points, or a Pick of them. */
export interface Toast {
  /** The Player's, or "Team G Canada", as the first Roster on the page to have them lists it. */
  name: string;
  /** What follows the name: "2 goals and 1 assist, +3 for chrisp" or "picked by chrisp, 2.04". */
  text: string;
}

/** The toasts from one read of a page's data. */
export interface ToastBatch {
  /** What the list is of, for a screen reader. */
  label: "Points scored" | "Picks made";
  shown: Toast[];
  /** How many more there would have been. */
  more: number;
}

const MOST_SHOWN = 3;

/** The first few of these, in the order given, and a count of the rest. */
export function toastBatch(label: ToastBatch["label"], toasts: Toast[]): ToastBatch {
  return { label, shown: toasts.slice(0, MOST_SHOWN), more: Math.max(0, toasts.length - MOST_SHOWN) };
}
