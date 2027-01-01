---
name: WJC Pool Scoring
description: Style tokens for the WJC pool scoring site.
colors:
  ground: "#10292f"
  ink: "#fff6f6"
  red: "#db1a1a"
  aqua: "#8cc7c4"
  teal: "#2c687b"
  line: "#3d6974"
  drill-in: "#163740"
  dimmed: "#b3b4b6"
  forward: "#a8385a"
  defence: "#2f6b3f"
  goaltending: "#34589c"
  puck: "#05161b"
  puck-top: "#1f4a56"
typography:
  display:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "7.2rem"
    fontWeight: 850
    lineHeight: 0.86
    letterSpacing: "-0.03em"
    fontVariation: "'wdth' 122"
  title:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.1rem"
    fontWeight: 850
    letterSpacing: "-0.03em"
    fontVariation: "'wdth' 122"
  body:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 450
    lineHeight: 1.35
    fontVariation: "'wdth' 88"
  figure:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1rem"
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 78"
  total:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "-0.03em"
    fontVariation: "'wdth' 105"
  label:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    fontVariation: "'wdth' 75"
  display-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "3.2rem"
  strip-title:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "2.75rem"
  format-heading:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "2.5rem"
  leader-total:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "2.25rem"
  format-heading-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "2rem"
  leader-total-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.75rem"
  game-title:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.6rem"
  strip-title-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.5rem"
  game-title-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.35rem"
  pool-heading:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.3rem"
  page-title:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "2rem"
  page-title-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.875rem"
  total-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.2rem"
  switcher:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.15rem"
  matchup:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "1.05rem"
  body-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "0.9375rem"
  also-in:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "0.9rem"
  small:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "0.875rem"
  label-phone:
    fontFamily: "Archivo, Arial, sans-serif"
    fontSize: "0.75rem"
rounded:
  none: "0px"
components:
  live-tag:
    backgroundColor: "{colors.red}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.1rem 0.4rem"
  bar:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.ink}"
  leader-row:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.ink}"
  highlight:
    backgroundColor: "{colors.aqua}"
    textColor: "{colors.ground}"
  toast:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
  tooltip:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0.75rem"
  switcher-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
---

# Design

How the site looks as built. Terms are as [GLOSSARY.md](GLOSSARY.md) defines them, and who it's for is in [PRODUCT.md](PRODUCT.md). Exact values live in `src/styles.css`.

## Overview

The style is called "Programme, night". It takes after a printed programme from a 1970s or 1980s World Championship, on a dark ground: flat colour, square corners, wide heavy headings and ruled tables. The one piece of artwork is a set of crossing stripes, like skate tracks, with a puck.

It is dark for everyone. There is no light version and no theme picker.

## Colours

| Variable | Value | Used for |
| --- | --- | --- |
| `--ground` | `#10292f` | The page and pinned table cells |
| `--ink` | `#fff6f6` | Text, heavy rules, the current pool in the switcher, the frames of the panel and the selected row |
| `--red` | `#db1a1a` | Things happening now, and one set of stripes in the artwork |
| `--aqua` (`--quiet`) | `#8cc7c4` | Secondary text, column headings, focus outlines, the underlines of the two sides in a link to a game page and of a link to a country's page, a stripe in the artwork, the fill behind a figure that has just changed, and the fill of a ticked checkbox |
| `--teal` | `#2c687b` | The bar under the header, pool headings, the leader's row, the panel's header, toasts, tooltips |
| `--line` | `#3d6974` | Lines between rows |
| `--drill-in` | teal 22% over ground | An expanded roster |
| `--dimmed` | ink 68% over ground | An eliminated pick, an eliminated country in a group table, or a scratched player on a game page |

The draft board fills each pick by position, with ink text throughout, as aqua isn't readable on these. They are for the draft board only: position letters in pick lists stay aqua.

