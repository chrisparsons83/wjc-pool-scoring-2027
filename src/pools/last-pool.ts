import { isPool, type Pool } from "./pool.ts";

/** Where the browser keeps the Pool whose standings were viewed last. */
const KEY = "lastPool";

/** The Pool for a visitor who hasn't viewed one. */
export const DEFAULT_POOL: Pool = "a";

/** Browsers that block storage throw on any use of it, and then nothing is remembered. */
export function rememberPool(pool: Pool): void {
  try {
    localStorage.setItem(KEY, pool);
  } catch {}
}

/** The Pool to open for a visitor: the one viewed last, or the default. */
export function lastPool(): Pool {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && isPool(stored)) return stored;
  } catch {}
  return DEFAULT_POOL;
}
