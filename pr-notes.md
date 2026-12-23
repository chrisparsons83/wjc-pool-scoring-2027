# PR notes for #52 (Closes #52)

This runs Impeccable 4.13.20's critique, audit and detector over the site, fixes the serious findings, adds PRODUCT.md and DESIGN.md, and rewords text that read as AI-written. Impeccable was installed with `--no-hooks` into a throwaway copy outside the repo, and nothing it installs is committed. axe-core was run for the accessibility checks and isn't committed either.

## Results

| | Before (7cddbac) | After |
| --- | --- | --- |
| Critique, design health | 25/36 | 27/36 |
| Audit health | 16/20 | 17/20 |
| Detector on `src/` | 0 findings | 0 findings |
| Detector on the running site | 10 findings in 88 scans | 0 findings in 98 page snapshots |
| axe-core rules failing | 2 | 1 |

- The critique ran in one context, not the two sub-agents it expects. The design review was written before the detector ran.
- The "after" scores come from the same reviewer who made the fixes. They were given before the rewording and not redone.
- The first round of scans covered 11 pages in four tournament states at 390 and 1280px; the 404 page couldn't be scanned. The snapshots cover it, the server error page and open rosters.

Audit, before and after: accessibility 3 and 3, performance 4 and 4, theming 3 and 3, responsive 2 and 3, integrity 4 and 4.

## Impeccable fixes

There were no P0 findings.

- **P1:** on phones, figures were hidden under the pinned Total. "Left" was cut mid-digit at 390px, and "Today" was hidden on the 8×8 combined ranking. Every standings table now fits at 390px, and all but the 8×8 ranking at 360px. Handles, column headings and padding are slightly smaller on phones to make this fit.
- **P1:** at 200% text size the page scrolled sideways and the pinned columns left the figures almost no room. The pool switcher and tabs now wrap, and nothing is pinned in a table that narrow.

Smaller ones: the 404 page links to the standings, a server error shows our own page, `/check`'s table scrolls by keyboard, pool chips are at least 24px, and two spacing faults are gone.

## Rewording

The detector didn't flag these; they come from reading the site through.

- Glossary terms take no capital mid-sentence ("4 of 8 picks left"), including on the link preview image.
- "1 of 1 pick left" is singular. A game with sides still to be decided shows no pick count instead of "– picks".
- Commas replace the middle dots, and "|" separates the site name in browser tab titles.
- The arrow after "Also in Pool E" is gone.
- On the game page the stage ("Group B") is below the matchup, not a label above it.
- The error heading is "This page didn't load".
- PRODUCT.md and DESIGN.md are in plain language. DESIGN.md has a new section on wording.

## Left unfixed

| Rating | Finding | Why |
| --- | --- | --- |
| P2 | On touch, nothing shows that live games and schedule rows are links | Needs a style decision |
| P2 | The 8×8 combined ranking scrolls 27px at 360px | #50 has a wide table scroll inside itself with Rank, Manager and Total pinned |
| P3 | Three games in play push the standings down about 150px on phones | |
| P3 | The full header takes about half of an 800px-high desktop window | #50's approved mock-up |
| P3 | The backing behind a page title cuts into the artwork on phones | #50 says artwork never runs behind text |
| P3 | The bar under the header is outside any landmark (axe) | |
| P3 | The puck colours and theme colour are written out, not variables | |

## Screenshots

Scores and stats are made up.

![Standings on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/phone-standings.png)
![More standings on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/phone-other-standings.png)
![Schedule, page not found and server error on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/phone-schedule-notfound-error.png)
![Game and check pages on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/phone-game-check.png)
![Desktop](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/desktop.png)
![Link preview](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/77c3c2189ffee5cc11c8ff801763166f8f0f96d6/link-preview.png)

## Checks

`npm run typecheck`, `npm test` (188) and `npm run build` pass. No page scrolls sideways at 360, 390, 768, 900, 1024 or 1920px. At 390×844 with a game in play, the first standings row ends at 396px. Tested in Chromium only. The CSS fixes have no automated test, as the repo has no browser tests. The ticket named no test seams, so tests are at the page rendering the repo already uses.
