import { describe, expect, it } from 'vitest'
import { Pool, Stream, type Box } from './stream'

/** A layout of the app: narrow choices in a row, effects in a grid, a list. */
const row = (widths: number[]): Box[] => widths.map((w, i) => ({ x: widths.slice(0, i).reduce((a, b) => a + b + 6, 0), y: 0, w, h: 34 }))
const grid = (columns: number, count: number, w: number, gap: number): Box[] =>
  Array.from({ length: count }, (_, i) => ({ x: (i % columns) * (w + gap), y: Math.floor(i / columns) * (34 + gap), w, h: 34 }))
const LAYOUTS = { choices: row([48, 120, 52, 90]), effects: grid(3, 12, 180, 2), list: grid(1, 6, 300, 4), 'wide list': grid(1, 7, 620, 4) }

describe.each(Object.entries(LAYOUTS))('liquid between the buttons of: %s', (_, boxes) => {
  it('leaves one button empty and the other one full', () => {
    for (const from of boxes) for (const to of boxes) {
      if (from === to) continue
      const a = new Pool(from, true), b = new Pool(to, false)
      const stream = new Stream(a, b, undefined, () => 0.7)
      while (stream.t < stream.end) {
        stream.step(16)
        const { a: one, b: two, stream: way, drops } = stream.shapes(0)
        expect([...one, ...two, way, drops].join('')).not.toMatch(/NaN|Infinity|undefined/)
      }
      expect(a.volume / a.full).toBeLessThan(0.01)
      expect(b.volume / b.full).toBeCloseTo(1, 1)
    }
  // Every pair of buttons, step by step: long on a slow computer.
  }, 30_000)
})

it('stays between two buttons that nearly touch', () => {
  for (const gap of [2, 4, 6]) for (const way of [0.2, 0.8]) {
    const [above, below] = grid(1, 2, 180, gap)
    const a = new Pool(above, true), b = new Pool(below, false)
    const stream = new Stream(a, b, undefined, () => way)
    // It falls straight, and the surface it leaves does not go down into the other button.
    expect(Math.abs(stream.to - stream.from)).toBeLessThan(4)
    while (stream.t < stream.end) {
      stream.step(16)
      stream.shapes(0)
      expect(a.dent?.deep ?? 0).toBeLessThan(gap)
    }
  }
})

it('keeps all the liquid after a change of mind on the way', () => {
  const [first, second, third] = LAYOUTS.effects
  for (const ms of [40, 200, 400, 700]) for (const last of [first, third]) {
    const a = new Pool(first, true), b = new Pool(second, false)
    const stream = new Stream(a, b)
    stream.step(ms)
    const c = last === first ? a : new Pool(third, false)
    const again = new Stream(b.volume > a.volume || c === a ? b : a, c)
    while (again.t < again.end) { again.step(16); expect(Object.values(again.shapes(0)).join('')).not.toMatch(/NaN|Infinity/) }
    expect(c.volume / c.full).toBeGreaterThan(0.9)
  }
})
