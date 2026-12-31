import { PERIOD, smooth } from '../liquid'
import type { AdvancedKind, Performance } from '../protocol/codec'

/* What the demonstrations show at each moment, worked out in advance. Without the page. */

export type Kind = Exclude<AdvancedKind, 'none' | 'unknown'>
export interface Frame {
  /** Depth of each key, in millimetres. */
  depths: number[]
  /** Each action: 1 while it is sent, less while it is on its way. */
  sent: number[]
  /** Line of the explanation, or -1. */
  step: number
}
/** Time between two frames: the one of the clock that shows them. */
const FRAME = PERIOD
/** Depth at which an ordinary key acts, and full travel. */
export const POINT = 1.2
export const TRAVEL = 3.4
/** Time during which a short action stays lit, and time that makes a long press, slower than the real ones. */
const FLASH = 500
const HOLD = 900

/** Depths reached by a key, with their times. */
type Moves = [time: number, depth: number][]
const PRESS: Moves = [[400, 0], [700, 3], [1900, 3], [2200, 0]]
const SCRIPTS: Record<Kind, { keys: Moves[]; end: number }> = {
  // A then B, and the other way round: otherwise "last pressed" and "key B" would look the same.
  socd: {
    keys: [
      [[400, 0], [700, 3], [4000, 3], [4300, 0], [6400, 0], [6700, 3], [7900, 3], [8200, 0]],
      [[1600, 0], [1900, 3], [2900, 3], [3200, 0], [5200, 0], [5500, 3], [9000, 3], [9300, 0]],
    ],
    end: 10000,
  },
  rs: { keys: [[[400, 0], [700, 1.9], [3000, 1.9], [3500, 3.3], [4800, 3.3], [5100, 0]], [[1600, 0], [1900, 2.6], [4800, 2.6], [5100, 0]]], end: 5900 },
  dks: { keys: [[[400, 0], [2000, 3.4], [3000, 3.4], [4600, 0]]], end: 5600 },
  mpt: { keys: [[[400, 0], [2800, 3.4], [3600, 3.4], [4000, 0]]], end: 4800 },
  mt: { keys: [[[400, 0], [600, 3], [750, 3], [950, 0], [2300, 0], [2500, 3], [4700, 3], [4900, 0]]], end: 5700 },
  tgl: { keys: [[[400, 0], [700, 3], [1000, 3], [1300, 0], [3200, 0], [3500, 3], [3800, 3], [4100, 0]]], end: 5100 },
  end: { keys: [PRESS], end: 3200 },
}

function depthAt(moves: Moves, time: number) {
  const next = moves.findIndex(([t]) => t > time)
  if (next === 0) return moves[0][1]
  if (next < 0) return moves[moves.length - 1][1]
  const [t0, d0] = moves[next - 1], [t1, d1] = moves[next]
  return d0 + (d1 - d0) * smooth((time - t0) / (t1 - t0))
}

/** Depths at which something happens. */
export const marksOf = (kind: Kind, depths?: number[]) => (kind === 'dks' ? depths ?? [1.5, 3] : kind === 'mpt' ? depths ?? [0.5, 1.5, 3] : kind === 'rs' ? [] : [POINT])

