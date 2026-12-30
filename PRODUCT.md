# Product

This site shows how five fantasy pools on the 2027 World Junior Championship stand. It is named for tgmills, who organises the pools: "tgmills's World Juniors 2027 Pools", or "tgmills's WJC Pools" where space is tight. Terms are as [GLOSSARY.md](GLOSSARY.md) defines them, and the look is described in [DESIGN.md](DESIGN.md).

## Platform

web

## Who it's for

The managers in the five pools. They mostly open it on a phone during a game, to see where they stand, who scored for whom, and who is still playing.

## What it has to do

Answer those three questions quickly. The tables are dense and easy to scan, and that matters more than decoration. The site should have some character of its own and not look AI-made.

It is read-only and has no accounts.

## How it works

- Rosters come from the organiser's sheets, and game results from IIHF. An open page refreshes itself from a game's scheduled start until it's completed, and a game's own page from 2 hours before the start, when lineups are posted. So do a pool's draft board, its standings and its managers' pages while its draft is running. Coming back to a page brings it up to date at once.
- An open page highlights the figures that changed. Standings of a pool or format, manager pages and game pages also announce points scored: who scored, and for which managers. A pool's draft board announces picks as they're made.
- The tournament runs from December 26, 2026 to January 5, 2027, in Alberta. A tournament day is a day in Mountain Time. Times are shown in the viewer's own timezone.
- The server sends every viewer the same cached HTML, so anything that depends on their clock or screen is worked out in the browser.
- People arrive from a shared or saved link. The home address goes to the standings the viewer looked at last.
- There are standings and draft board pages for each pool, one schedule page, an All Pools page, a Countries page, a page for each country, a combined ranking for each pool format, a page for each game that covers all five pools, a page for each manager, and an unlisted `/check` page for the maintainer.
- There is one schedule for all the pools, reached from every pool's tabs and from All's. It says nothing about picks.
- A game page links to the games before and after it in the schedule. It lists every goal, newest first, with its scorer and assisters. Under them is everyone drafted from each country in any pool, once each, with what they've scored in the game and which managers have them. It shows who is scratched, and before the start says when a country's lineup isn't posted yet. The two countries at its top lead to their own pages.
- The Countries page, reached from All's tabs, has the two group tables as IIHF ranks them, and leads to each country's page. That lists the country's whole squad, drafted or not, with games played, goals and assists in the tournament and which managers have each player. Both refresh as the schedule does, and highlight changed figures without announcing anything.
- Handles appear as the sheets spell them. Player names have accents, so the font has to cover Latin Extended.
- IIHF and tournament logos aren't used.

## Accessibility

- Text meets WCAG AA contrast, including eliminated picks.
- Every control works from the keyboard and shows a focus outline.
- Where a page shows only a country's flag and code, screen readers get the full name.
- Flags are drawn images. Windows doesn't show emoji flags.
