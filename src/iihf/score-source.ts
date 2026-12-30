import { COUNTRIES, type CountryCode, isCountryCode } from "../games/country.ts";
import { type GameDetails, type GameStatus, GAME_STATUSES, type Stage } from "../games/game.ts";
import { type Group, GROUPS, type GroupTableRow } from "../games/group-table.ts";
import type { Position } from "../pools/pool.ts";

/**
 * The IIHF Game Center API: undocumented, keyless, and without CORS, so only the server can call
 * it. 781 is the 2027 World Juniors.
 */
const TOURNAMENT_URL = "https://game-center-api.iihf.com/game-center/tournaments/781";
const FETCH_TIMEOUT_MS = 30_000;

export const SCHEDULE_URL = `${TOURNAMENT_URL}/schedule`;

export const GROUP_TABLES_URL = `${TOURNAMENT_URL}/standings`;

export function gameUrls(number: number) {
  return { game: `${TOURNAMENT_URL}/games/${number}`, events: `${TOURNAMENT_URL}/games/${number}/events` };
}

export function lineupsUrl(gameNumber: number | "%"): string {
  return `${TOURNAMENT_URL}/games/${gameNumber}/lineups`;
}

/** Matches every Game's `lineupsUrl`, as an SQL LIKE pattern. */
export const LINEUPS_URL_PATTERN = lineupsUrl("%");

export function countryPlayersUrl(country: CountryCode): string {
  return `${TOURNAMENT_URL}/teams/${country}/roster`;
}

/** How to reach IIHF, and the ETag of what each URL last answered with. */
export interface ScoreSource {
  fetch: typeof fetch;
  etagOf: (url: string) => string | null;
}

/** A successful answer from one URL. */
export interface Answer<T> {
  url: string;
  etag: string | null;
  /** Undefined when nothing changed since the known ETag. */
  changed: T | undefined;
}

/** A Game as its own payload has it, which says more than the schedule does. */
export interface GameWithPeriod extends GameDetails {
  /** The latest period played: "1", "2", "3", "OT" or "GWS" (the shootout). Null before the start. */
  period: string | null;
}

export interface IihfPlayer {
  /** The id stat lines use. */
  id: string;
  /** In capitals, without accents. */
  familyName: string;
  givenName: string;
  pos: Position;
  /** As "2006-09-02". Null when IIHF doesn't say. */
  birthDate: string | null;
  /** Null when IIHF doesn't say. */
  club: string | null;
}

export interface Goal {
  gameNumber: number;
  /** IIHF's own id for the event. */
  id: number;
  /** "1", "2", "3" or "OT". */
  period: string;
  /** How far into the Game it was scored. The clock runs on from one period to the next. */
  gameSeconds: number;
  /** A Country's name, or IIHF's placeholder text until it's decided. */
  country: string;
  /** Null until IIHF says who scored it. */
  scorerId: string | null;
  assistIds: string[];
  /** The score once it was scored. */
  homeScore: number;
  guestScore: number;
}

/** The players one Country dresses for a Game. */
export interface Lineup {
  country: string;
  /** IIHF's own ids, as the squads have them. */
  playerIds: string[];
}

export function readSchedule(source: ScoreSource): Promise<Answer<GameDetails[]>> {
  return read(source, SCHEDULE_URL, (payload: { games: ScheduleEntry[] }) =>
    payload.games.map((entry) => toGameDetails(entry, entry)),
  );
}

export function readGame(source: ScoreSource, number: number): Promise<Answer<GameWithPeriod>> {
  return read(source, gameUrls(number).game, (payload: GamePayload) => ({
    ...toGameDetails(payload, payload.state),
    period: payload.periodScores.at(-1)?.period ?? null,
  }));
}

/** One Game's goals in regulation and overtime. */
export function readGoals(source: ScoreSource, number: number): Promise<Answer<Goal[]>> {
  return read(source, gameUrls(number).events, (payload: { events: GameEvent[] }) =>
    payload.events.filter(isGoal).map((event) => toGoal(number, event)),
  );
}

/** One Game's lineups that are posted: none, one or both, as IIHF lists nobody for a side until then. */
export function readLineups(source: ScoreSource, number: number): Promise<Answer<Lineup[]>> {
  return read(source, lineupsUrl(number), ({ homeTeamCode, guestTeamCode, home, guest }: LineupsPayload) =>
    [
      { country: toCountry(homeTeamCode), playerIds: home.map(({ playerId }) => playerId) },
      { country: toCountry(guestTeamCode), playerIds: guest.map(({ playerId }) => playerId) },
    ].filter(({ playerIds }) => playerIds.length > 0),
  );
}

/** Both Group tables, row by row, each Group's in the order IIHF ranks them. */
export function readGroupTables(source: ScoreSource): Promise<Answer<GroupTableRow[]>> {
  return read(source, GROUP_TABLES_URL, (payload: { groups: GroupEntry[] }) =>
    payload.groups.flatMap(({ key, rows }) => rows.map((row) => toGroupTableRow(toGroup(key), row))),
  );
}

