import { AppError, text } from '../i18n'
import * as c from './codec'
import { repeatOf } from './repeat'
import { ClosedError, SEND_REST, SendError, TimeoutError, type Transport } from './transport'
import { wait } from '../wait'

export interface Key {
  row: number
  col: number
  shape: c.KeyShape
  /** Code assigned on each of the four layers. */
  codes: number[]
  /** Code from the factory: tells which physical key it is, whatever it does now. */
  factory: number
  perf: c.Performance
  advanced: c.Advanced
}
export interface Macro extends c.MacroMode {
  data: c.MacroAction[]
}
export interface AreaState {
  area: c.LightingArea
  lighting: c.Lighting
  palette: c.PaletteColor[]
  correction: c.Rgb
  colors: c.KeyColor[]
}
/** What the keyboard is made of, whatever its profile. */
export interface Layout {
  keys: c.Pos[]
  areas: c.LightingArea[]
  /** Number of macros. */
  macros: number
}
export interface LiveRow {
  travel: number[]
  status: number[]
}

export const { LAYERS } = c
/**
 * The keyboard only stores a setting 0.05 to 1 s after receiving it (measured on firmware 0.0.2.0).
 * Changing profile or system before that would lose it.
 */
export const SAVE_DELAY = 1500
/** Readings of a lighting block before giving up on two identical ones in a row. */
const STABLE_LIMIT = 8
/** Like the other commands, but the profile is read between two attempts. */
const GUARDED_ATTEMPTS = 3
/** Rest between two looks at the keys held down, and wait before the user is told of them, in ms. */
const HELD_REST = 20
const HELD_TOLD = 500
export const keyId = (k: c.Pos) => `${k.row}-${k.col}`

/** Longest wait for the answer to the factory reset, in ms. It took 325 ms the only time it was measured. */
const RESET_TIMEOUT = 5000

export class Keyboard {
  constructor(private t: Transport) {}

  // ------------------------------------------------- exclusive access

  private tail: Promise<unknown> = Promise.resolve()
  private queued = 0
  /** Goes up each time the active profile changes, from the app or from the keyboard itself. */
  generation = 0
  /** Active profile, as last read, chosen or announced. */
  private active: number | undefined
  /** The profile may have changed without a word: it must be read before anything guarded is sent. */
  private get unsure() { return this.doubts !== this.settled }
  /** Times it was in doubt, and how many of them a reading has settled since. */
  private doubts = 0
  private settled = 0
  /** The keyboard says that Fn changed the profile. */
  announced(profile: number) {
    this.active = profile
    this.generation++
  }
  /** Reads the active profile. A change that nothing announced counts too. */
  private async current() {
    const { doubts } = this
    const now = await this.ask(c.getProfile(), c.parseByte3)
    this.settled = doubts
    if (this.active !== undefined && now !== this.active) this.generation++
    this.active = now
    return now
  }
  /** Something is waiting for exclusive access: long readings should stop. */
  get wanted() { return this.queued > 1 }
  /**
   * Runs one multi-command operation at a time, so that a profile change (from the menu or from a
   * game) never lands in the middle of a write. Not reentrant: never nest two calls.
   */
  exclusive<T>(action: () => Promise<T>): Promise<T> {
    this.queued++
    const result = this.tail.then(action).finally(() => { this.queued-- })
    this.tail = result.catch(() => {})
    return result
  }

