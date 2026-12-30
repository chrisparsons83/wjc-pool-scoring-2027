import { byName } from "../by-name.ts";
import { type GameDetails, tournamentDay } from "../games/game.ts";
import { eliminatedCountries } from "./elimination.ts";

/** Who a Pick scores from. */
export type PickMatch =
  | { kind: "player"; playerId: string }
  /** `country` is spelled as the Goaltending stat lines and goalies spell it. */
  | { kind: "goaltending"; country: string }
  /** No IIHF Player found in its Country's published squad, so it scores 0. */
  | { kind: "unmatched" }
  /** No IIHF Player found, as its Country's squad isn't published yet. It scores 0 meanwhile. */
  | { kind: "awaiting" };

/** One Player's points in one Game. Shootout goals are never in here. */
export interface PlayerStatLine {
  gameNumber: number;
  playerId: string;
  goals: number;
  assists: number;
}

/** An IIHF Player listed as a goalie in a Country's squad. */
export interface Goalie {
  /** IIHF's own id, as the Player stat lines use it. */
  id: string;
  country: string;
}

/** One Country's Goaltending result in one Game. */
export interface GoaltendingStatLine {
  gameNumber: number;
  country: string;
  win: boolean;
  shutout: boolean;
}

/** One Country's side of a final score. `goals` counts a shootout as one goal to its winner. */
export interface FinalSide {
  country: string;
  goals: number;
}

export interface FinalResult {
  gameNumber: number;
  home: FinalSide;
  guest: FinalSide;
  shootout: boolean;
}

/**
 * Both Countries' Goaltending results from a finished Game. A shutout is the Country's, whoever was
 * in net: no goals allowed in regulation or overtime, so a 0–0 Game decided by a shootout is a
 * shutout for both.
 */
export function toGoaltendingLines({ gameNumber, home, guest, shootout }: FinalResult): GoaltendingStatLine[] {
  const line = (side: FinalSide, opponent: FinalSide): GoaltendingStatLine => {
    const shootoutGoal = shootout && opponent.goals > side.goals ? 1 : 0;
    return {
      gameNumber,
      country: side.country,
      win: side.goals > opponent.goals,
      shutout: opponent.goals - shootoutGoal === 0,
    };
  };
  return [line(home, guest), line(guest, home)];
}

/** One Player dressed for one Game. */
export interface LineupPlayer {
  gameNumber: number;
  playerId: string;
}

export interface ScoringFacts {
  /** Every Game a stat line can belong to, and so every Game there is to play. */
  games: GameDetails[];
  playerLines: PlayerStatLine[];
  goaltendingLines: GoaltendingStatLine[];
  /** Who was dressed for each Game, for those whose lineups are stored. */
  lineups: LineupPlayer[];
  /** Every Country's, as their goals and assists score for its Goaltending. */
  goalies: Goalie[];
  now: Date;
}

/** What a Pick or a Roster has scored, and in how many Games. A Roster's are the sums of its Picks'. */
export interface Tally {
  goals: number;
  assists: number;
  wins: number;
  shutouts: number;
  /** The part of `total` from Games on the current tournament day. */
  today: number;
  total: number;
  /** Games that have started and been played in. No bearing on rank. */
  gamesPlayed: number;
  /** How many of `gamesPlayed` are in play now. */
  gamesInProgress: number;
}

/** The two figures of a `Tally` that count Games, not points. */
export type GamesPlayedCount = Pick<Tally, "gamesPlayed" | "gamesInProgress">;

export interface Roster {
  handle: string;
  /** `country` is the sheet's, so an unmatched Pick has one too. */
  picks: { match: PickMatch; country: string }[];
}

export type RankedRoster<R extends Roster> = Omit<R, "picks"> &
  Tally & {
    /** "1", or "T-1" when shared. */
    rank: string;
    /** How many Picks have a Country that isn't Eliminated. Null until any Country is. No bearing on rank. */
    left: number | null;
    picks: (R["picks"][number] & Tally & { eliminated: boolean })[];
  };

const NOTHING: Tally = {
  goals: 0,
  assists: 0,
  wins: 0,
  shutouts: 0,
  today: 0,
  total: 0,
  gamesPlayed: 0,
  gamesInProgress: 0,
};

/**
 * Gives a function that scores whoever a Pick is of. A Player nobody drafted is scored by it too, so the rules are
 * the same for both.
 */
export function createScorer(facts: ScoringFacts): (match: PickMatch) => Tally {
  const completed = gameNumbers(facts.games, (game) => game.status === "completed");
  const today = tournamentDay(facts.now);
  const todays = gameNumbers(facts.games, (game) => tournamentDay(game.start) === today);
  const inPlay = gameNumbers(facts.games, (game) => game.status === "inPlay");
  const started = facts.games.filter((game) => game.status !== "scheduled");
  return (match) =>
    tally(linePoints(match, facts, completed), todays, countGamesPlayed(match, facts, started, inPlay));
}

