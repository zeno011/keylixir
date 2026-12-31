import { clamp, smooth, waveAt } from './flow'

/*
 * The liquid that leaves the button of the old choice for the one of the new choice, in a thin stream. Each button is a pool
 * of shallow water, which keeps its volume and whose walls send the waves back. Nothing here touches the page: see Pour in
 * pour.tsx. Distances in pixels, times in milliseconds for the stream and in seconds for the water.
 */

/** Height of the surface below the top of a full shape: the same as the wave of the grey shape of the style sheet. */
export const TOP = 4
/** Round corners at the bottom of a button. */
export const CORNER = 12
export interface Box { x: number; y: number; w: number; h: number }
type Point = [x: number, y: number]
type Cut = [from: number, to: number] | null

/** Time for a button to empty, then for the waves of the new one to die down. The last part of it joins the surface at rest. */
const DRAIN = 430
const CALM = 1250
const JOIN = 450
/** Thinner than this, a place is dry. */
const DRY = 0.35
/** Less flow than this is not drawn. */
const LEAST = 0.07
/** How far a surface dives into its exit, and how far a wave goes over the edge. Less when the other button is close. */
const DIVE = 8
const SPILL = 8

const mix = (a: number, b: number, part: number) => a + (b - a) * part
const ease = (from: number, to: number, at: number) => smooth((at - from) / (to - from))
const path = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(2)}`).join('L')}`
const total = (all: number[]) => all.reduce((a, b) => a + b, 0)

/** Water of one button, in columns over a bottom with round corners. */
export class Pool {
  /** Volume at rest. */
  readonly full: number
  /** Speed of the waves, and the weight of the water that gives it. */
  readonly speed: number
  private readonly weight: number
  private readonly n: number
  private readonly dx: number
  private readonly bed: number[]
  /** Depth at rest, now, and as drawn. */
  private readonly still: number[]
  private h: number[]
  private shown?: number[]
  /** Speed of the water between two columns. */
  private readonly u: number[]
  /** The liquid leaves through the bottom: nothing may swell at the surface. */
  drop = false
  /** Place of such an exit away from the walls: the surface dives into it, the more so as little is left. */
  sink?: number
  dive = DIVE
  spill = SPILL
  dent?: { face: number; deep: number; wet: number[]; raw: number[] }

  constructor(readonly box: Box, filled: boolean) {
    const n = this.n = Math.max(8, Math.round(box.w / 3))
    this.dx = box.w / n
    this.bed = Array.from({ length: n }, (_, i) => {
      const x = (i + 0.5) * this.dx
      return CORNER * (1 - Math.sqrt(Math.min(CORNER, x, box.w - x) / CORNER)) ** 2
    })
    this.still = this.bed.map((bed) => box.h - TOP - bed)
    this.h = this.still.map((v) => (filled ? v : 0))
    this.u = Array.from({ length: n + 1 }, () => 0)
    this.full = total(this.still) * this.dx
    this.speed = box.w / (0.17 + box.w * 0.0005)
    this.weight = this.speed ** 2 / 26
  }

  get volume() { return total(this.h) * this.dx }
  get low() { return this.box.y + this.box.h }
  get damp() { return this.h.some((v) => v >= DRY) }
  private cell(x: number) { return clamp(Math.floor((x - this.box.x) / this.dx), 0, this.n - 1) }
  private at(i: number) { return this.box.x + (i + 0.5) * this.dx }
  /** Height of the surface, as it is and as drawn. */
  top(x: number) { const i = this.cell(x); return this.low - this.bed[i] - this.h[i] }
  face(x: number) { const i = this.cell(x); return this.low - this.bed[i] - (this.shown ?? this.h)[i] }
  /** Mean depth between two places, as drawn. */
  depth(from: number, to: number) {
    const part = (this.shown ?? this.h).slice(this.cell(from), this.cell(to) + 1)
    return total(part) / part.length
  }