  private ask = async <T>(p: Uint8Array, parse: (d: Uint8Array) => T, attempts?: number) => parse(await this.t.request(p, attempts))
  /**
   * Reads until two answers in a row are the same. A lighting event about the block being read cannot be told
   * from the answer: what it says is only kept if the keyboard then confirms it.
   */
  private askStable = async <T>(p: Uint8Array, parse: (d: Uint8Array) => T) => {
    let before = await this.t.request(p)
    for (let i = 1; i < STABLE_LIMIT; i++) {
      const d = await this.t.request(p)
      if (d.every((b, j) => b === before[j])) return parse(d)
      before = d
    }
    throw new AppError((m) => m.errors.lightingUnstable)
  }
  private lastWrite = -Infinity
  private guard: (() => void) | undefined
  /** Runs `action`, whose writes are each checked by `guard` just before they are sent. Not reentrant, like `exclusive`. */
  async guarded<T>(guard: () => void, action: () => Promise<T>): Promise<T> {
    this.guard = guard
    try {
      return await action()
    } finally {
      this.guard = undefined
    }
  }
  private send = async (p: Uint8Array) => {
    const { generation } = this
    // Nobody checks it: at least, it must not be sent again in another profile.
    const same = () => { if (this.generation !== generation) throw new AppError((m) => m.errors.editMoved) }
    const guard = this.guard ?? (repeatOf(p) === 'profile' ? same : null)
    if (guard) await this.sendGuarded(p, guard)
    else await this.t.request(p)
    this.lastWrite = performance.now()
  }
  /**
   * The keyboard leaves without an answer what it receives while Fn changes the profile, and does not always announce the change.
   * Sending again at once would write in the new profile: the active one is read first, then checked by `guard`.
   */
  private async sendGuarded(p: Uint8Array, guard: () => void) {
    for (let left = GUARDED_ATTEMPTS; ; ) {
      if (this.unsure) {
        await this.ready()
        await this.current()
      }
      let refused = false
      try {
        await this.t.request(p, 1, () => {
          refused = true
          // The doubt came while this report waited its turn.
          if (this.unsure) throw new TimeoutError(p)
          guard()
          refused = false
        })
        return
      } catch (e) {
        if (refused && this.unsure) continue
        if (refused || e instanceof ClosedError || --left === 0) throw e
        this.doubts++
        if (e instanceof SendError) await wait(SEND_REST)
      }
    }
  }
  private async saved() {
    const left = this.lastWrite + SAVE_DELAY - performance.now()
    if (left > 0) await wait(left)
  }
  private async sendAfterSave(p: Uint8Array) {
    await this.saved()
    await this.t.request(p)
  }
  /**
   * An optional command missing from this firmware must not prevent the connection: the keyboard stays silent. Any other failure is
   * a real one, and must not pass for a missing command. What could not be sent is sent once more first.
   */
  private optional = async <T>(p: Uint8Array, parse: (d: Uint8Array) => T, attempts = 1): Promise<T | null> => {
    for (let again = false; ; again = true) {
      try {
        return parse(await this.t.request(p, attempts))
      } catch (e) {
        if (e instanceof TimeoutError) return null
        if (!(e instanceof SendError) || again) throw e
        await wait(SEND_REST)
      }
    }
  }

  // ---------------------------------------------------------- reading

  info = () => this.ask(c.getDeviceInfo(), c.parseDeviceInfo)

  async settings() {
    const rates = await this.optional(c.getReportRates(), c.parseReportRates)
    return {
      system: await this.ask(c.getSystem(), c.parseSystem),
      rates: rates ?? [],
      rate: await this.optional(c.getReportRate(), c.parseByte3),
      sleep: await this.optional(c.getLightingSleep(), c.parseLightingSleep),
      antiGhost: await this.optional(c.getShakeOptimization(), c.parseShakeOptimization),
      // Not false without an answer: the single switch shown then would turn off one of the two lights.
      doubleLighting: await this.optional(c.getDoubleLighting(), c.parseFlag),
      spaceLeds: (await this.optional(c.getSpaceLeds(), c.parseSpaceLeds)) ?? 1,
      // `||`: the sliders divide by it. The only firmware accepted answers 10 (0.01 mm): to be looked at again if another one answers 0.
      precision: (await this.optional(c.getRtPrecision(), c.parseRtPrecision)) || 0.01,
      /** How many macros a key can be given. */
      macros: (await this.optional(c.getMacroSpace(), c.parseMacroSpace))?.count || c.MACROS,
    }
  }

