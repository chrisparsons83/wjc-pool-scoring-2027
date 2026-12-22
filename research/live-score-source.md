# Live score source for WJC 2027 player stats

Research for issue #2. Checked 2026-12-22, four days before the tournament opens. Every endpoint below was called with `curl` from a plain server-side client unless it says otherwise.

## Recommendation

**Primary: the IIHF's own Game Center API, `https://game-center-api.iihf.com/game-center/...`.** It is the JSON backend that iihf.com's own tournament pages call. It needs no auth, it is reachable from a server (unlike `www.iihf.com`), and it is the official source for scores, goals with assists, goalie changes and per-player tournament totals, wins and shutouts included. The 2027 WJC is tournament **781**.

**Fallback: the IIHF Hydra PDF reports** (`stats.iihf.com/Hydra/<id>/...pdf`), listed by the same API's `/reports` endpoint. They are official and always published, but parsing them is clumsy. For **schedule and score only** a second fallback is TSN/Bell Media's public `next-gen.sports.bellmedia.ca` feed.

Nothing else is free and also has WJC player stats (see the ranking below).

## Ranking

| # | Candidate | Free | Has WJC | Player stats | Live flag | Verdict |
|---|---|---|---|---|---|---|
| 1 | IIHF Game Center API | yes, no key | yes (id 781) | goals/assists per event; skater and goalie totals per player | `status: scheduled \| inPlay \| completed` | **Use** |
| 2 | IIHF Hydra PDFs | yes | yes | yes (official game summaries) | no (versioned files only) | Fallback |
| 3 | TSN / Bell Media `next-gen` feed | yes, no key | yes (`iihf_juniors`, data from STATS/Stats Perform) | not on the public host; box scores sit behind a keyed host | `status` text such as `Pre-Game` | Fallback for schedule and score only |
| 4 | Elite Prospects API | free tier is basic lookups only | — | game data is a paid add-on | — | No |
| 5 | API-Sports (API-Hockey) | 100 req/day free | not confirmed | not confirmed | — | No |
| 6 | ESPN hidden API | yes | **no** | — | — | No |
| 7 | NHL API (`api-web.nhle.com`) | yes | no (NHL games only) | — | — | No |
| — | `www.iihf.com` HTML/scraping | — | — | — | — | Blocked by a Vercel bot challenge |

## 1. IIHF Game Center API (recommended)

### How I found it

A server-side `curl` to `www.iihf.com` returns **HTTP 429 with `x-vercel-mitigated: challenge`** (a Vercel Security Checkpoint page). That happens on every path, including `robots.txt` and the `_next` JS chunks. The site loads normally in a headless browser. On the WJC 2027 games page (`/tournaments/2027/iihf-world-junior-championship-2027/games`) the browser fetches `https://game-center-api.iihf.com/game-center/tournaments/781/schedule` and `/reports`. That API host is on Azure (`x-azure-ref`, `origin-region: canadacentral`), **not** behind the Vercel challenge, and a plain `curl` gets an answer.

The endpoint list below comes from route templates in the site's JS bundle. I checked each one by calling it:

```
/game-center/tournaments/{tournamentId}
/game-center/tournaments/{tournamentId}/schedule
/game-center/tournaments/{tournamentId}/standings
/game-center/tournaments/{tournamentId}/final-ranking
/game-center/tournaments/{tournamentId}/reports
/game-center/tournaments/{tournamentId}/teams/{teamCode}/roster
/game-center/tournaments/{tournamentId}/games/{gameNumber}
/game-center/tournaments/{tournamentId}/games/{gameNumber}/events
/game-center/tournaments/{tournamentId}/games/{gameNumber}/lineups
/game-center/tournaments/{tournamentId}/games/{gameNumber}/statistics
/game-center/tournaments/{tournamentId}/games/{gameNumber}/box-score      (404 for 757 game 1)
/game-center/tournaments/{tournamentId}/players/{playerId}/stats
/game-center/tournaments/{tournamentId}/players/{playerId}/header
/game-center/tournaments/{tournamentId}/stats/players/{statType}          (404 for every statType guessed)
/game-center/tournaments/{tournamentId}/stats/teams/{statType}
/game-center/results, /game-center/head-to-head
```

The site also opens a **SignalR WebSocket** for live push, after a `live/negotiate` call that returns `{url, accessToken}`. Plain polling is simpler and enough for us.

### Tournament ids (from scanning `/tournaments/{id}`)

