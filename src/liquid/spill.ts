/**
 * Hidden game of the logo: what happens once the flask has fallen on the name. Drawn on a canvas, each picture from the
 * time alone: the glass breaks, the liquid runs under the letters, they sink in it and are eaten away like in acid, then all goes back.
 */

import { behindAt, clamp, smooth, waveAt, type Wave } from './flow'

/** When things start to go back in place, when the flask shows again, and the end. In milliseconds. */
const BACK = 4200
export const FLASK_BACK = 5500
export const SPILL_TIME = 6200
/** Angle of the flask when it hits the first letter. */
export const FALL_ANGLE = 70
/** The flask turns around a point at the bottom right of its belly, in its own drawing of 48 x 52. */
export const PIVOT = [34, 46] as const

interface Scene {
  width: number
  height: number
  /** Corner of the flask and size of one unit of its drawing, in pixels of the canvas. */
  flask: { x: number; y: number; unit: number }
  /** Same for the name, drawn in 94 x 30. */
  word: { x: number; y: number; unit: number }
  letters: string
  dots: number[]
  /** Height of the liquid in the letters, in units of the name. */
  level: number
  colors: { glass: string; cork: string; from: string; to: string }
}

/** Always the same "random" number for a given place, from 0 to 1. */
const chance = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }

/** Large pieces follow the outline of the flask, splinters come on top. */
const PIECES: number[][] = [
  [16, 9, 32, 9, 29.4, 16, 24, 13, 18.6, 16], [18.6, 16, 24, 14, 25, 24, 16, 25, 11, 21], [29.4, 16, 37, 21, 33, 26, 25, 24, 24, 14],
  [11, 21, 16, 25, 15, 34, 7, 32], [37, 21, 41, 32, 33, 35, 33, 26], [7, 32, 15, 34, 18, 42, 15, 46.5, 9.5, 41], [41, 32, 38.5, 41, 33, 46.5, 30, 41, 33, 35], [15, 46.5, 18, 42, 30, 41, 33, 46.5, 24, 49],
  ...Array.from({ length: 12 }, (_, i) => {
    const x = 12 + chance(i) * 24, y = 14 + chance(i + 40) * 32, size = 1.6 + chance(i + 80) * 2
    return [x, y - size, x + size * 1.3, y + size * 0.4, x - size * 0.5, y + size]
  }),
  // The cork comes last.
  [19.8, 1.5, 28.2, 1.5, 27.3, 7, 20.7, 7],
]

const HEIGHTS = Float32Array.from({ length: 4096 }, (_, i) => chance(i))
/** Smooth random relief, from 0 to 1. Its bumps are one unit wide. */
function relief(x: number, y: number) {
  const left = Math.floor(x), top = Math.floor(y)
  const fx = smooth(x - left), fy = smooth(y - top)
  const at = (i: number, j: number) => HEIGHTS[((left + i + 8) * 37 + (top + j + 8) * 211) & 4095]
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
}

/** Ends of the space of each letter of the name: they sink one by one. */
const ENDS = [16.6, 32.4, 48.1, 57.2, 62.2, 77.2, 82.7, 97]
/** Way down of a letter, until its top is under the surface. */
const DEEP = 25

