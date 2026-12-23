const SITE_NAME = "WJC 2027";

/** A page's title for the browser tab, and for the preview a chat app shows of a link to it. */
export function pageMeta(name: string) {
  const title = `${name} · ${SITE_NAME}`;
  return [{ title }, { property: "og:title", content: title }];
}
