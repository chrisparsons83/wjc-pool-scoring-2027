import type { LiveGame } from "../games/stored-games.ts";
import { gamePath, type Pool } from "../pools/pool.ts";

const PERIOD_NAMES: Record<string, string> = {
  "1": "1st period",
  "2": "2nd period",
  "3": "3rd period",
  OT: "Overtime",
  GWS: "Shootout",
};

/** The mark of a Game in play. */
export function LiveChip() {
  return <span className="live-chip">● LIVE</span>;
}

export function periodName(period: string): string {
  return PERIOD_NAMES[period] ?? period;
}

/**
 * One "● LIVE" line per Game in play, with its score and period. On a Pool's page it links to that
 * Pool's page for the Game.
 */
export function LiveChips({ pool, games }: { pool?: Pool; games: LiveGame[] }) {
  if (games.length === 0) return null;
  return (
    <ul className="live-games">
      {games.map(({ number, home, guest, homeScore, guestScore, period }) => {
        const chip = (
          <>
            <LiveChip /> {home} {homeScore}–{guestScore} {guest}
            {period && ` · ${periodName(period)}`}
          </>
        );
        return <li key={number}>{pool ? <a href={gamePath(pool, number)}>{chip}</a> : chip}</li>;
      })}
    </ul>
  );
}
