import { gameScore } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { ShownGame } from "../games/game.ts";
import { SideName } from "./country.tsx";
import { LiveTag, periodName } from "./live-games.tsx";
import { LocalTime } from "./local-time.tsx";

/** The two sides, with the score between them once the Game has started. */
export function Matchup({ game: { number, status, home, guest, homeScore, guestScore } }: { game: ShownGame }) {
  const highlight = useHighlight();
  return (
    <>
      <SideName side={home} />{" "}
      <span className="score" {...highlight(gameScore(number))}>
        {status === "scheduled" ? "vs" : `${homeScore}–${guestScore}`}
      </span>{" "}
      <SideName side={guest} />
    </>
  );
}

/** The start time, a Live tag with the period, or how the Game finished. */
export function GameState({ game, listedUnder }: { game: ShownGame; listedUnder?: string }) {
  const { status, start, period, extraTime } = game;
  switch (status) {
    case "scheduled":
      return <LocalTime at={start} listedUnder={listedUnder} />;
    case "inPlay":
      return (
        <>
          <LiveTag /> {period && periodName(period)}
        </>
      );
    case "completed":
      return <>Final{extraTime && ` (${extraTime})`}</>;
  }
}