- **781 = "2027 IIHF World Juniors"**: `type: WM20`, `division: Top Division`, `startDate 2026-12-26`, `endDate 2027-01-05`, `phase: scheduled`, 10 teams. Group A is SWE, FIN, USA, SVK, GER (Red Deer). Group B is CZE, CAN, SUI, LAT, NOR (Edmonton).
- 757 = 2025 WJC (Ottawa), completed. I used it to see what finished-game data looks like.
- 750 = 2022, 751 = 2023, 786 = 2028 (scheduled).
- Games are numbered 1–29. Stages: Preliminary 1–20, Relegation 21, QF 22–25, SF 26–27, Bronze 28, Gold 29.

### Schedule (verified live for 781)

`GET /tournaments/781/schedule` returns 29 games. Each game looks like this:

```json
{"number":1,"dateTime":"2026-12-26T12:00:00-06:00","dateToBeDecided":false,"stage":"Preliminary Round",
 "group":"B","venue":"Edmonton / Rogers Place","homeTeamCode":"CZE","guestTeamCode":"NOR",
 "status":"scheduled","homeScore":0,"guestScore":0,"overtime":false,"shootout":false}
```

Playoff slots use placeholder team codes (for example, `WSF` = winner of a semifinal). They fill in as teams advance.

### Live detection

- The game `status` enum is **`scheduled | inPlay | completed`**. I took it from the site bundle (`new Set(["scheduled","inPlay","completed"])`); the UI maps these to upcoming/live/final.
- `GET /games/{n}` returns `state: {status, statusText, homeScore, guestScore, overtime, shootout, sequence}` plus `periodScores`. The bundle also reads `playedMinutes` while a game is `inPlay`.
- `sequence` is a number that goes up with each new event (757 game 1: `sequence: 1663011` = id of its last event). It is a cheap change detector.
- The tournament has a `phase` with the same three values.
- **IIHF's own site polls at 15 s while a game is live, 60 s when quiet, and 1 h once a game is settled** (`ew={live:15e3,quiet:6e4,settled:36e5}` in the bundle). So our 5-minute poll is far gentler than the official front end.

Suggested loop: fetch `/schedule` (one small request, about 8 KB). For each game whose `status == "inPlay"`, or whose `dateTime` has passed but which is not yet `completed`, fetch `/games/{n}/events`. Keep fetching each game until it is `completed`, plus one more pass after that to catch stat corrections.

### Player stats per game: `/games/{n}/events`

Example from tournament 757, game 1:

```json
{"id":1662848,"period":"1","time":"11:53","teamCode":"SVK","type":"goal","code":"GOL",
 "playerId":"3129643","assistIds":["3130610","3129635"],"homeScore":1,"guestScore":0,"situation":"EQ"}
{"id":1662810,"period":"1","time":"00:00","teamCode":"SVK","type":"goalkeeperChange","code":"GOL_KPR_IN","playerId":"3130615"}
{"id":1663010,"period":"3","time":"60:00","teamCode":"SVK","type":"goalkeeperChange","code":"GOL_KPR_OUT","playerId":"3130615"}
```

- Event `type` values seen: `goal`, `shot`, `faceoff`, `penalty`, `goalkeeperChange`, `timeout`, `other`.
- **Goals and assists:** read `type == "goal"` events, using `playerId` and `assistIds`.
- **Goalie GA and saves per game:** use the in/out events (`GOL_KPR_IN`/`GOL_KPR_OUT`) to know who was in net, then count the opponent's goals and shots on goal during that time. `/games/{n}/statistics` gives per-period team `shotsOnGoal`, `saves` and `goals`, which you can use to check the totals.
- **Gotcha:** shootout attempts come through as `type: "goalkeeperChange"`, `code: "GWS"`, `period: "GWS"`, and the deciding shot is `type: "other"`, `code: "GWG"` (seen in 757 game 8, LAT–CAN). **Filter on `code` and `period`, not on `type` alone.** Shootout goals are not `goal` events, so they do not count as goals, which is the usual convention.
- Time values are game-elapsed (`"54:22"` falls in period 3).

### Per-player totals: roster and player stats

- `GET /tournaments/{t}/teams/{code}/roster` returns each player with `id`, `familyName`, `givenName`, `position` (`GK`/`D`/`F`), `number`, `dateOfBirth`, `club` and a `stats` block. Skaters get `gamesPlayed, goals, assists, points, penaltyMinutes, plusMinus, shots`. Goalies also get `goalkeeping: {saves, goalsAgainst, goalsAgainstAverage, savePct, shutouts, minutesPlayed}`.
- `GET /tournaments/{t}/players/{id}/stats` adds `gameWinningGoals`, `powerPlayGoals` and so on. For goalies it also adds `goalkeeping.wins`, `losses`, `gamesInGoal` and `shotsAgainst`.
- **For 781, rosters currently return 404.** Rosters are not published yet; expect them around Dec 25–26.
- These are **tournament totals, not per-game numbers**. Per-game numbers come from diffing snapshots or from the events feed.

