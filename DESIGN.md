---
name: WJC Pool Scoring
description: A 1970s-80s World Championship printed programme, read at night.
colors:
  ground: "#10292f"
  ink: "#fff6f6"
  red: "#db1a1a"
  aqua: "#8cc7c4"
  teal: "#2c687b"
  line: "#3d6974"
  drill-in: "#163740"
  dimmed: "#b3b4b6"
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
  switcher-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
---

# Design System: WJC Pool Scoring

The site as built, in the terms of [GLOSSARY.md](GLOSSARY.md). Who it's for is in [PRODUCT.md](PRODUCT.md). The source of truth for every value is `src/styles.css`.

## Overview

**Creative North Star: "Programme, night"**

A 1970s-80s World Championship printed programme, read in a dark arena. Flat inks, square corners, heavy expanded headlines, ruled tables set tight, and one piece of artwork: stripes that cross as skate tracks do, with a puck. Everything below the artwork is there to be scanned.

It is dark for every viewer. There is no light version and no theme picker.

**Key Characteristics:**

- Tables first: rules between rows, figures in a condensed cut, Totals heavy and large.
- Flat colour blocks mark structure. No shadows, blur, gradients (flags aside) or cards.
- Red is rationed to what's happening now.
- Phone first. From 900px, pages rearrange what they have and add nothing.

## Colors

Four inks on a dark teal ground.

| Token (`styles.css`) | Value | What it's for |
| --- | --- | --- |
| `--ground` | `#10292f` | The page, and pinned table cells |
| `--ink` | `#fff6f6` | Text, heavy rules, the current Pool in the switcher, the panel's frame and the selected row's |
| `--red` | `#db1a1a` | **Happening now.** Also a stripe in the artwork |
| `--aqua` (`--quiet`) | `#8cc7c4` | Secondary text, column headings, focus outlines, a stripe in the artwork |
| `--teal` | `#2c687b` | The bar under the header, Pool headings, the leader's row, the panel's header |
| `--line` | `#3d6974` | Hairlines between rows |
| `--drill-in` | teal 22% on ground | An expanded Roster |
| `--dimmed` | ink 68% on ground | An eliminated Pick |

The puck's two darks (`#05161b`, `#1f4a56`) belong to the artwork alone.

**The Happening-Now Rule.** Outside the artwork and flags, red appears only on a Live tag and on today's date in the schedule. It is never a warning, an error, a heading or a highlight.

**The Fill Rule.** Red and teal are too dim for text on the ground (3.0:1 and 2.4:1). Use them as fills with ink on top (4.7:1 and 5.9:1). Ink on ground is 14:1, aqua on ground 8:1, and a dimmed Pick 6:1 or better.

## Typography

**One family: Archivo**, variable in weight (100-900) and width (62-125%), with Arial as fallback. It is served from the site itself, in Latin and Latin Extended, so names like Kucharčík are set wholly in it. Width does the work a second family would.

### Hierarchy

| Role | Width | Weight | Size (phone, up to 40rem) | Used for |
| --- | --- | --- | --- | --- |
| Full header title | 122% | 850 | 7.2rem (3.2rem), line height 0.86 | "Pool A", "All Pools"; the word over the letter at half size |
| Strip header title | 122% | 850 | 2.75rem (1.5rem) | Every other header |
| Pool format heading | 122% | 850 | 2.5rem (2rem) | "8×8", "10×10" on All Pools |
| Section heading | 122% | 850 | 1-1.3rem | Days, Pool names over tables, `/check` |
| Total | 105% | 850 | 1.5rem (1.2rem); leader 2.25rem (1.75rem) | The figure a row is ranked by |
| Handle | 88% | 720 | 1.1rem (0.9375rem) | Manager column |
| Body | 88% | 450 | 1rem (0.9375rem), line height 1.35 | Everything else |
| Matchup, small text | 88% | varies | 1.05rem, 0.9rem, 0.875rem | Schedule rows, "Also in", the edition line, Game states |
| Figure | 78% | inherited | inherited, tabular numerals | Number columns, right-aligned |
| Label | 75% | 500 | 0.8125rem | Column headings, in aqua. Phone standings tighten to 70% and 0.75rem |

The frontmatter lists every step in use. Add to it before using a new size. From 900px to 1199px, All Pools drops to 0.9rem Handles and 1.2rem Totals (leader 1.6rem).

`body` sets family, size and width separately, not with the `font` shorthand: the build folds the width into it, where a percentage isn't valid.

## Layout

### One column, below 900px

Content is capped at 40rem, with a 1rem gutter (0.75rem up to 40rem wide). Every Roster row starts closed and expands in place. The Pool switcher and tabs wrap if enlarged text makes them wider than the screen.

A wide table scrolls inside its own box, never the page. Rank, Manager and Total are pinned, and the columns between scroll. The phone spacing is set so that a Pool's standings, Left column included, fit at 360px without scrolling; keep it that way when adding to a table. The 8×8 combined ranking fits at 390px and scrolls at 360px. With text enlarged until the pinned columns would leave no room, nothing is pinned.

