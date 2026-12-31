import { behindAt, onTick, type Wave } from './flow'

/*
 * One WebGL canvas behind the page draws what moves in it at rest: the panels under it, the grey shapes and the liquid of the
 * buttons, of the choice groups and of the checkboxes. As long as anything moves at rest, the window draws itself again 15 times
 * per second, and that costs more the larger what moves is; drawn here, it costs much less.
 * The shapes are computed as before (flow.ts); only their drawing moves here. There is one canvas in `main`, which scrolls
 * with it, and one in the bar above it, each with its own state: a board.
 * What cannot join it keeps its own drawing: anything above the page (menus, dialogs, messages), on an opaque background, or
 * not drawn here yet. The stream between two choices stays in SVG: it lasts a second. Without WebGL, or when the graphics
 * driver loses the canvas, everything goes back to SVG and to the style sheet.
 */

type Rgb = [number, number, number]
/** What a liquid shows: its level from the top, its swell and its wave, in pixels of its button. */
export interface Surface { y: number; swell: number; wave: Wave; width: number; height: number; /** Swell of the layer behind, if not the same. */ back?: number }
export interface Seat {
  /** Shows this surface, or none when the button is empty. */
  put: (surface: Surface | undefined) => void
  leave: () => void
}
export interface PictureSeat {
  /** Shows the picture on the canvas, or lets the page draw it. Drawn before the screen shows the next frame. */
  show: (on: boolean) => void
  /** It must be painted again. */
  changed: () => void
  leave: () => void
}
/** Paints a picture in the coordinates of the window: the transform of `context` puts it in place. */
export type Paint = (context: CanvasRenderingContext2D, ratio: number) => void
interface Picture {
  element: HTMLElement
  margin: number
  paint: Paint
  lost: () => void
  on: boolean
  changed: boolean
  image: HTMLCanvasElement
  context: CanvasRenderingContext2D
  texture?: WebGLTexture
  at: [number, number, number, number]
}
export interface PourSeat {
  /** Shows the liquid at rest in `button`, or none. Drawn before the screen shows the next frame. */
  rest: (button: HTMLElement | undefined, surface?: Surface) => void
  /** Its wave has moved on. */
  move: () => void
  leave: () => void
}
interface Entry {
  glass?: HTMLElement
  view: SVGSVGElement
  lost: () => void
  surface?: Surface
  changed: boolean
  buffer?: WebGLBuffer
  count: number
  // Read from the style sheet when something may have changed it.
  grey?: Rgb
  alpha: number
  radii: number[]
  /** Its colours are those of its own SVG gradient: the sliders, which can take the colour of what they set. */
  own: boolean
  /** The two colours of its gradient. */
  dye: Rgb[]
}
/** A grey shape of the style sheet, and the liquid of a checkbox. */
interface Shade {
  element: HTMLElement
  /** Its shape is that of `::before`: the buttons of the choice groups. */
  before: boolean
  small: boolean
  grey?: Rgb
  alpha: number
  radii: number[]
  scale: number
  /** How far down the liquid of a checkbox is, or nothing. */
  lift?: number
}

/** Above the page, or not drawn here yet. */
const APART = 'dialog, [popover], .board, .key, .palette, .toast, .leds, .side-leds'
/** What has a grey shape that drifts, besides the buttons that join with their liquid. */
const SHADED = 'select, input[type="checkbox"], .basin, label.button, :is(.choice, .effects, .list) > :is(button, .button)'
/** Length of the waves of the grey shapes, and time they take to go by: the same as in the style sheet. */
const SHADE = 92
const SHADE_TIME = 4600
/** Size of the pattern of the grey shapes, and where the flat part starts: large, then in the checkboxes. */
const TILES = { large: [92, 6, 5.5], small: [46, 4, 3.5] }

