import { normaliseName } from "./player-name.ts";
import type { MatchCandidate, MatchablePick, PlayerOverride } from "./player-matcher.ts";

/** A same-Country IIHF Player whose name is close to an unmatched sheet name. Suggested, never applied. */
export interface PlayerSuggestion {
  playerId: string;
  /** As IIHF lists the Player: given name, then family name. */
  name: string;
  /** The entry to paste into the override file to settle the Pick with this Player. */
  override: PlayerOverride;
}

const MAX_SUGGESTIONS = 3;

/**
 * The closest same-Country Players to an unmatched Pick, nearest first. A Player is close when the
 * sheet name is within a few edits of their full name or family name, after the same folding that
 * matching uses. Nothing here changes what the matcher decides.
 */
export function suggestPlayers(candidates: MatchCandidate[], pick: MatchablePick): PlayerSuggestion[] {
  const sheetName = normaliseName(pick.player);
  return candidates
    .filter((candidate) => candidate.country === pick.country)
    .flatMap((candidate) => {
      const fullName = `${candidate.givenName} ${candidate.familyName}`;
      const distance = Math.min(
        editDistance(sheetName, normaliseName(fullName)),
        editDistance(sheetName, normaliseName(candidate.familyName)),
      );
      return distance <= maxEdits(sheetName) ? [{ distance, candidate, fullName }] : [];
    })
    .sort((a, b) => a.distance - b.distance || a.fullName.localeCompare(b.fullName))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ candidate, fullName }) => ({
      playerId: candidate.id,
      name: fullName,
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
