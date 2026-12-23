import { foldLetters } from "../matching/player-name.ts";
import { type Pool, POOLS } from "../pools/pool.ts";

/** The name a Manager goes by in one Pool. */
export interface PoolHandle {
  pool: Pool;
  handle: string;
}

/** A person, with their Handle in each Pool they drafted in. */
export interface Manager {
  name: string;
  /** Where their page is. */
  slug: string;
  /** In Pool order. */
  handles: PoolHandle[];
}

/**
 * One Manager as the maintainer has settled them, in the checked-in file manager-links.json. A Handle
 * named in an entry is linked with the entry's other Handles and no others, so an entry with a single
 * Handle splits it from one spelled the same. So an entry that only renames a Manager has to name
 * their Handle in every Pool they're in.
 */
export interface ManagerLink {
  /** Their Handle in each Pool, by the Pool's lowercase letter. */
  handles: Partial<Record<Pool, string>>;
  /** What their page calls them. Left out, it's their 8×8 Handle. */
  name?: string;
}

/**
 * Works out who is who across Pools: the Handles an entry names are one Manager's, and so are the
 * rest that are equal but for case, accents and spaces.
 */
export function linkManagers(handles: PoolHandle[], links: ManagerLink[]): Manager[] {
  const key = (pool: string, handle: string) => `${pool}|${foldHandle(handle)}`;
  const linked = new Map(
    links.flatMap((link) => Object.entries(link.handles).map(([pool, handle]) => [key(pool, handle), link] as const)),
  );
  const inPoolOrder = handles.toSorted((a, b) => POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool));
  const byManager = Map.groupBy(
    inPoolOrder,
    ({ pool, handle }) => linked.get(key(pool, handle)) ?? foldHandle(handle),
  );

  const slugs = new Set<string>();
  return [...byManager].map(([linkOrHandle, theirs]) => {
    // Pool order puts an 8×8 Handle first.
    const name = (typeof linkOrHandle !== "string" && linkOrHandle.name) || theirs[0]!.handle;
    const slug = unusedSlug(name, theirs[0]!.pool, slugs);
    slugs.add(slug);
    return { name, slug, handles: theirs };
  });
}

/** What two spellings of one Handle have in common: no case, accents or extra spaces. */
function foldHandle(handle: string): string {
  return foldLetters(handle).replace(/\s+/g, " ").trim();
}

/** The name as a URL has it, with a Pool's letter added for as long as another Manager has that. */
function unusedSlug(name: string, pool: Pool, used: Set<string>): string {
  let slug = foldLetters(name)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  // A name with no letter or digit would leave a page with no address.
  while (!slug || used.has(slug)) slug = slug ? `${slug}-${pool}` : pool;
  return slug;
}
