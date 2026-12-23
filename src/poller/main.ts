/** The poller process: ticks every five minutes until it's stopped. */
import { setTimeout as sleep } from "node:timers/promises";
import { openSharedDatabase } from "../db/database.ts";
import { createPoller, TICK_MS } from "./poller.ts";

// Docker stops a container with SIGTERM, which Node ignores when it's the first process. Writes are
// synchronous, so this never lands in the middle of one.
process.on("SIGTERM", () => process.exit(0));

const poller = createPoller({ db: openSharedDatabase(), fetch, now: () => new Date() });
console.log("Poller started.");
for (;;) {
  const started = Date.now();
  // Nothing a tick throws may end the process: a restart forgets when everything was last read, so
  // restarting over and over would be a burst of requests.
  await poller.tick().catch((error: unknown) => console.error(error));
  await sleep(Math.max(0, started + TICK_MS - Date.now()));
}
