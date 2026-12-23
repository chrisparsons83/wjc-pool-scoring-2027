import { useEffect } from "react";
import type { Stage } from "../games/game.ts";
import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { plural } from "../ui/plural.ts";
import { PoolHeader } from "./pool-header.tsx";
import type { PoolSchedule, ScheduleDay, ScheduleGame } from "./pool-schedule.ts";
import { gamePath, type Pool } from "./pool.ts";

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

export function SchedulePage({ schedule }: { schedule: PoolSchedule }) {
  const { pool, days, currentDay, openingDay, updatedAt, liveGames } = schedule;

  // Once, so a refresh never moves a page someone is reading.
  useEffect(() => {
    // A reload, or a way back here, is left where the reader was.
    const [arrival] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (arrival && arrival.type !== "navigate") return;
    // The first day is left where it is, with the switcher and tabs above it.
    if (openingDay && openingDay !== days[0]?.day) document.getElementById(dayId(openingDay))?.scrollIntoView();
  }, []);

  return (
    <>
      <PoolHeader pool={pool} view="schedule" updatedAt={updatedAt}>
        <LiveGames pool={pool} games={liveGames} />
      </PoolHeader>
      <main>
        {days.length === 0 && <p>No schedule yet.</p>}
        <div className="days">
          {days.map((day) => (
            <Day key={day.day} pool={pool} day={day} isToday={day.day === currentDay} />
          ))}
        </div>
      </main>
    </>
  );
}

function Day({ pool, day: { day, games }, isToday }: { pool: Pool; day: ScheduleDay; isToday: boolean }) {
  return (
    <section id={dayId(day)}>
      <h2 aria-current={isToday ? "date" : undefined}>{dayName.format(new Date(day))}</h2>
      <ul className="schedule">
        {games.map((game) => (
          <GameRow key={game.number} pool={pool} day={day} game={game} />
        ))}
      </ul>
    </section>
  );
}

function GameRow({ pool, day, game }: { pool: Pool; day: string; game: ScheduleGame }) {
  const { number, stage, pickCount, points } = game;
  return (
    <li>
      <a href={gamePath(pool, number)}>
        <span className="stage">{STAGE_TAGS[stage]}</span>
        <span className="matchup">
          <Matchup game={game} />
        </span>
        <span className="state">
          <GameState game={game} listedUnder={day} />
        </span>
        {/* Nothing to count until both sides are known. */}
        {pickCount !== null && (
          <span className="figures">
            {pickCount} {plural(pickCount, "pick")}
            {points !== null && `, +${points} ${plural(points, "pt")}`}
          </span>
        )}
      </a>
    </li>
  );
}
