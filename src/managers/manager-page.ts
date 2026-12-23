import { isAnyDraftLive } from "../pools/live-draft.ts";
import {
  type Freshness,
  getFreshness,
  type LeaderboardRow,
  readStandings,
  type StandingsEdge,
} from "../pools/pool-leaderboard.ts";

/** One Manager's Rosters in every Pool. Nothing is added up or ranked across them. */
export interface ManagerPage extends Freshness {
  name: string;
  slug: string;
  /** Whether any Pool they have a Roster in is still drafting. The page refreshes itself while one is. */
  draftLive: boolean;
  /** In Pool order, each ranked within its own Pool. */
  rosters: LeaderboardRow[];
}

/** Null when no Manager has that slug. */
export function getManagerPage(edge: StandingsEdge, slug: string): ManagerPage | null {
  const { managers, rankPools } = readStandings(edge);
  const manager = managers.find((manager) => manager.slug === slug);
  if (!manager) return null;

  const rosters = manager.handles.map(({ pool, handle }) => rankPools([pool]).find((row) => row.handle === handle)!);
  const draftLive = isAnyDraftLive(
    edge,
    manager.handles.map(({ pool }) => pool),
  );
  return { name: manager.name, slug, draftLive, rosters, ...getFreshness(edge) };
}
