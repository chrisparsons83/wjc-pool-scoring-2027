import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import type { ToastBatch } from "../src/changes/scoring-toasts.ts";
import { Toasts } from "../src/changes/toasts.tsx";
import { readable } from "./harness.ts";

const render = (toasts: ToastBatch) => renderToString(<Toasts batch={{ id: 1, toasts }} onDone={() => {}} />);

test("the list takes its label from what it announces", () => {
  const shown = [{ name: "Landon DuPont", text: "picked by duck, 1.02" }];

  expect(render({ label: "Picks made", shown, more: 0 })).toContain('<ul class="toasts" aria-label="Picks made">');
});

test("two toasts with the same name both show and are both announced", () => {
  const shown = [
    { name: "Elias Pettersson", text: "picked by duck, 1.02" },
    { name: "Elias Pettersson", text: "picked by sprx, 1.06" },
  ];

  const html = readable(render({ label: "Picks made", shown, more: 0 }));

  // Once to be announced, and once in the list.
  expect(html.match(/duck, 1\.02/g)).toHaveLength(2);
  expect(html.match(/sprx, 1\.06/g)).toHaveLength(2);
});
