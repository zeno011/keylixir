import { memo, useRef, useState, type CSSProperties } from 'react'
import { useText } from '../i18n'
import { erases, stroke } from './stroke'
import { Switch } from '../ui/ui'

/** LEDs on each side. The strip goes around the keyboard: 1 to 15 up the left side, then 16 to 30 back down the right one. */
const PER_SIDE = 15
export const SIDE_LEDS = PER_SIDE * 2
/** LED facing this one on the other side. */
const facing = (led: number) => SIDE_LEDS - 1 - led
/** From the front to the back of the keyboard. */
export const LEFT = Array.from({ length: PER_SIDE }, (_, i) => i)
export const RIGHT = LEFT.map(facing)

/** The LEDs of a side as a gradient, from the front of the keyboard to the back. They take `span` % of the length, after `start` %. */
export const stripOf = (leds: number[], color: (led: number) => string | undefined, towards: 'right' | 'top', unlit: string, start = 0, span = 100) =>
  `linear-gradient(to ${towards}, ${leds.map((led, i) => `${color(led) ?? unlit} ${(start + ((i + 0.5) / PER_SIDE) * span).toFixed(2)}%`).join(', ')})`

// The right side, seen level with the desk, in the proportions of the real keyboard.
const FRAME = { x: 160, y: 380, w: 1245, h: 460 }
type Point = [x: number, y: number]
const clip = (...points: Point[]) =>
  `polygon(${points.map(([x, y]) => `${(((x - FRAME.x) / FRAME.w) * 100).toFixed(2)}% ${(((y - FRAME.y) / FRAME.h) * 100).toFixed(2)}%`).join(', ')})`
/** First and last points of the line of light. It stops before both ends of the keyboard. */
const LINE_FROM = 255
const LINE_TO = 1305
const START = ((LINE_FROM - FRAME.x) / FRAME.w) * 100
const SPAN = ((LINE_TO - LINE_FROM) / FRAME.w) * 100
const FOOT = clip([203, 740], [715, 716], [778, 654], [1310, 588], [1369, 582], [1350, 645], [1314, 720], [1302, 727], [242, 781], [229, 775])
const LINE = clip([LINE_FROM, 744], [712, 723], [776, 659], [LINE_TO, 596], [LINE_TO, 610], [783, 673], [718, 737], [LINE_FROM, 757])
/** Around the line: where its light is the strongest. */
const HALO = clip([225, 730], [705, 708], [768, 644], [1335, 576], [1335, 640], [800, 702], [735, 766], [225, 786])

/** Middle of the line of light, with its two bends. */
const MIDDLE: Point[] = [[LINE_FROM, 750], [715, 730], [780, 666], [LINE_TO, 603]]
/** Rounded ends of the mark of an LED: half its width, see `.side-mark`. */
const ROUND = 20
/** Piece of the line lit by each LED, from the front to the back. */
const PIECES = LEFT.map((i) => {
  const step = (LINE_TO - LINE_FROM) / PER_SIDE
  const from = LINE_FROM + i * step + ROUND
  const to = LINE_FROM + (i + 1) * step - ROUND
  const at = (x: number): Point => {
    const end = MIDDLE.findIndex(([px], j) => j > 0 && px >= x)
    const [[ax, ay], [bx, by]] = [MIDDLE[end - 1], MIDDLE[end]]
    return [x, ay + ((x - ax) / (bx - ax)) * (by - ay)]
  }
  return `M${[at(from), ...MIDDLE.filter(([x]) => x > from && x < to), at(to)].map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`
})

// Keys along each edge, from the front to the back: position, depth, height, slope of the top, colour of the real key.
type Cap = [at: number, depth: number, height: number, slope: number, colour: 'white' | 'grey' | 'blue']
/** Ctrl, Shift, Caps Lock, Tab, ², Esc. */
const LEFT_KEYS: Cap[] = [[0, 1, 71, 0.04, 'grey'], [1, 1, 71, 0.05, 'grey'], [2, 1, 72, 0.08, 'grey'], [3, 1, 76, 0.1, 'grey'], [4, 1, 92, 0.15, 'white'], [5.25, 1, 92, 0.15, 'blue']]
/** Enter and + of the number pad, then -. The knob comes after. */
const RIGHT_KEYS: Cap[] = [[0, 2, 71, 0.045, 'blue'], [2, 2, 74, 0.08, 'grey'], [4, 1, 92, 0.155, 'grey']]

/** Height of the plate, which rises towards the back. */
const plate = (x: number) => 605 - (x - 190) * 0.116
const capPath = ([at, depth, height, slope]: Cap) => {
  const a = 290 + at * 153
  const b = 285 + (at + depth) * 153
  const middle = (a + b) / 2
  const top = (x: number) => plate(middle) - height - (x - middle) * slope
  return `M${a} ${plate(a) + 6}L${a + 14} ${top(a + 14) + 7}Q${a + 16} ${top(a + 16)} ${a + 23} ${top(a + 23)}L${b - 16} ${top(b - 16)}Q${b - 9} ${top(b - 9)} ${b - 8} ${top(b - 8) + 7}L${b} ${plate(b) + 6}Z`
}

