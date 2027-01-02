import { memo, useEffect, useLayoutEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { join } from './board'
import { calm } from './calm'
import { flow, layers, onTick } from './flow'
import { NOTHING, put } from './paths'
import { TOP } from './stream'

/*
 * The liquid of the controls. What can be clicked is a grey shape, drawn by the style sheet, which the liquid fills. What is
 * typed stands above a shallow layer of it, which takes its colour and rises in the field in use.
 * The movement comes from flow.ts.
 */

const RAINBOW = ['#ff4d4d', '#ffa63d', '#ffe84d', '#45dc6c', '#3db8ff', '#7a5cff', '#e04dff']

/** Colours of the liquid and drift of the grey shapes, for the whole page. */
export function Dyes() {
  useEffect(() => {
    let fresh = true
    // Only the shapes on screen move: a long macro has hundreds of them.
    const shapes = new Map<Element, Animation[]>()
    const visible = new Set<Element>()
    const sight = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target) })
    const gather = () => {
      fresh = false
      const before = new Set(shapes.keys())
      shapes.clear()
      for (const a of document.getAnimations()) {
        if (!(a instanceof CSSAnimation && a.animationName.startsWith('drift')) || !(a.effect instanceof KeyframeEffect) || !a.effect.target) continue
        const owner = a.effect.target
        if (!before.delete(owner) && !shapes.has(owner)) sight.observe(owner)
        shapes.set(owner, [...shapes.get(owner) ?? [], a])
      }
      for (const gone of before) { sight.unobserve(gone); visible.delete(gone) }
    }
    const look = (e: AnimationEvent) => { fresh ||= e.animationName.startsWith('drift') }
    document.addEventListener('animationstart', look)
    const stop = onTick((ms) => {
      if (fresh) gather()
      for (const owner of visible) for (const a of shapes.get(owner) ?? []) if (a.playState !== 'idle') a.currentTime = Number(a.currentTime) + ms
    })
    return () => { stop(); sight.disconnect(); document.removeEventListener('animationstart', look) }
  }, [])
  return <svg className="dyes" width="0" height="0" aria-hidden="true">
    <linearGradient id="dye-liquid"><stop stopColor="var(--liquid-a)" /><stop offset="1" stopColor="var(--liquid-b)" /></linearGradient>
    <linearGradient id="dye-danger"><stop stopColor="#ffc9bf" /><stop offset="1" stopColor="#ffa8b3" /></linearGradient>
    <linearGradient id="dye-rainbow">{RAINBOW.map((color, i) => <stop key={color} offset={i / (RAINBOW.length - 1)} stopColor={color} />)}</linearGradient>
  </svg>
}

// ---------------------------------------------------------------- buttons

/** Level under the pointer, from 0 to 1. */
const HOVER = 0.34

/** Time during which a painted key stays full, in milliseconds. */
const SOAK = 480
/** A painted key fills up, then the colour runs out under it. With the eraser, what it holds runs out at once. */
export const soak = (glass: Element, wet: boolean) => { if (!calm()) glass.dispatchEvent(new Event(wet ? 'soak' : 'dry')) }

/**
 * Liquid of the button it is placed in: it fills it, up to `top` pixels from the edge, or only rises a little under the
 * pointer. `low` is what it holds at rest, from 0 to 1. `level` shows a measure instead, also from 0 to 1. With `poured`, it
 * starts full and runs out. `pace` is the least time between two steps of its movement, in ms: see `flow`. See also `soak`.
 */
