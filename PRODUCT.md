# Product

Terms are as [GLOSSARY.md](GLOSSARY.md) defines them. How the site looks is in [DESIGN.md](DESIGN.md).

## Platform

web

## Users

The Managers in five fantasy Pools on the 2027 World Junior Championship.

They mostly open the site on a phone during a Game, to see:

- where they stand,
- who scored for whom,
- and who is still playing.

## Product Purpose

A read-only site that shows how each Pool stands. It succeeds when a Manager can answer those three questions at a glance, without waiting or working anything out.

## Operating Context

- The tournament runs from December 26, 2026 to January 5, 2027, in Alberta. Its days are Mountain Time days, and times are shown in the viewer's own timezone.
- Pages are reached from a shared link or a saved one. The home address goes to the standings viewed last.
- Rosters come from the organiser's sheets, and Game results from IIHF. A page with a Game in play refreshes itself.

## Capabilities and Constraints

- Read-only, with no accounts. Nothing a viewer does changes what anyone else sees.
- The server's HTML is the same for every viewer and is cached. Anything that depends on the viewer (their clock, their screen) is settled in the browser.
- Pages: each Pool's standings, schedule and Game pages; All Pools; a combined ranking for each Pool format; a Manager's page; and `/check`, the organiser's unlisted page.
- A sheet's Handle is shown as the sheet spells it. Player names carry accents, so the type has to cover Latin Extended.

## Brand Commitments

- The look has character and doesn't read as AI-made.
- No IIHF or tournament logos.

## Product Principles

1. **The table is the product.** Dense, quick-to-scan tables matter more than decoration.
2. **Phone first, mid-Game.** A change has to work one-handed on a small screen before it works anywhere else.
3. **Character, not template.** The site should look like it was made for this tournament.
4. **Say what's happening now.** Games in play and today are told apart from everything already settled.

## Accessibility & Inclusion

- Text meets WCAG AA contrast, eliminated Picks included.
- Every control can be reached and used by keyboard, with a visible focus outline.
- A screen reader gets a Country's full name wherever the page shows only its flag and code.
- Flags are drawn, never emoji, which Windows doesn't show.