/** Prepares the scene. The function returned draws it as it is `ms` after the shock. */
export function prepareSpill(canvas: HTMLCanvasElement, scene: Scene) {
  const ratio = window.devicePixelRatio
  canvas.width = Math.ceil(scene.width * ratio)
  canvas.height = Math.ceil(scene.height * ratio)
  const ctx = canvas.getContext('2d')!
  const { flask, word, colors } = scene
  const u = flask.unit
  const k = word.unit

  const left = flask.x - 2 * u
  const right = word.x + 99 * k
  /** Surface of the liquid at rest: just under the line on which the letters stand. */
  const surface = word.y + 23.6 * k
  const depth = 5.4 * k
  const floor = surface + depth
  const shock = word.x + 4 * k
  const dye = ctx.createLinearGradient(flask.x, 0, right, 0)
  dye.addColorStop(0, colors.from)
  dye.addColorStop(1, colors.to)

  const letters = new Path2D(scene.letters)
  const elixir = ctx.createLinearGradient(0, 0, 94, 0)
  elixir.addColorStop(0, colors.from)
  elixir.addColorStop(1, colors.to)
  /** The name as it is when untouched, in its own units. */
  const drawName = (pen: CanvasRenderingContext2D) => {
    pen.lineWidth = 2.7
    pen.lineCap = pen.lineJoin = 'round'
    pen.strokeStyle = colors.glass
    pen.stroke(letters)
    scene.dots.forEach((x, i) => { pen.fillStyle = i ? colors.to : colors.from; pen.beginPath(); pen.arc(x, 3.8, 1.9, 0, 7); pen.fill() })
  }
  /** Liquid in the letters, with the waves of the logo. */
  const elixirArea = (level: number, s: number, behind: boolean) => {
    const area = new Path2D()
    const y = scene.level + (1 - level) * 16
    const swell = 1.2 + 1.5 * (1 - level)
    const wave: Wave = (x, shift) => waveAt(x, s * 0.6, shift)
    area.moveTo(-5, 45)
    for (let x = -5; x <= 99; x += 2) area.lineTo(x, y + (behind ? behindAt(x * k, swell, wave) : swell * wave(x * k)) / k)
    area.lineTo(99, 45)
    return area
  }

  const angle = (FALL_ANGLE * Math.PI) / 180
  /** From the drawing of the flask to the canvas, at the moment of the shock. */
  const fallen = (x: number, y: number): [number, number] => {
    const dx = (x - PIVOT[0]) * u, dy = (y - PIVOT[1]) * u
    return [flask.x + PIVOT[0] * u + dx * Math.cos(angle) - dy * Math.sin(angle), flask.y + PIVOT[1] * u + dx * Math.sin(angle) + dy * Math.cos(angle)]
  }
  // Corrosion: each pixel of the letters has a time at which it goes, and one at which it comes back.
  const zoom = k * ratio
  const corner = { x: Math.floor((word.x - 3 * k) * ratio), y: Math.floor((word.y - 3 * k) * ratio) }
  const eaten = document.createElement('canvas')
  eaten.width = Math.ceil(100 * zoom)
  eaten.height = Math.ceil(36 * zoom)
  const acid = eaten.getContext('2d', { willReadFrequently: true })!
  acid.setTransform(zoom, 0, 0, zoom, word.x * ratio - corner.x, word.y * ratio - corner.y)
  drawName(acid)
  const picture = acid.getImageData(0, 0, eaten.width, eaten.height)
  const original = picture.data.slice()
  const pixels: number[] = []
  for (let i = 3; i < original.length; i += 4) if (original[i]) pixels.push(i)
  const going = new Float32Array(pixels.length)
  const coming = new Float32Array(pixels.length)
  /** Place of a pixel in the name, in its own units. */
  const placeOf = (at: number): [number, number] => {
    const n = (at - 3) / 4
    return [((n % eaten.width) + 0.5 + corner.x - word.x * ratio) / zoom, (Math.floor(n / eaten.width) + 0.5 + corner.y - word.y * ratio) / zoom]
  }
  const falls = ENDS.map((end, i) => {
    const start = i ? ENDS[i - 1] : -3
    const middle = (start + end) / 2
    return {
      start, end, middle, from: 0.6 + (middle / 94) * 0.75, time: 2.05 + chance(i + 60) * 0.4, tilt: (chance(i + 90) < 0.5 ? -1 : 1) * (0.05 + chance(i + 95) * 0.06),
      // Thin letters swing more than wide ones.
      swing: end - start < 11 ? 0.12 : 0.075, pace: 5.5 + chance(i + 100) * 3, phase: chance(i + 110) * 6.3,
      back: BACK / 1000 + 0.05 + (1 - middle / 94) * 0.4,
    }
  })
  const RISE = 0.85
  const letterAt = (x: number) => falls[Math.max(0, ENDS.findIndex((end) => x < end))]
  /** How far down a letter is. */
  const sinkAt = (s: number, letter: (typeof falls)[number]) =>
    s < BACK / 1000 ? DEEP * Math.pow(clamp((s - letter.from) / letter.time), 1.3) : DEEP * Math.pow(1 - clamp((s - letter.back) / RISE), 2)

  /** How a letter moves while it is eaten: it swings on the liquid, leans, and shivers. */
  const poseAt = (s: number, letter: (typeof falls)[number]) => {
    const sink = sinkAt(s, letter)
    const force = s < BACK / 1000 ? smooth((s - letter.from) / 0.6) : smooth(sink / 12)
    const { pace, phase } = letter
    const shiver = Math.sin(s * 71 + phase * 3) + 0.7 * Math.sin(s * 103 + phase)
    return {
      angle: force * (letter.swing * (Math.sin(s * pace + phase) + 0.35 * Math.sin(s * pace * 2.3)) + letter.tilt * smooth(sink / 14) + 0.009 * shiver),
      aside: force * (0.75 * Math.sin(s * pace * 0.8 + phase + 1) + 0.13 * shiver),
      // Only downwards, so that the letter never leaves the liquid.
      down: sink + force * 0.45 * (1 + Math.sin(s * pace * 1.6 + phase)),
    }
  }
  /** Place on the canvas of a point of the name, once its letter has moved. */
  const movedTo = (s: number, x: number, y: number): [number, number] => {
    const letter = letterAt(x)
    const { angle, aside, down } = poseAt(s, letter)
    const dx = x - letter.middle, dy = y - 23.6
    return [word.x + (letter.middle + aside + dx * Math.cos(angle) - dy * Math.sin(angle)) * k, surface + (down + dx * Math.sin(angle) + dy * Math.cos(angle)) * k]
  }

  // Splashes of the shock: they fly to a place of a letter, stick there and make a hole, without eating all of it.
  const splashes = Array.from({ length: 14 }, (_, i) => {
    const wanted = ((i + 0.5) / 14) * 92
    let best: [number, number] = [wanted, 12]
    let gap = Infinity
    for (let n = 0; n < 60; n++) {
      const place = placeOf(pixels[Math.floor(chance(i * 61 + n + 300) * pixels.length)])
      const far = Math.abs(place[0] - wanted) + (place[1] > 19 ? 50 : 0)
      if (far < gap) { gap = far; best = place }
    }
    const [x, y] = fallen(20 + chance(i + 230) * 14, 12 + chance(i + 250) * 30)
    return { x: best[0], y: best[1], fromX: x, fromY: y, at: 0.3 + (wanted / 94) * 0.38 + chance(i + 240) * 0.12, size: 1.4 + chance(i + 260) * 1.6 }
  })
  /** When a pixel is eaten: once it touches the liquid, or under a splash. */
  const goes = (x: number, y: number) => {
    const letter = letterAt(x)
    const grain = relief(x * 0.5, y * 0.5) * 0.6 + relief(x * 1.2 + 40, y * 1.2) * 0.4
    // Uneven, but at the surface or just under it: a gap would show that the letters do not touch the liquid.
    const way = clamp((23.6 - y + 3.3 - grain * 2.6) / DEEP)
    let time = letter.from + letter.time * Math.pow(way, 1 / 1.3)
    for (const drop of splashes) {
      if (Math.abs(x - drop.x) > 5) continue
      const far = Math.hypot(x - drop.x, y - drop.y) / (drop.size * (0.65 + 0.7 * grain))
      if (far < 1) time = Math.min(time, drop.at + 0.12 + far * 0.75)
    }
    return Math.max(0.36, time)
  }
  const comes = (x: number, y: number) => {
    const letter = letterAt(x)
    return letter.back + RISE * (1 - Math.sqrt(clamp((23.6 - y + 1.2) / DEEP)))
  }
  pixels.forEach((at, i) => {
    const [x, y] = placeOf(at)
    going[i] = goes(x, y)
    coming[i] = comes(x, y)
  })
  /** Solid up to the edge of the hole, and darkened just before: the edge looks bitten. */
  const corrode = (s: number, back: boolean) => {
    const { data } = picture
    for (let i = 0; i < pixels.length; i++) {
      const at = pixels[i]
      const left = back ? s - coming[i] : going[i] - s
      const solid = left <= 0 ? 0 : left >= 0.045 ? 1 : left / 0.045
      const burnt = back || left >= 0.2 ? 1 : 0.5 + 2.5 * Math.max(0, left)
      data[at - 3] = original[at - 3] * burnt
      data[at - 2] = original[at - 2] * burnt
      data[at - 1] = original[at - 1] * burnt
      data[at] = original[at] * solid
    }
    acid.putImageData(picture, 0, 0)
  }
  // Crumbs come off the letters where they are being eaten, and fall in the liquid.
  const crumbs = Array.from({ length: 90 }, (_, i) => {
    const n = Math.floor(chance(i + 300) * pixels.length)
    const [x, y] = placeOf(pixels[n])
    const [left, high] = movedTo(going[n], x, y)
    return { x: left, y: high, at: going[n], size: (0.25 + chance(i + 420) * 0.5) * k, vx: (chance(i + 500) - 0.5) * 9 * k }
  })
  /** Strength of the attack at one place of the name: it feeds the bubbles and the fumes. */
  const attack = (s: number, unit: number) => { const { from, time } = letterAt(unit); return smooth((s - from) / 0.25) * (1 - smooth((s - from - time) / 0.35)) }

  const pieces = PIECES.map((points, n) => {
    const at: [number, number][] = []
    for (let i = 0; i < points.length; i += 2) at.push(fallen(points[i], points[i + 1]))
    const x = at.reduce((sum, p) => sum + p[0], 0) / at.length
    const y = at.reduce((sum, p) => sum + p[1], 0) / at.length
    const cork = n === PIECES.length - 1
    const small = n >= 8 && !cork
    return {
      x, y, small, cork, shape: at.map((p) => [p[0] - x, p[1] - y]),
      vx: (chance(n + 3) * 190 - 80 + (x - shock) * 1.5) * u * (small ? 1.3 : 0.8),
      vy: -(40 + chance(n + 17) * 130) * u * (small ? 1.25 : 0.8),
      spin: (chance(n + 31) - 0.5) * (small ? 22 : 11),
      end: 1.05 + chance(n + 53) * 0.5,
    }
  })
  const drops = Array.from({ length: 26 }, (_, n) => {
    const [x, y] = fallen(14 + chance(n + 5) * 20, 26 + chance(n + 9) * 20)
    const heavy = n < 9
    return { x, y, vx: (heavy ? chance(n + 60) * 130 - 35 : chance(n + 60) * 260 - 80) * u, vy: -(heavy ? chance(n + 70) * 70 : 30 + chance(n + 70) * 170) * u, size: (heavy ? 3.4 + chance(n) * 2.6 : 0.8 + chance(n) * 1.3) * u }
  })
  const GRAVITY = 720 * u

  /** Share of the way covered by the liquid, from the shock to both ends. */
  const spreadAt = (s: number) => {
    const back = smooth((s - BACK / 1000 - 0.55) / 0.95)
    return s < BACK / 1000 ? 1 - Math.pow(1 - clamp(s / 1.25), 2.6) : 1 - back
  }
  return (ms: number) => {
    const s = ms / 1000
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, scene.width, scene.height)

    const spread = spreadAt(s)
    const leaving = s > BACK / 1000
    // The liquid goes back to where the flask will stand.
    const origin = leaving ? flask.x + 24 * u : shock
    const from = origin + (left - origin) * spread
    const to = origin + (right - origin) * spread
    // The long waves of the controls, with short ones on top after the shock.
    const swell = 1.2 + 2 * Math.exp(-1.5 * s)
    const chop = 0.9 * k * Math.exp(-1.8 * s)
    const wave: Wave = (x, shift) => waveAt(x, s * 0.75, shift)
    const top = (x: number, behind = false) => {
      const across = clamp(((x - from) / (to - from)) * 2 - 1, -1, 1)
      const edge = Math.sqrt(1 - Math.pow(Math.abs(across), 9))
      const pile = 1 + 1.1 * Math.exp(-4 * s)
      return floor - depth * edge * pile * Math.min(1, spread * 4) + edge * ((behind ? behindAt(x, swell, wave) : swell * wave(x)) + chop * Math.sin(x / (2.6 * k) + s * 5))
    }

    // Letters. The elixir leaves them at once: they are eaten in white.
    const filling = smooth((s - SPILL_TIME / 1000 + 0.5) / 0.45)
    if (s < 0.35 || filling > 0) {
      const level = leaving ? filling : 1 - smooth(s / 0.3)
      ctx.save()
      ctx.translate(word.x + 1.8 * k * Math.exp(-9 * s) * Math.sin(s * 60), word.y)
      ctx.scale(k, k)
      drawName(ctx)
      if (level > 0) {
        ctx.strokeStyle = elixir
        for (const behind of [true, false]) {
          ctx.save()
          ctx.clip(elixirArea(level, s, behind))
          ctx.globalAlpha = behind ? 0.35 : 1
          ctx.stroke(letters)
          ctx.restore()
        }
      }
      ctx.restore()
    } else if (s < 3.6 || leaving) {
      corrode(s, leaving)
      for (const letter of falls) {
        if (sinkAt(s, letter) >= DEEP) continue
        const { angle, aside, down } = poseAt(s, letter)
        const x = Math.round((letter.start * k + word.x) * ratio) - corner.x
        const wide = Math.round((letter.end * k + word.x) * ratio) - corner.x - x
        ctx.save()
        ctx.translate(word.x + (letter.middle + aside) * k, surface + down * k)
        ctx.rotate(angle)
        ctx.translate(-word.x - letter.middle * k, -surface)
        ctx.drawImage(eaten, x, 0, wide, eaten.height, (x + corner.x) / ratio, corner.y / ratio, wide / ratio, eaten.height / ratio)
        ctx.restore()
      }
    }
    // Splashes on their way, then stuck on the letters while they make their hole.
    ctx.fillStyle = dye
    for (const d of s < 2 ? splashes : []) {
      const landed = s - d.at
      const radius = d.size * 0.5 * k
      if (landed < 0) {
        const way = s / d.at
        const high = 16 * k * 4 * way * (1 - way)
        const toX = word.x + d.x * k, toY = word.y + d.y * k
        const slope = Math.atan2(toY - d.fromY - 64 * k * (1 - 2 * way), toX - d.fromX)
        ctx.beginPath()
        ctx.ellipse(d.fromX + (toX - d.fromX) * way, d.fromY + (toY - d.fromY) * way - high, radius * 1.35, radius * 0.75, slope, 0, 7)
        ctx.fill()
        continue
      }
      const left = 1 - smooth((landed - 0.1) / 0.75)
      if (left <= 0) continue
      const [x, y] = movedTo(s, d.x, d.y + landed * 1.6)
      if (y > surface) continue
      const splat = 1 + 0.5 * Math.exp(-landed * 14)
      ctx.beginPath()
      ctx.ellipse(x, y, radius * splat * left, (radius / splat) * (0.6 + 0.4 * left) * Math.sqrt(left), 0, 0, 7)
      ctx.fill()
    }
    ctx.fillStyle = colors.glass
    for (const c of crumbs) {
      const t = s - c.at
      if (t < 0 || t > 0.9) continue
      const y = c.y + 70 * k * t * t
      if (y > surface + k) continue
      ctx.beginPath()
      ctx.arc(c.x + c.vx * t, y, c.size, 0, 7)
      ctx.fill()
    }
    // Fumes.
    for (let i = 0; i < 14 && s < 4; i++) {
      const life = (s * 0.75 + chance(i + 600)) % 1
      const unit = (i + 0.5) * 6.7
      const force = attack(s - life * 0.8, unit) * Math.sin(Math.PI * life) * 0.1
      if (force <= 0.004) continue
      const x = word.x + (unit + Math.sin(life * 5 + i) * 2.5) * k
      const y = surface - (2 + life * 26) * k
      const size = (3 + life * 5) * k
      const puff = ctx.createRadialGradient(x, y, 0, x, y, size)
      puff.addColorStop(0, `rgb(215 235 255 / ${force})`)
      puff.addColorStop(1, 'rgb(215 235 255 / 0)')
      ctx.fillStyle = puff
      ctx.fillRect(x - size, y - size, 2 * size, 2 * size)
    }

    // Liquid, over the foot of the letters.
    if (spread > 0.01) {
      ctx.fillStyle = dye
      for (const behind of [true, false]) {
        ctx.beginPath()
        ctx.moveTo(from, floor)
        for (let x = from; x < to; x += 1.5) ctx.lineTo(x, top(x, behind))
        ctx.lineTo(to, floor)
        ctx.quadraticCurveTo((from + to) / 2, floor + 1.6 * k, from, floor)
        ctx.globalAlpha = behind ? 0.35 : 1
        ctx.fill()
      }
      // Bubbles: they swell on the surface where the letters are being eaten, then burst.
      for (let i = 0; i < 46; i++) {
        const unit = chance(i + 700) * 94
        const x = word.x + unit * k
        const life = (s * (1.6 + chance(i + 800) * 1.6) + chance(i + 900)) % 1
        const size = (0.5 + chance(i + 1000) * 1.1) * k * Math.sqrt(life) * attack(s, unit)
        if (size < 0.15 * k || x < from || x > to) continue
        ctx.globalAlpha = life > 0.88 ? (1 - life) / 0.12 : 1
        ctx.beginPath()
        ctx.arc(x, top(x) + (1.4 - life * 1.6) * k, size, 0, 7)
        ctx.fillStyle = dye
        ctx.fill()
        ctx.strokeStyle = 'rgb(255 255 255 / 0.75)'
        ctx.lineWidth = 0.28 * k
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      // Bright edge of the surface.
      ctx.beginPath()
      for (let x = from + 2 * k; x < to - 2 * k; x += 1.5) ctx.lineTo(x, top(x))
      ctx.strokeStyle = 'rgb(255 255 255 / 0.75)'
      ctx.lineWidth = 1
      ctx.stroke()
    }

    // Splashes: stretched along their way, gone once in the liquid.
    ctx.fillStyle = dye
    for (const d of s < 1.6 ? drops : []) {
      const x = d.x + d.vx * s
      const y = d.y + d.vy * s + (GRAVITY * s * s) / 2
      if (y > floor - k) continue
      const vy = d.vy + GRAVITY * s
      const speed = Math.hypot(d.vx, vy)
      const long = 1 + Math.min(0.9, speed / (420 * u))
      ctx.beginPath()
      ctx.ellipse(x, y, d.size * long, d.size / Math.sqrt(long), Math.atan2(vy, d.vx), 0, 7)
      ctx.fill()
    }

    // Glass: it bounces on the desk, then sinks.
    ctx.lineJoin = 'round'
    ctx.strokeStyle = colors.glass
    for (const p of s < 1.7 ? pieces : []) {
      const opacity = 1 - smooth((s - p.end + 0.3) / 0.45)
      if (opacity <= 0) continue
      let { x, y, vx, vy, spin } = p
      let turn = 0
      for (let t = 0; t < s; t += 1 / 120) {
        vy += GRAVITY / 120
        x += vx / 120
        y += vy / 120
        turn += spin / 120
        if (y > floor - 1.5 * k && vy > 0) { y = floor - 1.5 * k; vy *= -0.32; vx *= 0.55; spin *= 0.4 }
      }
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(turn)
      ctx.beginPath()
      for (const [px, py] of p.shape) ctx.lineTo(px, py)
      ctx.closePath()
      ctx.globalAlpha = opacity
      ctx.fillStyle = p.cork ? colors.cork : 'rgb(190 225 255 / 0.25)'
      ctx.fill()
      if (p.cork) { ctx.restore(); continue }
      ctx.lineWidth = (p.small ? 0.6 : 1.1) * u
      ctx.stroke()
      ctx.restore()
    }
  }
}