export const Liquid = memo(function Liquid({ full = false, top: brim = TOP, low = 0, level, poured = false, pace }: { full?: boolean; top?: number; low?: number; level?: number; poured?: boolean; pace?: number }) {
  const view = useRef<SVGSVGElement>(null)
  const wanted = useRef({ full, level })
  const changed = useRef<() => void>(undefined)
  useEffect(() => {
    // In a menu, it can only be placed in the button inside, which is smaller.
    const glass = view.current?.closest('select') ?? view.current?.parentElement
    if (!glass || !view.current) return
    const paths = view.current.querySelectorAll('path')
    // The button can appear under a pointer that is already there.
    let width = 0, height = 0, over = glass.matches(':hover'), timer = 0
    // Drawn by the canvas behind the page when it can: see board.ts.
    let seat = join(glass, view.current, () => { seat = undefined; surface.show() })
    const surface = flow({ y: 0 }, ({ y }, swell, wave) => {
      const empty = y > height + 3
      if (seat) { seat.put(empty ? undefined : { y, swell, wave, width, height }); return !empty }
      put(paths, empty ? NOTHING : layers({ y, width, bottom: height, swell, wave }))
      return !empty
    }, view.current, pace)
    const place = () => {
      const part = wanted.current.level ?? (over ? low ? low + 0.2 : HOVER : low)
      return { y: wanted.current.full || timer ? brim : part > 0 ? Math.max(brim, height * (1 - part)) : height + 6 }
    }
    changed.current = () => { if (height) surface.to(place()) }
    const resized = new ResizeObserver(() => {
      const first = !height
      // One more pixel: the width of a key is not a whole number.
      width = glass.clientWidth + 1
      height = glass.clientHeight
      if (first) surface.jump(place()); else surface.to(place())
    })
    resized.observe(glass)
    const enter = () => { over = true; if (wanted.current.full) surface.stir(); else surface.to(place()) }
    const leave = () => { over = false; surface.to(place()) }
    const empty = () => {
      clearTimeout(timer)
      timer = 0
      glass.removeAttribute('data-soaked')
      surface.to(place())
    }
    const fill = () => {
      clearTimeout(timer)
      timer = window.setTimeout(empty, SOAK)
      glass.setAttribute('data-soaked', '')
      surface.to(place())
      surface.stir()
    }
    const dry = () => { over = false; empty() }
    const all = { pointerenter: enter, pointerleave: leave, soak: fill, dry }
    for (const [type, act] of Object.entries(all)) glass.addEventListener(type, act)
    if (poured && !calm()) fill()
    return () => {
      seat?.leave()
      resized.disconnect()
      surface.stop()
      clearTimeout(timer)
      for (const [type, act] of Object.entries(all)) glass.removeEventListener(type, act)
    }
  }, [brim, low, poured, pace])
  useEffect(() => { wanted.current = { full, level }; changed.current?.() }, [full, level])
  return <svg ref={view} className="liquid-view" aria-hidden="true"><path className="behind" /><path /><path className="crest" /></svg>
})

/** Button full for the main action and for a choice in use. */
export function Button({ className = '', children, type = 'button', low, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { low?: number }) {
  const full = p['aria-pressed'] === true || className.split(' ').includes('primary')
  return (
    <button type={type} {...p} className={`liquid${full ? ' full' : ''} ${className}`}>
      <Liquid full={full} low={low} />{children}
    </button>
  )
}

const SIGNS = { up: 'M1.5 8.5 6 4l4.5 4.5', down: 'M1.5 4 6 8.5 10.5 4', cross: 'M2 2l8 8M10 2l-8 8', pen: 'M1.5 10.5 2.2 7.8 8.3 1.7l2 2-6.1 6.1zM6.9 3.1l2 2', more: 'M1.5 6h.01M6 6h.01M10.5 6h.01' }
/** Small sign of a button without text, with the thin line of the menus. */
export const Sign = ({ name }: { name: keyof typeof SIGNS }) => <svg className="sign" viewBox="0 0 12 12" aria-hidden="true"><path d={SIGNS[name]} /></svg>

// ----------------------------------------------------------------- fields

/**
 * Shallow liquid at the bottom of the element it is placed in: grey and `low` at rest, coloured and `high` in a field in use,
 * which each key stirs, or under the pointer. Both in pixels.
 */
function Shallow({ low, high, hover = false }: { low: number; high: number; hover?: boolean }) {
  const view = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const owner = view.current?.parentElement
    if (!owner || !view.current) return
    const [film, ...paths] = view.current.querySelectorAll('path')
    let width = 0, height = 0
    const liquid = flow({ depth: low }, ({ depth }, swell, wave) => {
      // The focus can come before the size.
      if (!width) return false
      const on = Math.min(1, Math.max(0, (depth - low) / (high - low)))
      const surge = swell * (0.3 + 0.7 * on)
      const shapes = layers({ y: height - depth, width, bottom: height, swell: surge, wave })
      film.setAttribute('d', on < 1 ? shapes[1] : '')
      put(paths, on ? shapes : NOTHING)
      for (const [i, part] of [0.35, 1, 0.6].entries()) paths[i].style.opacity = String(on * part)
      return on > 0
    }, view.current)
    const resized = new ResizeObserver(() => { width = owner.clientWidth; height = owner.clientHeight; liquid.show() })
    resized.observe(owner)
    const enter = () => { liquid.to({ depth: high }); liquid.stir() }
    const leave = () => liquid.to({ depth: low })
    const type = () => liquid.stir()
    const [start, end] = hover ? ['pointerenter', 'pointerleave'] : ['focusin', 'focusout']
    owner.addEventListener(start, enter)
    owner.addEventListener(end, leave)
    owner.addEventListener('input', type)
    return () => {
      resized.disconnect()
      liquid.stop()
      owner.removeEventListener(start, enter)
      owner.removeEventListener(end, leave)
      owner.removeEventListener('input', type)
    }
  }, [low, high, hover])
  return <svg ref={view} className="liquid-view" aria-hidden="true"><path className="film" /><path className="behind" /><path /><path className="crest" /></svg>
}