| Variable | Value | Position | Ink contrast |
| --- | --- | --- | --- |
| `--forward` | `#a8385a` | F | 5.9:1 |
| `--defence` | `#2f6b3f` | D | 6.0:1 |
| `--goaltending` | `#34589c` | G | 6.5:1 |

The puck has two dark colours of its own, `#05161b` and `#1f4a56`.

Red means "happening now". Apart from the artwork and flags, it appears only on Live tags and on today's date in the schedule. Don't use it for warnings, errors, headings or highlights.

Red and teal are too dim for text on the ground (3.0:1 and 2.4:1), so use them as backgrounds with ink text (4.7:1 and 5.9:1). Ink on the ground is 14:1, aqua on the ground 8:1 (and the ground on aqua, for a highlight), and a dimmed pick or player at least 6:1.

## Type

Everything is set in Archivo, with Arial as the fallback. It is a variable font (weight 100 to 900, width 62% to 125%), served by the site itself in Latin and Latin Extended. Different widths do the job of a second typeface.

| Text | Width | Weight | Size (phones in brackets) |
| --- | --- | --- | --- |
| Full header title | 122% | 850 | 7.2rem (3.2rem), line height 0.86. "Pool" sits above the letter at half size |
| Strip header title | 122% | 850 | 2.75rem (1.5rem) |
| "8×8" and "10×10" on All Pools | 122% | 850 | 2.5rem (2rem) |
| The roster panel's handle | 122% | 850 | 2.25rem |
| Page not found, server error and `/check` titles | 122% | 850 | The browser's own for a top heading, 2rem (1.875rem) |
| Other headings | 122% | 850 | 1rem to 1.6rem |
| Tabs | 122% (100% on phones) | 850 | 1rem (0.875rem) |
| Total | 105% | 850 | 1.5rem (1.2rem). The leader's is 2.25rem (1.75rem) |
| Handle | 88% | 720 | 1.1rem (0.9375rem) |
| Body | 88% | 450 | 1rem (0.9375rem), line height 1.35 |
| A country's place in its group, on its page | 88% | 700 | 1.1rem |
| Ranks and country names in a group table | 88% | 700 | As body. Pts is 800 |
| Managers in a game or country page's A to E columns | 88%, or 78% below 1200px | 450 | 1rem, or 0.875rem below 1200px. The pick number under each is 78% and 0.8125rem, in aqua |
| Matchups, "Also in", the lines under the header's title, game states | 88% | varies | 1.05rem, 0.9rem or 0.875rem |
| Toasts | 88% | 450, the player's name 720 | As body |
| Tooltips | 88% | 450 | 0.875rem, line height 1.35 |
| Handles over the draft board | 75% | 720 | 0.875rem |
| Draft round numbers beside the draft board | 75% | 700 | 1rem, in aqua |
| Player on the draft board | 78% | 700 | 0.9375rem, line height 1.2 |
| Other text in a draft board cell | 78% | as body, points 800 | 0.8125rem |
| Numbers in columns | 78% | as body | Tabular figures, right-aligned |
| Column headings | 75% | 500 | 0.8125rem, in aqua. In standings tables on phones, 70% and 0.75rem |

"Phones" means up to 40rem wide. Between 900px and 1199px, padding is tighter and All Pools drops to 0.9rem handles and 1.2rem totals (1.6rem for the leader), so three pools, a table and a panel, or a manager's two rosters, still fit.

The list at the top of this file has every size in use. Add a new one there before using it.

In CSS, `body` sets family, size and width one at a time. With the `font` shorthand, the build folds the width into it, where a percentage isn't valid.

## Layout

### Below 900px

One column, at most 40rem, with a 1rem gutter (0.75rem on phones). On phones, standings tables and the teal pool names above them run through the gutter to both screen edges, with their text still in line with the page title. Roster rows start closed and expand in place. The pool switcher and tabs wrap if enlarged text makes them too wide.

