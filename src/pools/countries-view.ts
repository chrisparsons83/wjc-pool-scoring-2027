import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { GroupTableRow } from "../games/group-table.ts";
import { getGroupTables, type GroupTable } from "../games/stored-group-tables.ts";
import { eliminatedCountries } from "../scoring/elimination.ts";
import { getLiveData, type LiveData } from "./live-data.ts";

export interface GroupTableCountry extends GroupTableRow {
  eliminated: boolean;
}

/** Every Country, by Group. */
export interface CountriesView extends LiveData {
  /** Each in the order IIHF ranks them. Empty while no Group table is stored. */
  groups: (GroupTable & { rows: GroupTableCountry[] })[];
}

export function getCountriesView({ db, now }: Pick<Edge, "db" | "now">): CountriesView {
  const eliminated = eliminatedCountries(db.select().from(games).all());
  const groups = getGroupTables({ db }).map(({ group, rows }) => ({
    group,
    rows: rows.map((row) => ({ ...row, eliminated: eliminated.has(row.country) })),
  }));
  return { groups, ...getLiveData({ db, now }) };
}
