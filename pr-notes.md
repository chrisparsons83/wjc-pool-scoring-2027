# PR notes for #52 (Closes #52)

Impeccable 4.13.20, installed with `--no-hooks` into a throwaway copy outside the repo. Nothing it installs is committed.
axe-core was run too, for the audit's accessibility checks; it isn't part of Impeccable and isn't committed.

## Results

| | Before (7cddbac) | After |
| --- | --- | --- |
| Critique, design health | 25/36, Good | 27/36, Good |
| Audit health | 16/20, Good | 17/20, Good |
| Detector, `src/` | 0 | 0 |
| Detector, rendered (88 scans) | 10 (straggler 6, cramped-padding 4) | 0 |
| axe-core rules failing | 2 | 1 |

- The critique is degraded: one context, not two sub-agents. The design review was written before the detector ran. The "after" scores are by the same reviewer who made the fixes.
- Rendered scans: 11 pages x before the first Game, one Game in play, three in play, Countries eliminated x 390 and 1280px. The 404 page can't be scanned (error status), so 80 of the 88 produced results.

Audit dimensions (before -> after): Accessibility 3 -> 3, Performance 4 -> 4, Theming 3 -> 3, Responsive 2 -> 3, Integrity 4 -> 4.
Critique heuristics that moved: recognition 2 -> 3, error recovery 2 -> 3.

## Fixed

No P0 findings.

- **P1** Phone standings hid figures under the pinned Total (Left cut mid-digit at 390px; all of Today hidden on the 8x8 combined ranking). Every standings table now fits at 390px, and at 360px except the 8x8 ranking.
- **P1** At 200% text the page scrolled sideways and the pinned columns left the figures almost no room. The switcher and tabs wrap, and nothing is pinned in a table that narrow.

Trivial P2 and P3 fixed: the 404 page links to the standings; a server failure shows our own page instead of the router's "Show Error" box; `/check`'s table scrolls by keyboard; Pool chip is at least 24px; today's heading padding; the "PST." straggler.

## Left unfixed

| Rating | Finding | Why |
| --- | --- | --- |
| P2 | Live Game lines and schedule rows show nothing on touch to say they're links | A style choice, not a one-liner |
| P2 | 8x8 combined ranking still scrolls 27px at 360px | Kept: #50 has a wide table scroll inside itself with Rank, Manager and Total pinned |
| P3 | Three Games in play push the standings down about 150px on phones | |
| P3 | Desktop full header takes about half of an 800px window | Kept: #50's approved mock-up |
| P3 | The strip title's ground backing cuts into the artwork on phones | Kept: #50 says artwork never runs behind text |
| P3 | "– picks" on an undecided Game reads like a typo | |
| P3 | The bar under the header is outside any landmark (axe) | |
| P3 | Puck colours and theme-color are literals, not tokens | |

## Screenshots (push `screenshots/52` first)

![Standings on phones, before and after](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/b93f5b1868b6cee2f0337b807027290478902f32/phone-standings.png)
![More standings on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/b93f5b1868b6cee2f0337b807027290478902f32/phone-other-standings.png)
![Schedule, not found and server error on phones](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/b93f5b1868b6cee2f0337b807027290478902f32/phone-schedule-notfound-error.png)
![Desktop](https://raw.githubusercontent.com/chrisparsons83/wjc-pool-scoring-2027/b93f5b1868b6cee2f0337b807027290478902f32/desktop.png)

Scores and stats are made up.

## Checks

`npm run typecheck`, `npm test` (187) and `npm run build` pass. No sideways scroll in 264 loads at 360, 390, 768, 900, 1024 and 1920px. At 390x844 with a Game in play, the first standings row ends at 396px. Chromium only.

Tests are at the page-rendering seam the repo already uses; the ticket named none. The CSS fixes have no automated test, as the repo has no browser tests.
