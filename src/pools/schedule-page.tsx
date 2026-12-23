import { useEffect } from "react";
import type { Stage } from "../games/game.ts";
import { LiveChip, periodName } from "../ui/live-chips.tsx";
import { LocalTime } from "../ui/local-time.tsx";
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
  const { pool, days, openingDay, updatedAt } = schedule;

  // Once, so a refresh never moves a page someone is reading.
  useEffect(() => {
    // A reload, or a way back here, is left where the reader was.
    const [arrival] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (arrival && arrival.type !== "navigate") return;
    // The first day is left where it is, with the switcher and tabs above it.
    if (openingDay && openingDay !== days[0]?.day) document.getElementById(dayId(openingDay))?.scrollIntoView();
  }, []);

  return (
    <main>
      <PoolHeader pool={pool} view="schedule" updatedAt={updatedAt} />
      {days.length === 0 ? <p>No schedule yet.</p> : days.map((day) => <Day key={day.day} pool={pool} day={day} />)}
    </main>
  );
}

function Day({ pool, day: { day, games } }: { pool: Pool; day: ScheduleDay }) {
  return (
    <section id={dayId(day)}>
      <h2>{dayName.format(new Date(day))}</h2>
      <ul className="schedule">
        {games.map((game) => (
          <GameRow key={game.number} pool={pool} day={day} game={game} />
        ))}
      </ul>
    </section>
  );
}

function GameRow({ pool, day, game }: { pool: Pool; day: string; game: ScheduleGame }) {
  const { number, stage, status, home, guest, homeScore, guestScore, pickCount, points } = game;
  return (
    <li>
      <a href={gamePath(pool, number)}>
        <span className="stage">{STAGE_TAGS[stage]}</span>
        <span className="matchup">
          {home} {status === "scheduled" ? "vs" : `${homeScore}–${guestScore}`} {guest}
        </span>
        <span className="state">
          <GameState day={day} game={game} />
        </span>
        <span className="figures">
          {pickCount ?? "–"} {pickCount === 1 ? "pick" : "picks"}
          {points !== null && ` · +${points} ${points === 1 ? "pt" : "pts"}`}
        </span>
      </a>
    </li>
  );
}

function GameState({ day, game: { status, start, period, extraTime } }: { day: string; game: ScheduleGame }) {
  switch (status) {
    case "scheduled":
      return <LocalTime at={start} listedUnder={day} />;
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
