import type { Edge } from "../edge.ts";
import { getLiveGames, getRefreshFrom, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";

/** What every page that refreshes itself says about how current it is. */
export interface LiveData {
  /** When the server read it. */
  readAt: Date;
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
  /** From when its Games have the page read its data every minute, by the viewer's clock. Null if they won't. */
  refreshFrom: Date | null;
}

export function getLiveData({ db, now }: Pick<Edge, "db" | "now">): LiveData {
  return {
    readAt: now(),
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    refreshFrom: getRefreshFrom({ db }),
  };
}
