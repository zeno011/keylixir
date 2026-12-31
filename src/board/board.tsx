import { memo, useId, useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react'
import { around, cellsOf, rowOf, type Cell } from './cells'
import { Fused } from './fused'
import { lightOf } from './light'
import { Liquid, soak } from '../liquid'
import { keyId, type Key } from '../protocol/keyboard'
import { label } from '../protocol/keycodes'
import { WIDTH, heightOf } from '../protocol/sizes'
import { erases, stroke } from './stroke'
import { fromHex, inkOn } from '../ui/colour'

/** What a key says of its advanced function. */
export const advancedMark = ({ advanced: { kind } }: Key) =>
  kind === 'none' ? '' : kind === 'unknown' ? <span className="warn">?</span> : <span className="good">{kind.toUpperCase()}</span>

/** Codes of the blue and white keys of the KEYZ ELITE 400 HE BW. The others are grey. */
const BLUE = new Set([40, 41, 44, 79, 80, 81, 82, 88])
const isWhite = (code: number) => (code >= 4 && code <= 39) || (code >= 45 && code <= 56) || (code >= 58 && code <= 61) || (code >= 66 && code <= 69) || (code >= 89 && code <= 100)
/** White keys whose print is centred, like on the others: F1 to F12 and the number pad. */
const isCentred = (code: number) => (code >= 58 && code <= 69) || (code >= 89 && code <= 99)
/** Colour of a real key, from its factory code. */
export const capOf = (code: number) => (BLUE.has(code) ? 'blue' : isWhite(code) ? 'white' : 'grey')

/** Lock lights printed on the plate, between the letters and the number pad. */
const LOCKS = ['NUM', 'CAPS', 'WIN', 'SCR']

/** The liquid of a key goes higher than in a button: the print of the key is at its top. */
const KEY_TOP = 1.5

/** The keyboard seen from above, in its real colours. The light shows between the keys, so that what is written on them stays readable. */
export function Board(props: {
  keys: Key[]
  selected?: string[]
  /** `first`: a click, or the first key of a slide. `erase`: only while painting. */
  onKey?: (k: Key, first: boolean, erase: boolean) => void
  /** A stroke begins, then ends. Not told for a key reached without a pointer. */
  onStroke?: (on: boolean) => void
  caption?: (k: Key) => ReactNode
  text?: (k: Key) => string
  title?: (k: Key) => string
  style?: (k: Key) => CSSProperties | undefined
  /** Measure shown by the liquid in a key, from 0 to 1. */
  level?: (k: Key) => number
  /** Colour of the light under a key. */
  led?: (k: Key) => string | undefined
  /** Calls back when the colours given by `led` change without the board being drawn again. */
  onLed?: (change: () => void) => () => void
  /** Light of the two edges, behind the keyboard. */
  desk?: ReactNode
  /** Holding the button and sliding reaches several keys. */
  sliding?: boolean
  /**
   * The same, with the look of a painting: a key fills for a moment instead of being selected. The right button of the mouse
   * erases, and so do Delete and Backspace on the key that has the focus.
   */
  painting?: boolean
  /** Colour of the brush, which fills a key when it is painted. */
  drop?: string
}) {
  const { keys, selected = [], onKey, onStroke, caption, text = (k) => label(k.codes[0]), title = text, style, level, led, onLed, desk, painting, sliding = painting, drop } = props
  const reach = (k: Key, button: HTMLElement, first: boolean, erase = false) => {
    if (painting) soak(button.querySelector('.face')!, !erase)
    onKey?.(k, first, erase)
  }
  // A stroke goes on while the board is drawn again: it needs the functions of the last drawing.
  const latest = useRef({ keys, reach, onStroke })
  latest.current = { keys, reach, onStroke }
  const slide = (e: Press<HTMLElement>) => {
    let first = true
    stroke(e, (button, _, erase) => {
      const key = latest.current.keys.find((k) => keyId(k) === button.dataset.key)
      if (!key) return
      // A value being typed is for the keys selected until now: its field gives it before the selection changes.
      if (first && document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
      latest.current.reach(key, button, first, erase)
      first = false
    }, painting, (on) => latest.current.onStroke?.(on))
  }
  // Empty rows at the top of the matrix must not leave a gap.
  const top = Math.min(...keys.map((k) => k.shape.row))
  const cols = Math.max(...keys.map((k) => k.shape.col + WIDTH[k.shape.ratio]))
  const rows = Math.max(...keys.map((k) => rowOf(k) + heightOf(k.shape.ratio))) - top
  // The keyboard does not list its volume knob: it is drawn when its corner is free.
  const knob = !keys.some((k) => k.shape.row === top && k.shape.col + WIDTH[k.shape.ratio] > cols - 1.5)
  const locks = knob && !keys.some((k) => k.shape.row - top < 3.25 && k.shape.col < 15.5 && k.shape.col + WIDTH[k.shape.ratio] > 15)
  // The colours of the light are written by hand, after each drawing and at each new reading, without React.
  const board = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLCanvasElement>(null)
  const lit = useRef(led)
  lit.current = led
  const cells = useMemo(() => keys.map((k) => ({ id: keyId(k), key: k, cells: cellsOf(k, top) })), [keys, top])
  useLayoutEffect(() => {
    const draw = () => {
      const colour = lit.current
      const shown = new Map(cells.map((c) => [c.id, colour?.(c.key)]))
      for (const button of board.current?.querySelectorAll<HTMLElement>('button[data-key]') ?? []) {
        const c = shown.get(button.dataset.key!)
        if (c === undefined) delete button.dataset.led
        else if (button.dataset.led !== c) button.dataset.led = c
      }
      if (glow.current) drawGlow(glow.current, cols, rows, cells.flatMap((c) => c.cells.map((cell) => ({ ...cell, color: shown.get(c.id) }))))
    }
    draw()
    return onLed?.(draw)
  })
  return (
    <div className="keyboard">
      {desk}
      <div className="case"><div className="plate"><div ref={board} className={painting ? 'board painted' : 'board'} style={{ aspectRatio: `${cols} / ${rows}`, ...drop && { '--brush': drop, '--brush-ink': inkOn(fromHex(drop)) } } as CSSProperties} onPointerDown={sliding ? slide : undefined}>
      <div className="well" style={{ left: `${(-EDGE / cols) * 100}%`, right: `${(-EDGE / cols) * 100}%`, top: `${(-EDGE / rows) * 100}%`, bottom: `${(-EDGE / rows) * 100}%` }} aria-hidden="true">
        {led && <canvas ref={glow} className="glow" width={Math.ceil((cols + 2 * EDGE) * GLOW_SCALE)} height={Math.ceil((rows + 2 * EDGE) * GLOW_SCALE)} />}
        <Plate keys={keys} top={top} cols={cols} rows={rows} />
      </div>
      {keys.map((k) => {
        const { ratio, col } = k.shape
        const id = keyId(k)
        const kind = ratio === 11 ? ' iso' : ratio === 12 ? ' knob' : ''
        return (
          <button
            key={id} type="button" data-key={id} aria-pressed={selected.includes(id)} disabled={!onKey || ratio >= 13}
            className={`key${kind}`} onClick={(e) => { if (!sliding || !e.detail) reach(k, e.currentTarget, true) }}
            onKeyDown={painting ? (e) => { if (erases(e)) reach(k, e.currentTarget, true, true) } : undefined} title={title(k)}
            style={{
              left: `${(col / cols) * 100}%`, top: `${((rowOf(k) - top) / rows) * 100}%`,
              width: `${(WIDTH[ratio] / cols) * 100}%`, height: `${(heightOf(ratio) / rows) * 100}%`,
            }}
          >
            <span className={`cap ${capOf(k.factory)}${isCentred(k.factory) ? ' centred' : ''}`}>
              <span className="face" style={style?.(k)}>
                <span className="legend">{text(k)}</span>
                {caption && <span className="caption">{caption(k)}</span>}
                {(onKey || level) && ratio < 13 && <Liquid top={KEY_TOP} level={level?.(k)} />}
              </span>
            </span>
          </button>
        )
      })}
      {onKey && !painting && <Fused keys={keys} top={top} cols={cols} selected={selected.join(' ')} />}
      {knob && <span className="volume" style={{ left: `${((cols - 1.06) / cols) * 100}%`, width: `${112 / cols}%` }} aria-hidden="true" />}
      {locks && <span className="locks" style={{ left: `${(15 / cols) * 100}%`, width: `${50 / cols}%`, top: `${(1.35 / rows) * 100}%`, height: `${(1.9 / rows) * 100}%` }} aria-hidden="true">{LOCKS.map((l) => <i key={l}>{l}</i>)}</span>}
      </div></div></div>
    </div>
  )
}

/** Strip of plate drawn around the board, so that the openings on its sides are complete. */
const EDGE = 0.3
/** Round corners of the openings, and how far they go beyond the place of a key. */
const CORNER = 0.07
const MARGIN = 0.035

/** The white plate, with an opening around each group of keys. It casts its shadow on what is below: the light comes from there. */
const Plate = memo(function Plate({ keys, top, cols, rows }: { keys: Key[]; top: number; cols: number; rows: number }) {
  const id = useId()
  const area = { x: -EDGE, y: -EDGE, width: cols + 2 * EDGE, height: rows + 2 * EDGE }
  const cells = keys.flatMap((k) => cellsOf(k, top))
  return (
    <svg className="cover" viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`} preserveAspectRatio="none">
      <mask id={id} maskUnits="userSpaceOnUse" {...area}>
        <rect {...area} fill="#fff" />
        <path d={around(cells, MARGIN, CORNER)} fill="#000" />
      </mask>
      <rect {...area} mask={`url(#${id})`} />
    </svg>
  )
})

const GLOW_SCALE = 8
/**
 * Small picture of the light under the plate, enlarged and blurred by the style sheet. One picture for the whole
 * keyboard: changing the style of a hundred keys at each reading takes much more processor.
 */
function drawGlow(canvas: HTMLCanvasElement, cols: number, rows: number, lights: (Cell & { color?: string })[]) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = ctx.canvas
  const sx = width / (cols + 2 * EDGE)
  const sy = height / (rows + 2 * EDGE)
  ctx.clearRect(0, 0, width, height)
  // First a little larger than the keys, to reach the edge of the openings.
  for (const more of [0.12, 0]) {
    for (const l of lights) {
      if (!l.color) continue
      // Whole pixels, and cleared first: the lights are transparent, and those that overlap would add up.
      const x = Math.round((l.x + EDGE - more) * sx)
      const y = Math.round((l.y + EDGE - more) * sy)
      const place = [x, y, Math.round((l.x + l.w + EDGE + more) * sx) - x, Math.round((l.y + l.h + EDGE + more) * sy) - y] as const
      ctx.clearRect(...place)
      ctx.fillStyle = lightOf(l.color)
      ctx.fillRect(...place)
    }
  }
}
