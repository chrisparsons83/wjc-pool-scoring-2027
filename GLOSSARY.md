# WJC Pool Scoring

Fantasy pools drafted on players from the IIHF World Junior Championship 2027, and the read-only site that shows how each pool stands.

## Language

**Pool**:
One fantasy league, lettered A–E, with its own managers and draft.
_Avoid_: League, group

**Pool format**:
The shape of a pool's draft. 8×8 (Pools A, B, C): 8 managers, 8 draft rounds, 5F/2D/1G. 10×10 (Pools D, E): 10 managers, 10 draft rounds, 6F/3D/1G, at most one player per country. A manager drafts in at most one pool of each format.
_Avoid_: Pool type

**Draft round**:
One pass through a pool's draft order, in which each manager makes one pick.
_Avoid_: Round (on its own)

**Manager**:
A person who drafts in a pool. The same person drafting in two pools is one manager with two rosters.
_Avoid_: Team, owner, drafter, entrant

**Handle**:
The name a manager goes by in one pool. The same manager's handle may be spelled differently in another pool.
_Avoid_: Username, owner

**Manager link**:
Which handles are one manager's, as the maintainer settles it by hand: it joins handles spelled differently or splits ones spelled the same, and can give the manager a display name.
_Avoid_: Override (that settles a player match), alias

**Organiser**:
The person who runs the pools and their drafts: tgmills.
_Avoid_: Commissioner, admin, owner

**Maintainer**:
The person who runs the site, and settles overrides and manager links by hand.
_Avoid_: Organiser, admin

**Roster**:
The players one manager drafted in one pool.
_Avoid_: Team, lineup

**Pick**:
One of a manager's draft selections in a pool, identified by its overall draft number. A roster is the manager's picks.
_Avoid_: Slot, selection

**Pick number**:
A pick's draft round and its place in that round, in the order picks were made: 2.04 is the fourth pick of the second draft round.
_Avoid_: Overall number (when showing a pick to a viewer)

**Draft board**:
A pool's picks laid out by manager and draft round, with managers in draft order.
_Avoid_: Draft grid, draft results

**Conflict**:
Two or more drafted rows in a sheet claiming one pick. None of them is scored until the sheet is fixed.

**Replacement**:
A pick changed to a different player before the first game. It keeps its draft number.
_Avoid_: Swap, substitution

**Player**:
A skater or goalie in the tournament, with a position of F (forward), D (defence), or G (goalie).
_Avoid_: Pick (a pick is the act; the player is the thing picked)

**Goaltending**:
A country's goalies taken together: what a G pick drafts. It scores the country's wins and shutouts, and any goal or assist by one of its goalies, whoever is in net. A listed pick is written "Team G Canada".
_Avoid_: Goalie (when meaning the pick)

**Country**:
A national team in the tournament.
_Avoid_: Team, nation

**Group**:
The five countries that play each other first in the tournament: Group A or Group B.
_Avoid_: Pool (a fantasy league), division

**Group table**:
A group's countries in the order IIHF ranks them, by their results in the group's completed games. It stays as it finished once the group's games are over.
_Avoid_: Standings (rosters ranked by total), pool play

**Game**:
One tournament match between two countries.
_Avoid_: Match

**Goal**:
A goal scored in a game's regulation or overtime, with up to two assists. Shootout goals aren't goals, though a shootout adds one to its winner's score.
_Avoid_: Scoring event, scoring play

**Stage**:
The part of the tournament a game belongs to: Group A, Group B, Relegation game, Quarterfinal, Semifinal, Bronze medal game, Gold medal game.
_Avoid_: Round, phase

**Shutout**:
A country allowing no goals in a game's regulation and overtime, even if its goalies split the game. A shootout goal doesn't break it.
_Avoid_: Clean sheet

**Total**:
The points a pick, a roster or a pool has scored: one for each goal, assist, win and shutout. A pool's is the sum of its rosters', so a player drafted in two pools counts in both.
_Avoid_: Score (a game has a score)

**Today**:
The part of a total from games on the current tournament day, which is a day in Mountain Time.

**Standings**:
Rosters ranked by total, equal totals sharing a rank. Each pool has its own.

**Leader**:
A roster ranked first, or tied for first, in standings or a combined ranking, once it has a total above 0.
_Avoid_: Winner

**Combined ranking**:
The standings of every roster in one pool format, ranked together.

**Left**:
How many of a roster's picks aren't eliminated. A pool's is the sum of its rosters'. It has no bearing on standings.

**Squad**:
The players IIHF lists for a country in the tournament. IIHF publishes each country's separately, shortly before the first game, and can add players to it during the tournament.
_Avoid_: Roster (a manager's picks), team, lineup

**Lineup**:
The players a country dresses for one game, chosen from its squad. IIHF publishes it shortly before the game starts.
_Avoid_: Roster (a manager's picks), squad (the whole tournament's players), active players

**Scratched**:
In a country's squad but not in its lineup for a game, whatever the reason. It says nothing about any other game. Goaltending is never scratched.
_Avoid_: Out (the tag on an eliminated pick or country), injured, inactive

**Games played**:
How many games a player or a country's goaltending has played in, counting one in progress. A pick's is that of whoever it drafted. A skater plays in a game when they're in their country's lineup for it, or have a point in it. Goaltending plays in all its country's games. A roster's is the sum of its picks'. It has no bearing on standings.
_Avoid_: Appearances, games (on its own)

**Unmatched**:
A skater pick with no IIHF player found for it, though its country's squad is published. It scores 0 until one is.
_Avoid_: Missing

**Awaiting squad**:
A skater pick with no IIHF player found for it because its country's squad isn't published yet. Nothing is wrong with it.
_Avoid_: Unmatched, pending

**Override**:
A match the maintainer settles by hand, from a sheet name and country to one IIHF player. It applies whatever the names say.
_Avoid_: Alias

**Eliminated**:
A country with no more games to play. A pick is eliminated when its country is.
_Avoid_: Out (except as the tag on an eliminated pick or country), dead, knocked out