/**
 * Scores every Pick and Roster, and ranks the Rosters by total with competition ranking (1, T-2,
 * T-2, 4). Those level on total are listed alphabetically by Handle. The Rosters may come from
 * several Pools; anything else on a Roster or Pick is kept.
 */
export function rankRosters<R extends Roster>(rosters: R[], facts: ScoringFacts): RankedRoster<R>[] {
  const scoreOf = createScorer(facts);
  const eliminated = eliminatedCountries(facts.games);
  const scored = rosters
    .map((roster) => {
      const picks = roster.picks.map((pick: R["picks"][number]) => ({
        ...pick,
        ...scoreOf(pick.match),
        eliminated: eliminated.has(pick.country),
      }));
      const left = eliminated.size > 0 ? picks.filter((pick) => !pick.eliminated).length : null;
      return { ...roster, ...sum(picks), left, picks };
    })
    .sort((a, b) => b.total - a.total || byName(a.handle, b.handle));

  return scored.map((roster) => {
    const place = scored.findIndex((other) => other.total === roster.total) + 1;
    const shared = scored.filter((other) => other.total === roster.total).length > 1;
    return { ...roster, rank: shared ? `T-${place}` : `${place}` };
  });
}

function gameNumbers(games: GameDetails[], wanted: (game: GameDetails) => boolean): Set<number> {
  return new Set(games.filter(wanted).map((game) => game.number));
}

/** What one stat line is worth to a Pick. */
type LinePoints = { gameNumber: number } & Partial<Pick<Tally, "goals" | "assists" | "wins" | "shutouts">>;

function linePoints(
  match: PickMatch,
  { playerLines, goaltendingLines, goalies }: ScoringFacts,
  completed: Set<number>,
): LinePoints[] {
  const goalsAndAssists = (isTheirs: (playerId: string) => boolean): LinePoints[] =>
    playerLines
      .filter((line) => isTheirs(line.playerId))
      .map(({ gameNumber, goals, assists }) => ({ gameNumber, goals, assists }));

  switch (match.kind) {
    case "player":
      return goalsAndAssists((playerId) => playerId === match.playerId);
    case "goaltending": {
      const goalieIds = new Set(goalies.filter(({ country }) => country === match.country).map(({ id }) => id));
      return [
        ...goalsAndAssists((playerId) => goalieIds.has(playerId)),
        // A win or shutout is only known from a Game's final result.
        ...goaltendingLines
          .filter((line) => line.country === match.country && completed.has(line.gameNumber))
          .map(({ gameNumber, win, shutout }) => ({ gameNumber, wins: Number(win), shutouts: Number(shutout) })),
      ];
    }
    case "unmatched":
    case "awaiting":
      return [];
  }
}

function tally(lines: LinePoints[], todays: Set<number>, played: GamesPlayedCount): Tally {
  const scored = sum(
    lines.map(({ gameNumber, goals = 0, assists = 0, wins = 0, shutouts = 0 }) => {
      const total = goals + assists + wins + shutouts;
      return { ...NOTHING, goals, assists, wins, shutouts, today: todays.has(gameNumber) ? total : 0, total };
    }),
  );
  return { ...scored, ...played };
}

/** How many of the started Games a Pick has played in. */
function countGamesPlayed(
  match: PickMatch,
  facts: ScoringFacts,
  started: GameDetails[],
  inPlay: Set<number>,
): GamesPlayedCount {
  const theirs = started.filter(hasPlayed(match, facts));
  return { gamesPlayed: theirs.length, gamesInProgress: theirs.filter(({ number }) => inPlay.has(number)).length };
}

/** A skater plays in a Game they're dressed for, or have a point in. Goaltending plays in all its Country's. */
function hasPlayed(match: PickMatch, { lineups, playerLines }: ScoringFacts): (game: GameDetails) => boolean {
  switch (match.kind) {
    case "player": {
      // IIHF crediting a point means they played, whatever the lineup says or before it's stored.
      const theirs = [...lineups, ...playerLines].filter(({ playerId }) => playerId === match.playerId);
      const numbers = new Set(theirs.map(({ gameNumber }) => gameNumber));
      return ({ number }) => numbers.has(number);
    }
    case "goaltending":
      return ({ home, guest }) => home === match.country || guest === match.country;
    case "unmatched":
    case "awaiting":
      return () => false;
  }
}

function sum(tallies: Tally[]): Tally {
  return tallies.reduce(
    (total, next) => ({
      goals: total.goals + next.goals,
      assists: total.assists + next.assists,
      wins: total.wins + next.wins,
      shutouts: total.shutouts + next.shutouts,
      today: total.today + next.today,
      total: total.total + next.total,
      gamesPlayed: total.gamesPlayed + next.gamesPlayed,
      gamesInProgress: total.gamesInProgress + next.gamesInProgress,
    }),
    NOTHING,
  );
}