  async profiles() {
    // `||`: the app needs an active profile. The only firmware accepted answers 4: to be looked at again if another one answers 0.
    const count = Math.min((await this.ask(c.getProfileCount(), c.parseByte3)) || 1, c.PROFILES)
    const names: string[] = []
    // Asked twice: the keyboard leaves without an answer what it is asked at the moment Fn changes the profile.
    for (let i = 0; i < count; i++) names.push((await this.optional(c.getProfileName(i), c.parseProfileName, 2)) || text().profiles.fallback(i + 1))
    return { names, current: await this.current() }
  }

  /**
   * Tells whether the active profile is no longer the one known at the time of the call. For when the keyboard may have changed it
   * without saying so: see `onEvent` in useSession. A reading under way may see the new profile first: what it read before is old.
   */
  async moved(): Promise<boolean> {
    const before = this.active
    this.doubts++
    await this.ready()
    return (await this.current()) !== before && before !== undefined
  }

  private places: c.Pos[] | undefined
  private built: Layout | undefined
  /** Read once: it does not change while the keyboard is connected. */
  async layout(): Promise<Layout> {
    return (this.built ??= {
      keys: this.places ?? (await this.keys()).map(({ row, col }) => ({ row, col })),
      areas: await this.areas(),
      macros: (await this.macroSpace()).count,
    })
  }

  async keys(onProgress: (ratio: number) => void = () => {}): Promise<Key[]> {
    const keys: Key[] = []
    for (let row = 0; row < c.ROWS; row++) {
      const shapes = await this.ask(c.getKeyShapes(row), c.parseKeyShapes)
      const layers: number[][] = []
      for (let l = 0; l < LAYERS; l++) layers.push(await this.ask(c.getKeyRow(l, row), c.parseKeyRow))
      const factory = (await this.optional(c.getDefaultKeyRow('WIN', 0, row), c.parseKeyRow)) ?? layers[0]
      for (let col = 0; col < c.COLS; col++) {
        if (!shapes[col].ratio) continue
        keys.push({
          row, col, shape: shapes[col],
          codes: layers.map((l) => l[col]),
          factory: factory[col],
          perf: await this.ask(c.getPerformance(row, col), c.parsePerformance),
          advanced: await this.ask(c.getAdvanced(row, col), c.parseAdvanced),
        })
      }
      onProgress((row + 1) / c.ROWS)
    }
    this.places = keys.map(({ row, col }) => ({ row, col }))
    return keys
  }

  async layerCodes(): Promise<number[][][]> {
    const out: number[][][] = []
    for (let l = 0; l < LAYERS; l++) {
      out.push([])
      for (let r = 0; r < c.ROWS; r++) out[l].push(await this.ask(c.getKeyRow(l, r), c.parseKeyRow))
    }
    return out
  }

  async areas(attempts?: number): Promise<c.LightingArea[]> {
    // Not optional: with a zone guessed in the place of a missing answer, a profile would be saved without its sides.
    const areas = await this.ask(c.getLightingAreas(), c.parseLightingAreas, attempts)
    return areas.length ? areas : [{ index: 0, effects: 20, rows: c.ROWS, cols: c.COLS }]
  }

  lighting = (area: c.LightingArea, attempts?: number) => this.ask(c.getLighting(area.index), c.parseLighting, attempts)

  correction = (area: number) => this.askStable(c.getColorCorrection(area), c.parseColorCorrection)

  async area(area: c.LightingArea): Promise<AreaState> {
    const i = area.index
    const lighting = await this.askStable(c.getLighting(i), c.parseLighting)
    const palette = await this.askStable(c.getPalette(i), c.parsePalette)
    return { area, lighting, palette, correction: await this.correction(i), colors: await this.colors(area) }
  }