/** Field: a grey shape with a little liquid at the bottom. */
export const Field = ({ unit, ...p }: InputHTMLAttributes<HTMLInputElement> & { unit?: ReactNode }) => (
  <span className="basin"><input {...p} />{unit && <span className="unit" aria-hidden="true">{unit}</span>}<Shallow low={3} high={8} /></span>
)

/** Action written as a text, above a film of liquid. */
export const Link = ({ className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p} className={`link ${className}`}>{children}<Shallow low={1} high={4} hover /></button>
)

/** Part of a page that opens under its title. */
export const Fold = ({ name, children }: { name: string; children: ReactNode }) => (
  <details><summary>{name}<Shallow low={1} high={4} hover /></summary>{children}</details>
)

/** Says that a list is empty: only a little liquid is left at the bottom. */
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}<Shallow low={3} high={8} hover /></p>

/** Progress, from 0 to 1. Without a value, the liquid goes by again and again. */
export function Gauge({ label, value }: { label: string; value?: number }) {
  const view = useRef<SVGSVGElement>(null)
  const part = useRef(value ?? 1)
  const changed = useRef<() => void>(undefined)
  useLayoutEffect(() => {
    const svg = view.current
    if (!svg) return
    const paths = svg.querySelectorAll('path')
    let width = 0, height = 0
    const liquid = flow({ at: 0 }, ({ at }, swell, wave) => {
      put(paths, layers({ y: TOP, width: at, bottom: height, swell: swell * 0.8, wave }))
      return true
    }, svg)
    changed.current = () => liquid.to({ at: part.current * width })
    const resized = new ResizeObserver(() => { width = svg.clientWidth; height = svg.clientHeight; liquid.jump({ at: part.current * width }) })
    resized.observe(svg)
    return () => { resized.disconnect(); liquid.stop() }
  }, [])
  useEffect(() => { part.current = value ?? 1; changed.current?.() }, [value])
  return (
    <span className={value === undefined ? 'gauge passing' : 'gauge'} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === undefined ? undefined : Math.round(value * 100)}>
      <svg ref={view} className="liquid-view" aria-hidden="true"><path className="behind" /><path /><path className="crest" /></svg>
    </span>
  )
}

/** The handle of a slider is 22 px wide: its centre stops before the ends. */
const REACH = 11

/** Liquid of a slider, full up to its handle. `stir` is to be called when the hand moves it. */
export function useTube(fill: number) {
  const view = useRef<SVGSVGElement>(null)
  const part = useRef(fill)
  const tube = useRef<ReturnType<typeof flow>>(undefined)
  useLayoutEffect(() => {
    const svg = view.current
    if (!svg) return
    const paths = svg.querySelectorAll('path')
    let width = 0, height = 0
    // Drawn by the canvas behind the page when it can, with its groove: see board.ts.
    let seat = join(svg.parentElement!, svg, () => { seat = undefined; liquid.show() }, true)
    const liquid = flow({}, (_, swell, wave) => {
      const at = REACH + part.current * (width - 2 * REACH)
      if (seat) { seat.put(width ? { y: TOP, swell: swell * 1.1, back: swell, wave, width: at, height } : undefined); return true }
      put(paths, layers({ y: TOP, width: at, bottom: height, swell: swell * 1.1, back: swell, wave }))
      return true
    }, svg)
    tube.current = liquid
    const measure = () => { width = svg.clientWidth; height = svg.clientHeight; if (width) liquid.show() }
    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(svg)
    return () => { seat?.leave(); resized.disconnect(); liquid.stop() }
  }, [])
  useLayoutEffect(() => {
    if (part.current === fill) return
    part.current = fill
    tube.current?.show()
  }, [fill])
  return { view, stir: () => tube.current?.stir() }
}