/** One turn of the demonstration. `priority` is the one of SOCD: last pressed, A, B or neutral. */
export function play(kind: Kind, { priority = 0, depths }: { priority?: number; depths?: number[] } = {}): Frame[] {
  const { keys, end } = SCRIPTS[kind]
  const marks = marksOf(kind, depths)
  const frames: Frame[] = []
  let before = keys.map(() => 0)
  let last = 0, step = -1, both = false, presses = 0, since = 0, locked = false
  const flashes = [-FLASH, -FLASH, -FLASH, -FLASH]
  for (let time = 0; time < end; time += FRAME) {
    const now = keys.map((moves) => depthAt(moves, time))
    const down = (key: number, mark: number) => before[key] < mark && now[key] >= mark
    const up = (key: number, mark: number) => before[key] >= mark && now[key] < mark
    const held = now.map((d) => d >= POINT)
    const flash = (action: number) => { flashes[action] = time; step = action }
    const lit = (count: number) => flashes.slice(0, count).map((at) => (time - at < FLASH ? 1 : 0))
    let sent: number[]
    switch (kind) {
      case 'socd':
      case 'rs': {
        for (const key of [0, 1]) if (down(key, POINT)) last = key
        const all = held[0] && held[1]
        const deepest = now[0] > now[1] ? 0 : 1
        const winner = kind === 'rs' ? deepest : [last, 0, 1, -1][priority]
        sent = held.map((on, key) => Number(on && (!all || winner === key)))
        if (!held[0] && !held[1]) { step = -1; both = false } else if (all) step = kind === 'rs' && deepest === 0 ? 2 : 1
        else step = both && kind === 'socd' ? 2 : 0
        both ||= all
        break
      }
      case 'dks':
        if (down(0, marks[0])) flash(0)
        if (down(0, marks[1])) flash(1)
        if (up(0, marks[1])) flash(2)
        if (up(0, marks[0])) flash(3)
        sent = lit(4)
        break
      case 'mpt':
        for (const [i, mark] of marks.entries()) if (down(0, mark)) flash(i)
        sent = lit(3)
        break
      case 'mt': {
        if (down(0, POINT)) { since = time; step = presses++ }
        const long = held[0] ? (time - since) / HOLD : 0
        if (up(0, POINT) && time - since < HOLD) flashes[0] = time
        sent = [lit(1)[0], Math.min(1, long)]
        break
      }
      case 'tgl':
        if (down(0, POINT)) { locked = !locked; step = locked ? 0 : 2 }
        if (up(0, POINT) && locked) step = 1
        sent = [Number(locked)]
        break
      case 'end':
        if (down(0, POINT)) flash(0)
        if (up(0, POINT)) flash(1)
        sent = lit(2)
    }
    frames.push({ depths: now, sent, step })
    before = now
  }
  return frames
}

/** What a key does on the Fn layer: an action of its own, the one of the layer below, or nothing. */
export type Above = 'own' | 'clear' | 'none'
/** A key alone, then with the Fn key held, then alone again. */
const LAYER_KEYS: Moves[] = [
  [[2600, 0], [2900, 3], [6700, 3], [7000, 0]],
  [[500, 0], [800, 3], [1700, 3], [2000, 0], [4400, 0], [4700, 3], [5700, 3], [6000, 0], [7900, 0], [8200, 3], [9100, 3], [9400, 0]],
]

/** One turn of the demonstration of the layers. Depths: the Fn key, then the other one. Sent: its action on the main layer, then the one on the Fn layer. */
export function playLayers(above: Above): (Frame & { fn: boolean })[] {
  const frames: (Frame & { fn: boolean })[] = []
  let step = -1
  for (let time = 0; time < 10300; time += FRAME) {
    const depths = LAYER_KEYS.map((moves) => depthAt(moves, time))
    const [fn, pressed] = depths.map((d) => d >= POINT)
    if (fn) step = pressed || step === 2 ? 2 : 1
    else if (step > 0) step = 3
    else if (pressed) step = 0
    frames.push({ depths, fn, step, sent: [Number(pressed && (!fn || above === 'clear')), Number(pressed && fn && above === 'own')] })
  }
  return frames
}

export type SenseView = 'fixed' | 'rapid' | 'dead'
export type Sense = Pick<Performance, 'press' | 'rtFirst' | 'rtPress' | 'rtRelease' | 'deadTop' | 'deadBottom'>
/** Shown while no key is selected. */
export const SAMPLE: Sense = { press: 1.2, rtFirst: 1.2, rtPress: 0.3, rtRelease: 0.3, deadTop: 0.3, deadBottom: 0.3 }

/** Goes to each depth in turn, with a rest at each. */
function walk(stops: number[], move: number, rest: number): Moves {
  let time = 500
  const moves: Moves = [[time, 0]]
  for (const depth of stops) moves.push([time += move, depth], [time += rest, depth])
  return moves
}

/**
 * One turn of a demonstration of the sensitivity, with the settings of a key. Sent: the key (`fixed`), the key with a fixed point then
 * with Rapid Trigger for the same movement (`rapid`), or a movement that counts (`dead`). `counts`: how many times each was sent.
 */
