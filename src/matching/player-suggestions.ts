import type { IihfPlayer } from "../iihf/score-source.ts";
import { normaliseName } from "./player-name.ts";
import type { MatchCandidate, MatchablePick, PlayerOverride } from "./player-matcher.ts";

/** A same-Country IIHF Player whose name is like a sheet name with no match. Suggested, never applied. */
export interface PlayerSuggestion {
  playerId: string;
  /** As IIHF lists the Player: given name, then family name. */
  name: string;
  /** As "2006-09-02". Null when IIHF doesn't say, as is `club`. */
  birthDate: string | null;
  club: string | null;
  /** The entry to paste into the override file to settle the Pick with this Player. */
  override: PlayerOverride;
}

const MAX_SUGGESTIONS = 3;

type SuggestionCandidate = MatchCandidate & Pick<IihfPlayer, "birthDate" | "club">;

/**
 * The same-Country Players to suggest for a Pick with no match, after the same folding that matching
 * uses. Every Player whose family name is the sheet name's comes first, however different the given
 * names are, as a nickname can be far from a full name. Then those whose full or family name is within
 * a few edits of the sheet name, nearest first, as far as there's room. Nothing here changes what the
 * matcher decides.
 */
export function suggestPlayers(candidates: SuggestionCandidate[], pick: MatchablePick): PlayerSuggestion[] {
  const sheetName = normaliseName(pick.player);
  const close = candidates
    .filter((candidate) => candidate.country === pick.country)
    .flatMap((candidate) => {
      const fullName = `${candidate.givenName} ${candidate.familyName}`;
      const familyName = normaliseName(candidate.familyName);
      const distance = Math.min(
        editDistance(sheetName, normaliseName(fullName)),
        editDistance(sheetName, familyName),
      );
      // The sheet doesn't say where its family name starts, so this asks whether it ends with all of IIHF's.
      const sameFamily = ` ${sheetName}`.endsWith(` ${familyName}`);
      return sameFamily || distance <= maxEdits(sheetName) ? [{ sameFamily, distance, candidate, fullName }] : [];
    })
    .sort(
      (a, b) =>
        Number(b.sameFamily) - Number(a.sameFamily) || a.distance - b.distance || a.fullName.localeCompare(b.fullName),
    );
  // The cap never drops a shared family name.
  const room = Math.max(MAX_SUGGESTIONS, close.filter((suggestion) => suggestion.sameFamily).length);
  return close.slice(0, room).map(({ candidate, fullName }) => ({
    playerId: candidate.id,
    name: fullName,
    birthDate: candidate.birthDate,
    club: candidate.club,
    override: { country: pick.country, sheetName: pick.player, iihfPlayerId: candidate.id },
  }));
}

/** About one edit for every four letters of the name, and always at least one. */
function maxEdits(name: string): number {
  return Math.max(1, Math.floor(name.length / 4));
}

/** The number of single-character inserts, deletes and substitutions that turn `a` into `b`. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, substitution));
    }
    row = next;
  }
  return row[b.length]!;
}