  /** Painted colours and, for the other LEDs, the colour the effect shows at this moment. */
  async colors(area: c.LightingArea, attempts?: number): Promise<c.KeyColor[]> {
    const total = area.rows * area.cols
    const colors: c.KeyColor[] = []
    for (let p = 0; p * c.PER_PACKET < total; p++) colors.push(...(await this.ask(c.getCustomColors(area.index, p), c.parseCustomColors, attempts)))
    return colors.slice(0, total)
  }

  private async macroSpace() {
    // Not optional: the keyboard refuses to read a macro that it does not have, and their number cannot be guessed.
    const space = await this.ask(c.getMacroSpace(), c.parseMacroSpace)
    // `||`: the page of the macros needs a first one. The only firmware accepted answers 4: to be looked at again if another one answers 0.
    return { ...space, count: Math.min(space.count || c.MACROS, 16) }
  }
  async macros() {
    const space = await this.macroSpace()
    const macros: Macro[] = []
    for (let id = 0; id < space.count; id++) {
      const mode = await this.ask(c.getMacroMode(id), c.parseMacroMode)
      const data: c.MacroAction[] = []
      // 0xFFFF marks a slot that was never written.
      const n = mode.actions <= space.actions ? mode.actions : 0
      for (let p = 0; p * c.PER_PACKET < n; p++) data.push(...(await this.ask(c.getMacroData(id, p), c.parseMacroData)))
      macros.push({ ...mode, actions: n, data: data.slice(0, n) })
    }
    return { capacity: space.actions, macros }
  }

  gamepad = () => this.optional(c.getGamepad(), c.parseGamepad)

  async live(): Promise<LiveRow[]> {
    const rows: LiveRow[] = []
    for (let r = 0; r < c.ROWS; r++)
      rows.push({
        travel: await this.ask(c.getLive(c.Live.Travel, r), c.parseLive),
        status: await this.ask(c.getLive(c.Live.Status, r), c.parseLive),
      })
    return rows
  }

  async calibration(): Promise<LiveRow[]> {
    const rows: LiveRow[] = []
    for (let r = 0; r < c.ROWS; r++)
      rows.push({
        travel: await this.ask(c.getLive(c.Live.Travel, r), c.parseLive),
        status: await this.ask(c.getLive(c.Live.Calibration, r), c.parseLive),
      })
    return rows
  }

  /**
   * Whether one of `keys`, or of all the keys when none is given, is down for the computer. Checked on the keyboard, with and
   * without Rapid Trigger: never at odds with Windows.
   */
  private async held(keys: c.Pos[]) {
    for (let r = 0; r < c.ROWS; r++) {
      const here = keys.filter((k) => k.row === r)
      if (keys.length && !here.length) continue
      const states = await this.states(r)
      if (keys.length ? here.some((k) => states[k.col] !== 0) : states.some((state) => state !== 0)) return true
    }
    return false
  }
  /** A silence may mean that Fn has just changed the profile: what is written next must know it, as after a write left without an answer. */
  private async states(row: number) {
    for (let left = GUARDED_ATTEMPTS; ; ) {
      try {
        return c.parseLive(await this.t.request(c.getLive(c.Live.Status, row), 1))
      } catch (e) {
        if (e instanceof ClosedError || --left === 0) throw e
        this.doubts++
        if (e instanceof SendError) await wait(SEND_REST)
      }
    }
  }
  /** Called when a wait for keys to be released lasts, then when it ends. `all`: for every key, before a change of profile. */
  onHeld: (on: boolean, all: boolean) => void = () => {}
  /**
   * Waits until `keys`, or all the keys when none is given, are free together, however long it takes. Seen on the keyboard: a key
   * whose code or advanced function changes while it is held, because it is rewritten or because the profile changes, is never
   * released for Windows. Its sensitivity can change. One pressed right after this reading can still stay stuck.
   */
  async released(...keys: c.Pos[]) {
    const since = performance.now()
    let told = false
    try {
      while (await this.held(keys)) {
        if (!told && performance.now() - since > HELD_TOLD) this.onHeld(told = true, !keys.length)
        await wait(HELD_REST)
      }
    } finally {
      if (told) this.onHeld(false, !keys.length)
    }
  }

