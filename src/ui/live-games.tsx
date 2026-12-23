import { gameScore } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { LiveGame } from "../games/stored-games.ts";
import { gamePath } from "../pools/pool.ts";
import { SideCode } from "./country.tsx";

const PERIOD_NAMES: Record<string, string> = {
  "1": "1st period",
  "2": "2nd period",
  "3": "3rd period",
  OT: "Overtime",
  GWS: "Shootout",
};

/** The mark of a Game in play. */
export function LiveTag() {
  return <span className="live-tag">Live</span>;
}

export function periodName(period: string): string {
  return PERIOD_NAMES[period] ?? period;
}

/** One line per Game in play, with its score and period, linking to the Game's page. */
export function LiveGames({ games }: { games: LiveGame[] }) {
  const highlight = useHighlight();
  if (games.length === 0) return null;
  return (
    <ul className="live-games">
      {games.map(({ number, home, guest, homeScore, guestScore, period }) => (
        <li key={number}>
          <a href={gamePath(number)}>
            <LiveTag /> <SideCode side={home} />{" "}
            <strong className="score" {...highlight(gameScore(number))}>
              {homeScore}–{guestScore}
            </strong>{" "}
            <SideCode side={guest} />
            {period && ` ${periodName(period)}`}
          </a>
        </li>
      ))}
    </ul>
  );
}
