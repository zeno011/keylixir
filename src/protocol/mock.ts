import { COLS, MACROS, ROWS, REPORT_SIZE } from './codec'
import { WIDTH } from './sizes'
import type { HidPort } from './transport'

/**
 * Simulated keyboard, for the demo mode and the tests. It stores the bytes it receives
 * and gives them back when read; it does not claim to mimic the real firmware.
 */
type Unit = [code: number, x: number, ratio: number, y: number]
const line = (y: number, start: number, ...keys: [number, number?][]): Unit[] => {
  let x = start
  return keys.map(([code, ratio = 1]) => {
    const u: Unit = [code, x, ratio, y]
    x += WIDTH[ratio]
    return u
  })
}
const one = (...codes: number[]) => codes.map((c) => [c] as [number])
/** Same places as on the real keyboard, read from it. The order of the columns is only a sample. */
export const LAYOUT: Unit[][] = [
  [...line(0, 0, [41]), ...line(0, 1.25, ...one(58, 59, 60, 61)), ...line(0, 5.5, ...one(62, 63, 64, 65)), ...line(0, 9.75, ...one(66, 67, 68, 69)), ...line(0, 14, [76]), ...line(0, 15.5, ...one(73, 77))],
  [...line(1.25, 0, ...one(53, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 45, 46), [42, 5]), ...line(1.25, 15.5, ...one(83, 84, 85, 86))],
  [...line(2.25, 0, [43, 3], ...one(20, 26, 8, 21, 23, 28, 24, 12, 18, 19, 47, 48), [40, 11]), ...line(2.25, 15.5, ...one(95, 96, 97), [87, 10])],
  [...line(3.25, 0, [57, 4], ...one(4, 22, 7, 9, 10, 11, 13, 14, 15, 51, 52, 49)), ...line(3.25, 15.5, ...one(92, 93, 94))],
  [...line(4.25, 0, [225, 2], ...one(100, 29, 27, 6, 25, 5, 17, 16, 54, 55, 56), [229, 4]), ...line(4.5, 14.25, [82]), ...line(4.25, 15.5, ...one(89, 90, 91), [88, 10])],
  [...line(5.25, 0, [224, 2], [227, 2], [226, 2], [44, 9], ...one(230, 61697, 228)), ...line(5.5, 13.25, ...one(80, 81, 79)), ...line(5.25, 16.5, ...one(98, 99))],
]

/** Like the real one, it ignores what comes right after a profile change. */
const DEAF = 15
/** Time before it leaves Mac mode by itself, and time it takes to erase everything, in ms, like the real one. */
const MAC_FOR = 50
const RESET_TIME = 325
/** What a factory reset leaves as it was. */
const SPARED = /:(rate|sleep|shake)$/

export class MockKeyboard implements HidPort {
  productName = 'KEYZ ELITE 400 HE (demo)'
  opened = false
  /** Every report received, for the tests. */
  sent: Uint8Array[] = []
  /** Makes the colours vary, like the real keyboard. A sample animation, the same for every effect. */
  animate = false
  /** Stays in Mac mode, for the tests: this firmware does not, another one might. */
  keepsMac = false
  /** Keys held down, for the tests. */
  held: { row: number; col: number }[] = []
  /** Rows whose travel has just been read, by the live display: only there does it pretend that keys are pressed. */
  private displayed = new Set<number>()
  private store = new Map<string, number[]>()
  private listeners = new Set<(e: { data: DataView }) => void>()
  private profile = 0
  private system = 0
  private calibrating = false
  /** Keys pressed all the way down since the calibration was last opened, like the real keyboard. */
  private done = new Set<string>()
  private deafUntil = 0

  async open() { this.opened = true }
  async close() { this.opened = false }
  addEventListener(_: 'inputreport', cb: (e: { data: DataView }) => void) { this.listeners.add(cb) }
  removeEventListener(_: 'inputreport', cb: (e: { data: DataView }) => void) { this.listeners.delete(cb) }

  emit(...bytes: number[]) {
    const d = new Uint8Array(REPORT_SIZE)
    d.set(bytes)
    this.listeners.forEach((cb) => cb({ data: new DataView(d.buffer) }))
  }

  /**
   * Changes profile as the Fn shortcut of the real keyboard does: the app only learns it from the event. When it is `busy`,
   * the real one sometimes sends its gamepad state instead.
   */
  pressProfileKey(profile: number, busy = false) {
    this.profile = profile
    this.deafUntil = performance.now() + DEAF
    if (busy) this.emit(16, 1, 3, 0)
    else this.emit(2, 3, 1, profile)
  }

