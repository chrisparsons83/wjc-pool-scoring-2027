/** The site's name, for the tgmills who organises the Pools. */
export const FULL_SITE_NAME = "tgmills's World Juniors 2027 Pools";

/** The name where space is tight, as in a tab's title. */
export const SHORT_SITE_NAME = "tgmills's WJC Pools";

/** A page's title for the browser tab, and for the preview a chat app shows of a link to it. */
export function pageMeta(name: string) {
  const title = `${name} | ${SHORT_SITE_NAME}`;
  return [{ title }, { property: "og:title", content: title }];
}