const Body = memo(function Body({ right }: { right: boolean }) {
  return (
    <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true">
      {(right ? RIGHT_KEYS : LEFT_KEYS).map((k) => <path key={k[0]} className={`side-${k[4]}`} d={capPath(k)} />)}
      {right && <>
        <path className="side-knob" d="M1076 506L1074 421Q1074 413 1082 410Q1155 391 1238 390Q1246 391 1246 399L1250 486Z" />
        <path className="side-ridges" d="M1088 416L1090 500M1102 412L1104 499M1116 409L1118 497M1130 406L1132 496M1144 404L1146 494M1158 402L1160 493M1172 400L1174 491M1186 398L1188 490M1200 397L1202 488M1214 396L1216 487M1228 396L1230 485" />
      </>}
      <path className="side-plate" d="M196 603L1345 468Q1356 467 1358 478L1359 490L189 626Q185 605 196 603Z" />
      <path className="side-case" d="M184 622L1372 484Q1384 483 1386 494L1394 572Q1394 584 1383 585L1305 596L778 659L718 719Q715 723 709 723L190 746Q176 746 175 734L170 638Q170 624 184 622Z" />
    </svg>
  )
})

/** The two edges of the keyboard with their strip of light, seen from each side. `painting`: as on `Board`. */
export function Sides({ tint, painting, onPaint, onStroke }: { tint: (led: number) => CSSProperties | undefined; painting: boolean; onPaint: (leds: number[], erase: boolean) => void; onStroke: (on: boolean) => void }) {
  const m = useText()
  const [both, setBoth] = useState(true)
  const [over, setOver] = useState<number | null>(null)
  const paint = (led: number, erase: boolean) => onPaint(both ? [led, facing(led)] : [led], erase)
  // A stroke goes on while the edges are drawn again.
  const latest = useRef({ paint, onStroke })
  latest.current = { paint, onStroke }
  const marked = (led: number) => over === led || (both && over === facing(led))
  const side = (name: string, leds: number[], right: boolean) => {
    // The drawing has the front on its left. The left side of the keyboard is the same one, mirrored.
    const strip = stripOf(leds, (led) => tint(led)?.background as string | undefined, 'right', 'var(--unlit)', START, SPAN)
    return (
      <div role="group" aria-label={name}>
        <h2>{name}</h2>
        <div className="side">
          <div className={right ? 'side-view' : 'side-view mirrored'} style={{ '--strip': strip } as CSSProperties}>
            <div className="side-ground" />
            <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true"><path className="side-stand" d="M1058 730L1152 726L1196 821Q1196 832 1186 832L1112 829Q1100 790 1058 730Z" /></svg>
            <div className="side-foot" style={{ clipPath: FOOT }}><div className="side-tint" /><div className="side-halo"><div style={{ clipPath: HALO }} /></div></div>
            <Body right={right} />
            <div className="side-shine"><div style={{ clipPath: LINE }} /></div>
            <div className="side-line" style={{ clipPath: LINE }} />
            <svg viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true">
              {leds.map((led, i) => marked(led) && (
                <g key={led} className="side-mark">
                  <path d={PIECES[i]} /><path d={PIECES[i]} /><path d={PIECES[i]} style={{ stroke: (tint(led)?.background as string | undefined) ?? 'var(--unlit)' }} />
                </g>
              ))}
            </svg>
          </div>
          <div className="side-leds" onPointerDown={painting ? (e) => stroke(e, (button, _, erase) => latest.current.paint(Number(button.dataset.paint), erase), true, (on) => latest.current.onStroke(on)) : undefined}>
            {(right ? leds : leds.toReversed()).map((led) => (
              <button key={led} type="button" aria-label={m.light.led(led + 1)} title={m.light.led(led + 1)}
                onPointerEnter={() => setOver(led)} onPointerLeave={() => setOver(null)}
                onFocus={(e) => { if (e.target.matches(':focus-visible')) setOver(led) }} onBlur={() => setOver(null)}
                data-paint={led} onClick={(e) => { if (!e.detail) paint(led, false) }} onKeyDown={(e) => { if (erases(e)) paint(led, true) }} />
            ))}
          </div>
        </div>
        <div className="side-ends"><span>{right ? m.light.front : m.light.back}</span><span>{right ? m.light.back : m.light.front}</span></div>
      </div>
    )
  }
  return (
    <div className="sides">
      {side(m.light.leftSide, LEFT, false)}
      {side(m.light.rightSide, RIGHT, true)}
      <Switch name={m.light.bothSides} checked={both} onChange={setBoth} />
    </div>
  )
}
