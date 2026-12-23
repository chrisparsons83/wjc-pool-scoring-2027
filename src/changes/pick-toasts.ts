import type { DraftBoard } from "../pools/draft-board.ts";
import { pickNumber } from "../pools/draft-order.ts";
import { type ToastBatch, toastBatch } from "./toast-batch.ts";

/**
 * A toast for every Pick made: a cell of the draft board that had no Player, undrafted or in conflict,
 * and now has one. The latest Pick first. Null if none was. One that went to another Player isn't
 * announced, as the site can't always tell a Replacement from a correction.
 */
export function pickToasts(before: DraftBoard, after: DraftBoard): ToastBatch | null {
  const emptyBefore = new Set(
    before.rounds.flatMap((cells) => cells.filter(({ kind }) => kind !== "pick").map(({ draftPick }) => draftPick)),
  );
  const made = after.rounds
    .flatMap((cells) =>
      cells.flatMap((cell, column) => {
        if (cell.kind !== "pick" || !emptyBefore.has(cell.draftPick)) return [];
        // Where nobody else is named, the Pick is its column's Manager's.
        return [{ ...cell, handle: cell.pickedBy ?? after.managers[column]! }];
      }),
    )
    .sort((a, b) => b.draftPick - a.draftPick);
  if (made.length === 0) return null;

  return toastBatch(
    "Picks made",
    made.map(({ pick, handle, draftPick }) => ({
      name: pick.name,
      text: `picked by ${handle}, ${pickNumber(after.pool, draftPick)}`,
    })),
  );
}
