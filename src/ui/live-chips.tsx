import type { LiveGame } from "../games/stored-games.ts";

const PERIOD_NAMES: Record<string, string> = {
  "1": "1st period",
  "2": "2nd period",
  "3": "3rd period",
  OT: "Overtime",
  GWS: "Shootout",
};

/** One "● LIVE" line per Game in play, with its score and period. */
export function LiveChips({ games }: { games: LiveGame[] }) {
  if (games.length === 0) return null;
  return (
    <ul className="live-games">
      {games.map(({ number, home, guest, homeScore, guestScore, period }) => (
        <li key={number}>
          <span className="live-chip">● LIVE</span> {home} {homeScore}–{guestScore} {guest}
          {period && ` · ${PERIOD_NAMES[period] ?? period}`}
        </li>
      ))}
    </ul>
  );
}
