import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { LETTERS, paintFlask, paintName, type Drawn } from './brandPaint'
import { CORK, FLASK } from './glassware'
import { behindAt, calm, curve, FALL_ANGLE, FLASK_BACK, flow, joinPicture, onTick, PIVOT, prepareSpill, SPILL_TIME, useCalm } from '../liquid'

/** Name shown on screen. The installed name is in package.json (productName). */
export const NAME = 'Keylixir'

const DOTS = [59.6, 79.8]
/** Height of the surface in the letters, for a level from 0 to 1. */
const nameLevel = (level: number) => 23 - 22 * level

/** Whether the canvas of the bar draws the logo (see Potion), and what to tell it when the liquid has moved. */
interface Pictured { on: boolean; changed: () => void }
type PicturedRef = RefObject<Pictured>

/** Gives the last shapes of the liquid to the paths `.surface` of the drawing. */
function apply(view: Drawn) {
  const paths = view.querySelectorAll('.surface')
  view.shapes?.forEach((d, i) => paths[i]?.setAttribute('d', d))
}

/**
 * Surface of a liquid of the logo, with the waves of the controls: gives its `d` to the paths `.surface` of the drawing, for
 * the surface behind, the body and the bright edge, or to the canvas of the bar while it draws the logo. `y` and the place
 * from one side to the other are in units of the drawing, `unit` is the size of one in pixels.
 */
function useSurface(y: number, [from, to]: [number, number], unit = 1, pictured?: PicturedRef) {
  const view = useRef<Drawn>(null)
  const level = useRef(y)
  const liquid = useRef<ReturnType<typeof flow<{ y: number }>>>(undefined)
  useLayoutEffect(() => {
    const svg = view.current!
    const surface = liquid.current = flow({ y: level.current }, ({ y }, swell, wave) => {
      const line = (up: (x: number) => number) => curve(from, to, (x) => y + up(x * unit) / unit)
      const top = line((x) => swell * wave(x))
      const rest = `L${to} 90L${from} 90Z`
      svg.shapes = [
        `M${line((x) => behindAt(x, swell, wave)).join('L')}${rest}`,
        `M${top.join('L')}${rest}`,
        `M${top.join('L')}L${line((x) => swell * wave(x) + 1.3).toReversed().join('L')}Z`,
      ]
      if (pictured?.current.on) pictured.current.changed()
      else apply(svg)
      return true
    }, svg)
    surface.show()
    return surface.stop
  }, [from, to, unit, pictured])
  useEffect(() => {
    if (level.current === y) return
    level.current = y
    liquid.current?.to({ y })
  }, [y])
  return { view, liquid }
}

/** Name of the application in its own letters: tubes filled with the same liquid as the flask. `level` goes from 0 to 1. */
function Wordmark({ level, pictured }: { level: number; pictured?: PicturedRef }) {
  const id = useId()
  const letters = <path d={LETTERS} />
  const { view } = useSurface(nameLevel(level), [-3, 97], 1.4, pictured)
  return (
    <svg ref={view} className="wordmark" viewBox="0 0 94 30" role="img" aria-label={NAME}>
      <linearGradient id={`${id}-dye`} gradientUnits="userSpaceOnUse" x2="94" y2="0"><stop stopColor="var(--liquid-a)" /><stop offset="1" stopColor="var(--liquid-b)" /></linearGradient>
      {['behind', 'body', 'edge'].map((part) => <clipPath key={part} id={`${id}-${part}`}><path className="surface" /></clipPath>)}
      {letters}
      {DOTS.map((x) => <circle key={x} cx={x} cy="3.8" r="1.9" />)}
      <g stroke={`url(#${id}-dye)`} clipPath={`url(#${id}-behind)`} opacity="0.35">{letters}</g>
      <g stroke={`url(#${id}-dye)`} clipPath={`url(#${id}-body)`}>{letters}</g>
      <g className="edge" clipPath={`url(#${id}-edge)`}>{letters}</g>
    </svg>
  )
}

