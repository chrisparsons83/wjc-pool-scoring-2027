import { eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ShownGame } from "../games/game.ts";
import { refreshFromOf } from "../games/stored-games.ts";
import { matchKey } from "../matching/player-matcher.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type ListedGoal, listGoals } from "./listed-goal.ts";
import { type ListedPick, type ListedPlayer, type ScoredPick, toListedPick } from "./listed-pick.ts";
import { getLiveData, type LiveData } from "./live-data.ts";
import { playingIn } from "./playing-in.ts";
import { POOLS, POSITIONS } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** One Pool's Pick of a Player, and the Manager who made it, as that Pool's sheet spells them. */
export type PoolPick = Pick<ListedPick, "pool" | "draftPick"> & { handle: string };

/**
 * A Player drafted in any Pool, or a Country's Goaltending, with what they have scored in one Game.
 * Where sheets spell the name differently, it's as the first Pool to draft them has it.
 */
export interface DraftedPlayer extends ListedPlayer {
  /** Tells this Player from every other on the page, and stays the same once they're matched. */
  id: string;
  /** Who drafted them, in Pool order. */
  picks: PoolPick[];
}

/** One Country's side of a Game. */
export interface CountryPlayers {
  country: string;
  /** In the order `byPointsThenPos` gives. */
  players: DraftedPlayer[];
}

/** One Game, for every Pool. */
export interface GameView extends LiveData {
  game: ShownGame;
  /**
   * The Players drafted from each side: the first Country the matchup names, then the other. Null until
   * both are decided.
   */
  countries: CountryPlayers[] | null;
  /** Newest first. Null until the Game has started and both Countries are decided. */
  goals: ListedGoal[] | null;
  /** Goes by this Game alone, unlike `liveGames`, which has every Game in play. */
  refreshFrom: Date | null;
}

/** Null if there's no Game by that number. */
export function getGameView(
  { db, now, playerOverrides }: Pick<Edge, "db" | "now" | "playerOverrides">,
  number: number,
): GameView | null {
  const stored = db.select().from(games).where(eq(games.number, number)).get();
  if (!stored) return null;
  const { synced, ...game } = stored;
  const page = {
    game,
    ...getLiveData({ db, now }),
    refreshFrom: refreshFromOf([stored]),
  };
  const isPlaying = playingIn(game);
  if (!isPlaying) return { ...page, countries: null, goals: null };

  const rosters = POOLS.flatMap(rosterReader({ db, playerOverrides }));
  // Scored on this Game's stat lines alone, so every total is what was scored in it.
  const facts = getScoringFacts({ db, now });
  const ofThisGame = (line: { gameNumber: number }) => line.gameNumber === number;
  const scored = rankRosters(
    rosters.map((roster) => ({ ...roster, picks: roster.picks.filter(({ pick }) => isPlaying(pick)) })),
    {
      ...facts,
      playerLines: facts.playerLines.filter(ofThisGame),
      goaltendingLines: facts.goaltendingLines.filter(ofThisGame),
    },
  );
  const players = toDraftedPlayers(scored.flatMap(({ picks }) => picks)).sort(byPointsThenPos);

  return {
    ...page,
    countries: [game.home, game.guest].map((country) => ({
      country,
      players: players.filter((player) => player.country === country),
    })),
    goals:
      game.status === "scheduled"
        ? null
        : listGoals({ db }, { gameNumber: number, drafted: rosters.flatMap(({ picks }) => picks) }),
  };
}

/** Brings together the Picks of each Player: those with one match, or with one name and Country while unmatched. */
function toDraftedPlayers(scored: ScoredPick[]): DraftedPlayer[] {
  const inPoolOrder = scored
    .map((one) => ({ listed: toListedPick(one), handle: one.pick.handle }))
    .sort(
      ({ listed: a }, { listed: b }) =>
        POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool) || a.draftPick - b.draftPick,
    );
  const byPlayer = Map.groupBy(
    inPoolOrder,
    ({ listed: { matchedTo, name, country } }) => matchedTo ?? matchKey(name, country),
  );
  return [...byPlayer.values()].map((theirs) => {
    const { pool, draftPick, ...player } = theirs[0]!.listed;
    return {
      ...player,
      id: matchKey(player.name, player.country),
      picks: theirs.map(({ listed, handle }) => ({ pool: listed.pool, draftPick: listed.draftPick, handle })),
    };
  });
}

const byName = new Intl.Collator("en").compare;

/** Orders one Game's Players: by points in it, then F, D, G, then how many Pools drafted them, then name. */
export function byPointsThenPos(a: DraftedPlayer, b: DraftedPlayer): number {
  return (
    b.total - a.total ||
    POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) ||
    poolCount(b) - poolCount(a) ||
    byName(a.name, b.name)
  );
}

/** A Pool whose sheet has one Player under two names can have two Picks of them. */
function poolCount({ picks }: DraftedPlayer): number {
  return new Set(picks.map(({ pool }) => pool)).size;
}
