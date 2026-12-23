import { useEffect, useState } from "react";
import { dayFormatter } from "../games/game.ts";

const TIME = {
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
} as const;

const DATE_AND_TIME = {
  weekday: "short",
  month: "short",
  day: "numeric",
  ...TIME,
} as const;

/**
 * The time now in the browser, renewed every `everyMs` if that's given. Null on the server and until
 * the page has hydrated: HTML is cached and the same for every viewer, so it can't depend on their
 * clock or timezone.
 */
function useClientNow(everyMs?: number): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    if (everyMs === undefined) return;
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/**
 * An instant in the viewer's local time. The server writes it in UTC, which the browser replaces.
 * `listedUnder` is a day already written beside it, as "2026-12-26": the date is left out when it's
 * that one.
 */
export function LocalTime({ at, listedUnder }: { at: Date; listedUnder?: string }) {
  const [locale, timeZone] = useClientNow() ? [] : ["en-US", "UTC"];
  const localDay = dayFormatter(timeZone).format(at);
  const parts = localDay === listedUnder ? TIME : DATE_AND_TIME;
  const format = new Intl.DateTimeFormat(locale, { ...parts, timeZone });
  return <time dateTime={at.toISOString()}>{format.format(at)}</time>;
}

/** "Updated 3 min ago", kept current. */
export function UpdatedAgo({ at }: { at: Date }) {
  const now = useClientNow(15_000);
  if (!now) {
    return (
      <>
        Updated <LocalTime at={at} />
      </>
    );
  }
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  // Below 1 too when the viewer's clock is behind the server's.
  if (minutes < 1) return "Updated just now";
  return minutes < 60 ? `Updated ${minutes} min ago` : `Updated ${Math.floor(minutes / 60)} h ago`;
}
