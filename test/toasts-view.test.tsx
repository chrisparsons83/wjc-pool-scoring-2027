import { isValidElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import type { ToastBatch } from "../src/changes/toast-batch.ts";
import { Toasts } from "../src/changes/toasts.tsx";
import { readable } from "./harness.ts";

const render = (toasts: ToastBatch) => renderToString(<Toasts batch={{ id: 1, toasts }} onDone={() => {}} />);

/**
 * The keys of each list of siblings `Toasts` renders. React loses track of two that share one as batches
 * come and go, which a server render doesn't show.
 */
function siblingKeys(toasts: ToastBatch): string[][] {
  let tree: ReactNode;
  // Called rather than rendered, to keep hold of what it returns.
  function Probe() {
    return (tree = Toasts({ batch: { id: 1, toasts }, onDone: () => {} }));
  }
  renderToString(<Probe />);

  const keyLists = (node: ReactNode): string[][] => {
    if (Array.isArray(node)) {
      const keys = node.flatMap((child) => (isValidElement(child) && child.key !== null ? [child.key] : []));
      return [...(keys.length > 0 ? [keys] : []), ...node.flatMap(keyLists)];
    }
    return isValidElement<{ children?: ReactNode }>(node) ? keyLists(node.props.children) : [];
  };
  return keyLists(tree);
}

test("the list takes its label from what it announces", () => {
  const shown = [{ name: "Landon DuPont", text: "picked by duck, 1.02" }];

  expect(render({ label: "Picks made", shown, more: 0 })).toContain('<ul class="toasts" aria-label="Picks made">');
});

test("a Close button is named for whom its toast is about", () => {
  const shown = [{ name: "Landon DuPont", text: "picked by duck, 1.02" }];

  expect(readable(render({ label: "Picks made", shown, more: 0 }))).toMatch(/Close Landon DuPont (?!,)/);
});

test("two toasts with the same name both show and are both announced", () => {
  const shown = [
    { name: "Elias Pettersson", text: "picked by duck, 1.02" },
    { name: "Elias Pettersson", text: "picked by sprx, 1.06" },
  ];

  const html = readable(render({ label: "Picks made", shown, more: 0 }));

  // Announced, listed and in the name of its Close button, which has to say which of the two it closes.
  expect(html.match(/duck, 1\.02/g)).toHaveLength(3);
  expect(html.match(/sprx, 1\.06/g)).toHaveLength(3);
  expect(html).toContain("Close Elias Pettersson, picked by duck, 1.02");
  expect(html).toContain("Close Elias Pettersson, picked by sprx, 1.06");

  // Both the announcement and the list tell the two apart.
  const lists = siblingKeys({ label: "Picks made", shown, more: 0 });
  expect(lists.map((keys) => new Set(keys).size)).toEqual([2, 2]);
});
