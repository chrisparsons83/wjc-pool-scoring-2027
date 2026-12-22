# How the 2027 WJC eliminates Countries

Research for issue #13, checked 2026-12-22. Feeds the "players left" decision: how many of a Roster's Players can still score.

## Answer in brief

- **Format:** 10 Countries in two groups of five (Group A in Red Deer, Group B in Edmonton). Each plays 4 group Games, Dec 26–31. On **Jan 2** all 10 play again: the top four of each group in a crossover quarterfinal (A1–B4, A2–B3, B1–A4, B2–A3), and the two fifth-placed Countries in **one relegation Game** (A5 vs B5). The four quarterfinal winners are re-seeded into semifinals on **Jan 4**. The two semifinal winners play for gold and the two losers for bronze, both on **Jan 5**.
- **No Country can be out before Jan 2.** Every Country is guaranteed a fifth Game that day, quarterfinal or relegation, whatever its group results.
- **Countries drop out at exactly two points:**
  1. **After the Jan 2 Games:** both relegation Countries and the four quarterfinal losers are done. That leaves 4 Countries.
  2. **After the Jan 5 Games:** the last 4 are done. Every semifinalist plays on Jan 5, because semifinal losers still play for bronze.
  Nobody drops out on Jan 4.
- **The API has no "eliminated" field.** We have to work it out from the schedule and results (rule below).

## Format, with sources

| Stage (API `stage`) | Game nos. | Date (MT, UTC-6) | Who plays | Loser | Winner |
|---|---|---|---|---|---|
| Preliminary Round (group A / B) | 1–20 | Dec 26–31 | round robin in each group of 5 | — | — |
| Relegation Round | 21 | Jan 2 10:00, Edmonton | A5 vs B5 | relegated to Div IA; **done** | stays up; **done** |
| Quarterfinals | 22–25 | Jan 2 12:00 / 14:30 / 17:00 / 19:30 | A1–B4, A2–B3, B1–A4, B2–A3 | **done** | to semifinal |
| Semifinals | 26–27 | Jan 4 15:30, 19:30 | re-seeded: best vs worst, 2nd vs 3rd | to bronze | to gold |
| Bronze Medal Game | 28 | Jan 5 15:30 | semifinal losers | **done** | **done** |
| Gold Medal Game | 29 | Jan 5 19:30 | semifinal winners | **done** | **done** |

Sources:

