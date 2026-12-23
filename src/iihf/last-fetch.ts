import { desc } from "drizzle-orm";
import { iihfFetches } from "../db/schema.ts";
import type { Edge } from "../edge.ts";

/** When IIHF last answered successfully, whether or not anything had changed. */
export function getLastFetch({ db }: Pick<Edge, "db">): Date | null {
  return db.select().from(iihfFetches).orderBy(desc(iihfFetches.fetchedAt)).limit(1).get()?.fetchedAt ?? null;
}