A wide table scrolls inside its own box, so the page never scrolls sideways. In standings tables with expanding rows, Rank, Manager and Total stay pinned while the columns between them scroll. All Pools tables and a game's tables of players scroll as a whole. Phone spacing is tight enough that a pool's standings fit at 360px without scrolling, with the Left column and games in progress in GP in an 8×8 pool. To manage that, the Rank column is narrower in tables with no Pool column, and the figures between Manager and Total are closer. In a pool's standings they open out as a phone gets wider than 360px, up to the usual 0.5rem a side at 464px. The combined rankings are wider, and fit at 390px. At 360px the 8×8 one scrolls, by a few pixels without Left, and the 10×10 one, which has neither GP nor Left, fits. Lists of picks fit at every width. A handle wraps between words only when its table is short of room, and the expand triangle stays after its last word. If text is enlarged so far that the pinned columns would fill the table, nothing is pinned. Enlarged that far, a schedule row stacks, and a country's name may wrap under its flag.

The first and last cells of a standings row, and of a roster's rows, have 0.75rem of space at the table's edge at every width, so text stays clear of the leader's fill and the selected row's frame. The columns between are set closer. In an expanded roster or the panel, "Out" or a pick's Live tag can drop under a long name so the table fits.

A game page has links to the games before and after it, its summary, its goals, then the players drafted from one country at a time, chosen by two buttons. It opens on the country the matchup names first. Under each player is a line of who drafted them, and a "Show managers" checkbox under the buttons hides or shows that line for both countries. It starts ticked on every visit, and automatic refreshes leave it and the chosen country alone.

The draft board is the same grid at every width: managers across the top in draft order, draft rounds down the side, 8 by 8 or 10 by 10. Columns are at least 7rem wide and share any width left over. When it doesn't fit, it scrolls inside its own box, with the draft round's number pinned on the left. The box takes focus, so it can be scrolled from the keyboard.

The Countries page has Group A's table above Group B's. Up to 40rem wide they leave out GF and GA, so that every country's full name fits at 360px, though "Out" may drop under a long one.

A country page is one table under the country's place in its group, with a line of who drafted each player under their name and the same "Show managers" checkbox as a game page, above the table. Both fit at 360px without scrolling.

### From 900px

900px is the only width where the layout changes. Content can be up to 85rem (1360px) wide, with a gutter of `clamp(1rem, 3vw, 2.5rem)`.

| Page | Arrangement |
| --- | --- |
| Pool standings and combined rankings | Table on the left, one roster in a panel on the right. The panel stays in view and scrolls on its own. Selecting a row fills it, and rows don't expand. Between 900 and 1199px the panel gets a little more of the width than it does from 1200px. At 900px with Left showing, the 8×8 combined ranking scrolls by a few pixels |
| All Pools | Pools A, B and C in one row, D and E in the next |
| Draft board | As below 900px. Both formats fit at 1280px without scrolling |
| Schedule | Days in columns, in date order across then down |
| Game | Previous and next links, summary, goals, then the two countries' tables, one above the other, all across the full width. Each table is headed with its country's flag and name, and has a column for each pool, A to E, after Pts |
| Countries | The two group tables side by side, with every column |
| Country | One table across the full width, with a column for each pool, A to E, after Pts, and no checkbox |
| Manager | Rosters side by side. A single roster takes the full width |
| `/check` | Only the tables get wider |

The server's HTML is the same for everyone, so CSS alone chooses the layout. In pool standings and combined rankings, each row has a button that expands it and a button that selects it, and the one not in use is `display: none`, which also hides it from keyboards and screen readers. A manager's rows only expand, and All Pools rows do neither. A game page hides things the same way, and a country page its line of managers, checkbox and A to E columns. Below 900px that's the country not chosen, the A to E columns and, when "Show managers" is unticked, the line of managers. From 900px it's the country buttons, the checkbox and that line, and both tables show with all their managers, whatever was chosen.

## Header and artwork

