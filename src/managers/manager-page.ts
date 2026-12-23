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
  /** In Pool order, each ranked within its own Pool. */
  rosters: LeaderboardRow[];
}

/** Null when no Manager has that slug. */
export function getManagerPage(edge: StandingsEdge, slug: string): ManagerPage | null {
  const { managers, rankPools } = readStandings(edge);
  const manager = managers.find((manager) => manager.slug === slug);
  if (!manager) return null;

  const rosters = manager.handles.map(({ pool, handle }) => rankPools([pool]).find((row) => row.handle === handle)!);
  return { name: manager.name, slug, rosters, ...getFreshness(edge) };
}
