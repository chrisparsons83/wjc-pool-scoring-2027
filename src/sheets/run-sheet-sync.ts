import type { SyncEdge } from "../edge.ts";
import type { Log } from "../log.ts";
import type { PickChange, PickDetails } from "./pick-changes.ts";
import { type PickConflict, syncSheets } from "./sync-sheets.ts";

/** One full replace from the five sheets, with the change log and any conflicts printed. */
export async function runSheetSync(edge: Pick<SyncEdge, "db" | "fetch">, log: Log): Promise<void> {
  const { changes, conflicts } = await syncSheets(edge);
  if (changes.length === 0) log.log("No Picks changed.");
  for (const change of changes) log.log(describeChange(change));
  for (const conflict of conflicts) log.log(describeConflict(conflict));
}

const VERBS: Record<PickChange["kind"], string> = {
  added: "added",
  removed: "removed",
  replacement: "replaced",
  correction: "corrected",
};

function describeChange(change: PickChange): string {
  const sides = [
    "before" in change ? describePick(change.before) : null,
    "after" in change ? describePick(change.after) : null,
  ];
  return `${pickName(change)} ${VERBS[change.kind]}: ${sides.filter(Boolean).join(" -> ")}`;
}

function describeConflict(conflict: PickConflict): string {
  const claims = conflict.claims.map(describePick).join("; ");
  return `Conflict on ${pickName(conflict)}, scored for nobody until the sheet is fixed: ${claims}`;
}

function pickName({ pool, draftPick }: { pool: string; draftPick: number }): string {
  return `Pool ${pool.toUpperCase()} pick ${draftPick}`;
}

function describePick({ handle, player, pos, country }: PickDetails): string {
  return `${handle}, ${player} (${pos}, ${country})`;
}