The code is in `src/ui/page-header.tsx` and `src/ui/header-artwork.tsx`. The header has the pool switcher, the page name, "tgmills's World Juniors 2027 Pools" as plain text and how old the data is. That's how long since IIHF last answered about games, except on a draft board before the first game, where it's how long since that pool's sheets were last read. The line is left out until there has been one. The All pages have tabs for Pools, 8×8, 10×10, Schedule and Countries, which fit on one line on a phone 360px wide or more. On a narrower screen, or with enlarged text, they can wrap. There is one schedule, at `/schedule`, under All's header. A pool page's Schedule tab opens it, so it leaves the pool. A game page is under All with the Schedule tab lit, which leads back to `/schedule`, and is titled "Game 1". A country page is under All in the same way, with the Countries tab lit, and is titled with the country's full name. Under the header, a teal bar holds the tabs and any games in play, or says when the first game starts.

The artwork is two sets of three stripes (all red; teal, aqua, teal) that cross, ending at a puck. It is an inline SVG on the right, hidden from screen readers. On phones it starts 8.75rem from the left and can run off the edge. Text that reaches it has a ground-coloured backing, as the line with the site's name does on phones.

| Header | Height | Pages |
| --- | --- | --- |
| Full | at least 20.625rem (12.4rem on phones) | Pool standings, All Pools |
| Strip | as tall as its text | Schedule, Countries, country, draft board, game, manager, combined rankings |
| None | | `/check`, page not found, server error |

The link preview in `src/ui/icon/` uses the same stripes and puck, with "tgmills's" above "World Juniors 2027 Pools". The browser and touch icons are a simpler drawing of them: one red stripe, one aqua, and a puck outlined in ink with a teal top.

## Flags

SVGs in `src/ui/flags/`, one per country, 1.125 by 0.75rem, used through `src/ui/country.tsx` and hidden from screen readers.

- Pick lists, the draft board and live games show the flag and IIHF code (SUI), and give screen readers the full country name.
- The schedule, game pages and group tables show the flag and full name, except in the goals list, which has the flag and code beside each goal.
- A side that isn't decided yet ("QF", "A5") has no flag.

A new country needs an entry in `COUNTRIES`, an SVG and a `.flag-XXX` rule.

## Leader's highlight

A leader's row is filled teal, is a little taller and has a larger total. Everyone tied for first gets it, in pool standings, All Pools and combined rankings. Nobody gets it while the highest total is 0. The rule is in `src/pools/leader.ts`, and tables should call it.

From 900px, the selected row has a 3px ink frame, which stays visible on the leader's teal.

## When figures change

An open page compares each new read of its data with what it was showing. The first load and moving to another page show nothing. What counts as a change is in `src/changes/changes.ts`, and what a toast says is in `src/changes/scoring-toasts.ts` for points and `src/changes/pick-toasts.ts` for picks.

### Highlight

A figure that changed, up or down, turns solid aqua with ground-coloured text. It comes on at once, holds for 10 seconds and fades over 0.6. Changing again starts the 10 seconds again. The number itself doesn't animate.

- In a table the figure's whole cell is filled, not its row. Elsewhere the fill sits close around the figure: a game's score, the total at the top of the roster panel and the points on the draft board.
- On the draft board, a pick newly filled or replaced has its whole cell filled.
- It covers the leader's teal, pinned cells and the position fills.
- Today is highlighted only when that roster's total changed too, so its reset at midnight isn't.
- On the Countries page it's any figure of a group table but rank and GP, and on a country page any of a row's G, A, W, SO and Pts.
- Rank, Left, GP, a game's period, the age of the data and anything on the page for the first time are never highlighted. A change in GP is never announced either, as nearly every roster's changes when a game starts.

### Row movement

From 900px, rows in pool standings, combined rankings and All Pools slide to their new places in half a second. Below 900px they jump. The selected roster, open rosters and scroll position stay as they were.

