import { isDeepStrictEqual } from "node:util";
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
  const storedPicks = new Map(stored.map((pick) => [pick.draftPick, pick]));
  const sheetPicks = new Map(sheet.picks.map((pick) => [pick.draftPick, pick]));
  const draftPicks = [...new Set([...storedPicks.keys(), ...sheetPicks.keys()])].sort((a, b) => a - b);

  return draftPicks.flatMap((draftPick): PickChange[] => {
    const [before, after] = [storedPicks.get(draftPick), sheetPicks.get(draftPick)];
    if (!before) return after ? [{ kind: "added", pool, draftPick, after: details(after) }] : [];
    if (!after) return [{ kind: "removed", pool, draftPick, before: details(before) }];
    if (isDeepStrictEqual(details(before), details(after))) return [];
    const kind = isReplacement(before, after, sheet) ? "replacement" : "correction";
    return [{ kind, pool, draftPick, before: details(before), after: details(after) }];
  });
}

/**
 * A Replacement moves the Pick to another Player's row, so the sheet still lists the old Player.
 * Correcting a name edits the row itself, so the old spelling is gone. A bracketed note like
 * "(inj)" isn't part of the name: a Player is often marked injured just as they're replaced.
 */
function isReplacement(before: SheetPick, after: SheetPick, sheet: Sheet): boolean {
  const oldName = withoutNotes(before.player);
  if (oldName === withoutNotes(after.player)) return false;
  if (before.pos !== after.pos || before.country !== after.country) return true;
  return sheet.listed.some(
    ({ player, country }) => withoutNotes(player) === oldName && country === before.country,
  );
}

function withoutNotes(player: string): string {
  return player.replace(/\s*\([^)]*\)/g, "").trim();
}

export function details({ handle, player, pos, country }: SheetPick): PickDetails {
  return { handle, player, pos, country };
}