  /** Moves the water, in steps short enough for the fastest wave: otherwise it runs wild. */
  move(seconds: number, lean: number, damping: number) {
    const top = this.u.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
    const steps = Math.ceil((1.8 * this.speed + top) * seconds / (0.55 * this.dx))
    for (let i = 0; i < steps; i++) this.tick(seconds / steps, lean, damping)
  }
  private tick(dt: number, lean: number, damping: number) {
    const { n, h, u, bed, dx } = this
    const keep = Math.exp(-damping * dt)
    const out = h.map(() => 0), flux = u.map(() => 0), was = [...u]
    // Above the edge the water weighs more: it spreads instead of piling up.
    const lip = this.box.h - 3
    const level = h.map((v, i) => bed[i] + v + 2 * Math.max(0, bed[i] + v - lip))
    for (let i = 1; i < n; i++) {
      u[i] = (u[i] + dt * this.weight * (lean - (level[i] - level[i - 1]) / dx)) * keep
      // The current carries its own speed along.
      u[i] -= dt / dx * was[i] * (was[i] > 0 ? was[i] - was[i - 1] : was[i + 1] - was[i])
      // Neighbours share their speed a little. The dry bottom must not slow the front.
      const left = i > 1 && h[i - 2] > 0.3 ? was[i - 1] : was[i]
      const right = i < n - 1 && h[i + 1] > 0.3 ? was[i + 1] : was[i]
      u[i] += Math.min(0.4, 90 * dt) * ((left + right) / 2 - was[i])
      const from = u[i] > 0 ? i - 1 : i
      if (h[from] < 0.03) { u[i] = 0; continue }
      u[i] = clamp(u[i], -0.7 * dx / dt, 0.7 * dx / dt)
      flux[i] = u[i] * h[from] * dt / dx
      out[from] += Math.abs(flux[i])
    }
    for (let i = 1; i < n; i++) {
      const from = flux[i] > 0 ? i - 1 : i
      if (out[from] > h[from]) flux[i] *= h[from] / out[from]
    }
    for (let i = 0; i < n; i++) h[i] = Math.max(0, h[i] + flux[i] - flux[i + 1])
  }

  /** Takes some water near a place and, in a wide button, all around: the surface goes down as a whole. Returns what was taken. */
  take(x: number, volume: number) {
    const { h, dx } = this
    const c = this.cell(x), wide = 0.85 * clamp((this.box.w - 200) / 200), reach = this.box.w * 0.6 / dx
    const want = h.map((v, i) => v * Math.exp(-(((i - c) / reach) ** 2)))
    const all = total(want) || 1
    let taken = 0
    for (let i = 0; i < h.length; i++) {
      const part = Math.min(h[i] * 0.5, (wide * want[i] / all + (Math.abs(i - c) < 4 ? (1 - wide) / 7 : 0)) * volume / dx)
      h[i] -= part
      taken += part * dx
    }
    return taken
  }
  /** Takes the last film beyond some distance of the exit. Returns what was taken. */
  wipe(x: number, reach: number, keep: number) {
    let taken = 0
    for (let i = 0; i < this.n; i++) {
      if (Math.abs(this.at(i) - x) < reach) continue
      const left = this.h[i] * keep
      const now = left < 0.3 ? 0 : left
      taken += (this.h[i] - now) * this.dx
      this.h[i] = now
    }
    return taken
  }
  /** Adds some water, which shares its speed with the water already there. `push` moves it away on both sides. */
  pour(x: number, volume: number, speed: number, push: number) {
    const { h, u, n, dx } = this
    const c = this.cell(x), reach = 4
    const add = Array.from({ length: 2 * reach + 1 }, (_, i) => (c + i - reach >= 0 && c + i - reach < n ? Math.exp(-((i - reach) ** 2) / 4) : 0))
    const all = total(add)
    for (let i = 0; i < add.length; i++) add[i] *= volume / all / dx
    for (let i = -reach; i <= reach + 1; i++) {
      const j = c + i
      if (j < 1 || j >= n) continue
      const more = ((add[i + reach - 1] ?? 0) + (add[i + reach] ?? 0)) / 2
      const here = (h[j - 1] + h[j]) / 2
      if (more > 0) u[j] = (u[j] * here + speed * more) / (here + more)
      u[j] += push * (i - 0.5) / reach
    }
    for (const [i, v] of add.entries()) if (v) h[c + i - reach] += v
  }
  /** Brings the volume to the one of a full button, where there is water. */
  settle(part: number) {
    const miss = (this.full - this.volume) / this.box.w * part
    for (let i = 0; i < this.n; i++) if (this.h[i] > 0.5 || miss < 0) this.h[i] = Math.max(0, this.h[i] + miss)
  }

