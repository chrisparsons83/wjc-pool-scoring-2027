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

/** One "● LIVE" line per Game in play, with its score and period, linking to the Pool's page for it. */
export function LiveChips({ pool, games }: { pool: Pool; games: LiveGame[] }) {
  if (games.length === 0) return null;
  return (
    <ul className="live-games">
      {games.map(({ number, home, guest, homeScore, guestScore, period }) => (
        <li key={number}>
          <a href={gamePath(pool, number)}>
            <LiveChip /> {home} {homeScore}–{guestScore} {guest}
            {period && ` · ${periodName(period)}`}
          </a>
        </li>
      ))}
    </ul>
  );
}