  async sendReport(_: number, data: BufferSource) {
    const q = new Uint8Array(data as ArrayBuffer).slice()
    this.sent.push(q)
    if (performance.now() < this.deafUntil) return
    if (q[0] === 2 && q[1] === 1) {
      setTimeout(() => {
        this.pressResetKey()
        this.emit(...q)
      }, RESET_TIME)
      return
    }
    const reply = this.reply(q)
    if (reply) queueMicrotask(() => this.emit(...reply))
  }

  /**
   * Erases everything, as a long press on Fn + Esc: the app only sees an unrequested gamepad state. This key was not measured: it is
   * taken to do the same as the command, whose answer comes after that.
   */
  pressResetKey() {
    for (const key of this.store.keys()) if (!SPARED.test(key)) this.store.delete(key)
    for (let i = 0; i < 4; i++) this.store.set(`name:${i}`, [...new TextEncoder().encode(`Profile ${i + 1}`)])
    this.profile = 0
    this.emit(16, 1, 3, 0)
  }

  /** The painted colours are the same in every profile, like in the real one. */
  private place(key: string) { return key.startsWith('color:') ? key : `${this.profile}:${key}` }
  private get(key: string, fallback: number[]) { return this.store.get(this.place(key)) ?? fallback }
  private put(key: string, v: number[]) { this.store.set(this.place(key), v) }
  private codes(sys: number, layer: number, row: number) {
    return this.get(`codes:${sys}:${layer}:${row}`, this.defaults(layer, row)).slice()
  }
  private defaults(layer: number, row: number) {
    return Array.from({ length: COLS }, (_, c) => {
      const code = LAYOUT[row][c]?.[0] ?? 0
      return layer === 0 || !code ? code : 1
    })
  }

  private reply(q: Uint8Array): number[] | null {
    const [cmd, sub, a, b, c] = q
    const head = [cmd, sub]
    const le = (l: number[]) => l.flatMap((v) => [v & 255, v >> 8])
    const rest = (from: number) => Array.from(q.slice(from))
    switch (cmd) {
      case 1:
        if (sub === 2) return [...head, 1, 0, 0xde, 0xad, 0xbe, 0xef, 1, 1, 3, 0, 1, 0, 0, 0, 0]
        return null
      case 2: return this.global(q)
      case 3: {
        if (sub === 5) return [...head, a, ...le(Array.from({ length: COLS }, (_, i) => {
          const u = LAYOUT[a][i]
          return u ? (Math.round(u[3] * 4) << 11) | (Math.round(u[1] * 4) << 4) | u[2] : 0
        }))]
        if (sub === 1) return [...head, a, b, ...le(this.codes(this.system, a, b))]
        if (sub === 6) return [...head, a, b, ...le(this.defaults(a & 15, b))]
        if (sub === 4) {
          const row = this.codes(this.system, a, b)
          row[c] = q[5] | (q[6] << 8)
          this.put(`codes:${this.system}:${a}:${b}`, row)
          return Array.from(q)
        }
        return null
      }
      case 4: {
        if (sub === 1) return [...head, a, b, ...this.get(`perf:${a}:${b}`, [0, ...le([1200, 1200, 600, 300, 300, 100, 100]), 0, 1, ...le([0, 3400, 0])])]
        if (sub === 2) {
          const perf = rest(4)
          // The release point is not kept: the keyboard takes the actuation point.
          perf.splice(3, 2, perf[1], perf[2])
          this.put(`perf:${a}:${b}`, perf)
          return Array.from(q)
        }
        if (sub === 3) {
          if (a === 1) this.displayed.add(b)
          const pretends = a !== 3 || this.displayed.delete(b)
          return [...head, a, b, ...le(Array.from({ length: COLS }, (_, i) =>
            (a === 3 && this.held.some((k) => k.row === b && k.col === i) ? 2 : pretends ? this.live(a, b, i) : 0)))]
        }
        return null
      }
      case 5: {
        if (sub === 3 && this.animate) return [...head, a, b, ...this.frame(a, b)]
        const key = sub >= 3 ? `color:${a}:${b}` : `light:${a}:${b}`
        if (sub === 2 || sub === 4) { this.put(key, rest(4)); return Array.from(q) }
        const palette = [[255, 255, 255], [255, 0, 0], [255, 230, 0], [0, 220, 70], [0, 200, 255], [40, 80, 255], [160, 40, 255], [255, 255, 255]]
        const fallback = sub === 3 ? [] : [[1, 5, 80, 50, 0, 0], palette.flatMap(([r, g, bl]) => [bl, g, r, 0]), [50, 25, 25]][b] ?? []
        return [...head, a, b, ...this.get(key, fallback)]
      }
      case 6:
        if (sub === 1) return [...head, a, b, ...this.get(`adv:${a}:${b}`, [0])]
        this.put(`adv:${a}:${b}`, rest(4))
        return Array.from(q)
      case 7:
        // A macro that it does not have: 255 instead of its number.
        if (sub === 1) return a < MACROS ? [...head, a, ...this.get(`macro:${a}`, [0, 0, 0, 1, 0, 0])] : [...head, 255]
        if (sub === 2) { this.put(`macro:${a}`, rest(3)); return Array.from(q) }
        if (sub === 3) return [...head, a, b, ...this.get(`mdata:${a}:${b}`, [])]
        this.put(`mdata:${a}:${b}`, rest(4))
        return Array.from(q)
      case 16: {
        if (sub === 2) { this.put('pad', [a]); return Array.from(q) }
        const [mode] = this.get('pad', [0])
        return [...head, 3 | (mode ? 128 : 0), mode]
      }
      default: return null
    }
  }

