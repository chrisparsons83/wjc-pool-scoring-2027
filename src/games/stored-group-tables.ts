import { asc } from "drizzle-orm";
import { groupTableRows } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { type Group, GROUPS, type GroupTableRow } from "./group-table.ts";

export interface GroupTable {
  group: Group;
  /** In the order IIHF ranks them. */
  rows: GroupTableRow[];
}

/** Both Groups' tables, as IIHF last had them. Leaves out one that isn't stored. */
export function getGroupTables({ db }: Pick<Edge, "db">): GroupTable[] {
  const stored = db.select().from(groupTableRows).orderBy(asc(groupTableRows.id)).all();
  const rows = stored.map(({ id, ...row }): GroupTableRow => row);
  return GROUPS.map((group) => ({ group, rows: rows.filter((row) => row.group === group) })).filter(
    (table) => table.rows.length > 0,
  );
}