const VERTEX = `
attribute vec3 point;
uniform vec2 size, origin, scale, stretch;
varying float cover;
varying vec2 local, uv;
void main() {
  uv = point.xy;
  local = point.xy * stretch;
  cover = point.z;
  vec2 at = origin + local * scale;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float ratio, alpha, width, drift, mode, lift;
uniform vec3 tile;
uniform vec4 box, radii;
uniform vec3 colour, from, to;
uniform sampler2D picture;
varying float cover;
varying vec2 local, uv;
const float TAU = 6.2831853;
/** Inside the box with its rounded corners, smoothed over one pixel of the screen. */
float inside(vec2 p) {
  vec2 d = p - box.xy - box.zw * 0.5;
  float r = d.y < 0.0 ? (d.x < 0.0 ? radii.x : radii.y) : (d.x < 0.0 ? radii.w : radii.z);
  vec2 q = abs(d) - box.zw * 0.5 + r;
  float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  return clamp(0.5 - far * ratio, 0.0, 1.0);
}
float below(float edge) { return clamp((local.y - edge) * ratio + 0.5, 0.0, 1.0); }
void main() {
  if (mode > 3.5) {
    // A picture painted beforehand, pixel for pixel.
    gl_FragColor = texture2D(picture, uv) * alpha;
    return;
  }
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  vec3 c = colour;
  float a = cover;
  float s = sin(TAU * (local.x - drift) / tile.x);
  if (mode > 2.5) {
    // The liquid of a checkbox: a small wave that drifts, from left to right in the colours of the liquid.
    c = mix(from, to, clamp(local.x / width, 0.0, 1.0));
    a = below(lift + min(2.0 - 2.0 * s, 3.5));
  } else if (mode > 1.5) {
    // The grey shape of the style sheet: a wave on top of a fainter one, out of step, both drifting.
    a = max(below((3.6 - 1.125 * s) * tile.y / 6.0), 0.5 * below((2.2 + 1.125 * s) * tile.y / 6.0));
  } else if (mode > 0.5) {
    c = mix(from, to, clamp(local.x / width, 0.0, 1.0));
  }
  a *= alpha * inside(p);
  gl_FragColor = vec4(c * a, a);
}`

/** The canvas of `main` or of the bar, and what it draws. */
interface Board {
  root: HTMLElement
  /** The bar does not scroll, and keeps its own background. */
  bar: boolean
  dead: boolean
  /** Ends all that `follow` started: it would hold the board, and its whole page with it. */
  end: AbortController
  /** `draws` counts the times it was drawn, for the tests. */
  canvas: HTMLCanvasElement & { draws?: number }
  gl: WebGLRenderingContext
  u: Record<string, WebGLUniformLocation | null>
  quad: WebGLBuffer
  point: number
  entries: Set<Entry>
  pictures: Set<Picture>
  animating: Set<EventTarget>
  shades: Shade[]
  panels: { section: HTMLElement; alpha: number }[]
  dirty: boolean
  gather: boolean
  pending: number
  top: number
  drift: number
  colours: { panel: Rgb; liquid: Rgb[] }
}
/** WebGL cannot be used here at all. */
let none = false
/** Weak: a board that lost its canvas stays known, so that no other is made for its page, but goes away with that page. */
const boards = new WeakMap<HTMLElement, Board>()

