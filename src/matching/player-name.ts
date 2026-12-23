/** A sheet name without its bracketed notes, like "(inj)", which aren't part of the name. */
export function withoutNotes(player: string): string {
  return player.replace(/\s*\([^)]*\)/g, "").trim();
}

/** Letters that are accented but don't come apart into a letter and an accent. */
const UNACCENTED: Record<string, string> = { ø: "o", æ: "ae" };

/** What two spellings of one name have in common: no notes, case, accents or hyphens. */
export function normaliseName(name: string): string {
  return withoutNotes(name)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øæ]/g, (letter) => UNACCENTED[letter]!)
    .replace(/[\s\p{Pd}]+/gu, " ")
    .trim();
}
