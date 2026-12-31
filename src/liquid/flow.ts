/*
 * Movement of every liquid of the app: the same waves in the controls, in the logo and in its fall. Everything is drawn by
 * `flow`: at each frame of the screen while something moves, then with a slow clock.
 */

import { calm } from './calm'

/** Time of one frame of the animations, in whole milliseconds as timers count them: 30 per second. */
export const PERIOD = 33
/**
 * Time between two steps of the clock: 15 per second. At rest the waves drift slowly, so more steps barely show, and each one
 * costs: the browser works again on every shape that changes, in sight or not.
 */
export const STEP = 2 * PERIOD
const clock = new Set<(ms: number) => void>()
/**
 * Clock of the animations that never stop: left to themselves they follow the screen, up to 165 times per second. One for all, so
 * that they are drawn together. It rests when the window is hidden or covered, and with reduced movement. Behind another window
 * it goes on: with two screens, the app stays in sight during a game. What moves after a click or under the pointer follows the
 * screen instead, see `flow`.
 * `move` receives the time gone by, so that the waves keep their speed whatever the steps.
 */
export function onTick(move: (ms: number) => void) {
  clock.add(move)
  return () => { clock.delete(move) }
}
let last = 0
setInterval(() => {
  const at = performance.now()
  // After a rest, it starts again from where it stopped, without catching up.
  if (!clock.size || calm() || document.hidden) { last = 0; return }
  const ms = last ? Math.min(at - last, 2 * STEP) : STEP
  last = at
  for (const move of clock) move(ms)
}, STEP)

const sight = new Map<Element, { seen: boolean; back: () => void }>()
let watcher: IntersectionObserver | undefined
/**
 * Follows whether `element` is on the screen and shown: changing a shape costs as much out of sight. `back` draws it again when it
 * comes back, so that it never shows an old wave. Until the first answer, it counts as in sight.
 */
export function inSight(element: Element, back: () => void) {
  if (typeof IntersectionObserver === 'undefined') return { seen: () => true, stop: () => {} }
  watcher ??= new IntersectionObserver((all) => {
    for (const { target, isIntersecting } of all) {
      const own = sight.get(target)
      if (!own) continue
      const was = own.seen
      own.seen = isIntersecting
      if (isIntersecting && !was) own.back()
    }
  })
  const own = { seen: true, back }
  sight.set(element, own)
  watcher.observe(element)
  return { seen: () => own.seen, stop: () => { watcher?.unobserve(element); sight.delete(element) } }
}

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
/** From 0 to 1, without a corner at either end. */
export const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }

/** Length of a wave. The grey shapes of the style sheet have the same. */
const LENGTH = 92
/** Two waves of different lengths, so that the surface does not look like a pattern. */
export const waveAt = (x: number, phase: number, shift = 0) =>
  Math.sin(2 * Math.PI * (x / LENGTH - phase + shift)) + 0.3 * Math.sin(2 * Math.PI * (x / 51 + phase * 0.6 + shift))

export type Wave = (x: number, shift?: number) => number
type Draw<V> = (values: V, swell: number, wave: Wave, phase: number) => boolean

/** Swell of a surface at rest, in pixels: never quite flat. */
export const REST = 1.2
/** Waves that go by in one second at rest. The grey shapes of the style sheet have the same. */
export const DRIFT = 1 / 4.6
/** Second surface, fainter, seen behind the first one: a little higher and out of step. To be added to the level. */
export const behindAt = (x: number, swell: number, wave: Wave) => -1 - swell * 0.5 + swell * 1.1 * wave(x, 0.4)

/**
 * Brings values to their targets, with waves that grow with the way to go and then die down. `draw` tells if there is something to see.
 * A surface out of sight in `element` is not drawn: it goes on moving, and shows where it is when it comes back. With `pace`, in ms,
 * it moves at most once in that time instead of at every frame of the screen.
 */
export function flow<V extends Record<string, number>>(start: V, draw: Draw<V>, element?: Element, pace = 0) {
  const now: Record<string, number> = { ...start }
  const target: Record<string, number> = { ...start }
  // Each surface has its own place in the wave, so that two neighbours do not look copied.
  let phase = Math.random()
  let swell = 0, push = 0, frame = 0, time = 0, seen = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const wave: Wave = (x, shift) => waveAt(x, phase, shift)
  let sighted: ReturnType<typeof inSight> | undefined
  const show = () => { if (sighted?.seen() !== false) seen = draw(now as V, REST + swell, wave, phase) }
  const move = (at: number) => {
    const seconds = Math.min(0.04, Math.max(0, (at - time) / 1000))
    time = at
    let far = 0
    for (const k in now) {
      far = Math.max(far, Math.abs(target[k] - now[k]))
      now[k] += (target[k] - now[k]) * (1 - Math.exp(-seconds / 0.13))
    }
    push *= Math.exp(-seconds / 0.28)
    const wanted = Math.min(1.5, far / 9) + push
    swell += (wanted - swell) * (1 - Math.exp(-seconds / (wanted > swell ? 0.07 : 0.38)))
    phase += seconds * (DRIFT + 0.45 * swell)
    const on = far > 0.05 || push > 0.02 || swell > 0.02
    if (!on) { Object.assign(now, target); swell = 0 }
    show()
    frame = 0
    timer = undefined
    if (on && pace) timer = setTimeout(() => { timer = undefined; move(performance.now()) }, pace)
    else if (on) frame = requestAnimationFrame(move)
  }
  const run = () => {
    if (frame || timer) return
    time = performance.now()
    frame = requestAnimationFrame(move)
  }
  sighted = element ? inSight(element, show) : undefined
  const still = onTick((ms) => {
    if (frame || timer || !seen) return
    phase += DRIFT * ms / 1000
    show()
  })
  return {
    show,
    to: (values: Partial<V>) => { Object.assign(target, values); if (calm()) { Object.assign(now, target); show() } else run() },
    jump: (values: Partial<V>) => { Object.assign(target, values); Object.assign(now, values); show() },
    stir: (strength = 1.2) => { if (calm()) return; push = strength; run() },
    stop: () => { still(); sighted?.stop(); cancelAnimationFrame(frame); clearTimeout(timer); frame = 0; timer = undefined },
  }
}

/** Points of a curve from one side to the other, for the inside of a path. */
export function curve(from: number, to: number, y: (x: number) => number) {
  const points: string[] = []
  for (let x = from; x < to; x += 3) points.push(`${x.toFixed(1)} ${y(x).toFixed(2)}`)
  return [...points, `${to.toFixed(1)} ${y(to).toFixed(2)}`]
}

/**
 * The three shapes of a surface, in the order of their paths: the one behind, the body and the bright line. `back` is the swell of
 * the one behind, if not the same.
 */
export function layers({ x: from = 0, y, width, bottom, swell, wave, back = swell }: { x?: number; y: number; width: number; bottom: number; swell: number; wave: Wave; back?: number }) {
  const to = from + width
  const line = (up: (x: number) => number) => `M${curve(from, to, (x) => y + up(x)).join('L')}`
  const top = line((x) => swell * wave(x)), rest = `L${to} ${bottom}L${from} ${bottom}Z`
  return [line((x) => behindAt(x, back, wave)) + rest, top + rest, top]
}
