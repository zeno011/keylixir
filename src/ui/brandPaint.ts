import { CORK, FLASK } from './glassware'

/* The logo painted for the canvas of the bar, from the shapes and the styles of its drawing: see Potion in brand.tsx. */

// The letters of the name, each drawn in one line like bent glass tubing. The dots of the i are bubbles.
export const LETTERS = [
  'M2.5 2.5V22M14 2.5 3 13.4M7 9.6 14.6 22', // K
  'M19.2 15.2H30.6A5.8 6.5 0 1 0 28.4 20.4', // e
  'M34.4 9 40 20.8M45.6 9 38.6 24.4Q37.2 27.5 34 27.5', // y
  'M50.6 2.5V18Q50.6 22 54.4 22', // l
  'M59.6 9V22', // i
  'M64.8 9 74.6 22M74.6 9 64.8 22', // x
  'M79.8 9V22', // i
  'M85.6 22V9M85.6 15Q85.6 9.2 91.8 9.2', // r
].join('')

/** A drawing of the logo, with the last shapes of its liquid: the surface behind, the body and the bright edge. */
export type Drawn = SVGSVGElement & { shapes?: string[] }

/** The fill or the stroke of a part of a drawing, for a canvas: a colour, or the gradient of the drawing it names. */
function ink(context: CanvasRenderingContext2D, value: string, svg: SVGSVGElement): string | CanvasGradient {
  const id = /url\("?#([^")]+)"?\)/.exec(value)?.[1]
  if (!id) return value
  const dye = [...svg.querySelectorAll('linearGradient')].find((g) => g.id === id)
  if (!dye) return 'transparent'
  const at = (name: string, or: number) => Number(dye.getAttribute(name) ?? or)
  const gradient = context.createLinearGradient(at('x1', 0), at('y1', 0), at('x2', 1), at('y2', 0))
  for (const stop of dye.querySelectorAll('stop')) gradient.addColorStop(Number(stop.getAttribute('offset') ?? 0), getComputedStyle(stop).stopColor)
  return gradient
}

/** Where a drawing is, and the size of one of its units, in pixels of the window. */
function placeOf(svg: SVGSVGElement, width: number) {
  const r = svg.getBoundingClientRect()
  return { x: r.left, y: r.top, unit: r.width / width }
}

/** `ease-in` of the style sheet, `cubic-bezier(0.42, 0, 1, 1)`. */
function easeIn(p: number) {
  let low = 0, high = 1
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2
    if (3 * (1 - t) ** 2 * t * 0.42 + 3 * (1 - t) * t * t + t ** 3 < p) low = t
    else high = t
  }
  const t = (low + high) / 2
  return 3 * (1 - t) * t * t + t ** 3
}

/** Where a bubble is and how much it shows, `elapsed` milliseconds into its animation `rise` of the style sheet. */
function bubbleAt(style: CSSStyleDeclaration, elapsed: number): [number, number] {
  if (style.animationName !== 'rise') return [0, 1]
  const duration = parseFloat(style.animationDuration) * 1000, local = elapsed - parseFloat(style.animationDelay) * 1000
  if (local < 0 || !duration) return [4, 0]
  const p = (local % duration) / duration
  const rise = parseFloat(style.getPropertyValue('--rise')) || -16
  return [
    p < 0.7 ? 4 + (rise - 4) * easeIn(p / 0.7) : rise,
    p < 0.25 ? easeIn(p / 0.25) : p < 0.7 ? 1 - easeIn((p - 0.25) / 0.45) : 0,
  ]
}

const line = (context: CanvasRenderingContext2D, style: CSSStyleDeclaration, svg: SVGSVGElement) => {
  context.strokeStyle = ink(context, style.stroke, svg)
  context.lineWidth = parseFloat(style.strokeWidth)
  context.lineCap = style.strokeLinecap as CanvasLineCap
  context.lineJoin = style.strokeLinejoin as CanvasLineJoin
}

let layer: HTMLCanvasElement | undefined
/** Paints the flask of the bar at rest as its drawing shows it, with its glow, from the same shapes and the same styles. */
export function paintFlask(context: CanvasRenderingContext2D, svg: Drawn, ratio: number, elapsed: number) {
  layer ??= document.createElement('canvas')
  if (layer.width !== context.canvas.width || layer.height !== context.canvas.height) { layer.width = context.canvas.width; layer.height = context.canvas.height }
  const c = layer.getContext('2d')
  if (!c) return
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, layer.width, layer.height)
  c.setTransform(context.getTransform())
  const { x, y, unit } = placeOf(svg, 48)
  c.translate(x, y)
  c.scale(unit, unit)
  c.save()
  c.clip(new Path2D(FLASK))
  svg.querySelectorAll('.surface').forEach((path, i) => {
    const d = svg.shapes?.[i]
    if (!d) return
    const style = getComputedStyle(path)
    c.globalAlpha = Number(style.opacity)
    c.fillStyle = ink(c, style.fill, svg)
    c.fill(new Path2D(d))
  })
  for (const bubble of svg.querySelectorAll('.bubble')) {
    const style = getComputedStyle(bubble)
    const [rise, shown] = bubbleAt(style, elapsed)
    if (!shown) continue
    c.globalAlpha = shown
    c.fillStyle = style.fill
    c.beginPath()
    c.arc(Number(bubble.getAttribute('cx')), Number(bubble.getAttribute('cy')) + rise, Number(bubble.getAttribute('r')), 0, Math.PI * 2)
    c.fill()
  }
  c.globalAlpha = 1
  const shine = svg.querySelector('.shine')!
  line(c, getComputedStyle(shine), svg)
  c.stroke(new Path2D(shine.getAttribute('d')!))
  c.restore()
  const cork = getComputedStyle(svg.querySelector('.cork')!)
  c.fillStyle = cork.fill
  c.fill(new Path2D(CORK))
  line(c, cork, svg)
  c.stroke(new Path2D(CORK))
  const outline = svg.querySelector('.outline')!
  line(c, getComputedStyle(outline), svg)
  c.stroke(new Path2D(FLASK))
  // The glow of the style sheet, on the whole flask; its lengths are in pixels of the canvas.
  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  const filter = getComputedStyle(svg).filter
  context.filter = filter === 'none' ? 'none' : filter.replace(/(-?[\d.]+)px/g, (_, n: string) => `${Number(n) * ratio}px`)
  context.drawImage(layer, 0, 0)
  context.restore()
}

/** Paints the name of the bar at rest as its drawing shows it: glass letters, the liquid in them, and the dots. */
export function paintName(context: CanvasRenderingContext2D, svg: Drawn) {
  const { x, y, unit } = placeOf(svg, 94)
  const letters = new Path2D(LETTERS)
  context.save()
  context.translate(x, y)
  context.scale(unit, unit)
  line(context, getComputedStyle(svg), svg)
  context.stroke(letters)
  for (const dot of svg.querySelectorAll('circle')) {
    context.fillStyle = getComputedStyle(dot).fill
    context.beginPath()
    context.arc(Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy')), Number(dot.getAttribute('r')), 0, Math.PI * 2)
    context.fill()
  }
  svg.querySelectorAll(':scope > g').forEach((group, i) => {
    const d = svg.shapes?.[i]
    if (!d) return
    const style = getComputedStyle(group)
    context.save()
    context.clip(new Path2D(d))
    context.globalAlpha = Number(style.opacity)
    line(context, style, svg)
    context.stroke(letters)
    context.restore()
  })
  context.restore()
}