### Caveat: how IIHF credits goalie wins and losses

The 2025 data shows IIHF's goalie W/L **leaves out shootout decisions**:

- LAT beat CAN 3–2 in a shootout (757 game 8). CAN's goalie Ivankovic (1 game in goal, 65:00) shows `wins 0, losses 0`.
- LAT's goalie (5 games in goal: a shootout win, an OT win and 3 regulation losses) shows `wins 1, losses 3`. So the OT win counts and the shootout win does not.

If pool rules give a goalie a win for a shootout victory, **compute wins ourselves**: the winning team's goalie of record from the game result plus the goalie in/out events. Do not use IIHF's `wins` field for that. Shutouts are given (`shutouts`). Check how IIHF handles a shared shutout before relying on it.

### How players are identified

- `playerId` is a numeric string (for example `"3129643"`). The same id appears in events, lineups, rosters and player stats. It is IIHF's own id. Ids seem to carry over between tournaments (2025 players have 313xxxx ids), but I have not confirmed this.
- Names are `familyName` in **UPPERCASE ASCII** and `givenName` in Title-case ASCII. **Diacritics are stripped**: `GIDLOF` (Gidlöf), `Krisjanis SARTS` (Krišjānis Šarts), `DVORSKY` (Dvorský), `Vojtech PORT`. Across all ten 2025 rosters I found no non-ASCII name. Multi-word surnames keep their spaces (`SANDIN PELLIKKA`).
- What this means for the pools: store the IIHF `playerId` as the key. To match picks typed by humans, compare names after Unicode NFD, stripping combining marks and case-folding, on both sides. Check jersey `number` and `teamCode` too, so the same name on two teams can't be confused.
- Teams use IIHF three-letter codes (`CAN`, `SUI`, `GER`, `LAT`, `SVK`, `CZE`, …). These are not always ISO codes.

### Format, auth, limits, caching

- JSON (`application/json; charset=utf-8`), gzip. Errors come back as RFC 9110 problem+json (`{"title":"Not found","status":404}`).
- **No auth.** The API root and swagger paths return 401, so there are no public docs.
- **No rate-limit headers.** Ten back-to-back requests all returned 200.
- Caching: `cache-control: public, max-age=0, s-maxage=30, stale-while-revalidate=120, stale-if-error=600`. The CDN can serve data up to about 30 s old, and up to 2.5 min old while it revalidates. That is fine at 5-minute polling. **ETags work**: `If-None-Match` returns **304**, so polling a game that has not changed costs almost nothing.
- **CORS:** a request from an outside origin gets no `Access-Control-Allow-Origin`, and the response sets `cross-origin-resource-policy: same-origin`. **You must fetch from the server** (a cron job or server route), not from the browser. That fits the planned TypeScript site.

### ToS / risk

- The API is **undocumented and unofficial for outside use**. IIHF could change or lock it at any time. This front end is new: a Next.js rebuild whose 2027 pages use `/tournaments/2027/...` URLs. The old `realtime.iihf.com` host no longer resolves in DNS.
- iihf.com's Terms and Conditions (`https://www.iihf.com/terms-and-conditions`) allow viewing "small portions of the Content … only for personal informational purposes", and say you "may not store, modify, reproduce, transmit … (for commercial or non-commercial purposes) any portion of the Content … without prior IIHF written consent". Statistics are named as IIHF content. A private, non-commercial pool site polling every 5 minutes is low-volume and low-risk, but it is **not licensed**. If this ever goes public, ask `webmaster@iihf.com` for consent.
- **Polling etiquette:** use a lightweight User-Agent, poll only `inPlay` games, use ETags, and don't poll at all between game days.

### Not yet verified (can't be, before Dec 26)

- The exact payload while a game is `inPlay` (`statusText`, `playedMinutes`, whether events stream in mid-game). The bundle code expects all of these, but the first real check is game 1, **2026-12-26 12:00 MST (18:00 UTC)**.
- When the 781 rosters go live.

## 2. IIHF Hydra PDFs (fallback)

