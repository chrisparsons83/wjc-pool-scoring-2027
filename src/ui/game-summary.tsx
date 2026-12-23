import type { ShownGame } from "../games/game.ts";
import { LiveChip, periodName } from "./live-chips.tsx";
import { LocalTime } from "./local-time.tsx";

/** The two sides, with the score between them once the Game has started. */
export function Matchup({ game: { status, home, guest, homeScore, guestScore } }: { game: ShownGame }) {
  return (
    <>
      {home} {status === "scheduled" ? "vs" : `${homeScore}–${guestScore}`} {guest}
    </>
  );
}

/** The start time, a LIVE chip with the period, or how the Game finished. */
export function GameState({ game, listedUnder }: { game: ShownGame; listedUnder?: string }) {
  const { status, start, period, extraTime } = game;
  switch (status) {
    case "scheduled":
      return <LocalTime at={start} listedUnder={listedUnder} />;
    case "inPlay":
      return (
        <>
          <LiveChip /> {period && periodName(period)}
        </>
      );
    case "completed":
      return <>Final{extraTime && ` (${extraTime})`}</>;
  }
}
