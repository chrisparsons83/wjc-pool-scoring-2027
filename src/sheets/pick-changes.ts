import type { Pool } from "../pools/pool.ts";
import type { Sheet, SheetPick } from "./sheet-reader.ts";

export type PickDetails = Omit<SheetPick, "draftPick">;

/** What a sync changed about one Pick. */
export type PickChange = { pool: Pool; draftPick: number } & (
  | { kind: "added"; after: PickDetails }
  | { kind: "removed"; before: PickDetails }
  /** The Pick now holds a different Player. */
  | { kind: "replacement"; before: PickDetails; after: PickDetails }
  /** The same Player, with a name or another detail put right. */
  | { kind: "correction"; before: PickDetails; after: PickDetails }
);

/** Compares a Pool's stored Picks with its sheet, in Draft Pick order. */
export function pickChanges(pool: Pool, stored: SheetPick[], sheet: Sheet): PickChange[] {
  const before = new Map(stored.map((pick) => [pick.draftPick, pick]));
  const after = new Map(sheet.picks.map((pick) => [pick.draftPick, pick]));
  const draftPicks = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a - b);

  return draftPicks.flatMap((draftPick): PickChange[] => {
    const [was, is] = [before.get(draftPick), after.get(draftPick)];
    if (!was) return is ? [{ kind: "added", pool, draftPick, after: details(is) }] : [];
    if (!is) return [{ kind: "removed", pool, draftPick, before: details(was) }];
    if (isSame(was, is)) return [];
    const kind = isReplacement(was, is, sheet) ? "replacement" : "correction";
    return [{ kind, pool, draftPick, before: details(was), after: details(is) }];
  });
}

/**
 * A Replacement moves the Pick to another Player's row, so the sheet still lists the old Player.
 * Correcting a name edits the row itself, so the old spelling is gone.
 */
function isReplacement(was: SheetPick, is: SheetPick, sheet: Sheet): boolean {
  if (was.player === is.player) return false;
  if (was.pos !== is.pos || was.country !== is.country) return true;
  return sheet.listed.some(({ player, country }) => player === was.player && country === was.country);
}

function isSame(a: SheetPick, b: SheetPick): boolean {
  return a.handle === b.handle && a.player === b.player && a.pos === b.pos && a.country === b.country;
}

export function details({ handle, player, pos, country }: SheetPick): PickDetails {
  return { handle, player, pos, country };
}
