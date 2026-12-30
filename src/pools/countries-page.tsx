import { countryFigure, type GroupFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { Group } from "../games/group-table.ts";
import { SideLink } from "../ui/country.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { TipHeading } from "../ui/tip-heading.tsx";
import { AllHeader } from "./all-header.tsx";
import type { CountriesView, GroupTableCountry } from "./countries-view.ts";
import { EliminatedTag, GAMES_PLAYED_TIPS } from "./pick-table.tsx";

/** The columns after GP. Goals for and against are left off a phone, so that Countries' full names fit. */
const COLUMNS: { figure: GroupFigure; heading: string; className: string }[] = [
  { figure: "wins", heading: "W", className: "number" },
  { figure: "overtimeWins", heading: "OTW", className: "number" },
  { figure: "overtimeLosses", heading: "OTL", className: "number" },
  { figure: "losses", heading: "L", className: "number" },
  { figure: "goalsFor", heading: "GF", className: "number goal-count" },
  { figure: "goalsAgainst", heading: "GA", className: "number goal-count" },
  { figure: "points", heading: "Pts", className: "number total" },
];

/** The two Group tables, which lead to each Country's page. */
export function CountriesPage({ page: { groups, updatedAt, liveGames } }: { page: CountriesView }) {
  return (
    <>
      <AllHeader page="countries" title="Countries" updatedAt={updatedAt}>
        <LiveGames games={liveGames} />
      </AllHeader>
      <main>
        {groups.length === 0 && <p>No group tables yet.</p>}
        <div className="groups">
          {groups.map(({ group, rows }) => (
            <GroupTable key={group} group={group} rows={rows} />
          ))}
        </div>
      </main>
    </>
  );
}

function GroupTable({ group, rows }: { group: Group; rows: GroupTableCountry[] }) {
  const highlight = useHighlight();
  const headingId = `group-${group}`;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Group {group}</h2>
      <div className="scroller">
        <table className="group-table" aria-labelledby={headingId}>
          <thead>
            <tr>
              <th scope="col" className="rank">
                Rank
              </th>
              <th scope="col">Country</th>
              <TipHeading heading="GP" tip={GAMES_PLAYED_TIPS.group} />
              {COLUMNS.map(({ figure, heading, className }) => (
                <th key={figure} scope="col" className={className}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.country} className={row.eliminated ? "eliminated" : undefined}>
                <td className="rank">{row.rank}</td>
                <td className="name">
                  <SideLink side={row.country} />
                  {row.eliminated && <EliminatedTag />}
                </td>
                <td className="number">{row.gamesPlayed}</td>
                {COLUMNS.map(({ figure, className }) => (
                  <td key={figure} className={className} {...highlight(countryFigure(row, figure))}>
                    {row[figure]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
