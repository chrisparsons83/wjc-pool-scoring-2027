import type { ShownGame } from "../games/game.ts";
import { SideCode } from "../ui/country.tsx";
import { periodName } from "../ui/live-games.tsx";
import { plural } from "../ui/plural.ts";
import type { GoalPlayer, ListedGoal } from "./listed-goal.ts";

/** A Game's goals, newest first, under who won the shootout if it went to one. */
export function GoalList({ game, goals }: { game: ShownGame; goals: ListedGoal[] }) {
  const winner = shootoutWinner(game);
  return (
    <section className="goals">
      <h2>Goals</h2>
      {goals.length === 0 && !winner ? (
        <p>No goals yet</p>
      ) : (
        <ul>
          {winner && <li>{winner} won the shootout</li>}
          {goals.map((goal) => (
            <Goal key={goal.id} goal={goal} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Goal({
  goal: { country, homeScore, guestScore, period, time, scorer, assists },
}: {
  goal: ListedGoal;
}) {
  return (
    <li>
      <p>
        <span className="score-after">
          {homeScore}–{guestScore}
        </span>{" "}
        <SideCode side={country} />{" "}
        {scorer ? (
          <>
            <strong>{scorer.name}</strong>
            {draftedBy(scorer)}
          </>
        ) : (
          "Scorer not announced yet"
        )}
      </p>
      <p className="goal-details">
        {periodName(period)}, {time}
        {assists.length > 0 &&
          `. ${plural(assists.length, "Assist")}: ${assists.map((player) => player.name + draftedBy(player)).join(", ")}`}
      </p>
    </li>
  );
}

const draftedBy = ({ handle }: GoalPlayer) => (handle === null ? "" : ` (${handle})`);

/** Null until the shootout is over. It adds one to its winner's score, so the final score tells. */
function shootoutWinner({ status, extraTime, home, guest, homeScore, guestScore }: ShownGame): string | null {
  if (status !== "completed" || extraTime !== "SO") return null;
  return homeScore > guestScore ? home : guest;
}