### Toasts

Pool standings, combined rankings, manager pages and game pages announce points scored: "**Gavin McKenna** 2 goals and 1 assist, +3 for chrisp". There is one for each player, or country's goaltending, whichever rosters on the page have them. On a game page that's both countries and all five pools. "+3" is what each of those rosters gained. The biggest gain comes first.

The draft board announces picks as they're made: "**Gavin McKenna** picked by chrisp, 2.04", or "**Team G Canada** picked by tgmills, 1.03". There is one for each pick, naming whoever has it, even in another manager's column. A pick is made when its cell had no player, undrafted or in conflict, and now has one. One that changes to another player isn't announced, as the site can't always tell a replacement from a correction, and nor is one withdrawn or newly in conflict. The latest pick comes first. A board that has only just appeared announces nothing, and the draft board never announces points. The Countries page and country pages announce nothing.

Three show at most, then a line that counts the rest ("and 17 more"). A new batch takes the place of the one showing. A screen reader calls the list "Points scored" or "Picks made".

They are flat teal boxes with ink text and a 2px ink border, along the bottom of the screen on phones and at the bottom right, 24rem wide, from 900px. They slide up, stay for 8 seconds and have a "Close" button each, which a screen reader calls "Close Gavin McKenna", or with the rest of the toast too where two share a name. Hovering over one, or focusing it, keeps them all open. They never take focus, and a screen reader is told of them politely. Highlights aren't announced.

### Time and motion

The 10 and 8 seconds count only while the page is visible. With `prefers-reduced-motion`, highlights switch off without fading, rows jump and toasts appear in place.

## Other parts

- Each pool's table on All Pools ends with a "Pool total" row: the sum of its rosters' Today and Total, and Left in an 8×8 Pool. It has a 3px ink rule above it, no fill and no rank, its label is weighted like a handle, and its total is the size of an ordinary roster's. It is never a leader's row and doesn't move when rows do. Its Total and Today are highlighted by the same rules as a roster's. No other page has it.
- Surfaces are flat. There are no drop shadows. The selected row's frame is an inset `box-shadow` because a border would shift the pinned cells.
- Borders are 3px ink under the column headings of standings and group tables and day names, above the Pool total row on All Pools and around the panel, 2px around switcher buttons, country buttons, pool chips, toasts and tooltips, and 1px `--line` between rows and under the headings of pick lists and `/check`.
- The Live tag is ink on red. On a game it's followed by the period, and after a pick's name it stands alone at 0.8125rem, as "Out" does. A live game in the bar links to its game page, on every page with a bar. A game's own page leaves itself out.
- A link to a game page, in the bar or on the schedule, has a 1px aqua underline under its two country names or codes, and nothing else in it is underlined. On hover the underline is 2px ink.
- A link to a country's page is its flag and full name, underlined the same way, and it's only in a group table and in a game page's summary, at every width. A side of the summary that isn't decided yet isn't a link, and nor are the names in the bar and on the schedule, as each of those is part of a link to its game.
- A group table is headed "Group A" and has rank, country, GP, W, OTW, OTL, L, GF, GA and Pts, in IIHF's order. An eliminated country's row is dimmed, with "Out" after its name. The tables stay after the group games. With none stored, the page says "No group tables yet."
- A country page starts with its place, "2nd in Group B", left out while there's no group table, then "Out" if it's eliminated. Its rows are never dimmed for that. While there's no squad it says "Squad not published yet."
  - Columns are Pos, Player, GP, G, A, W, SO and Pts, for the whole tournament, then who drafted them, as on a game page. An undrafted player has no line of managers, a dash (–) in every pool's column, and IIHF's name in ordinary case.
  - Rows are the squad's skaters, by points, then F, D, then name; drafted skaters who aren't in the squad, in the same order; the goaltending, "Team G Canada", drafted or not; then the squad's goalies, by points, then name.
  - A goalie has only G, A and Pts, which the goaltending row counts too. GP, W, SO and who drafted them are dashes (–), as IIHF counts a backup as having played.
  - It says nothing about being scratched or in a game now.
