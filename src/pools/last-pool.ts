import { isPool, type Pool } from "./pool.ts";

/** Where the browser keeps the Pool whose standings were viewed last. */
const KEY = "lastPool";

/** Browsers that block storage throw on any use of it, and then nothing is remembered. */
export function rememberPool(pool: Pool): void {
  try {
    localStorage.setItem(KEY, pool);
  } catch {}
}

/** The Pool to open for a visitor: the one viewed last, or A. */
export function lastPool(): Pool {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && isPool(stored)) return stored;
  } catch {}
  return "a";
}