/** Level of the liquid when the flask is empty and full, in its drawing. */
const EMPTY = 51
const FULL = 14
/** Large flask of the welcome page: it fills up while the keyboard is being read. Strikes stir it. Broken, it comes back empty, then fills. */
function Flask({ level, hits, broken, pictured }: { level: number; hits: number; broken: boolean; pictured?: PicturedRef }) {
  const id = useId()
  const y = 49 - (49 - FULL) * level
  // Wider than the flask: the liquid stays level while the flask leans.
  const { view, liquid } = useSurface(y, [-30, 78], 1, pictured)
  useEffect(() => { if (hits) liquid.current?.stir(1 + hits * 0.45) }, [hits])
  useEffect(() => {
    if (!broken) return
    liquid.current?.jump({ y: EMPTY })
    const timer = setTimeout(() => liquid.current?.to({ y }), FLASK_BACK + 150)
    return () => clearTimeout(timer)
  }, [broken])
  return (
    <svg ref={view} className="glass flask" viewBox="0 0 48 52" aria-hidden="true" onPointerEnter={() => liquid.current?.stir()}>
      <linearGradient id={`${id}-dye`} gradientUnits="userSpaceOnUse" x1="6" x2="42"><stop stopColor="var(--liquid-a)" /><stop offset="1" stopColor="var(--liquid-b)" /></linearGradient>
      <clipPath id={id}><path d={FLASK} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <g className="upright" fill={`url(#${id}-dye)`}><path className="surface behind" /><path className="surface" /><path className="surface edge" /></g>
        {[[15, 2.2, 0], [24, 1.5, 1.1], [32, 2.6, 2.1], [20, 1.2, 2.9]].map(([x, r, delay]) => <circle key={x} className="bubble" cx={x} cy="50" r={r} style={{ animationDelay: `${delay}s` }} />)}
        <path className="shine" d="M12.4 28.6a12 12 0 0 1 4.3-6" />
      </g>
      <path className="cork" d={CORK} />
      <path className="outline" d={FLASK} />
    </svg>
  )
}

type State = 'whole' | 'falling' | 'broken'
const FALL_TIME = 380
/** Without another strike within this time, the flask stands up again: only quick strikes make it fall. */
const BALANCE = 450
/** The scene of the fall stays ready for this time after the last strike. */
const PATIENCE = 6000
/** Margin around the logo for the pieces of glass. */
const AROUND = 28
/** Seven to ten, so that nobody knows when the flask falls. */
const strength = () => 7 + Math.floor(Math.random() * 4)

/**
 * The flask and the name. A hidden game: each quick strike tilts the flask a little more, until it falls on the name,
 * breaks and eats it away. Then everything goes back in place. Not announced to screen readers, and nothing depends on it.
 */
