import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { ErrorPage, NotFoundPage } from "../src/ui/fallback-pages.tsx";
import { readable } from "./harness.ts";

test("the not-found page leads on to the standings", () => {
  const html = renderToString(<NotFoundPage />);

  expect(readable(html)).toContain("Page not found");
  expect(html).toMatch(/<a href="\/">Go to the standings<\/a>/);
});

test("a page that failed to load says so in plain words and offers another try", () => {
  const html = renderToString(<ErrorPage />);

  expect(readable(html)).toContain("Something went wrong");
  expect(readable(html)).toContain("This page couldn&#x27;t be loaded.");
  // An empty address is the one already open, so it works before any script has run.
  expect(html).toMatch(/<a href="">Try again<\/a>/);
});