  // ---------------------------------------------------------- writing

  setPerformance = (k: c.Pos, p: c.Performance) => this.send(c.setPerformance(k.row, k.col, p))
  setKeyCode = async (layer: number, k: c.Pos, code: number) => {
    const command = c.setKeyCode(layer, k.row, k.col, code)
    await this.released(k)
    await this.send(command)
  }
  async setAdvanced(k: c.Pos, a: c.Advanced) {
    const commands = c.setAdvanced(k.row, k.col, a)
    // Both keys of a pair at once: a wait between the two would leave half of it in the keyboard.
    await this.released(k, ...('other' in a ? [a.other] : []))
    for (const p of commands) await this.send(p)
  }
  setSystem = async (s: c.System) => this.sendAfterSave(c.setSystem(s))
  /** Shared by every profile. The keyboard restarts for about a second when the rate changes. */
  setReportRate = async (r: number) => this.sendAfterSave(c.setReportRate(r))
  setSleep = (m: number) => this.send(c.setLightingSleep(m))
  setAntiGhost = (on: boolean) => this.send(c.setShakeOptimization(on))
  async setProfile(i: number) {
    const command = c.setProfile(i)
    await this.saved()
    await this.released()
    // The keyboard ignores the commands that come right after a profile change.
    await this.t.requestThenProbe(command, c.getDeviceInfo())
    this.active = i
    this.generation++
  }
  /** To be awaited after a change made on the keyboard itself, for the same reason. */
  ready = () => this.t.probe(c.getDeviceInfo())
  renameProfile = (i: number, name: string) => this.send(c.setProfileName(i, name))
  /** Never refused by a guard: the keyboard must leave the calibration even when Fn has changed the profile. */
  setCalibration = async (on: boolean) => {
    await this.t.request(c.setCalibration(on))
    this.lastWrite = performance.now()
  }
  setLighting = (area: number, l: c.Lighting) => this.send(c.setLighting(area, l))
  setPalette = (area: number, p: c.PaletteColor[]) => this.send(c.setPalette(area, p))
  setCorrection = (area: number, rgb: c.Rgb) => this.send(c.setColorCorrection(area, rgb))
  async setColors(area: number, colors: c.KeyColor[]) {
    for (let p = 0; p * c.PER_PACKET < colors.length; p++) await this.send(c.setCustomColors(area, p, colors))
  }
  async setMacro(id: number, m: Macro) {
    await this.send(c.setMacroMode(id, { ...m, valid: m.data.length > 0, actions: m.data.length }))
    for (let p = 0; p * c.PER_PACKET < m.data.length; p++) await this.send(c.setMacroData(id, p, m.data))
  }
  /** The keyboard then restarts under another USB identity. */
  setGamepad = (mode: 0 | 2) => this.sendAfterSave(c.setGamepad(mode))

  /** Restores the factory keys of every layer, for the active system. */
  async restoreKeys(system: c.System, keys: Key[], written: (k: Key, layer: number, code: number) => void = () => {}) {
    for (let l = 0; l < LAYERS; l++)
      for (let r = 0; r < c.ROWS; r++) {
        const def = await this.ask(c.getDefaultKeyRow(system, l, r), c.parseKeyRow)
        for (const k of keys.filter((k) => k.row === r && k.codes[l] !== def[k.col])) {
          await this.setKeyCode(l, k, def[k.col])
          written(k, l, def[k.col])
        }
      }
  }

  /**
   * Never sent again (see repeat.ts): it cannot be undone. The keyboard answers once it has erased everything, without leaving the USB bus.
   * Without this answer, whatever the reason, the reset may be incomplete.
   */
  factoryReset = () => this.t.request(c.factoryReset(), 1, undefined, RESET_TIMEOUT)
}
