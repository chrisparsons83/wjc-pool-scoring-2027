import { Component, createRef, type ReactNode } from "react";
import { allowsMotion } from "./motion.ts";

const SLIDE_MS = 500;
/** Where the stylesheet turns to its wide layout. */
const WIDE = "(min-width: 900px)";

interface Props {
  /** The rows' keys, in order. */
  order: string[];
  children: ReactNode;
}

type Tops = Map<HTMLTableRowElement, number>;

/**
 * A table's body, whose rows slide to their new places when their order changes. Only on wide screens:
 * on a narrow one the rows jump, as open Rosters push them far apart. A class, as only a class can
 * measure the rows just before React moves them.
 */
export class SlidingRows extends Component<Props> {
  body = createRef<HTMLTableSectionElement>();

  getSnapshotBeforeUpdate({ order }: Props): Tops | null {
    const isMoved = order.join("\n") !== this.props.order.join("\n");
    if (!isMoved || !window.matchMedia(WIDE).matches || !allowsMotion()) return null;
    return this.tops();
  }

  componentDidUpdate(_props: Props, _state: unknown, before: Tops | null) {
    if (!before) return;
    for (const [row, top] of this.tops()) {
      const from = (before.get(row) ?? top) - top;
      if (from === 0) continue;
      // Each cell rather than the row, so that pinned cells stay pinned in every browser.
      for (const cell of row.cells) {
        cell.animate([{ transform: `translateY(${from}px)` }, { transform: "none" }], {
          duration: SLIDE_MS,
          easing: "ease-in-out",
        });
      }
    }
  }

  /** How far down the table each row showing is, wherever the page is scrolled to. */
  tops(): Tops {
    const body = this.body.current!;
    const { top } = body.getBoundingClientRect();
    const showing = [...body.rows].filter((row) => row.getClientRects().length > 0);
    return new Map(showing.map((row) => [row, row.cells[0]!.getBoundingClientRect().top - top]));
  }

  render() {
    return <tbody ref={this.body}>{this.props.children}</tbody>;
  }
}
