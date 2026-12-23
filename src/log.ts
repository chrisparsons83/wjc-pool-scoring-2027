/** Where the poller and commands print: the console, or a test's list. */
export type Log = Pick<Console, "log" | "error">;
