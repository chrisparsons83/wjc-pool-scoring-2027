import { COUNTRIES, type CountryCode, isCountryCode } from "../games/country.ts";
import { type GameDetails, type GameStatus, GAME_STATUSES, type Stage } from "../games/game.ts";
import type { Position } from "../pools/pool.ts";
import type { PlayerStatLine } from "../scoring/scoring.ts";

/**
 * The IIHF Game Center API: undocumented, keyless, and without CORS, so only the server can call
 * it. 781 is the 2027 World Juniors.
 */
const TOURNAMENT_URL = "https://game-center-api.iihf.com/game-center/tournaments/781";
const FETCH_TIMEOUT_MS = 30_000;

export const SCHEDULE_URL = `${TOURNAMENT_URL}/schedule`;

export function gameUrls(number: number) {
  return { game: `${TOURNAMENT_URL}/games/${number}`, events: `${TOURNAMENT_URL}/games/${number}/events` };
}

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

/** Everyone with a goal or an assist in one Game. */
export function readPlayerStatLines(source: ScoreSource, number: number): Promise<Answer<PlayerStatLine[]>> {
  return read(source, gameUrls(number).events, (payload: { events: GameEvent[] }) =>
    toPlayerStatLines(number, payload.events),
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

interface GameEvent {
  type: string;
  code: string;
  playerId?: string;
  assistIds?: string[];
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

function toCountry(code: string): string {
  return isCountryCode(code) ? COUNTRIES[code] : code;
}

/**
 * Shootout attempts arrive as `goalkeeperChange` events coded GWS, and the deciding one as `other`
 * coded GWG, so only a real goal has both this type and this code.
 */
function toPlayerStatLines(gameNumber: number, events: GameEvent[]): PlayerStatLine[] {
  const lines = new Map<string, PlayerStatLine>();
  const add = (playerId: string, stat: "goals" | "assists") => {
    const line = lines.get(playerId) ?? { gameNumber, playerId, goals: 0, assists: 0 };
    line[stat] += 1;
    lines.set(playerId, line);
  };
  for (const { type, code, playerId, assistIds = [] } of events) {
    if (type !== "goal" || code !== "GOL") continue;
    // A goal can be up before IIHF says who scored it.
    if (playerId) add(playerId, "goals");
    for (const assistId of assistIds) add(assistId, "assists");
  }
  return [...lines.values()];
}
