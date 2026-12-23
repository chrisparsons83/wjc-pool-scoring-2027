import latinFont from "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url&no-inline";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import styles from "../styles.css?url";
import icon from "../ui/icon/icon.svg?url&no-inline";
import touchIcon from "../ui/icon/touch-icon.png?url&no-inline";
import linkPreview from "../ui/icon/link-preview.png?url&no-inline";
import { FULL_SITE_NAME, SHORT_SITE_NAME } from "../ui/page-meta.ts";

/** Where the site is served. A link preview's image needs an absolute URL. An APP_HOST override doesn't reach here. */
const SITE_ORIGIN = "https://wjc.fantasyoth.com";

const DESCRIPTION = "Standings, schedule and rosters for tgmills's five fantasy pools on the 2027 World Juniors.";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // --ground in styles.css.
      { name: "theme-color", content: "#10292f" },
      { title: SHORT_SITE_NAME },
      { name: "description", content: DESCRIPTION },
      // Each page puts its own title in place of this one.
      { property: "og:title", content: SHORT_SITE_NAME },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:site_name", content: SHORT_SITE_NAME },
      { property: "og:type", content: "website" },
      { property: "og:image", content: new URL(linkPreview, SITE_ORIGIN).href },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: `${FULL_SITE_NAME}, with crossing stripes and a puck` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preload", href: latinFont, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: styles },
      { rel: "icon", href: icon, type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: touchIcon },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
