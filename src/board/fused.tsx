import { memo, useId, useLayoutEffect, useRef } from 'react'
import { around, cellsOf, near, type Cell } from './cells'
import { behindAt, curve, flow, smooth } from '../liquid'
import { keyId, type Key } from '../protocol/keyboard'

/*
 * The liquid of the selected keys. It fills each of them, and those that touch share it: one surface, one colour from side to
 * side, over the space between them. It is drawn above the keys. The style sheet raises what is written on those with `data-wet`.
 */

/** From the place of a key to the edge of its cap, and the round corners of the cap. */
const INSET = 0.043
const CORNER = 0.088
/** Room above the surface in a full key, in pixels. */
const BRIM = 3
/** A full key, for the movement, which counts in pixels. */
const FULL = 60
/** What a key holds under the pointer, as in liquid/controls.tsx. */
const HOVER = FULL * 0.34
/** Width of a key, for the movement of the colours. */
const UNIT = 58

interface Spot {
  id: string
  cells: Cell[]
  box: Cell
  /** Keys that touch this one, and those just above with their two ends. */
  touching: number[]
  above: { spot: number; from: number; to: number }[]
  /** Keys of the same row on each side, whose surface goes on in this one. */
  left?: number
  right?: number
}

function spotsOf(keys: Key[], top: number): Spot[] {
  const all = keys.map((k) => {
    const cells = cellsOf(k, top)
    const x = Math.min(...cells.map((c) => c.x))
    const w = Math.max(...cells.map((c) => c.x + c.w)) - x
    return { id: keyId(k), cells, box: { x, y: cells[0].y, w, h: cells.reduce((sum, c) => sum + c.h, 0) } }
  })
  return all.map((one, i) => {
    const spot: Spot = { ...one, touching: [], above: [] }
    for (const [j, other] of all.entries()) {
      if (i === j) continue
      for (const a of one.cells) for (const b of other.cells) {
        const wide = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const high = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        const over = near(b.y + b.h, a.y), before = near(b.x + b.w, a.x), after = near(a.x + a.w, b.x)
        if ((wide > 0.2 && (over || near(a.y + a.h, b.y))) || (high > 0.2 && (before || after))) spot.touching.push(j)
        if (a !== one.cells[0]) continue
        if (over && wide > 0.2) spot.above.push({ spot: j, from: Math.max(a.x, b.x), to: Math.min(a.x + a.w, b.x + b.w) })
        if (near(a.y, b.y) && b === other.cells[0]) { if (before) spot.left = j; else if (after) spot.right = j }
      }
    }
    return spot
  })
}

