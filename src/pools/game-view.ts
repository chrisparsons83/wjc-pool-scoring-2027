import { eq } from "drizzle-orm";
import { games, iihfPlayers, lineupPlayers } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ShownGame } from "../games/game.ts";
import { lineupsFrom, refreshFromOf, SCHEDULE_ORDER } from "../games/stored-games.ts";
import { matchKey } from "../matching/player-matcher.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type DraftedPlayer, inGamePageOrder } from "./drafted-player.ts";
import { type ListedGoal, listGoals } from "./listed-goal.ts";
import { type ScoredPick, toListedPick } from "./listed-pick.ts";
import { getLiveData, type LiveData } from "./live-data.ts";
import { playingIn } from "./playing-in.ts";
import { POOLS } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** One Country's side of a Game. */
export interface CountryPlayers {
  country: string;
  /** In the order `inGamePageOrder` gives. */
  players: DraftedPlayer[];
  /** Whether the Game is still to start and the Country's lineup for it isn't posted. */
  awaitingLineup: boolean;
}

/** One Game, for every Pool. */
export interface GameView extends LiveData {
  game: ShownGame;
  /** The numbers of the Games either side of this one in the schedule. Null before the first and after the last. */
  previousGameNumber: number | null;
  nextGameNumber: number | null;
  /**
   * The Players drafted from each side: the first Country the matchup names, then the other. Null until
   * both are decided.
   */
  countries: CountryPlayers[] | null;
  /** Newest first. Null until the Game has started and both Countries are decided. */
  goals: ListedGoal[] | null;
  /**
   * Goes by this Game alone, unlike `liveGames`, which has every Game in play. It's earlier than other
   * pages', as lineups are posted before the start.
   */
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
    ...getNeighbours({ db }, number),
    ...getLiveData({ db, now }),
    refreshFrom: refreshFromOf([stored], lineupsFrom),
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
  const { isPosted, isScratched } = getStoredLineups({ db }, number);
  const players = toDraftedPlayers(scored.flatMap(({ picks }) => picks), isScratched).sort(inGamePageOrder);

  return {
    ...page,
    countries: [game.home, game.guest].map((country) => ({
      country,
      players: players.filter((player) => player.country === country),
      awaitingLineup: game.status === "scheduled" && !isPosted(country),
    })),
    goals:
      game.status === "scheduled"
        ? null
        : listGoals({ db }, { gameNumber: number, drafted: rosters.flatMap(({ picks }) => picks) }),
  };
}

/** The Games before and after one of the schedule's. */
function getNeighbours({ db }: Pick<Edge, "db">, number: number) {
  const inOrder = db.select({ number: games.number }).from(games).orderBy(...SCHEDULE_ORDER).all();
  const at = inOrder.findIndex((game) => game.number === number);
  return { previousGameNumber: inOrder[at - 1]?.number ?? null, nextGameNumber: inOrder[at + 1]?.number ?? null };
}

/** What one Game's stored lineups say. */
function getStoredLineups({ db }: Pick<Edge, "db">, gameNumber: number) {
  const dressed = db.select().from(lineupPlayers).where(eq(lineupPlayers.gameNumber, gameNumber)).all();
  const posted = new Set(dressed.map(({ country }) => country));
  const dressedIds = new Set(dressed.map(({ playerId }) => playerId));
  const squadOf = new Map(db.select().from(iihfPlayers).all().map(({ id, country }) => [id, country]));

  return {
    isPosted: (country: string) => posted.has(country),
    /** Scored on this Game alone, as IIHF crediting a point means the lineup is wrong. */
    isScratched: ({ pick: { country }, match, total }: ScoredPick) =>
      match.kind === "player" &&
      squadOf.get(match.playerId) === country &&
      posted.has(country) &&
      !dressedIds.has(match.playerId) &&
      total === 0,
  };
}

/** Brings together the Picks of each Player: those with one match, or with one name and Country while unmatched. */
function toDraftedPlayers(scored: ScoredPick[], isScratched: (pick: ScoredPick) => boolean): DraftedPlayer[] {
  const inPoolOrder = scored
    .map((one) => ({ listed: toListedPick(one), handle: one.pick.handle, scratched: isScratched(one) }))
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
      scratched: theirs[0]!.scratched,
      picks: theirs.map(({ listed, handle }) => ({ pool: listed.pool, draftPick: listed.draftPick, handle })),
    };
  });
}