export function Potion({ className, flask, name, heading, bar }: { className: string; flask: number; name: number; heading?: boolean; bar?: boolean }) {
  const [state, setState] = useState<State>('whole')
  const self = useRef<HTMLDivElement>(null)
  const pictured = useRef<Pictured>({ on: false, changed: () => {} })
  const { on } = useCalm()
  const [hits, setHits] = useState(0)
  const [ready, setReady] = useState(false)
  const [limit, setLimit] = useState(strength)
  const canvas = useRef<HTMLCanvasElement>(null)
  const draw = useRef<(ms: number) => void>(null)

  useEffect(() => {
    if (state !== 'whole' || !hits) return
    const timer = setTimeout(() => setHits(0), BALANCE)
    return () => clearTimeout(timer)
  }, [state, hits])

  useEffect(() => {
    if (state !== 'whole' || hits || !ready) return
    const timer = setTimeout(() => setReady(false), PATIENCE)
    return () => clearTimeout(timer)
  }, [state, hits, ready])

  useEffect(() => {
    if (state !== 'falling') return
    const timer = setTimeout(() => { setHits(0); setLimit(strength()); setState('broken') }, FALL_TIME)
    return () => clearTimeout(timer)
  }, [state])

  // Prepared at the first strike: it takes a moment, which would show at the time of the shock.
  useLayoutEffect(() => {
    const view = canvas.current
    const box = view?.parentElement
    if (!ready || !view || !box) return
    const around = view.getBoundingClientRect()
    const word = box.querySelector('.wordmark')!.getBoundingClientRect()
    const vessel = box.querySelector<HTMLElement>('.vessel')!
    const style = getComputedStyle(box)
    draw.current = prepareSpill(view, {
      width: around.width, height: around.height,
      flask: { x: AROUND + vessel.offsetLeft, y: AROUND + vessel.offsetTop, unit: vessel.offsetWidth / 48 },
      word: { x: word.left - around.left, y: word.top - around.top, unit: word.width / 94 },
      letters: LETTERS, dots: DOTS, level: nameLevel(name),
      colors: { glass: style.getPropertyValue('--glass'), cork: getComputedStyle(box.querySelector('.cork')!).fill, from: style.getPropertyValue('--liquid-a'), to: style.getPropertyValue('--liquid-b') },
    })
  }, [ready, name])

  useLayoutEffect(() => {
    if (state !== 'broken') return
    const start = performance.now()
    let frame = 0
    const next = () => {
      const ms = performance.now() - start
      if (ms >= SPILL_TIME) { setReady(false); setState('whole'); return }
      draw.current?.(ms)
      frame = requestAnimationFrame(next)
    }
    next()
    return () => cancelAnimationFrame(frame)
  }, [state])

  // In the bar, the bubbles are paused in the style sheet and moved on by the clock. At rest, the canvas of the bar draws
  // the logo (see board.ts); as soon as the pointer is over it, or it leans, falls or breaks, the drawing of the page does.
  useLayoutEffect(() => {
    const potion = self.current, shown = pictured.current
    if (!bar || !potion) return
    const flask = potion.querySelector<Drawn>('.flask')!, word = potion.querySelector<Drawn>('.wordmark')!
    const moves = flask.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation)
    let elapsed = Number(moves[0]?.currentTime ?? 0), over = false, lost = false
    const step = () => { for (const move of moves) move.currentTime = elapsed }
    const give = () => {
      if (!shown.on) return
      shown.on = false
      apply(flask)
      apply(word)
      step()
      potion.removeAttribute('data-pictured')
      seat?.show(false)
    }
    const seat = joinPicture(potion, AROUND, (context, ratio) => { paintFlask(context, flask, ratio, elapsed); paintName(context, word) }, () => { lost = true; give() })
    shown.changed = () => seat?.changed()
    const still = () => potion.classList.contains('whole') && !potion.classList.contains('leaning') && !over
      && !potion.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity)
    const take = () => {
      if (shown.on || !seat || lost || !still()) return
      shown.on = true
      potion.setAttribute('data-pictured', '')
      seat.show(true)
    }
    const enter = () => { over = true; give() }
    const leave = () => { over = false }
    potion.addEventListener('pointerenter', enter)
    potion.addEventListener('pointerleave', leave)
    const moved = new MutationObserver(() => { if (!still()) give() })
    moved.observe(potion, { attributes: true, attributeFilter: ['class'] })
    const stop = onTick((ms) => {
      elapsed += ms
      if (shown.on) seat!.changed()
      else { step(); take() }
    })
    take()
    return () => {
      stop()
      moved.disconnect()
      potion.removeEventListener('pointerenter', enter)
      potion.removeEventListener('pointerleave', leave)
      give()
      seat?.leave()
    }
  }, [bar, on, pictured])

  const strike = () => {
    if (state !== 'whole' || calm()) return
    setReady(true)
    if (hits + 1 < limit) setHits(hits + 1)
    else setState('falling')
  }

  const lean = state === 'falling' ? FALL_ANGLE : state === 'broken' ? 0 : 34 * (hits / (limit - 1)) ** 1.1
  const word = <Wordmark level={name} pictured={bar ? pictured : undefined} />
  return (
    <div ref={self} className={`potion ${className} ${state}${lean ? ' leaning' : ''}`}
      style={{ '--lean': `${lean}deg`, '--fall-time': `${FALL_TIME}ms`, '--flask-back': `${FLASK_BACK}ms`, '--around': `${AROUND}px` } as CSSProperties}>
      <button type="button" className="vessel" tabIndex={-1} aria-hidden="true" onClick={strike} style={{ transformOrigin: `${(PIVOT[0] / 48) * 100}% ${(PIVOT[1] / 52) * 100}%` }}>
        <Flask level={flask} hits={hits} broken={state === 'broken'} pictured={bar ? pictured : undefined} />
      </button>
      {heading ? <h1>{word}</h1> : word}
      {ready && <canvas ref={canvas} className="spill" />}
    </div>
  )
}

/** Flask and name in the bar. */
export const Brand = () => <Potion className="brand" flask={0.55} name={0.4} bar />
