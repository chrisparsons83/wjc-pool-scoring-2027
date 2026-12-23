import { gameScore } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { LiveGame } from "../games/stored-games.ts";
import { gamePath, type Pool } from "../pools/pool.ts";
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

/**
 * One line per Game in play, with its score and period. On a Pool's page it links to that Pool's page
 * for the Game.
 */
export function LiveGames({ pool, games }: { pool?: Pool; games: LiveGame[] }) {
  const highlight = useHighlight();
  if (games.length === 0) return null;
  return (
    <ul className="live-games">
      {games.map(({ number, home, guest, homeScore, guestScore, period }) => {
        const line = (
          <>
            <LiveTag /> <SideCode side={home} />{" "}
            <strong className="score" {...highlight(gameScore(number))}>
              {homeScore}–{guestScore}
            </strong>{" "}
            <SideCode side={guest} />
            {period && ` ${periodName(period)}`}
          </>
        );
        return <li key={number}>{pool ? <a href={gamePath(pool, number)}>{line}</a> : <span>{line}</span>}</li>;
      })}
    </ul>
  );
}