export function playSense(view: SenseView, s: Sense, travel = TRAVEL): (Frame & { counts: number[] })[] {
  // Far enough to let go of the key and to press it again.
  const back = Math.max(0, travel - Math.max(s.rtPress, s.rtRelease) - 0.25)
  const shake = (from: number, to: number) => [from, to, from, to]
  const moves = view === 'fixed' ? walk([travel, 0], 1600, 700)
    : view === 'rapid' ? walk([travel, back, travel, back, travel, 0], 700, 350)
      : [...walk([...s.deadTop ? shake(s.deadTop * 0.8, 0) : [], travel, ...s.deadBottom ? shake(travel - s.deadBottom * 0.8, travel) : [], 0], 450, 50)]
  const frames: (Frame & { counts: number[] })[] = []
  const counts = [0, 0]
  let fixed = false, rapid = false, started = false, turn = 0, step = -1, before = 0
  for (let time = 0; time < moves[moves.length - 1][0] + 600; time += FRAME) {
    // Rounded: a depth reached after a movement must be the one aimed at.
    const depth = Math.round(depthAt(moves, time) * 1e4) / 1e4
    const was = [fixed, rapid]
    fixed = depth >= s.press
    if (!depth) rapid = started = false
    else if (!started) { if (depth >= s.rtFirst) { rapid = started = true; turn = depth } }
    else if (rapid) { turn = Math.max(turn, depth); if (depth <= turn - s.rtRelease) { rapid = false; turn = depth } }
    else { turn = Math.min(turn, depth); if (depth >= turn + s.rtPress) { rapid = true; turn = depth } }
    if (fixed && !was[0]) counts[0]++
    if (rapid && !was[1]) counts[1]++
    if (view === 'fixed') {
      step = fixed ? 1 : counts[0] ? 2 : depth ? 0 : -1
      frames.push({ depths: [depth], sent: [Number(fixed)], step, counts: [...counts] })
    } else if (view === 'rapid') {
      if (rapid && !was[1]) step = counts[1] > 1 ? 2 : 0
      if (!rapid && was[1]) step = 1
      frames.push({ depths: [depth], sent: [Number(fixed), Number(rapid)], step, counts: [...counts] })
    } else {
      const top = s.deadTop > 0 && depth <= s.deadTop, bottom = s.deadBottom > 0 && depth >= travel - s.deadBottom
      step = bottom ? 2 : top && (depth || before) ? 0 : depth ? 1 : -1
      frames.push({ depths: [depth], sent: [Number(!top && !bottom && depth !== before)], step, counts: [] })
    }
    before = depth
  }
  return frames
}

/** Time of each letter of the sample macro, lit for a part of it, and how many times it plays. */
const NOTE = 450
const LIT = 300
const ROUND = 3 * NOTE
export const REPEATS = 3

/** One turn of the demonstration of a macro, for each way to start it, in the order of the keyboard. The key acts again, or is released, while B is playing for the second time. */
export function playMacro(mode: number): (Frame & { round: number })[] {
  const hold = mode >= 4
  const moves: Moves = hold ? [[400, 0], [600, 3], [2350, 3], [2550, 0]] : [[400, 0], [600, 3], [750, 3], [950, 0], [2300, 0], [2500, 3], [2650, 3], [2850, 0]]
  const frames: (Frame & { round: number })[] = []
  let playing = false, start = 0, limit = 0, step = -1, before = 0, ended = 0
  for (let time = 0; time < 3600 || playing || time < ended + 1000; time += FRAME) {
    const depth = depthAt(moves, time)
    const down = before < POINT && depth >= POINT, up = before >= POINT && depth < POINT
    const roundEnd = (Math.floor((time - start) / ROUND) + 1) * ROUND
    if (down && !playing && step < 0) { playing = true; start = time; limit = hold ? Infinity : REPEATS * ROUND; step = 0 }
    else if (down || (up && hold)) {
      step = 1
      if (mode === 1) start = time
      if (mode === 2 || mode === 4) limit = 0
      if (mode === 3 || mode === 5) limit = roundEnd
    }
    const elapsed = time - start
    if (playing && elapsed >= limit) { playing = false; ended = time }
    const note = playing && elapsed % NOTE < LIT ? Math.floor((elapsed % ROUND) / NOTE) : -1
    frames.push({ depths: [depth], sent: [0, 1, 2].map((i) => Number(i === note)), step, round: playing ? Math.floor(elapsed / ROUND) + 1 : 0 })
    before = depth
  }
  return frames
}
