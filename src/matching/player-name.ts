/** A sheet name without its bracketed notes, like "(inj)", which aren't part of the name. */
export function withoutNotes(player: string): string {
  return player.replace(/\s*\([^)]*\)/g, "").trim();
}

/** Characters with a plainer spelling that Unicode decomposition doesn't reach. */
const PLAIN: Record<string, string> = { ø: "o", æ: "ae", đ: "d", ł: "l", ß: "ss", "’": "'" };

/** What two spellings of one name have in common: no notes, case, accents or hyphens. */
export function normaliseName(name: string): string {
  return withoutNotes(name)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øæđłß’]/g, (character) => PLAIN[character]!)
    .replace(/[\s\p{Pd}]+/gu, " ")
    .trim();
}
