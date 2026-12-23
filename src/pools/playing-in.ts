import { isCountryName } from "../games/country.ts";

/**
 * Tells which Picks are playing in a Game. Null until both its Countries are decided. Goes by the
 * sheet's Country, so an unmatched Pick is playing too.
 */
export function playingIn({ home, guest }: { home: string; guest: string }) {
  if (!isCountryName(home) || !isCountryName(guest)) return null;
  return ({ country }: { country: string }) => country === home || country === guest;
}
