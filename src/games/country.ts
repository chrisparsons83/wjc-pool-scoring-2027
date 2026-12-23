/** The 2027 tournament's Countries by IIHF code, named as the sheets' Team column names them. */
export const COUNTRIES = {
  CAN: "Canada",
  CZE: "Czechia",
  FIN: "Finland",
  GER: "Germany",
  LAT: "Latvia",
  NOR: "Norway",
  SUI: "Switzerland",
  SVK: "Slovakia",
  SWE: "Sweden",
  USA: "USA",
} as const;

export type CountryCode = keyof typeof COUNTRIES;

export function isCountryCode(code: string): code is CountryCode {
  return Object.hasOwn(COUNTRIES, code);
}

const codes = new Map<string, CountryCode>(
  Object.entries(COUNTRIES).map(([code, name]) => [name, code as CountryCode]),
);

/** The IIHF code of a Country, given its name. Null for IIHF's placeholder text. */
export function countryCode(name: string): CountryCode | null {
  return codes.get(name) ?? null;
}

/** Whether one side of a Game is a Country yet, and not IIHF's placeholder text. */
export function isCountryName(side: string): boolean {
  return codes.has(side);
}
