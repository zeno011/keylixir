import { useId, useLayoutEffect, useRef } from 'react'
import { joinPour } from './board'
import { calm } from './calm'
import { DRIFT, inSight, layers, onTick, REST, waveAt } from './flow'
import { NOTHING, put } from './paths'
import { CORNER, Pool, Stream, TOP, type Box } from './stream'

/** In a menu, the stream goes faster than between buttons: it follows the pointer. */
const HURRY = 2.2
/** Mean depth of liquid, in pixels, over which a name is written for the liquid, and under which it no longer is. */
const COVERED = 17
const BARE = 12
/** Room around a button for the soft joints with the stream. */
const AROUND = 30

/**
 * Liquid of the chosen button of a group. It goes to another choice in a stream, see stream.ts: one button empties, the other
 * one fills. To be placed in the group, next to the buttons. The style sheet reads `data-lit`, for a name under the liquid,
 * and `data-dip`, for the small text at its end. `rise` is the room above the group for a stream that goes sideways. In a
 * `menu`, the liquid goes to the choice that has the pointer or the focus, and back to the chosen one.
 */
export function Pour({ index, rise, menu = false }: { index: number; rise?: number; menu?: boolean }) {
  const id = useId()
  const view = useRef<SVGSVGElement>(null)
  const go = useRef<(index: number) => void>(undefined)
  const own = useRef(index)
  useLayoutEffect(() => {
    const svg = view.current
    const group = svg?.parentElement
    if (!svg || !group) return
    const all = (selector: string) => [...svg.querySelectorAll<SVGElement>(selector)]
    const moving = all('.moving'), streams = all('.stream'), windows = all('clipPath path'), soft = all('filter'), softBodies = all('.soft path')
    const [dye] = all('linearGradient'), [drops] = all('.drops')
    const sides = all('.pool').map((side) => [...side.querySelectorAll('path')])
    let chosen = -1, phase = Math.random(), frame = 0, time = 0, handing = false
    let rest: Box | undefined, resting: HTMLElement | undefined
    let run: { stream: Stream; old: HTMLElement; next: HTMLElement; names: (() => void)[] } | undefined

    const buttons = () => [...group.querySelectorAll<HTMLElement>(menu ? 'option' : ':scope > :is(button, .button)')]
    const boxOf = (o: HTMLElement): Box => ({ x: o.offsetLeft, y: o.offsetTop, w: o.offsetWidth, h: o.offsetHeight })
    const inPlace = () => !!run && ([[run.old, run.stream.a.box], [run.next, run.stream.b.box]] as const).every(([o, box]) => {
      const now = boxOf(o)
      return now.x === box.x && now.y === box.y && now.w === box.w && now.h === box.h
    })
    const set = (o: Element, values: Record<string, number>) => { for (const name in values) o.setAttribute(name, String(values[name])) }
    /** The liquid only shows in the shape of the button, and a little above it. */
    const frameIt = (side: number, { x, y, w, h }: Box) => {
      windows[side].setAttribute('d', `M${x} ${y - 12}h${w}v${h - CORNER + 12}q0 12 -12 12h${2 * CORNER - w}q-12 0 -12 -12z`)
      set(soft[side], { x: x - AROUND, y: y - AROUND, width: w + 2 * AROUND, height: h + 2 * AROUND })
    }
    // At rest, drawn by the canvas behind the page when it can: see board.ts. The stream stays here.
    let seat = menu ? undefined : joinPour(group, svg, () => { seat = undefined; settle() })
    const draw = () => {
      if (seat) {
        put(sides[1], NOTHING)
        const box = rest
        return seat.rest(resting, box && { y: TOP, swell: REST, wave: (at, shift) => waveAt(box.x + at, phase, shift), width: box.w, height: box.h })
      }
      if (!rest) return put(sides[1], NOTHING)
      const { x, y, w, h } = rest
      put(sides[1], layers({ x, y: y + TOP, width: w, bottom: y + h, swell: REST, wave: (at, shift) => waveAt(at, phase, shift) }))
    }
    /** Everything in its place, at once. */
    const settle = () => {
      cancelAnimationFrame(frame)
      frame = 0
      run = undefined
      const list = buttons()
      for (const [i, o] of list.entries()) for (const name of ['data-lit', 'data-dip']) o.toggleAttribute(name, i === chosen)
      for (const o of moving) o.style.display = 'none'
      put(sides[0], NOTHING)
      resting = list[chosen]?.offsetWidth ? list[chosen] : undefined
      rest = resting && boxOf(resting)
      if (rest) frameIt(1, rest)
      draw()
    }
    /** Follows the liquid over the name and over the small text of a button. */
    const namesOf = (o: HTMLElement, pool: Pool) => {
      const small = o.querySelector('small')
      const name = document.createRange()
      name.selectNodeContents(o)
      if (small) name.setEndBefore(small)
      const start = o.getBoundingClientRect().left - pool.box.x
      const follow = (attribute: string, { left, right }: DOMRect) => () => {
        const depth = pool.depth(left - start, right - start)
        if (depth > COVERED) o.setAttribute(attribute, ''); else if (depth < BARE) o.removeAttribute(attribute)
      }
      return [follow('data-lit', name.getBoundingClientRect()), ...small ? [follow('data-dip', small.getBoundingClientRect())] : []]
    }
    const move = (now: number) => {
      if (!run) return
      const { stream, names } = run
      const ms = Math.min(50, Math.max(0, now - time)) * (menu ? HURRY : 1)
      time = now
      phase += ms / 1000 * 0.5
      stream.step(ms)
      if (stream.t >= stream.end) return settle()
      const shapes = stream.shapes(phase)
      put(sides[0], shapes.a)
      put(sides[1], shapes.b)
      softBodies[0].setAttribute('d', shapes.a[1])
      softBodies[1].setAttribute('d', shapes.b[1])
      for (const o of streams) o.setAttribute('d', shapes.stream)
      drops.setAttribute('d', shapes.drops)
      for (const follow of names) follow()
      // The canvas lets go of the liquid in the frame where the stream takes it.
      if (handing) { handing = false; seat?.rest(undefined) }
      frame = requestAnimationFrame(move)
    }
    go.current = (to) => {
      if (to === chosen) return
      const list = buttons()
      const next = list[to]
      let old = list[chosen]
      chosen = to
      if (!old?.offsetWidth || !next?.offsetWidth || calm()) return settle()
      let a: Pool | undefined, b: Pool | undefined
      // After a change of mind on the way, the fuller button pours. The other one keeps its liquid if it is the new choice.
      if (run && inPlace()) {
        const { a: first, b: second } = run.stream
        if (run.old === next) [a, b] = [second, first]
        else if (second.volume / second.full >= first.volume / first.full) a = second
        else { a = first; old = run.old }
      }
      a ??= new Pool(boxOf(old), true)
      b ??= new Pool(boxOf(next), false)
      for (const o of list) if (o !== old && o !== next) { o.removeAttribute('data-lit'); o.removeAttribute('data-dip') }
      const stream = new Stream(a, b, rise)
      run = { stream, old, next, names: [...namesOf(old, a), ...namesOf(next, b)] }
      frameIt(0, a.box)
      frameIt(1, b.box)
      for (const o of moving) o.style.display = ''
      handing = true
      // The stream goes from the colour of the place it leaves to the one of the place it reaches.
      set(dye, { x1: stream.from, y1: a.box.y + a.box.h * (1 + stream.down) / 2, x2: stream.to + 0.01, y2: b.box.y + b.box.h * (1 - stream.down) / 2 })
      for (const [i, part] of [(stream.from - a.box.x) / a.box.w, (stream.to - b.box.x) / b.box.w].entries()) {
        dye.querySelectorAll('stop')[i].style.stopColor = `color-mix(in srgb, var(--liquid-b) ${(part * 100).toFixed(1)}%, var(--liquid-a))`
      }
      if (frame) return
      time = performance.now()
      frame = requestAnimationFrame(move)
    }
    // Also called when the chosen name, in bold, widens the group: the liquid keeps flowing if its buttons are still in place.
    const resized = new ResizeObserver(() => {
      // A menu that closes forgets where the pointer was.
      if (menu && !group.offsetWidth) chosen = own.current
      if (!inPlace()) settle()
    })
    resized.observe(group)
    const end = new AbortController()
    if (menu) {
      const reach = (e: Event) => {
        const item = e.target instanceof Element ? e.target.closest('option') : null
        if (item && !item.disabled) go.current?.(buttons().indexOf(item))
      }
      for (const type of ['pointerover', 'focusin']) group.addEventListener(type, reach, { signal: end.signal })
      group.addEventListener('pointerleave', () => go.current?.(own.current), { signal: end.signal })
    }
    const sighted = inSight(svg, () => { if (!run) draw() })
    const still = onTick((ms) => {
      if (run || !rest) return
      phase += DRIFT * ms / 1000
      if (sighted.seen()) { if (seat) seat.move(); else draw() }
    })
    return () => { seat?.leave(); still(); sighted.stop(); end.abort(); resized.disconnect(); cancelAnimationFrame(frame) }
  }, [rise, menu])
  useLayoutEffect(() => { own.current = index; go.current?.(index) }, [index])
  const liquid = { fill: `url(#${id}-dye)` }
  return (
    <svg ref={view} className="liquid-view pour" aria-hidden="true">
      <linearGradient id={`${id}-dye`} gradientUnits="userSpaceOnUse"><stop offset="0.2" /><stop offset="0.8" /></linearGradient>
      {['a', 'b'].map((side) => (
        <g key={side}>
          <clipPath id={`${id}-${side}`}><path /></clipPath>
          <filter id={`${id}-soft-${side}`} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation="4" />
            <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -9.5" />
          </filter>
          <g className="moving" filter={`url(#${id}-soft-${side})`}>
            <g className="soft" clipPath={`url(#${id}-${side})`}><path /></g>
            <path className="stream" style={liquid} />
          </g>
        </g>
      ))}
      <g className="moving" style={liquid}><path className="drops" /><path className="stream" /></g>
      {['a', 'b'].map((side) => <g key={side} className="pool" clipPath={`url(#${id}-${side})`}><path className="behind" /><path /><path className="crest" /></g>)}
    </svg>
  )
}
