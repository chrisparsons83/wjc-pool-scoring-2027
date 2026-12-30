import { countryCode } from "../games/country.ts";
import { countryPath } from "../pools/pool.ts";

/** A Country's flag, for beside its name or code. Nothing for a side of a Game that isn't decided yet. */
function Flag({ side }: { side: string }) {
  const code = countryCode(side);
  return code && <span className={`flag flag-${code}`} aria-hidden="true" />;
}

/** A side of a Game: a Country by its full name with its flag, or IIHF's placeholder text. */
export function SideName({ side }: { side: string }) {
  return (
    <span className="side">
      <Flag side={side} />
      {side}
    </span>
  );
}

/** `SideName`, linking to the Country's page. A side that isn't decided yet has none. */
export function SideLink({ side }: { side: string }) {
  const code = countryCode(side);
  if (!code) return <SideName side={side} />;
  return (
    <a className="side-link" href={countryPath(code)}>
      <SideName side={side} />
    </a>
  );
}

/** A Country as its flag and IIHF code, where space is short. A screen reader gets the full name. */
export function SideCode({ side }: { side: string }) {
  const code = countryCode(side);
  if (!code) return <span className="side">{side}</span>;
  return (
    <span className="side">
      <Flag side={side} />
      <span aria-hidden="true">{code}</span>
      <span className="visually-hidden">{side}</span>
    </span>
  );
}
