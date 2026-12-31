import type { Key } from '../protocol/keyboard'
import { WIDTH, heightOf } from '../protocol/sizes'

/* Places and outlines of the keys, in keys from the corner of the board. */

/** The keyboard gives places in quarters of a key. The arrows are in fact an eighth below the next row, not a half. */
export const rowOf = (k: Key) => k.shape.row - (k.shape.row % 1 === 0.5 ? 0.125 : 0)

export interface Cell { x: number; y: number; w: number; h: number }
/** Place of a key, in keys from the corner of the board. Enter takes two rows of different widths. */
export function cellsOf(k: Key, top: number): Cell[] {
  const { ratio, col } = k.shape
  const cell = { x: col, y: rowOf(k) - top, w: WIDTH[ratio], h: heightOf(ratio) }
  return ratio === 11 ? [{ ...cell, h: 1 }, { ...cell, x: col + 0.25, w: cell.w - 0.25 }] : [cell]
}

/** Two edges at the same place. */
export const near = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Where two keys touch: fills the notch that their round corners would leave in the edge of the shape, from `half` before to `half` after. */
function jointsOf(cells: Cell[], margin: number, half: number): Cell[] {
  return cells.flatMap((a) => cells.flatMap((b) => {
    const left = Math.max(a.x, b.x) - margin
    const right = Math.min(a.x + a.w, b.x + b.w) + margin
    const up = Math.max(a.y, b.y) - margin
    const down = Math.min(a.y + a.h, b.y + b.h) + margin
    if (near(a.x + a.w, b.x) && down - up > 0.1) return [{ x: b.x - half, y: up, w: 2 * half, h: down - up }]
    if (near(a.y + a.h, b.y) && right - left > 0.1) return [{ x: left, y: b.y - half, w: right - left, h: 2 * half }]
    return []
  }))
}

/** Where three or four keys meet: fills the hole that is left between them. */
function heartsOf(cells: Cell[], half: number): Cell[] {
  const inside = (x: number, y: number) => cells.some((c) => x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h)
  const found = new Map<string, Cell>()
  for (const c of cells) for (const x of [c.x, c.x + c.w]) for (const y of [c.y, c.y + c.h]) {
    if ([-0.1, 0.1].every((dx) => [-0.1, 0.1].every((dy) => inside(x + dx, y + dy)))) found.set(`${x.toFixed(2)} ${y.toFixed(2)}`, { x: x - half, y: y - half, w: 2 * half, h: 2 * half })
  }
  return [...found.values()]
}

/**
 * One shape around each group of keys, `margin` beyond their places, with round corners. All in one path: separate shapes would
 * leave dots where their smoothed edges overlap.
 */
export function around(cells: Cell[], margin: number, corner: number) {
  const arc = (x: number, y: number) => `a${corner} ${corner} 0 0 1 ${x} ${y}`
  const side = 2 * (margin - corner)
  const half = Math.max(corner, corner - margin)
  return [
    ...cells.map((c) => `M${c.x - margin + corner} ${c.y - margin}h${c.w + side}${arc(corner, corner)}v${c.h + side}${arc(-corner, corner)}h${-c.w - side}${arc(-corner, -corner)}v${-c.h - side}${arc(corner, -corner)}z`),
    ...[...jointsOf(cells, margin, half), ...heartsOf(cells, half)].map((c) => `M${c.x} ${c.y}h${c.w}v${c.h}h${-c.w}z`),
  ].join('')
}