  /** Level before the surface dives, and how deep it does. */
  raw(x: number) {
    if (!this.dent) return 0
    const { raw } = this.dent
    const i = clamp((x - this.box.x) / this.dx - 0.5, 0, this.n - 1.001)
    const k = Math.floor(i)
    return mix(raw[k], raw[k + 1], i - k)
  }
  plunge(x: number) {
    if (!this.dent || this.sink === undefined) return 0
    return this.dent.deep * (1 - clamp(Math.abs(x - this.sink) / 17) ** 2) ** 2
  }
  /** How much liquid there is on one side of the exit, from 0 to 1. */
  wet(x: number, side: number) {
    const from = this.dent?.wet ?? this.shown ?? this.h
    let sum = 0
    for (const far of [14, 17, 20, 23]) {
      const at = x + side * far
      if (at > this.box.x && at < this.box.x + this.box.w) sum += clamp(from[this.cell(at)])
    }
    return sum / 4
  }

  /**
   * Shapes to draw: the surface behind, the body, and its bright line, which stops at `cut`. `joined` goes from the moving
   * water to the one at rest. A pool that empties has an `exit`, at one `side` of it or in the middle.
   */
  shapes(phase: number, joined: number, cut: Cut, exit?: number, side = 0): string[] {
    const { box, n, dx, bed, low } = this
    let y = this.h.map((v, i) => mix(v, this.still[i], joined))
    // The surface is made smooth, not the depth, so that it stays level against the round corners.
    let level = y.map((v, i) => v + bed[i])
    for (let k = 0; k < 5; k++) {
      const was = level
      const next = (i: number, j: number) => (j < 0 || j >= n || (y[j] < DRY && was[j] > was[i]) ? was[i] : was[j])
      level = was.map((v, i) => (v * 2 + next(i, i - 1) + next(i, i + 1)) / 4)
    }
    y = level.map((v, i) => Math.max(0, v - bed[i]))
    if (exit !== undefined) {
      const c = this.cell(exit)
      const thick = this.drop ? 0 : 4 * clamp(this.volume / this.full / 0.05)
      const face = y[c] + bed[c]
      // Between the exit and the wall, the surface goes down to the corner while the button empties.
      if (side) for (let i = c + side; i >= 0 && i < n; i += side) y[i] = Math.max(0, Math.min(y[i], face - 0.9 * Math.abs(i - c) * dx * (1 - clamp(face / 16)) - bed[i]))
      // In one piece up to the exit, where it is a little thicker to join the stream.
      let first = c, last = c
      for (const [i, v] of y.entries()) if (v >= DRY) { first = Math.min(first, i); last = Math.max(last, i) }
      if (last > first) y = y.map((v, i) => (i < first || i > last || (i - c) * side * dx > 3 ? v : Math.max(v, 1.1 + thick * Math.exp(-(((i - c) * dx / 11) ** 2)) - bed[i])))
    }
    if (this.sink !== undefined) {
      const c = this.cell(this.sink)
      const face = y[c] + bed[c]
      this.dent = { face, deep: this.dive * (1 - clamp(face / 15)), wet: y, raw: y.map((v, i) => v + bed[i]) }
      y = y.map((v, i) => Math.max(0, v - this.plunge(this.at(i))))
    }
    // A high wave goes over the edge, but not far.
    y = y.map((v, i) => { const over = v + bed[i] - box.h - 1; return over > 0 ? v - over + this.spill * (1 - Math.exp(-over / this.spill)) : v })
    this.shown = y
    const surface = (shift: number, swell: number, up: number): Point[] => {
      const line = y.map((v, i): Point => {
        const wet = clamp(v / 9)
        return [this.at(i), v < DRY ? low - bed[i] + 0.8 : low - bed[i] - v - wet * up + 1.2 * swell * wet * waveAt(this.at(i), phase, shift)]
      })
      return [[box.x, line[0][1]], ...line, [box.x + box.w, line[n - 1][1]]]
    }
    const end = `L${box.x + box.w} ${low + 4}L${box.x} ${low + 4}Z`
    const top = surface(0, 1, 0)
    let crest = '', pen = false
    for (const [x, at] of top) {
      const on = at < low - 2.5 && !(cut && x > cut[0] && x < cut[1])
      if (on) crest += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${at.toFixed(2)}`
      pen = on
    }
    return [path(surface(0.4, 1.1, 1)) + end, path(top) + end, crest]
  }
}

/** The way from one button to the next: what leaves the first one travels, then enters the second one. */
export class Stream {
  t = 0
  readonly end: number
  /** Places where the stream leaves the first button and enters the second one. */
  readonly from: number
  readonly to: number
  /** Where the second button is: -1 for the left or above, 1 for the right or below, 0 for the same column or row. */
  readonly side: number
  readonly down: number
  private readonly far: number
  /** Room for the stream below a button, from 0 when the next one touches it to 1. */
  private readonly room: number
  private readonly travel: number
  /** Flow of a button that empties steadily. */
  private readonly peak: number
  /** All that leaves the first button fills what is missing in the second one, even after a change of mind on the way. */
  private readonly share: number
  /** What left the first button, and whether it was still wet, every two milliseconds. */
  private readonly left: number[] = []
  private readonly wet: boolean[] = []
  /** Sideways speed of the stream when it enters the second button. */
  private speed = 0
  /** Half width of the stream at both ends, 0 when it is not there. */
  private ends = [0, 0]
  private drops: { x: number; y: number; vx: number; vy: number; r: number }[] = []

  constructor(readonly a: Pool, readonly b: Pool, private readonly rise = 48, private readonly random = Math.random) {
    const A = a.box, B = b.box
    const dx = B.x - A.x, dy = B.y - A.y
    const down = this.down = Math.abs(dy) < 6 ? 0 : Math.sign(dy)
    const side = this.side = Math.abs(dx) < 6 ? 0 : Math.sign(dx)
    const out = Math.min(down > 0 ? 16 : 15, A.w * 0.35), into = Math.min(26, B.w * 0.4)
    // Between two buttons that nearly touch, there is no room for a slope nor for a deep funnel: the liquid falls straight.
    const gap = Math.abs(dy) - (down > 0 ? A.h : B.h), room = this.room = down > 0 && !side ? clamp(gap / 36) : 1
    // In one column, the stream leans to one side or the other, and the liquid goes that way first.
    const way = random() < 0.5 ? -1 : 1
    this.from = side ? (side > 0 ? A.x + A.w - out : A.x + out) : A.x + A.w * (0.5 + 0.1 * way)
    this.to = side ? (side > 0 ? B.x + into : B.x + B.w - into) : this.from + way * Math.min(0.16 * B.w, 0.35 * Math.abs(dy)) * room
    for (const pool of [a, b]) { pool.drop = false; pool.sink = undefined; pool.dent = undefined; pool.dive = DIVE; pool.spill = SPILL }
    if (room < 1) { a.dive = DIVE * room; b.spill = clamp(gap - 4, 1, SPILL) }
    a.drop = down > 0
    if (a.drop && !side) a.sink = this.from
    this.far = Math.max(1, Math.hypot(this.to - this.from, dy))
    const volume = Math.max(a.volume, a.full * 0.05)
    this.peak = volume / DRAIN
    this.share = Math.max(0, b.full - b.volume) / volume
    this.travel = 70 + this.far * 0.5
    this.end = this.travel + DRAIN + CALM
  }

  step(ms: number) {
    this.aim()
    const steps = Math.max(1, Math.ceil(ms))
    if (ms) for (let i = 0; i < steps; i++) this.sub(ms / steps)
    this.ends = [0, 1].map((u) => { const flow = this.flow(u); return flow >= LEAST ? this.thick(u, flow) : 0 })
  }
  private sub(ms: number) {
    const { a, b, peak } = this
    const t = this.t += ms
    const seconds = ms / 1000
    const volume = a.volume
    // The first button leans to the exit, more and more as it empties.
    if (volume > 0) a.move(seconds, this.side * ease(0, 160, t) * (14 + 46 * (1 - volume / a.full)) / a.box.w, 4)
    let out = a.take(this.from, peak * 1.15 * ease(0, 110, t) * ms)
    // The last film goes back to the exit, from the far end.
    const sweep = DRAIN + 20
    if (t > sweep) {
      const reach = Math.max(this.from - a.box.x, a.box.x + a.box.w - this.from) * (1 - ease(sweep, sweep + 190, t))
      out += a.wipe(this.from, reach, t > sweep + 190 ? 0 : Math.exp(-ms / 45))
    }
    const wet = a.damp
    for (let i = Math.floor((t - ms) / 2) + 1; i <= Math.floor(t / 2); i++) { this.left[i] = out / ms; this.wet[i] = wet }
    const came = this.rate(t - this.travel)
    if (came > 0) {
      b.pour(this.to, came * ms * this.share, this.speed, came / peak * seconds * 2600 * (this.side ? 0.35 : 0.7))
      if (came > peak * 0.35 && this.random() < ms * 0.022) this.splash()
    }
    const late = t - this.travel - DRAIN
    b.move(seconds, 0, late < 0 ? 1.6 : 1.6 + late / 190)
    if (late > 120) b.settle(1 - Math.exp(-ms / 120))
    for (const d of this.drops) { d.vy += 900 * seconds; d.x += d.vx * seconds; d.y += d.vy * seconds }
    this.drops = this.drops.filter((d) => d.vy < 0 || d.y < Math.min(b.top(d.x), b.low))
  }
  /** The further the stream comes from, the faster it arrives. */
  private aim() {
    const at = this.route(this.dip(this.a, this.from, 5, this.down > 0), this.dip(this.b, this.to, 5, this.down < 0))
    const [x, y] = at(1), [x0, y0] = at(0.96)
    const part = Math.abs(x - x0) / (Math.hypot(x - x0, y - y0) || 1)
    this.speed = Math.sign(x - x0) * Math.sqrt(part) * Math.min(this.side ? 1.9 : 1.3, 0.95 + this.far / 260) * this.b.speed
  }
  private splash() {
    const side = this.random() < 0.5 ? -1 : 1
    this.drops.push({
      x: this.to + side * 5, y: this.b.top(this.to) - 1, r: mix(0.9, 2, this.random()),
      vx: side * mix(25, 110, this.random()) + this.speed * 0.08, vy: -mix(60, 135, this.random()),
    })
  }
  private rate(t: number) { return t < 0 ? 0 : this.left[Math.floor(t / 2)] ?? 0 }
  /** Flow at some part of the way, from 0 to about 1. The stream has its width as soon as it leaves. */
  private flow(u: number) {
    const ago = this.t - u * this.travel
    return Math.max(ago > 0 ? 0.5 * (1 - ease(90, 200, ago)) : 0, this.rate(ago) / this.peak, ago > 60 && this.wet[Math.floor(ago / 2)] ? 0.2 : 0)
  }
  /** Half width at some part of the way: thinner in the middle, with small bulges that go down. */
  private thick(u: number, flow: number) {
    const at = u * this.far
    const bulges = 1 + 0.16 * Math.sin(at / 9 - this.t / 38) + 0.1 * Math.sin(at / 5 - this.t / 27)
    return 5.2 * Math.sqrt(Math.min(1.3, flow)) * (1 - 0.28 * Math.sin(Math.PI * u)) * bulges + 1.2 * Math.exp(-at / 6) + 1.2 * Math.exp((at - this.far) / 6)
  }
  /** Height of an end of the stream, under the surface: neither below the button nor above the liquid. */
  private dip(pool: Pool, x: number, half: number, under: boolean) {
    return under ? Math.max(pool.low - 3, pool.face(x) + half) : Math.min(pool.face(x) + 2, pool.low - half)
  }
  /** The way: a fall, an arc over the edge, or a jet that enters through the bottom. */
  private route(y0: number, end: number) {
    const { from: x0, to: x1, down } = this
    const y1 = down > 0 ? Math.max(end, y0 + 6) : end
    const wide = x1 - x0
    const over = Math.min(this.a.box.y, this.b.box.y) - Math.min(this.rise, 16 + Math.abs(wide) * 0.12)
    // Never longer than the fall, or the stream would go up again.
    const room = Math.max(0, (y1 - y0) * down)
    const bend = Math.max(Math.min(18, room * 0.8), room * 0.5)
    const lean = Math.sign(wide) * Math.min(Math.abs(wide) * 0.45, bend * 0.8)
    const c1: Point = down ? [x0, y0 + down * bend] : [mix(x0, x1, 0.15), over]
    const c2: Point = down ? [x1 - lean, y1 - down * bend] : [mix(x0, x1, 0.62), over]
    return (u: number): Point => {
      const v = 1 - u
      const at = (a: number, b: number, c: number, d: number) => v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d
      return [at(x0, c1[0], c2[0], x1), at(y0, c1[1], c2[1], y1)]
    }
  }
  /** The bright line stops where the stream touches the surface, and from there to the wall. */
  private cut(last: boolean): Cut {
    const { side, down, t, travel } = this
    if (last ? down < 0 : down > 0) return null
    const half = last ? Math.max(this.ends[1], t > travel - 60 && t < travel + DRAIN + 130 ? 6 : 0) : Math.max(this.ends[0], t < 110 ? 7 : 0)
    if (!half) return null
    const x = last ? this.to : this.from, wall = last ? -side : side, margin = half + (side ? 2 : 11)
    return [wall < 0 ? -1e4 : x - margin, wall > 0 ? 1e4 : x + margin]
  }

  /** Shapes of both buttons, of the stream and of its drops. The stream follows the buttons as drawn, so it comes after them. */
  shapes(phase: number) {
    const a = this.a.shapes(phase, 0, this.cut(false), this.from, this.side)
    const b = this.b.shapes(phase, ease(this.end - JOIN, this.end, this.t), this.cut(true))
    const drops = this.drops.map(({ x, y, r }) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`).join('')
    return { a, b, stream: this.body(), drops }
  }
  private body() {
    const { a, b, from, to, t, travel, far, down } = this
    const landed = ease(travel, travel + 70, t)
    const at = this.route(
      this.dip(a, from, down > 0 ? 0.3 : this.ends[0] || 3, down > 0),
      this.dip(b, to, Math.max(0.8, this.ends[1] * mix(0.45, 1, landed)), down < 0),
    )
    // Parts of the way with some liquid, in one piece, and how much.
    const line: [u: number, flow: number][] = []
    const count = Math.max(24, Math.round(far / 2))
    for (let i = 0; i <= count; i++) {
      const u = i / count, flow = this.flow(u)
      if (flow >= LEAST) line.push([u, flow]); else if (line.length) break
    }
    // Closer points at the front, so that it is round.
    if (t < travel + 70 && line.length) {
      const nose = Math.min(1, t / travel), back = Math.max(0, nose - 12 / far)
      const flow = line[line.length - 1][1]
      while (line.length && line[line.length - 1][0] >= back) line.pop()
      for (let i = 0; i <= 16; i++) line.push([mix(back, nose, Math.sin(i / 16 * Math.PI / 2)), flow])
    }
    if (line.length < 2) return ''
    const first = line[0][0], tip = line[line.length - 1][0]
    // The tail, almost swallowed by the liquid below.
    if (down > 0 && first > 0 && b.face(to) - at(0)[1] < mix(16, 8, this.room)) return ''
    const sunk = down > 0 && first > 0 ? clamp((b.face(to) - at(first)[1]) / 16, 0.35) : 1
    // The front is round and long, a little wider just behind.
    const head = (u: number) => {
      if (landed === 1) return 1
      const back = (tip - u) * far
      return mix(Math.max(0.12, Math.sqrt(1 - (1 - clamp(back / 10)) ** 2)) * (1 + 0.12 * Math.exp(-(((back - 10) / 9) ** 2))), 1, landed)
    }
    // Downwards, it leaves the button through a funnel: wide on the side with liquid, round on the dry one.
    const fall = down > 0 && first === 0
    const wet = fall ? [a.wet(from, -1), a.wet(from, 1)] : [0, 0]
    const lip = (side: number, way: number) => (fall ? mix(Math.sqrt(1 - (1 - clamp(way / 7, 0.04)) ** 2), 1 + 0.7 * Math.exp(-way / 3.5), wet[side]) : 1)
    // Upper edge of the funnel: the surface, which goes on below the button.
    const dent = fall && a.sink !== undefined ? a.dent : undefined
    const brim = (x: number) => (dent ? Math.max(a.low - 3, mix(a.low - dent.face + dent.deep, a.low - a.raw(x) + a.plunge(x), wet[x < from ? 0 : 1])) : -Infinity)
    if (dent) {
      const flow = line[0][1], last = Math.min(tip * 0.5, 15 / far)
      while (line.length && line[0][0] <= last) line.shift()
      for (let i = 12; i >= 0; i--) line.unshift([last * i / 12, flow])
    }
    const left: Point[] = [], right: Point[] = []
    const marks: { p: Point; n: Point; half: number }[] = []
    for (const [u, flow] of line) {
      const p = at(u), [x2, y2] = at(Math.min(1, u + 0.01)), [x1, y1] = at(Math.max(0, u - 0.01))
      const length = Math.hypot(x2 - x1, y2 - y1) || 1
      const n: Point = [(y1 - y2) / length, (x2 - x1) / length]
      // Once it has left the button, the tail gets thinner.
      const tail = mix(1, Math.sqrt(clamp((u - first) * far / 18, 0.06)), clamp(first * far / 12))
      const half = this.thick(u, flow) * tail * head(u) * sunk
      marks.push({ p, n, half })
      const edge = (way: number): Point => { const x = p[0] + n[0] * way; return [x, Math.max(p[1] + n[1] * way, brim(x))] }
      left.push(edge(half * lip(0, u * far)))
      right.unshift(edge(-half * lip(1, u * far)))
    }
    const cap = ({ p, n, half }: typeof marks[number], turn: number) => Array.from({ length: 9 }, (_, i): Point => {
      const angle = (i + 1) / 10 * Math.PI + turn, c = Math.cos(angle) * half, s = Math.sin(angle) * half
      return [p[0] + n[0] * c + n[1] * s, p[1] + n[1] * c - n[0] * s]
    })
    let start = fall ? [] : cap(marks[0], Math.PI), funnel = ''
    if (dent) {
      const x0 = left[0][0], x1 = right[right.length - 1][0]
      start = Array.from({ length: 13 }, (_, i): Point => { const x = mix(x1, x0, (i + 1) / 14); return [x, brim(x)] })
      // A film at the edges, fuller in the middle, whatever the slope of the stream. Drawn the same way round, so that both add up.
      const xs = Array.from({ length: 25 }, (_, i) => { const k = 1 - i / 12; return from + k * 24 * wet[k < 0 ? 0 : 1] })
      const middle = (x: number) => Math.max(0, 1 - ((x - from) / 17) ** 2)
      const under = (x: number): Point => [x, brim(x) + 1.1 + 0.5 * Math.min(1, middle(x) * 5) + 4.5 * Math.sqrt(middle(x)) * Math.min(1, dent.deep / 4)]
      funnel = `${path([...xs.map((x): Point => [x, brim(x)]), ...xs.toReversed().map(under)])}Z`
    }
    return `${path([...left, ...cap(marks[marks.length - 1], 0), ...right, ...start])}Z${funnel}`
  }
}
