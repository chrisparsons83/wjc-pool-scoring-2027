import { useEffect } from "react";
import type { ShownGame, Stage } from "../games/game.ts";
import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { AllHeader } from "./all-header.tsx";
import { PoolHeader } from "./pool-header.tsx";
import { gamePath, type Pool } from "./pool.ts";
import type { Schedule, ScheduleDay } from "./schedule.ts";

const STAGE_TAGS: Record<Stage, string> = {
  "Group A": "Group A",
  "Group B": "Group B",
  "Relegation game": "Relegation game",
  Quarterfinal: "QF",
  Semifinal: "SF",
  "Bronze medal game": "Bronze",
  "Gold medal game": "Gold",
};

/** A day is already a calendar date, so it's read and written in one zone to stay that date. */
const dayName = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

const dayId = (day: string) => `day-${day}`;

/** Every Game, under a Pool's header, or All's if `pool` is left out. The list is the same for all. */
export function SchedulePage({ schedule, pool }: { schedule: Schedule; pool?: Pool }) {
  const { days, currentDay, openingDay, updatedAt, liveGames } = schedule;

  // Once, so a refresh never moves a page someone is reading.
  useEffect(() => {
    // A reload, or a way back here, is left where the reader was.
    const [arrival] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (arrival && arrival.type !== "navigate") return;
    // The first day is left where it is, with the switcher and tabs above it.
    if (openingDay && openingDay !== days[0]?.day) document.getElementById(dayId(openingDay))?.scrollIntoView();
  }, []);

  const live = <LiveGames games={liveGames} />;
  return (
    <>
      {pool ? (
        <PoolHeader pool={pool} view="schedule" updatedAt={updatedAt}>
          {live}
        </PoolHeader>
      ) : (
        <AllHeader page="schedule" title="Schedule" updatedAt={updatedAt}>
          {live}
        </AllHeader>
      )}
      <main>
        {days.length === 0 && <p>No schedule yet.</p>}
        <div className="days">
          {days.map((day) => (
            <Day key={day.day} day={day} isToday={day.day === currentDay} />
          ))}
        </div>
      </main>
    </>
  );
}

function Day({ day: { day, games }, isToday }: { day: ScheduleDay; isToday: boolean }) {
  return (
    <section id={dayId(day)}>
      <h2 aria-current={isToday ? "date" : undefined}>{dayName.format(new Date(day))}</h2>
      <ul className="schedule">
        {games.map((game) => (
          <GameRow key={game.number} day={day} game={game} />
        ))}
      </ul>
    </section>
  );
}

function GameRow({ day, game }: { day: string; game: ShownGame }) {
  const { number, stage } = game;
  return (
    <li>
      <a href={gamePath(number)}>
        <span className="stage">{STAGE_TAGS[stage]}</span>
        <span className="matchup">
          <Matchup game={game} />
        </span>
        <span className="state">
          <GameState game={game} listedUnder={day} />
        </span>
      </a>
    </li>
  );
}
