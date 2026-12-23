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