- A schedule row has the matchup, the game's state and its stage, and nothing about picks.
- A game page's main content starts with a row, above the score and at every width: "Previous game" on the left and "Next game" on the right, in the order the schedule lists games. They are plain underlined links, at least 2.75rem tall, with no matchup, number, arrow or icon. The first game has only "Next game", still on the right, and the last only "Previous game", with nothing in place of the other. A screen reader calls the row "Previous and next games".
- A roster starts with a narrow "Pick" column, right-aligned in aqua, with the pick number (2.04). Then every pick list has a narrow "Pos" column, with the position in aqua, centred both ways, and the player's name. A roster has flag and code next, then GP, and every list then has G, A, W, SO and Pts. A dash marks a column that doesn't apply (–), which is only a skater's W and SO, or a number that isn't known because the pick is unmatched (—). An eliminated pick is dimmed and tagged "Out". One in a game right now has the Live tag after the name, in the same place. The tag isn't a link, and it coming or going isn't highlighted or announced. An unmatched one says "not matched". One awaiting its squad looks like any other pick, with 0s and no tag.
- Left is how many of a roster's picks aren't eliminated. It first appears once a country is eliminated. It's in the standings of 8×8 pools, the 8×8 combined ranking, the tables on All Pools (the Pool total row included), the summary of a roster on a manager page, and the roster panel as ", 5 of 8 picks left", all for an 8×8 pool only. The standings of 10×10 pools and the 10×10 combined ranking, the 10×10 tables on All Pools and their Pool total rows, the summary of a 10×10 roster on a manager page, and the roster panel all leave it out: a 10×10 roster has one pick from each country, so every roster's count is the same and tells a viewer nothing. It depends on the pool format, not on whether the counts happen to match, so a 10×10 roster with a missing or conflicting pick still shows no Left. Eliminated picks are still dimmed and tagged "Out" in rosters and on the draft board in every pool.
- GP is games played. It's on country pages, group tables (where it counts only completed games), the standings of 8×8 pools, the 8×8 combined ranking and every list of a roster's picks in every pool, as the first of the figures, just before G. The standings of 10×10 pools and the 10×10 combined ranking leave it out: a 10×10 roster has one pick from each country, so nearly every roster's is the same. A single pick's still varies. It's "3" on one line. In standings, while any roster in the table has a pick in a game, every row also has how many of its picks are in one, "3 (1)" or "3 (0)", which a screen reader gets as "3, 1 in progress". When none has, no row does. Lists of picks have only the number, as the Live tag marks the picks in a game. An unmatched pick has a dash (—) and one awaiting its squad 0. All Pools, the draft board, game pages and the summary of a roster on a manager page don't have it.
- Every GP heading has a tooltip, whether or not a game is in progress. The heading reads "GP" with a dotted underline, and the numbers under it do nothing of their own. In standings it says "Games played. The number in parentheses is how many picks are in a game right now.", in a list of picks and on a country page "Games played.", and in a group table "Games played, not counting one in progress."
  - It opens on a tap or click, when a mouse is over the heading and on keyboard focus. It closes on a tap elsewhere, on Escape, and when the pointer or focus leaves. A second tap leaves it open. A mouse has 0.3s after leaving before it closes, so the pointer can move onto it from any angle.
  - It's a flat teal box with ink text and a 2px ink border, at most 16rem wide, centred under the heading, or over it at the foot of the screen, and kept within the screen's sides. It follows its heading when the page scrolls, and closes once the heading has left the screen. It's in front of everything, so scrolling boxes and pinned columns don't cut it off.
  - The heading's target is larger than its letters, without widening the column. A screen reader gets the column as "GP" and the text as the button's description. The code is in `src/ui/tip-heading.tsx`.