let probe: CanvasRenderingContext2D | null | undefined
function rgb(colour: string): Rgb {
  probe ??= document.createElement('canvas').getContext('2d')
  if (!probe) return [0, 0, 0]
  probe.fillStyle = '#000'
  probe.fillStyle = colour.trim()
  const v = probe.fillStyle
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as Rgb
  const [r, g, b] = v.slice(v.indexOf('(') + 1).split(',').map((n) => parseFloat(n) / 255)
  return [r, g, b]
}
const greyOf = (image: string) => {
  const hex = /fill='%23([0-9a-f]{6})'/i.exec(image)?.[1]
  return hex ? rgb(`#${hex}`) : undefined
}
const clear = (colour: string) => colour === 'transparent' || /rgba\(.*,\s*0\)$/.test(colour)
const radiiOf = (s: CSSStyleDeclaration) => [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(parseFloat)

/** The opacity of an element, times that of what holds it in the page. */
function alphaOf(element: Element, root: Element) {
  // What a closed fold holds keeps its place and its size, although the page does not show it.
  if (!element.checkVisibility()) return 0
  let alpha = 1
  for (let e: Element | null = element; e && e !== root; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity)
  return alpha
}

/** Whether nothing between `element` and the page hides the canvas, except the panels, which it draws. */
function open(element: HTMLElement, where: HTMLElement) {
  if (element.closest(APART)) return false
  for (let e = element.parentElement; e && e !== where; e = e.parentElement) {
    if (e.tagName === 'SECTION') continue
    const s = getComputedStyle(e)
    if (s.backgroundImage !== 'none' || !clear(s.backgroundColor) || s.position === 'fixed' || s.position === 'sticky' || s.overflow !== 'visible') return false
  }
  return true
}

/** The board of `main` or of the bar that holds `element`, made at the first need. Nothing if WebGL cannot be used. */
function boardOf(element: Element): Board | undefined {
  const root = element.closest<HTMLElement>('main, .bar')
  if (!root || none) return
  const known = boards.get(root)
  if (known) return known.dead ? undefined : known
  const made = create(root)
  if (!made) { none = true; return }
  boards.set(root, made)
  return made
}

function create(root: HTMLElement): Board | undefined {
  const canvas = document.createElement('canvas')
  canvas.className = 'liquid-board'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, shader(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return
  gl.useProgram(p)
  const u = Object.fromEntries(['size', 'origin', 'scale', 'stretch', 'ratio', 'alpha', 'width', 'drift', 'mode', 'lift', 'tile', 'box', 'radii', 'colour', 'from', 'to']
    .map((name) => [name, gl.getUniformLocation(p, name)]))
  const point = gl.getAttribLocation(p, 'point')
  gl.enableVertexAttribArray(point)
  const quad = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const b: Board = {
    root, bar: root.classList.contains('bar'), dead: false, end: new AbortController(), canvas, gl, u, quad, point, entries: new Set(), pictures: new Set(), animating: new Set(), shades: [], panels: [],
    dirty: true, gather: true, pending: 0, top: 0, drift: 0, colours: { panel: [0, 0, 0], liquid: [[0, 0, 0], [0, 0, 0]] },
  }
  root.prepend(canvas)
  root.setAttribute('data-canvas', '')
  canvas.addEventListener('webglcontextlost', () => lose(b), { signal: b.end.signal })
  follow(b)
  return b
}

function stop(b: Board) {
  b.dead = true
  cancelAnimationFrame(b.pending)
  b.end.abort()
}

/** To be called when an element leaves `b`. Once the page itself is gone, nothing may hold it any more, nor its canvas. */
function leaving(b: Board) {
  redrawOf(b)
  // The element leaves just before its page does.
  queueMicrotask(() => {
    if (b.dead || b.root.isConnected) return
    // First, so that the loss of the canvas, asked here, does not send the drawings of a page that is gone back to SVG.
    stop(b)
    b.entries.clear()
    b.pictures.clear()
    boards.delete(b.root)
    b.gl.getExtension('WEBGL_lose_context')?.loseContext()
  })
}

/** The canvas is gone: everything goes back to its own drawing. */
function lose(b: Board) {
  stop(b)
  b.root.removeAttribute('data-canvas')
  b.canvas.remove()
  for (const s of b.shades) s.element.removeAttribute('data-shaded')
  b.shades = []
  for (const e of b.entries) { e.glass?.removeAttribute('data-drawn'); e.glass?.removeAttribute('data-poured'); e.lost() }
  b.entries.clear()
  for (const p of b.pictures) p.lost()
  b.pictures.clear()
}

/** Is drawn here: its look can change, and it can move. */
const drawn = (t: Element) => t.hasAttribute('data-drawn') || t.hasAttribute('data-shaded') || t.hasAttribute('data-poured')

/** What can move the panels and the buttons, or change their look. */
function follow(b: Board) {
  const where = b.root, redraw = () => redrawOf(b)
  const { signal } = b.end
  const until = (stop: () => void) => signal.addEventListener('abort', stop)
  const now = () => { cancelAnimationFrame(b.pending); draw(b) }
  // After the layout and before the screen shows it: drawn at once, in step with the page.
  const sizes = new ResizeObserver(now)
  sizes.observe(where)
  until(() => sizes.disconnect())
  const seen = new WeakSet<Element>()
  const watch = () => { for (const s of where.querySelectorAll('section')) if (!seen.has(s)) { seen.add(s); sizes.observe(s) } }
  watch()
  const content = new MutationObserver((all) => {
    let changed = false
    for (const m of all) {
      if (m.target === b.canvas) continue
      if (m.type === 'attributes') {
        const t = m.target as Element
        // The colours of the light beside the keyboard change all the time, and move nothing.
        if (!(drawn(t) || t.tagName === 'SECTION' || t.tagName === 'INPUT' || t.tagName === 'DETAILS' || (t.parentElement === where && m.attributeName !== 'style'))) continue
        b.dirty = true
      }
      if (m.type === 'childList') { b.gather = b.dirty = true; watch() }
      changed = true
    }
    if (changed) redraw()
  })
  content.observe(where, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-pressed', 'style', 'hidden', 'open', 'data-lit'] })
  until(() => content.disconnect())
  const moves = (t: EventTarget | null) => t instanceof Element && (drawn(t) || t.tagName === 'SECTION' || t.parentElement === where)
  const begin = (e: Event) => {
    if (!moves(e.target)) return
    if (e.type === 'animationstart' && getComputedStyle(e.target as Element, (e as AnimationEvent).pseudoElement || null).animationIterationCount.includes('infinite')) return
    b.animating.add(e.target!)
    redraw()
  }
  const end = (e: Event) => { if (b.animating.delete(e.target!)) { b.dirty = true; redraw() } }
  for (const type of ['transitionrun', 'animationstart']) where.addEventListener(type, begin, { signal })
  for (const type of ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']) where.addEventListener(type, end, { signal })
  // The pointer changes the grey of what it is over, and the checkboxes change when they are clicked.
  const restyle = () => { b.dirty = true; redraw() }
  for (const type of ['pointerover', 'pointerout', 'change']) where.addEventListener(type, restyle, { signal })
  if (!b.bar) document.addEventListener('scroll', () => { if (!covered(b)) redraw() }, { capture: true, passive: true, signal })
  addEventListener('resize', redraw, { signal })
  // The theme can change the colours.
  const theme = new MutationObserver(restyle)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] })
  until(() => theme.disconnect())
  until(onTick((ms) => {
    b.drift = (b.drift + SHADE * ms / SHADE_TIME) % SHADE
    if (b.shades.length || [...b.entries].some((e) => e.grey)) redraw()
  }))
}

/** Whether the canvas covers what can be seen of the page, with room to scroll before it has to move. */
function covered(b: Board) {
  if (b.bar) return true
  const m = b.root.getBoundingClientRect()
  const from = -m.top, to = from + innerHeight
  return from >= b.top - 1 && to <= b.top + b.canvas.clientHeight + 1 && b.canvas.clientWidth === b.root.clientWidth
}

function place(b: Board) {
  const { root, canvas } = b
  const ratio = devicePixelRatio
  const width = root.clientWidth
  // The bar is covered whole; the page from half a screen above what is seen to half a screen below.
  // Its own height, not `scrollHeight`, which counts the canvas: a short page would stay as tall as the long one before it.
  const content = root.offsetHeight
  const height = b.bar ? root.clientHeight : Math.min(content, Math.ceil(innerHeight * 2))
  if (!covered(b)) b.top = Math.round(-root.getBoundingClientRect().top - innerHeight / 2)
  b.top = Math.max(0, Math.min(content - height, b.top))
  if (canvas.style.top !== `${b.top}px`) canvas.style.top = `${b.top}px`
  if (canvas.clientWidth !== width || canvas.clientHeight !== height) { canvas.style.width = `${width}px`; canvas.style.height = `${height}px` }
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  return { width, height, ratio }
}

/** Finds the grey shapes of the page that the canvas can draw, and lets the style sheet know which ones. */
function gatherShades(b: Board) {
  b.gather = false
  const before = new Set(b.shades.map((s) => s.element))
  b.shades = []
  for (const element of b.root.querySelectorAll<HTMLElement>(SHADED)) {
    if (!before.delete(element) && !open(element, b.root)) continue
    element.setAttribute('data-shaded', '')
    b.shades.push({ element, before: element.matches(':is(.choice, .effects, .list) > *'), small: element.tagName === 'INPUT' && !element.closest('.switch'), alpha: 1, radii: [0, 0, 0, 0], scale: 1 })
  }
  for (const gone of before) gone.removeAttribute('data-shaded')
}

function readStyles(b: Board) {
  b.dirty = false
  if (b.gather) gatherShades(b)
  const root = getComputedStyle(document.documentElement)
  const stops = (within: ParentNode) => [...within.querySelectorAll('stop')].map((s) => rgb(getComputedStyle(s).stopColor))
  const dyes = new Map<string, Rgb[]>()
  const dye = (id: string) => { let d = dyes.get(id); if (!d) { d = stops(document.getElementById(id) ?? document.createDocumentFragment()); dyes.set(id, d) } return d }
  b.colours = { panel: rgb(root.getPropertyValue('--panel')), liquid: dye('dye-liquid') }
  b.panels = b.bar ? [] : [...b.root.querySelectorAll<HTMLElement>('section')].map((section) => ({ section, alpha: alphaOf(section, b.root) }))
  for (const e of b.entries) {
    if (!e.glass) continue
    const s = getComputedStyle(e.glass)
    e.grey = e.glass.hasAttribute('data-drawn') ? greyOf(s.backgroundImage) : undefined
    e.alpha = alphaOf(e.glass, b.root)
    e.radii = radiiOf(s)
    e.dye = e.own ? stops(e.view) : dye(/#([\w-]+)/.exec(getComputedStyle(e.view).fill)?.[1] ?? 'dye-liquid')
  }
  for (const shade of b.shades) {
    const s = getComputedStyle(shade.element, shade.before ? '::before' : null)
    shade.grey = greyOf(s.backgroundImage)
    shade.alpha = alphaOf(shade.element, b.root)
    shade.radii = radiiOf(s)
    shade.scale = s.scale === 'none' ? 1 : parseFloat(s.scale) || 1
    if (shade.element.tagName === 'INPUT') {
      const lift = parseFloat(getComputedStyle(shade.element, '::after').translate.split(' ')[1] ?? '0') || 0
      shade.lift = lift < shade.element.offsetHeight ? lift : undefined
    }
  }
}

/** The surface as strips of triangles: a fainter one behind, the liquid, and its line. The edges fade over one pixel of the screen. */
function build(gl: WebGLRenderingContext, e: Entry, ratio: number) {
  e.changed = false
  if (!e.surface) { e.count = 0; return }
  const { y, swell, wave, width, height } = e.surface
  const f = 0.5 / ratio
  const xs: number[] = []
  for (let x = 0; x < width; x += 3) xs.push(x)
  xs.push(width)
  const n = xs.length
  const data = new Float32Array(n * 2 * 3 * 7)
  const strip = (k: number, i: number, x: number, a: number, ca: number, b: number, cb: number) => data.set([x, a, ca, x, b, cb], (k * n + i) * 6)
  for (const [i, x] of xs.entries()) {
    const t = y + swell * wave(x), back = y + behindAt(x, e.surface.back ?? swell, wave)
    strip(0, i, x, back - f, 0, back + f, 1)
    strip(1, i, x, back + f, 1, height + 1, 1)
    strip(2, i, x, t - f, 0, t + f, 1)
    strip(3, i, x, t + f, 1, height + 1, 1)
    strip(4, i, x, t - 0.5 - f, 0, t - 0.5 + f, 1)
    strip(5, i, x, t - 0.5 + f, 1, t + 0.5 - f, 1)
    strip(6, i, x, t + 0.5 - f, 1, t + 0.5 + f, 0)
  }
  e.buffer ??= gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, e.buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
  e.count = n * 2
}

function draw(b: Board) {
  b.pending = 0
  if (b.dead || !b.root.isConnected) return
  const { canvas, gl, u, quad, point } = b
  canvas.draws = (canvas.draws ?? 0) + 1
  const { width, height, ratio } = place(b)
  if (b.dirty || b.gather || b.animating.size) readStyles(b)
  const { colours: now } = b
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(u.size, width, height)
  gl.uniform1f(u.ratio, ratio)
  gl.uniform1f(u.drift, b.drift)
  const c = canvas.getBoundingClientRect()
  const out = (r: DOMRect) => !r.width || r.bottom < c.top || r.top > c.bottom
  const place4 = (left: number, top: number, w: number, h: number, radii: number[], scale = 1) => {
    gl.uniform4f(u.box, left - c.left, top - c.top, w, h)
    gl.uniform4f(u.radii, radii[0] * scale, radii[1] * scale, radii[2] * scale, radii[3] * scale)
  }
  const paint = (mode: number, colour: Rgb, alpha: number) => { gl.uniform1f(u.mode, mode); gl.uniform3f(u.colour, ...colour); gl.uniform1f(u.alpha, alpha) }
  const quadOver = (left: number, top: number, w: number, h: number, sx = 1, sy = 1) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.vertexAttribPointer(point, 3, gl.FLOAT, false, 0, 0)
    gl.uniform2f(u.origin, left - c.left, top - c.top)
    gl.uniform2f(u.scale, sx, sy)
    gl.uniform2f(u.stretch, w, h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const gradient = (dye: Rgb[]) => {
    const [from, to] = dye.length === 2 ? dye : now.liquid
    gl.uniform3f(u.from, ...(from ?? [0, 0, 0] as Rgb))
    gl.uniform3f(u.to, ...(to ?? [0, 0, 0] as Rgb))
  }
  // Panels first, under everything.
  for (const { section, alpha } of b.panels) {
    const r = section.getBoundingClientRect()
    if (out(r) || !alpha) continue
    const radius = parseFloat(getComputedStyle(section).borderTopLeftRadius) || 0
    place4(r.left, r.top, r.width, r.height, [radius, radius, radius, radius])
    paint(0, now.panel, alpha)
    quadOver(r.left, r.top, r.width, r.height)
  }
  // Then the grey shapes, and the liquid of the checkboxes.
  for (const shade of b.shades) {
    const r = shade.element.getBoundingClientRect()
    if (out(r) || !shade.alpha) continue
    const w = shade.element.offsetWidth, h = shade.element.offsetHeight
    const k = shade.scale, left = r.left + (r.width * (1 - k)) / 2, top = r.top + (r.height * (1 - k)) / 2
    const sx = (r.width / (w || 1)) * k, sy = (r.height / (h || 1)) * k
    place4(left, top, r.width * k, r.height * k, shade.radii, sx)
    gl.uniform3f(u.tile, ...(TILES[shade.small ? 'small' : 'large'] as [number, number, number]))
    if (shade.grey) {
      paint(2, shade.grey, shade.alpha)
      quadOver(left, top, w, h, sx, sy)
    }
    if (shade.lift !== undefined) {
      gradient(now.liquid)
      gl.uniform1f(u.width, w)
      gl.uniform1f(u.lift, shade.lift)
      gl.uniform3f(u.tile, 46, 4, 3.5)
      paint(3, [1, 1, 1], shade.alpha)
      quadOver(left, top, w, h, sx, sy)
    }
  }
  gl.uniform3f(u.tile, ...(TILES.large as [number, number, number]))
  // Then the buttons with their liquid.
  for (const e of b.entries) {
    if (!e.glass) continue
    const r = e.glass.getBoundingClientRect()
    if (out(r) || !e.alpha) continue
    // Pressed, a button shrinks a little: its liquid with it.
    const w = e.glass.offsetWidth, h = e.glass.offsetHeight
    const sx = r.width / (w || 1), sy = r.height / (h || 1)
    place4(r.left, r.top, r.width, r.height, e.radii, sx)
    if (e.grey) {
      paint(2, e.grey, e.alpha)
      quadOver(r.left, r.top, w, h, sx, sy)
    }
    if (e.changed) build(gl, e, ratio)
    if (!e.count || !e.buffer || !e.surface) continue
    gl.bindBuffer(gl.ARRAY_BUFFER, e.buffer)
    gl.vertexAttribPointer(point, 3, gl.FLOAT, false, 0, 0)
    gl.uniform2f(u.origin, r.left - c.left, r.top - c.top)
    gl.uniform2f(u.scale, sx, sy)
    gl.uniform2f(u.stretch, 1, 1)
    gl.uniform1f(u.width, e.surface.width)
    gradient(e.dye)
    for (const [k, mode, alpha] of [[0, 1, 0.35], [1, 1, 0.35], [2, 1, 1], [3, 1, 1], [4, 0, 0.75], [5, 0, 0.75], [6, 0, 0.75]] as const) {
      paint(mode, [1, 1, 1], alpha * e.alpha)
      gl.drawArrays(gl.TRIANGLE_STRIP, k * e.count, e.count)
    }
  }
  // Last, the pictures, above the rest.
  for (const p of b.pictures) {
    if (!p.on) continue
    const r = p.element.getBoundingClientRect()
    if (out(r)) continue
    // On whole pixels of the screen, so that the picture is copied as it was painted.
    const left = Math.floor((r.left - p.margin) * ratio) / ratio, top = Math.floor((r.top - p.margin) * ratio) / ratio
    const w = Math.ceil((r.right + p.margin - left) * ratio), h = Math.ceil((r.bottom + p.margin - top) * ratio)
    if (p.changed || p.at[0] !== left || p.at[1] !== top || p.at[2] !== w || p.at[3] !== h) {
      p.changed = false
      p.at = [left, top, w, h]
      if (p.image.width !== w || p.image.height !== h) { p.image.width = w; p.image.height = h }
      p.context.setTransform(1, 0, 0, 1, 0, 0)
      p.context.clearRect(0, 0, w, h)
      p.context.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio)
      p.paint(p.context, ratio)
      p.texture ??= gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, p.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.image)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    }
    gl.bindTexture(gl.TEXTURE_2D, p.texture!)
    place4(left, top, w / ratio, h / ratio, [0, 0, 0, 0])
    paint(4, [1, 1, 1], 1)
    quadOver(left, top, w / ratio, h / ratio)
  }
  // An end can be missed: what has no movement left under way is forgotten.
  for (const t of b.animating) if (!(t as Element).isConnected || !(t as Element).getAnimations({ subtree: true }).some(moving)) b.animating.delete(t)
  if (b.animating.size) redrawOf(b)
}

/** A transition or an animation under way that will end: not the drifting shapes, nor what loops for ever. */
const moving = (a: Animation) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity

/** Draws everything again at the next frame of the screen, once, whatever the number of changes. */
function redrawOf(b: Board) {
  if (!b.pending && !b.dead) b.pending = requestAnimationFrame(() => draw(b))
}

/** Something has started to change the colours of `element` with the Web Animations of script, which send no event. */
export function restyled(element: Element) {
  const b = boards.get(element.closest<HTMLElement>('main, .bar')!)
  if (!b || b.dead) return
  b.animating.add(element)
  b.dirty = true
  redrawOf(b)
}

function enter(b: Board, e: Entry, glass: HTMLElement, attribute: string) {
  e.glass = glass
  glass.setAttribute(attribute, '')
  e.changed = b.dirty = true
}
function forget(e: Entry, attribute: string) {
  e.glass?.removeAttribute(attribute)
  e.glass = undefined
  e.count = 0
}

/**
 * Asks the canvas to draw the grey shape and the liquid of `glass`, whose SVG drawing is `view`. Gives nothing if it cannot:
 * the button then keeps its SVG drawing. `lost` is called if the canvas goes away later.
 */
export function join(glass: HTMLElement, view: SVGSVGElement, lost: () => void, own = false): Seat | undefined {
  if (none || !(own ? glass.classList.contains('groove') : glass.tagName === 'BUTTON') || glass.closest(`${APART}, select, .choice, .effects, .list`)) return
  const where = glass.closest<HTMLElement>('main, .bar')
  if (!where) return
  const fill = getComputedStyle(view).fill
  if (!own && !fill.includes('#dye-liquid') && !fill.includes('#dye-danger')) return
  const image = getComputedStyle(glass).backgroundImage
  if ((image !== 'none' && !greyOf(image)) || !open(glass, where)) return
  const b = boardOf(where)
  if (!b) return
  const e: Entry = { view, lost, changed: false, count: 0, alpha: 1, radii: [0, 0, 0, 0], own, dye: [] }
  b.entries.add(e)
  enter(b, e, glass, 'data-drawn')
  redrawOf(b)
  return {
    put: (surface) => { e.surface = surface; e.changed = true; redrawOf(b) },
    leave: () => {
      if (!b.entries.delete(e)) return
      forget(e, 'data-drawn')
      if (e.buffer && !b.dead) b.gl.deleteBuffer(e.buffer)
      leaving(b)
    },
  }
}

/** Asks the canvas to draw the liquid at rest of a choice group, whose SVG drawing is `view`. Gives nothing if it cannot. */
export function joinPour(group: HTMLElement, view: SVGSVGElement, lost: () => void): PourSeat | undefined {
  if (none) return
  const where = group.closest<HTMLElement>('main, .bar')
  const fill = getComputedStyle(view).fill
  if (!where || !(fill.includes('#dye-liquid') || fill.includes('#dye-page')) || !open(group, where)) return
  const b = boardOf(where)
  if (!b) return
  const e: Entry = { view, lost, changed: false, count: 0, alpha: 1, radii: [0, 0, 0, 0], own: false, dye: [] }
  b.entries.add(e)
  return {
    rest: (button, surface) => {
      if (!b.entries.has(e)) return
      if (button !== e.glass) { forget(e, 'data-poured'); if (button) enter(b, e, button, 'data-poured') }
      e.surface = button && surface
      e.changed = true
      // In the frame that the SVG drawing leaves or takes: drawn before the screen shows it.
      cancelAnimationFrame(b.pending)
      draw(b)
    },
    move: () => { e.changed = true; redrawOf(b) },
    leave: () => {
      if (!b.entries.delete(e)) return
      forget(e, 'data-poured')
      if (e.buffer && !b.dead) b.gl.deleteBuffer(e.buffer)
      leaving(b)
    },
  }
}

/**
 * Asks the canvas of the bar to show a picture of `element`, painted by `paint` with `margin` around it, when `show` says so.
 * Gives nothing if it cannot: the element then keeps its own drawing. `lost` is called if the canvas goes away later.
 */
export function joinPicture(element: HTMLElement, margin: number, paint: Paint, lost: () => void): PictureSeat | undefined {
  if (none || !element.closest('.bar')) return
  const b = boardOf(element)
  const image = document.createElement('canvas'), context = image.getContext('2d')
  if (!b || !context) return
  const p: Picture = { element, margin, paint, lost, on: false, changed: true, image, context, at: [0, 0, 0, 0] }
  b.pictures.add(p)
  return {
    show: (on) => {
      if (!b.pictures.has(p) || p.on === on) return
      p.on = on
      p.changed = true
      cancelAnimationFrame(b.pending)
      draw(b)
    },
    changed: () => { p.changed = true; redrawOf(b) },
    leave: () => {
      if (!b.pictures.delete(p)) return
      if (p.texture && !b.dead) b.gl.deleteTexture(p.texture)
      leaving(b)
    },
  }
}
