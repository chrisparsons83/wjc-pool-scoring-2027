# IIHF Game Center fixtures

Recorded on 2026-12-22 from `https://game-center-api.iihf.com/game-center/tournaments/{id}/…`. Officials are
dropped, and only goals, goalie changes, shootout attempts and one event of each other type are kept. Each Game has two
files: `{name}.json` (`/games/{n}`) and `{name}-events.json` (`/games/{n}/events`). Its lineups (`/games/{n}/lineups`)
are recorded apart, in `lineups.json`.

| File | Recorded from |
| --- | --- |
| `781-schedule` | The 2027 schedule before the tournament, with placeholder knockout Games |
| `37-schedule` | The 2026 schedule, cut to Games 6, 10, 15 and 26 |
| `781-standings` | The 2027 Group tables (`/standings`), recorded on 2026-12-29 between Games, partway through the Group Games |
| `scheduled` | 781, Game 1 |
| `regulation` | 37, Game 10: Finland 8–0 Latvia |
| `regulation-15` | 37, Game 15: Switzerland 4–0 Germany |
| `overtime` | 37, Game 6: Latvia 1–2 Canada |
| `shootout` | 37, Game 26: Sweden 4–3 Finland |
| `country-players` | 37, Sweden (`/teams/SWE/roster`), cut to one goalie, one defender and one forward |
| `lineups` | 781, Game 1 (`/games/1/lineups`), recorded on 2026-12-26 with the Game in play, cut to one goalie, one defender and one forward a side |

These had nothing to record, so they're **edited by hand** from a recording:

| File | Made from |
| --- | --- |
| `in-play` | `regulation`, stopped after two periods at 5–0. The real in-play payload hasn't been seen. |
| `split-goalies` | `regulation`, with Finland changing goalie at 40:00 (the new goalie's id is made up) |
| `scoreless-shootout` | `shootout`, with every goal before the shootout removed |
