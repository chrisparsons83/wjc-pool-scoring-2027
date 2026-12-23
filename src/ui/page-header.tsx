import type { ReactNode } from "react";
import { HeaderArtwork } from "./header-artwork.tsx";
import { UpdatedAgo } from "./local-time.tsx";
import { FULL_SITE_NAME } from "./page-meta.ts";

interface Props {
  /** The standings people arrive at get the full header, and every other page the shorter strip. */
  size: "full" | "strip";
  /** The page's name. In a full header, any part in a span goes smaller on a line of its own. */
  title: ReactNode;
  /** The Pool switcher. */
  switcher: ReactNode;
  updatedAt: Date | null;
  /** The bar underneath: the page's tabs, if it has any, and what's happening now. */
  children?: ReactNode;
}

/** The top of every page: the switcher, the page's name and how fresh it is, over the artwork, then a bar. */
export function PageHeader({ size, title, switcher, updatedAt, children }: Props) {
  return (
    <>
      <header className={`page-header ${size}`}>
        <HeaderArtwork />
        <div className="column">
          {switcher}
          <h1>{title}</h1>
          <p className="subtitle">
            {FULL_SITE_NAME}
            {updatedAt && (
              <>
                <br />
                <UpdatedAgo at={updatedAt} />
              </>
            )}
          </p>
        </div>
      </header>
      <div className="bar">
        <div className="column">{children}</div>
      </div>
    </>
  );
}