- A game page's tables have a row for each player drafted in any pool, or country's goaltending, spelled as the first pool to draft them has it. They have no Pick or country column. Rows go by points in the game, then F, D, G, then how many pools drafted the player, then name. Scratched players come after everyone else from their country, in that same order.
  - Below 900px, the line of managers is in aqua at 0.8125rem: "**A** tgmills 1.08, **B** zodiac 2.01", in pool order, leaving out pools where nobody has the player. It wraps between entries, and inside one only when it doesn't fit on a line.
  - From 900px, each pool's column has the manager's handle with the pick number under it, or a dash (–) where nobody has the player. Its heading is the letter, and screen readers get "Pool A".
  - A scratched player's row is dimmed as an eliminated pick's is, with "Scratched" on a line of its own under the name, in the style of "Out". Below 900px it's above the line of managers. A player becoming scratched, or stopping being, isn't highlighted or announced. One with a point in the game isn't shown as scratched, even if the lineup leaves them out.
  - Until the game starts, a country whose lineup isn't posted says "Lineup not posted yet." above its table. Each country is judged separately.
  - A country nobody drafted from says "No players drafted from Latvia."
- The goals list has two lines to a goal, newest first, with a 1px `--line` rule above the list and under each goal. The first line has the score after it (weight 800), flag and code, and the scorer (weight 720). The second, in aqua at 0.875rem, has the period, the time into it and any assists. It names no managers. A shootout's winner is a line of its own at the top, with the country's full name and no flag. New goals aren't highlighted.
- The country buttons share the full width, joined like the pool switcher's boxes, with the chosen one filled ink. They have the flag and full name, in body type at weight 700, and are at least 2.75rem tall. The "Show managers" row under them is as tall, and its box is 1.25rem and square, with an ink outline, or an aqua fill and a ground-coloured tick when ticked.
- Goaltending is listed as "Team G Canada", with the full country name.
- A draft board cell has the pick number, then the player's name. Its last line has flag, code and position letter on the left and points on the right, and sits on the cell's bottom edge however tall the row is. Cells are 3px apart. One without a fill has a 1px `--line` outline.
  - Not picked yet: outlined, with only its pick number.
  - Eliminated: outlined and dimmed, with "Out" at the top right.
  - In conflict: outlined, with "claimed twice" and no player.
  - Unmatched: filled, with a dash (—) for points.
  - Picked by someone other than the column's manager: filled, with "picked by" and the handle under the name.
- `/check` names the countries whose squads aren't published, then lists each player who needs attention once, in two tables: "Check the name" (with suggestions) and "Probably cut" (without). Each says what to do about it above the table. A list with nobody in it isn't shown.
- The pool switcher is a row of boxed letters, with the current one filled ink. The current tab is filled with the ground colour.
- Focus is a 3px aqua outline, 2px out from the control.
- Screen readers get words for anything drawn: flags, codes and the expand triangle.

## Wording

- Write as a person would say it. Glossary words take a capital only where English would give them one ("4 of 8 picks left", but "Pool A" and "All Pools").
- Count properly ("1 pick", "2 picks"), and leave a count out when there isn't one yet.
- Join items with commas. Don't use middle dots or typed arrows.
- Don't put a small label above a heading.
- Say what went wrong in particular terms ("This page didn't load"), not "Something went wrong".

## What to avoid

- Rounded corners, shadows, gradients (flags aside), blur, glows and cards.
- A light theme or theme picker.
- Red or teal text on the ground.
- Artwork behind text or controls.
- A second typeface, an icon set where a word would do, emoji flags, IIHF or tournament logos.
- Anything loaded from another host.
- Rows of big-number tiles, coloured bars down the side of boxes and gradient text, which make a site look AI-made.
- A header so tall that the first row of a pool's standings falls below a 390 by 844 screen with one game in play.

Check layout changes at 360, 390, 900 and 1280px wide.
