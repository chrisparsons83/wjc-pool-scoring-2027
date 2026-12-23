/**
 * One full sheet replace, for a late correction once the poller has stopped reading the sheets:
 * `docker compose exec poller npm run sync-sheets` (on the server, see docs/deploy.md)
 */
import { openSharedDatabase } from "../db/database.ts";
import { runSheetSync } from "./run-sheet-sync.ts";

await runSheetSync({ db: openSharedDatabase(), fetch, now: () => new Date() }, console);