### Using the width, from 900px

`900px` is the one breakpoint that changes layout. Content runs to 85rem (1360px), with a gutter of `clamp(1rem, 3vw, 2.5rem)`.

| Page | Arrangement |
| --- | --- |
| Pool standings, combined rankings | Table on the left, one Roster in a panel on the right. The panel is sticky and scrolls by itself. Rows select; they don't expand |
| All Pools | Pools A, B, C in one row, D and E in the next |
| Schedule | Days in columns, in date order across then down |
| Game | The Game's summary beside its Picks |
| Manager | Rosters side by side; a lone Roster takes the whole width |
| `/check` | Only its tables widen |

From 900px to 1199px, padding and the All Pools type are tighter so three Pools, or a table and a panel, still fit.

Because the server's HTML is cached and the same for everyone, CSS alone picks the layout. Both a row's expand button and its select button are rendered, and the unused one is `display: none`, out of reach of keyboard and screen reader.

`40rem` is a smaller step that only tightens type and spacing.

## Elevation & Depth

Flat. No drop shadows, blur or layering effects. Depth comes from fills: teal blocks, the drill-in tint and ruled lines. The only `box-shadow` draws the selected row's frame as inset lines, because a border would move a pinned cell.

## Shapes

Square corners everywhere. Borders are the drawing tool: 3px ink under table headings and day names and around the panel, 2px around switcher buttons and Pool chips, 1px `--line` between rows.

## Components

### Header and its artwork

`src/ui/page-header.tsx` and `src/ui/header-artwork.tsx`. The header holds the Pool switcher, the page's name, "World Juniors 2027" and how fresh the page is, over the artwork. A teal bar under it holds the tabs and the Games in play, or when the first one starts.

The artwork is two sets of three printed stripes (red; teal, aqua, teal) that cross, ending in a puck. It is inline SVG, hidden from screen readers, anchored to the right. On phones it starts 8.75rem in and may run off the edge. Text that reaches it sits on a ground-colour backing, so it is never printed over.

| Size | Height | Where |
| --- | --- | --- |
| Full | at least 20.625rem (12.4rem on phones) | Pool standings and All Pools |
| Strip | as tall as its text | Schedule, Game, Manager and combined ranking pages |
| None | | `/check`, page not found, error |

The same puck and stripes make the browser icon, touch icon and link preview in `src/ui/icon/`.

### Flags

`src/ui/country.tsx`. Drawn SVGs in `src/ui/flags/`, one per Country, 1.125 × 0.75rem, hidden from screen readers. Never emoji.

- **Pick lists and live Game lines:** flag and IIHF code (SUI), with the full Country name for screen readers.
- **Schedule and Game pages:** flag and full Country name.
- **A side not yet decided** ("QF", "A5"): text alone, no flag.

A new Country needs a `COUNTRIES` entry, an SVG and a `.flag-XXX` rule.

### Leader's highlight

The whole row is filled teal, taller, with its Total larger. It applies to every Roster tied for first, in Pool standings, All Pools and combined rankings, and to none while the top Total is 0. The rule lives in `src/pools/leader.ts`; tables call it and don't restate it.

The selected row (900px and up) is a 3px ink frame, so it can be told from the leader's fill, including when the leader is selected.

### Live tag

Ink on red, "Live", followed by the period. A Game in play in the bar links to that Pool's Game page.

### Lists of Picks

Position in aqua before the Player's name, then flag and code, then G, A, W, SO, Pts. "–" where a column doesn't apply, "—" where an Unmatched Pick's number isn't known. An eliminated Pick is dimmed and tagged "Out". An Unmatched one says "not matched".

### Controls

Plain links and buttons. The Pool switcher is a row of boxed letters, the current one filled ink. The current tab is filled with the ground. Focus is a 3px aqua outline, offset 2px.

## Do's and Don'ts

### Do:

- **Do** keep red for Live tags and today's date.
- **Do** set figures in the condensed cut with tabular numerals, right-aligned.
- **Do** check a change at 360, 390, 900 and 1280px: no page scrolls sideways.
- **Do** give a screen reader the words that a flag, code or triangle stands for.
- **Do** self-host anything the page loads. No request leaves the site.

### Don't:

- **Don't** add rounded corners, shadows, gradients, blur, glows or cards.
- **Don't** add a light theme or a theme picker.
- **Don't** put red or teal text on the ground.
- **Don't** run the artwork behind text or controls.
- **Don't** add a second typeface, or an icon set for what a word can say.
- **Don't** use IIHF or tournament logos, or emoji flags.
- **Don't** let decoration push the first row of a Pool's standings off a 390 × 844 screen with one Game in play.
- **Don't** reach for the habits that read as AI-made: tile grids of big numbers, a small label above every heading, coloured side bars on boxes, gradient text.