- `GET /game-center/tournaments/{t}/reports` lists official PDFs with version numbers, for example `https://stats.iihf.com/Hydra/781/IHM781000_08_4_1.pdf` (schedule, v4). For 757 the list includes team rosters (`C33`), team stats (`C84`), awards and, per game, the official game summaries.
- `stats.iihf.com` sits behind Cloudflare. The bare host returns 403 to `curl`, but **the PDF URL itself returned 200 `application/pdf`** with a browser User-Agent.
- These are official IIHF documents and the source of truth for corrections. But they are PDFs (you'd need `pdf-parse` or similar), they are versioned rather than live, and they have no status flag. Use them only if the JSON API breaks.

## 3. TSN / Bell Media (fallback for schedule and score only)

- TSN's World Juniors scores page calls `https://next-gen.sports.bellmedia.ca/v2/schedule/sports/hockey/leagues/iihf_juniors?brand=tsn&grouping=2026-12-26&lang=en&nbDaysOrWeeksToShow=1`, and also `.../leagueCalendar/...` and `.../event/hockey/iihf_juniors/{eventId}`. Each returns 200 to plain `curl` with no key.
- Data comes from `provider: "STATSCOM"` (STATS / Stats Perform). Events have ids like `3038867`, `status: "Pre-Game"`, `statusId: 1`, team names and `score`. The league calendar shows dates 2026-12-26 → 2027-01-05.
- Box scores and player stats come from a different host, `statsapi.sports.bellmedia.ca`, which needs an **`x-api-key` header** (seen in the widget bundle). They are not freely accessible. Player ids are STATS ids, not IIHF ids.
- The public schedule response had `cache-control: max-age=3600`. That cache may be long for live scores; I could not check how it behaves during a game.

## 4. Elite Prospects API: no

- `api.eliteprospects.com` without a valid key returns 401 `"Api Key didnt meet the requirements"`.
- Docs (`docs.api.eliteprospects.com/coverage`): the free plan covers "basic lookups for players, teams, and leagues, with a reduced set of fields". "Live and historical games, game logs" is a **paid add-on**. The license terms (`files.eliteprospects.com/EliteProspects_API_license_terms_v2.pdf`, from a search summary I did not read myself) say consumer use isn't allowed under any tier.
- It is useful later, maybe, for player bios or draft info. It is not usable as a live source.

## 5. API-Sports (API-Hockey): no

- Requests without a key are refused (`"Missing application key"`). The free tier is 100 requests/day. One WJC game day (4 games of about 2.5 h each, polled every 5 minutes) uses about 120 requests before any schedule calls, so the free tier is too small. I could not confirm WJC coverage or player-level stats (the site returned 403 to the fetcher).

## 6. ESPN hidden API: no WJC coverage

- `sports.core.api.espn.com/v2/sports/hockey/leagues?limit=100` lists only **7** hockey leagues: `hockey-world-cup`, `mens-college-hockey`, `nhl`, `olympics-mens-ice-hockey`, `olympics-womens-ice-hockey`, `pwhl`, `womens-college-hockey`.
- Guessed slugs (`world-junior-championship`, `iihf.wjc`) return `400 {"message":"Failed to get events endpoint."}`.

## 7. NHL API: no

- `api-web.nhle.com` serves NHL league games only (`/v1/schedule/now` → 307 to a dated NHL schedule). It has no IIHF events.

## Not checked or out of scope

- Hockey Canada's site and app, FlashScore/SofaScore (scraping; their ToS forbid it), and Sportradar and Stats Perform direct feeds (paid, enterprise).

## Sources

- IIHF Game Center API, called directly: `game-center-api.iihf.com/game-center/tournaments/{781,757}/...` (responses quoted above).
- iihf.com JS bundle (route templates, status enum, poll intervals, SignalR), read in a headless browser from `https://www.iihf.com/tournaments/2027/iihf-world-junior-championship-2027/games`.
- IIHF Terms and Conditions: https://www.iihf.com/terms-and-conditions
- TSN: https://www.tsn.ca/world-juniors/scores and `next-gen.sports.bellmedia.ca/v2/...`; widget bundle `widgets.sports.bellmedia.ca/js/sports/multi-league-scores/production/bmw-multi-league-scores.umd.js`.
- Elite Prospects API docs: https://docs.api.eliteprospects.com/coverage
- ESPN core API: `sports.core.api.espn.com/v2/sports/hockey/leagues`
- Tournament dates and venues: IIHF tournament 781 metadata (`startDate`/`endDate`/`venue`); https://www.nhl.com/news/2027-world-junior-championship-schedule-announced