/** One Country's squad. IIHF answers 404 until it has published it. */
export function readCountryPlayers(source: ScoreSource, country: CountryCode): Promise<Answer<IihfPlayer[]>> {
  return read(source, countryPlayersUrl(country), (payload: { players: PlayerEntry[] }) =>
    payload.players.map(({ id, familyName, givenName, position, dateOfBirth, club }) => ({
      id,
      familyName,
      givenName,
      pos: position === "GK" ? "G" : position,
      birthDate: dateOfBirth || null,
      club: club || null,
    })),
  );
}

async function read<P, T>({ fetch, etagOf }: ScoreSource, url: string, parse: (payload: P) => T): Promise<Answer<T>> {
  const known = etagOf(url);
  try {
    const response = await fetch(url, {
      headers: known ? { "If-None-Match": known } : {},
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.status === 304) return { url, etag: known, changed: undefined };
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { url, etag: response.headers.get("etag"), changed: parse((await response.json()) as P) };
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Couldn't read ${url}: ${reason}`, { cause });
  }
}

/** What the schedule and a Game's own payload both say about a Game. */
interface GameEntry {
  number: number;
  dateTime: string;
  stage: string;
  /** Only group Games have one. */
  group?: string;
  homeTeamCode: string;
  guestTeamCode: string;
}

interface GameState {
  status: string;
  homeScore: number;
  guestScore: number;
  overtime: boolean;
  shootout: boolean;
}

type ScheduleEntry = GameEntry & GameState;
type GamePayload = GameEntry & { state: GameState; periodScores: { period: string }[] };

interface LineupsPayload {
  homeTeamCode: string;
  guestTeamCode: string;
  home: { playerId: string }[];
  guest: { playerId: string }[];
}

interface GroupEntry {
  /** "A" or "B". */
  key: string;
  rows: GroupRowEntry[];
}

interface GroupRowEntry {
  rank: number;
  teamCode: string;
  gamesPlayed: number;
  wins: number;
  overtimeWins: number;
  overtimeLosses: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

interface GameEvent {
  type: string;
  code: string;
}

interface GoalEvent extends GameEvent {
  id: number;
  period: string;
  /** As "34:06", which is 14:06 into the 2nd period. */
  time: string;
  teamCode: string;
  /** A goal can be up before IIHF says who scored it. */
  playerId?: string;
  assistIds?: string[];
  homeScore: number;
  guestScore: number;
}

interface PlayerEntry {
  id: string;
  familyName: string;
  givenName: string;
  position: "GK" | "D" | "F";
  dateOfBirth?: string;
  club?: string;
}

function toGameDetails(entry: GameEntry, state: GameState): GameDetails {
  const start = new Date(entry.dateTime);
  if (Number.isNaN(start.getTime())) throw new Error(`Game ${entry.number} has no start time`);
  return {
    number: entry.number,
    stage: toStage(entry),
    status: toStatus(state.status),
    start,
    home: toCountry(entry.homeTeamCode),
    guest: toCountry(entry.guestTeamCode),
    homeScore: state.homeScore,
    guestScore: state.guestScore,
    // A Game that reached a shootout is marked as having had overtime too.
    extraTime: state.shootout ? "SO" : state.overtime ? "OT" : null,
  };
}

const STAGES_BY_IIHF_NAME: Record<string, Stage> = {
  "Preliminary Round A": "Group A",
  "Preliminary Round B": "Group B",
  "Relegation Round": "Relegation game",
  Quarterfinals: "Quarterfinal",
  Semifinals: "Semifinal",
  "Bronze Medal Game": "Bronze medal game",
  "Gold Medal Game": "Gold medal game",
};

function toStage({ stage, group }: GameEntry): Stage {
  const name = group ? `${stage} ${group}` : stage;
  const known = STAGES_BY_IIHF_NAME[name];
  if (!known) throw new Error(`unknown stage "${name}"`);
  return known;
}

function toStatus(status: string): GameStatus {
  const known = GAME_STATUSES.find((name) => name === status);
  if (!known) throw new Error(`unknown status "${status}"`);
  return known;
}

function toGroup(key: string): Group {
  const known = GROUPS.find((group) => group === key);
  if (!known) throw new Error(`unknown group "${key}"`);
  return known;
}

function toGroupTableRow(group: Group, row: GroupRowEntry): GroupTableRow {
  return {
    group,
    rank: row.rank,
    country: toCountry(row.teamCode),
    gamesPlayed: row.gamesPlayed,
    wins: row.wins,
    overtimeWins: row.overtimeWins,
    overtimeLosses: row.overtimeLosses,
    losses: row.losses,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    points: row.points,
  };
}

function toCountry(code: string): string {
  return isCountryCode(code) ? COUNTRIES[code] : code;
}

/**
 * Shootout attempts arrive as `goalkeeperChange` events coded GWS, and the deciding one as `other`
 * coded GWG, so only a real goal has both this type and this code.
 */
function isGoal(event: GameEvent): event is GoalEvent {
  return event.type === "goal" && event.code === "GOL";
}

function toGoal(gameNumber: number, event: GoalEvent): Goal {
  const [minutes, seconds] = event.time.split(":").map(Number) as [number, number];
  return {
    gameNumber,
    id: event.id,
    period: event.period,
    gameSeconds: minutes * 60 + seconds,
    country: toCountry(event.teamCode),
    scorerId: event.playerId || null,
    assistIds: event.assistIds ?? [],
    homeScore: event.homeScore,
    guestScore: event.guestScore,
  };
}
