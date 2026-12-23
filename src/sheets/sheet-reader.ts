import { parse } from "csv-parse/sync";
import { isPosition, type Pool, type Position } from "../pools/pool.ts";

const FETCH_TIMEOUT_MS = 30_000;
const PLAYER_LIST_GID = "1665059969";

function playerListUrl(publishedId: string): string {
  return `https://docs.google.com/spreadsheets/d/e/${publishedId}/pub?gid=${PLAYER_LIST_GID}&single=true&output=csv`;
}

/** The published Player List CSV of each Pool's draft sheet. */
export const SHEET_URLS: Record<Pool, string> = {
  a: playerListUrl("2PACX-1vQC2zW-zvN7cU0mykO5fbISOhHwjmL-wOkuDvD3cLsxJpFRkXt3LLufsN8za3M28b6evlnswTcFBBgQ"),
  b: playerListUrl("2PACX-1vSB5CAaJK1srm-fZ4wOhdhFp50BPa9JseLi5WppSZfk7V4H-xCAmfF2i-JuDDKt36XcnDrf6rzjw2gJ"),
  c: playerListUrl("2PACX-1vQ17ogOwnUFf11tC4huyLI8jlzBDVPulaWsclEcZkcg4a6PT_JPTiXlu62-zXOYAuHDiWUWjiW3dSOO"),
  d: playerListUrl("2PACX-1vQ66DdUwgMEO7wEnwASIAVBfrtCvklCQVyQbjaEo1s_DqaXASxZF-rPWwv9-xIIpxrhyQdaov_i5j6U"),
  e: playerListUrl("2PACX-1vSf7LDhAsplcxv9nbgce94xtT4NNMUi875gl7g9en4ETDvfiip_JUvTWCZAO3epkdqTt9pll2KKO20m"),
};

/** A Pick as its Pool's sheet has it. */
export interface SheetPick {
  draftPick: number;
  handle: string;
  /** As the sheet spells it. A Goaltending Pick reads like "Team G Switz". */
  player: string;
  pos: Position;
  country: string;
}

export interface Sheet {
  /** One per Draft Pick number. A number in conflict isn't here. */
  picks: SheetPick[];
  /** Draft Pick numbers that more than one drafted row claims. */
  conflicts: { draftPick: number; claims: SheetPick[] }[];
  /** Every Player the sheet names, drafted or not. */
  listed: { player: string; country: string }[];
}

const HEADER_ROW = 5;
/** Columns after G are left over from the template the sheets were made from. */
const COLUMN_COUNT = 7;
const COLUMN_HEADINGS = {
  handle: "Owner",
  draftPick: "Draft Pick",
  drafted: "Drafted",
  player: "Player",
  pos: "Pos",
  country: "Team",
};

function parseSheet(csv: string): Sheet {
  const rows: string[][] = parse(csv, { relax_column_count: true, trim: true });
  const header = (rows[HEADER_ROW - 1] ?? []).slice(0, COLUMN_COUNT);
  const missing = Object.values(COLUMN_HEADINGS).filter((heading) => !header.includes(heading));
  if (missing.length > 0) throw new Error(`row ${HEADER_ROW} has no ${missing.join(", ")} column`);

  const drafted: SheetPick[] = [];
  const listed: Sheet["listed"] = [];
  for (const row of rows.slice(HEADER_ROW)) {
    const cell = (name: keyof typeof COLUMN_HEADINGS) => row[header.indexOf(COLUMN_HEADINGS[name])] ?? "";
    const [handle, player, pos, country] = [cell("handle"), cell("player"), cell("pos"), cell("country")];
    if (!player) continue;
    listed.push({ player, country });

    // A row is a Pick once it's fully filled in. Blank and half-typed rows aren't yet.
    const draftPick = Number(cell("draftPick"));
    if (cell("drafted") !== "Yes" || !Number.isInteger(draftPick) || draftPick < 1) continue;
    if (!handle || !country || !isPosition(pos)) continue;
    drafted.push({ draftPick, handle, player, pos, country });
  }

  const byDraftPick = [...Map.groupBy(drafted, (pick) => pick.draftPick)];
  return {
    picks: byDraftPick.flatMap(([, claims]) => (claims.length === 1 ? claims : [])),
    conflicts: byDraftPick.flatMap(([draftPick, claims]) => (claims.length > 1 ? [{ draftPick, claims }] : [])),
    listed,
  };
}

export async function readSheet(fetch: typeof globalThis.fetch, pool: Pool): Promise<Sheet> {
  try {
    const response = await fetch(SHEET_URLS[pool], { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseSheet(await response.text());
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Couldn't read Pool ${pool.toUpperCase()}'s sheet: ${reason}`, { cause });
  }
}