  private frame(area: number, pack: number): number[] {
    const stored = this.get(`color:${area}:${pack}`, [])
    const [power, mode, light, speed] = this.get(`light:${area}:0`, [1, 5, 80, 50])
    return Array.from({ length: 15 }, (_, i) => {
      if (stored[i * 4 + 3] === 255) return stored.slice(i * 4, i * 4 + 4)
      if (!power || mode === (area === 0 ? 20 : 10)) return [0, 0, 0, 0]
      const n = pack * 15 + i
      const phase = (n % COLS) / 5 + Math.floor(n / COLS) / 4 - (Date.now() / 1000) * (speed / 25)
      const wave = (shift: number) => Math.round((Math.sin(phase + shift) * 127 + 128) * (light / 100))
      return [wave(4.2), wave(2.1), wave(0), 0]
    }).flat()
  }

  private live(kind: number, row: number, col: number) {
    if (!LAYOUT[row][col]) return 0
    const depth = Math.max(0, Math.sin(Date.now() / 400 + row + col * 0.7))
    if (kind === 2) {
      if (this.calibrating && row === 3 && depth > 0.9) this.done.add(`${row},${col}`)
      return this.done.has(`${row},${col}`) ? 2 : 1
    }
    if (row !== 3) return 0
    return kind === 3 ? Number(depth > 0.4) : Math.round(depth * 3400)
  }

  private global(q: Uint8Array): number[] | null {
    const [cmd, sub, op, v] = q
    const head = [cmd, sub, op]
    switch (sub) {
      case 3:
        if (op === 0) return [...head, 4]
        if (op === 1) return [...head, this.profile]
        if (op === 2) {
          this.profile = v
          this.deafUntil = performance.now() + DEAF
          return Array.from(q)
        }
        if (op === 3) return [...head, v, ...(this.store.get(`name:${v}`) ?? [])]
        this.store.set(`name:${v}`, Array.from(q.slice(4, 36)))
        return Array.from(q)
      case 4:
        if (op === 2) {
          this.system = v
          if (v && !this.keepsMac) setTimeout(() => { this.system = 0 }, MAC_FOR)
        }
        return [...head, this.system]
      case 5:
        if (op === 0) return [...head, 7, 0, 1, 2, 3, 4, 5, 6]
        if (op === 2) this.put('rate', [v])
        return [...head, ...this.get('rate', [0])]
      case 6:
        this.calibrating = op === 0
        if (this.calibrating) this.done.clear()
        return Array.from(q)
      case 8: return [...head, 2, 0, 21, ROWS, COLS, 1, 11, 1, 30]
      case 10: case 11: return [...head, 0]
      case 12: return [...head, 10]
      case 13:
        if (op === 0) this.put('sleep', [v, q[4]])
        return [...head, ...this.get('sleep', [10, 0])]
      case 14: return [...head, MACROS, 112, 0]
      case 16:
        if (op === 0) this.put('shake', [v])
        return [...head, ...this.get('shake', [1])]
      default: return null
    }
  }
}