- **Stages, game numbers, dates, placeholders:** the IIHF Game Center API, `GET /game-center/tournaments/781` (`stages[]`) and `/781/schedule`. The same layout shows on iihf.com's 2027 standings page (`/tournaments/2027/iihf-world-junior-championship-2027/standings`, rendered in a headless browser): "Relegation Round, A5 vs B5, 2 January 10:00 UTC-6, Edmonton / Rogers Place", four "QF vs QF" Games, two "SF vs SF", "Gold Medal Game, WSF vs WSF", "Bronze Medal Game, LSF vs LSF".
- **A single relegation Game:** the IIHF/Hockey Canada schedule announcement (22 Sep 2026) says "The relegation game and quarterfinals will take place on Jan. 2 before the tournament shifts exclusively to Rogers Place for the semifinals on Jan. 4 and the medal games on Jan. 5." (https://www.iihf.com/archive/en/events/2027/wm20/news/75975/schedule_and_individual_ticket_information_announc). The API lists exactly one Relegation Round Game (no. 21).
- **Semifinal re-seeding:** *IIHF Women's World and World Junior Championships Event Code* (in force 1 July 2026), Art. 199.5: "the semi-final pairings will be formed based on the ranking of the preliminary round. The highest-ranked team will play the lowest-ranked team." Art. 196.3 sets the cross-group ranking: group position, then points, goal difference, goals for, entry seed. (https://content-delivery-api.iihf.com/media/watiy5an/iihf_event_code_2027_womens_world_and_world_junior.pdf, linked from https://www.iihf.com/rules-regulations.)
- **Points:** Event Code Art. 200.1 gives 3 for a regulation win, 2 for an OT/shootout win, 1 for an OT/shootout loss and 0 for a regulation loss.
- **Quarterfinal crossover (A1–B4, A2–B3, B1–A4, B2–A3):** the Event Code does not spell this out. I confirmed it from the last two tournaments' results in the API:
  - 2026 (tournament id **37**). A: SWE, USA, SUI, SVK, GER. B: CAN, CZE, FIN, LAT, DEN. QFs: SWE–LAT, CZE–SUI, USA–FIN, CAN–SVK. Semifinals SWE–FIN and CAN–CZE follow Art. 199.5.
  - 2025 (id 757). A: USA, FIN, CAN, LAT, GER. B: SWE, CZE, SVK, SUI, KAZ. QFs: SWE–LAT, USA–SUI, FIN–SVK, CZE–CAN. Semifinals SWE–FIN and USA–CZE follow Art. 199.5.
  - Wikipedia's 2027 article also shows 1A–4B, 2A–3B, 1B–4A, 2B–3A. That is a secondary source.
- I couldn't read the official Hydra schedule PDF (`https://stats.iihf.com/Hydra/781/IHM781000_08_4_1.pdf`, report C08 v4): its embedded fonts don't extract as text. It may spell out the pairings.

## What the API gives us

- `/schedule` game fields: `number, dateTime, dateToBeDecided, stage, group, venue, homeTeamCode, guestTeamCode, status, statusText, homeScore, guestScore, overtime, shootout`. **No round or phase field beyond `stage`, no winner field, no elimination or qualification flag.** `group` is set only for Preliminary Round Games.
- **Placeholders before teams are known (781 now):** relegation `A5`/`B5`, quarterfinals just `QF`/`QF`, semifinals `SF`/`SF`, gold `WSF`/`WSF`, bronze `LSF`/`LSF`. The quarterfinal placeholders **do not say which seeds meet** (no "A1 vs B4"). In past tournaments the seed order of Games 22–25 changed from year to year (2025: B1–A4, A1–B4, A2–B3, B2–A3; 2026: A1–B4, B2–A3, A2–B3, B1–A4), so game number alone doesn't tell us the pairing.
- **After the Games are played (757, 37):** placeholders become real Country codes in `homeTeamCode`/`guestTeamCode` on `/schedule` and `/games/{n}`. I couldn't see *when* that happens (how soon after the group stage or a semifinal ends), because both past tournaments are complete.
- **Placeholders can stay unresolved forever.** The cancelled 2022 tournament (id 750) still shows its relegation Games as `5A` vs `5B`, `status: scheduled`.
- `/standings` returns `groups[].rows[]` with `rank, teamCode, gamesPlayed, wins, overtimeWins, overtimeLosses, losses, goalsFor, goalsAgainst, goalDifference, points`. It is empty for 781 until Games are played. **There is no qualification marker** (no "Q"/"R"/"x" flag). The rows aren't always consistent: 2025 GER shows `gamesPlayed 4` but W+OTW+OTL+L = 3 and `points 1`. Use `rank` and `points`, not the W/L columns.
- `/final-ranking` returns `ranks[]: {rank, teamCode}`. It is empty until the tournament ends, so it's no help mid-tournament.
- **Scores include the shootout:** 2026 game 26 (SWE–FIN semifinal) reads `homeScore 4, guestScore 3, overtime true, shootout true`, with a `GWS` period of 1–0. So for any `completed` Game, the higher score is the winner.
- I searched the iihf.com front-end JS bundle for `eliminat`, `qualif`, `advanc`, `relegat` and similar, and found no tournament concept with those names. The site has no elimination state to read either.

## Derivation rule for "still playing"

A Country is **still playing** (its Players can still score) if it has at least one Game ahead. Work it out from `/schedule` alone:

1. If **any Preliminary Round Game (1–20) is not `completed`**, every Country is still playing. Every Country has a Jan 2 Game coming.
2. Otherwise, a Country is still playing if **either**:
   - it is listed (`homeTeamCode`/`guestTeamCode`) in a Game that is not `completed`; or
   - it **won** a `completed` Quarterfinal (22–25) or Semifinal (26–27), and the Games those feed (Semifinal → 26–27, medal Games → 28–29) are not all `completed`. This covers the lag before the API fills the next Game's placeholders.
3. Every other Country is **out**:
   - Game 21 `completed` → both relegation Countries are out, winner and loser alike.
   - Quarterfinal `completed` → the loser is out.
   - Games 28 and 29 `completed` → all four medal Countries are out (tournament over).

Rule 2's second bullet only matters in the gap between a Game ending and the API writing that Country into the next Game. Semifinal losers don't need it as a special case, because they also go on to a Game (bronze). For a semifinal, **winner and loser are both still playing** until the Jan 5 Games finish.

Before the group stage ends we can't know which Countries will play relegation, but that doesn't matter here: relegation Countries still play a Game on Jan 2. **"Out of medal contention" and "out of Games" are different things.** Only the second one matters for "players left".

## Latest date each Country could still play

All times Mountain (UTC-6), as the API gives them.

| Situation | Last possible Game |
|---|---|
| Before group play ends (any Country, today) | **Jan 5** (gold or bronze). Every Country plays at least through **Jan 2**. |
| Finished 5th in its group (A5/B5) | **Jan 2, 10:00**, Game 21 (relegation) |
| In a quarterfinal | Jan 2 (if it loses) or **Jan 5** (if it wins) |
| Semifinalist | **Jan 5**: bronze 15:30 if it loses the semifinal, gold 19:30 if it wins |

So **players left** changes only at three moments: after Game 21 (−2 Countries), after each of Games 22–25 (−1 Country each, Jan 2), and after Games 28/29 (all remaining). It doesn't change from Dec 26 to Jan 1, or on Jan 4.

## Caveats

- **The quarterfinal pairing rule comes from past results, not the 2027 regulations text.** It matched in 2025 and 2026, and iihf.com's bracket shows only "QF vs QF". It doesn't affect the elimination rule: whatever the pairings, all 8 play on Jan 2 and 4 survive.
- **When the API fills placeholders after each round is unknown.** I couldn't see it before Dec 26. Rule 2's "won a completed QF/SF" bullet means we don't depend on it.
- **The relegation format has changed between years.** 2022 (id 750) was scheduled as best-of-three (Games 21, 26, 29: `5A` vs `5B`). 2023 (id 751) was played as best-of-three and ended 2–0 (Games 21, 26; the third was never added). **2025, 2026 and 2027 use a single Game.** If 2027 ever changed to a series, a relegation Country would still be playing until the series ended. Rule 2 ("listed in a non-completed Game") would cover that, as long as the API lists the extra Games.
- **The glossary's Stage list** (Group A, Group B, Quarterfinal, Semifinal, Bronze, Gold) **leaves out the Relegation Game**. The relegation Game produces stats and counts as a Game for scoring. The glossary should probably add it.
- **API rate limiting exists after all.** A burst of about 200 sequential requests (scanning tournament ids) got the host to return an Azure Front Door "The request is blocked" HTML page for a few minutes. Normal polling won't hit this, but don't scan.
- **Tournament ids are not sequential.** The 2026 WJC is **37**. I found it from the API call the iihf.com 2026 page makes, not by scanning ids. The 2024 WJC didn't turn up in a scan of ids 600–900.

## Sources

- IIHF Game Center API: `https://game-center-api.iihf.com/game-center/tournaments/{781,37,757,751,750}` with `/schedule`, `/standings`, `/final-ranking`, `/games/{n}`, `/reports` (responses quoted above, fetched 2026-12-22).
- iihf.com 2027 overview and standings pages, and the 2026 standings page (`/tournaments/2026/2026-iihf-world-juniors/standings`), rendered in a headless browser.
- IIHF news, 22 Sep 2026: https://www.iihf.com/archive/en/events/2027/wm20/news/75975/schedule_and_individual_ticket_information_announc
- IIHF Women's World and World Junior Championships Event Code (effective 1 July 2026), Arts. 4, 107.9, 196, 199, 200: https://content-delivery-api.iihf.com/media/watiy5an/iihf_event_code_2027_womens_world_and_world_junior.pdf
- Secondary, for cross-checking only: https://en.wikipedia.org/wiki/2027_World_Junior_Ice_Hockey_Championships
- Prior research on the API: branch `research/live-score-source`, `research/live-score-source.md` (issue #2).
