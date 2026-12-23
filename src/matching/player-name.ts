/** A sheet name without its bracketed notes, like "(inj)", which aren't part of the name. */
export function withoutNotes(player: string): string {
  return player.replace(/\s*\([^)]*\)/g, "").trim();
}

/** An IIHF name with each run of capitals turned into an ordinary one: "O'BRIEN" becomes "O'Brien". */
export function withoutCapitals(name: string): string {
  return name.replace(/(\p{Lu})(\p{Lu}+)/gu, (_, first: string, rest: string) => first + rest.toLowerCase());
}

/** Characters with a plainer spelling that Unicode decomposition doesn't reach. */
const PLAIN: Record<string, string> = { ø: "o", æ: "ae", đ: "d", ł: "l", ß: "ss", "’": "'" };

/** A name in lower case, with no accents. */
export function foldLetters(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øæđłß’]/g, (character) => PLAIN[character]!);
}

/** What two spellings of one name have in common: no notes, case, accents or hyphens. */
export function normaliseName(name: string): string {
  return foldLetters(withoutNotes(name))
    .replace(/[\s\p{Pd}]+/gu, " ")
    .trim();
}
