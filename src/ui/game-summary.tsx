import { gameScore } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { ShownGame } from "../games/game.ts";
import { SideLink, SideName } from "./country.tsx";
import { LiveTag, periodName } from "./live-games.tsx";
import { LocalTime } from "./local-time.tsx";

interface MatchupProps {
  game: ShownGame;
  /** Whether each Country leads to its page. Not for inside another link. */
  linksCountries?: boolean;
}

/** The two sides, with the score between them once the Game has started. */
export function Matchup({
  game: { number, status, home, guest, homeScore, guestScore },
  linksCountries = false,
}: MatchupProps) {
  const highlight = useHighlight();
  const Side = linksCountries ? SideLink : SideName;
  return (
    <>
      <Side side={home} />{" "}
      <span className="score" {...highlight(gameScore(number))}>
        {status === "scheduled" ? "vs" : `${homeScore}–${guestScore}`}
      </span>{" "}
      <Side side={guest} />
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