/** `selected` holds the names of the keys, with spaces: the board is drawn again at each reading of the colours, this is not. */
export const Fused = memo(function Fused({ keys, top, cols, selected }: { keys: Key[]; top: number; cols: number; selected: string }) {
  const id = useId()
  const view = useRef<SVGSVGElement>(null)
  const choose = useRef<(ids: string[]) => void>(undefined)
  const chosen = useRef(selected)
  chosen.current = selected
  // The settings of a key change much more often than its place.
  const plan = JSON.stringify(keys.map((k) => [keyId(k), k.shape]))
  useLayoutEffect(() => {
    const svg = view.current
    const board = svg?.parentElement
    if (!svg || !board) return
    const spots = spotsOf(keys, top)
    const shape = svg.querySelector('clipPath path')!
    const groups = [...svg.querySelectorAll('.sheet > g')]
    const dyes = [...svg.querySelectorAll('linearGradient')]
    const buttonOf = (spot: Spot) => board.querySelector(`[data-key="${spot.id}"]`)
    const goal = new Map<string, number>()
    let names = new Set<string>(), wet = new Set<number>()
    let width = board.clientWidth
    const liquid = flow<Record<string, number>>({}, (now, swell, wave) => {
      const next = new Set<number>()
      for (const [i, { id: name }] of spots.entries()) if (names.has(name) || (now[name] ?? 0) > (goal.get(name) ?? 0) + 1) next.add(i)
      if (next.size !== wet.size || [...next].some((i) => !wet.has(i))) {
        for (const i of wet) if (!next.has(i)) { buttonOf(spots[i])?.removeAttribute('data-wet'); for (const p of groups[i].children) p.setAttribute('d', '') }
        for (const i of next) if (!wet.has(i)) buttonOf(spots[i])?.setAttribute('data-wet', '')
        wet = next
        shape.setAttribute('d', around([...wet].flatMap((i) => spots[i].cells), -INSET, CORNER))
      }
      const unit = width / cols
      shape.setAttribute('transform', `scale(${unit})`)
      const part = (i: number) => (now[spots[i].id] ?? 0) / FULL
      for (const i of wet) {
        const { id: name, box, above, left, right } = spots[i]
        const x0 = box.x * unit, x1 = (box.x + box.w) * unit, y0 = box.y * unit, y1 = (box.y + box.h) * unit
        const full = y0 + INSET * unit + BRIM
        const level = (of: number) => full + (1 - part(of)) * (y1 - full)
        const own = level(i)
        // Between two keys of a row, the surface goes from one level to the other. The emptier one of them is, the less it follows
        // the other: each empties or fills in its own walls, and nothing jumps when the last of its liquid goes.
        const rest = (x: number) => {
          const reach = (x1 - x0) * 0.45
          const pull = (side: number | undefined, far: number) => (side !== undefined && wet.has(side) ? (level(side) - own) / 2 * Math.min(1, part(i), part(side)) * (1 - smooth(far / reach)) : 0)
          return own + pull(left, x - x0) + pull(right, x1 - x)
        }
        const roofs = above.filter((a) => wet.has(a.spot) && part(a.spot) > 0.15)
        const under = (x: number) => roofs.some((a) => x >= a.from * unit - 1 && x <= a.to * unit + 1)
        // Only a key that is itself nearly full joins the one above it: one that empties under a full key shows its own level.
        const joined = smooth((part(i) - 0.7) / 0.25)
        const covered = (x: number) => joined === 1 && under(x)
        const lift = (x: number, y: number) => (joined && under(x) ? y + (y0 - 1 - y) * joined : y)
        const height = Math.min(1, part(i) * 4)
        const surface = (x: number) => lift(x, rest(x) + swell * height * wave(x))
        const end = `L${x1 + 0.6} ${y1 + 1}L${x0 - 0.6} ${y1 + 1}Z`
        const [behind, body, crest] = groups[i].children
        behind.setAttribute('d', `M${curve(x0, x1, (x) => lift(x, rest(x) + behindAt(x, swell * height, wave))).join('L')}${end}`)
        body.setAttribute('d', `M${curve(x0 - 0.6, x1 + 0.6, surface).join('L')}${end}`)
        let line = '', pen = false
        for (const point of curve(x0, x1, surface)) {
          const on = !covered(Number.parseFloat(point))
          if (on) line += `${pen ? 'L' : 'M'}${point}`
          pen = on
        }
        crest.setAttribute('d', line)
        dyes[i].setAttribute('x1', String((now[`${name}<`] ?? 0) / UNIT * unit))
        dyes[i].setAttribute('x2', String((now[`${name}>`] ?? 0) / UNIT * unit))
      }
      return wet.size > 0
    }, svg)
    let first = true
    choose.current = (ids) => {
      names = new Set(ids)
      const inside = new Set(spots.flatMap((spot, i) => (names.has(spot.id) ? [i] : [])))
      const to: Record<string, number> = {}, at: Record<string, number> = {}
      for (const [i, spot] of spots.entries()) {
        if (inside.has(i) || !goal.has(spot.id)) continue
        // What is left is then shown by the liquid of the key itself.
        goal.set(spot.id, buttonOf(spot)?.matches(':hover') ? HOVER : 0)
        to[spot.id] = goal.get(spot.id)!
      }
      const seen = new Set<number>()
      for (const start of inside) {
        if (seen.has(start)) continue
        const group = [start]
        seen.add(start)
        for (const i of group) for (const j of spots[i].touching) if (inside.has(j) && !seen.has(j)) { seen.add(j); group.push(j) }
        const from = Math.min(...group.map((i) => spots[i].box.x)) * UNIT
        const end = Math.max(...group.map((i) => spots[i].box.x + spots[i].box.w)) * UNIT
        for (const i of group) {
          const { id: name } = spots[i]
          if (!wet.has(i)) Object.assign(at, { [name]: buttonOf(spots[i])?.matches(':hover') ? HOVER : 0, [`${name}<`]: from, [`${name}>`]: end })
          Object.assign(to, { [name]: FULL, [`${name}<`]: from, [`${name}>`]: end })
          goal.set(name, FULL)
        }
      }
      // A page that opens shows its selection at once.
      if (first) liquid.jump(to); else { liquid.jump(at); liquid.to(to) }
      first = false
    }
    choose.current(chosen.current.split(' '))
    const resized = new ResizeObserver(() => { width = board.clientWidth; liquid.show() })
    resized.observe(board)
    return () => {
      resized.disconnect()
      liquid.stop()
      for (const i of wet) buttonOf(spots[i])?.removeAttribute('data-wet')
    }
  }, [plan, top, cols])
  useLayoutEffect(() => choose.current?.(selected.split(' ')), [selected])
  return (
    <svg ref={view} className="fused" aria-hidden="true">
      <clipPath id={`${id}-shape`}><path /></clipPath>
      {keys.map((k) => (
        <linearGradient key={keyId(k)} id={`${id}-${keyId(k)}`} gradientUnits="userSpaceOnUse" y1="0" y2="0"><stop stopColor="var(--liquid-a)" /><stop offset="1" stopColor="var(--liquid-b)" /></linearGradient>
      ))}
      <g className="sheet" clipPath={`url(#${id}-shape)`}>
        {keys.map((k) => <g key={keyId(k)} fill={`url(#${id}-${keyId(k)})`}><path className="behind" /><path /><path className="crest" /></g>)}
      </g>
    </svg>
  )
})
