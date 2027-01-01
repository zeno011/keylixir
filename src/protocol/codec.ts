/**
 * Encoding and decoding of the KEYZ ELITE 400 HE (1CA6:3925) reports.
 *
 * Every report is 64 bytes long, with report ID 0, on the 0xFFB0:1 collection.
 * Byte 0: command family. Byte 1: sub-command. The answer repeats both bytes.
 * Integers are little-endian, distances are in µm.
 *
 * This module is pure: no input or output, so it can be tested without a keyboard.
 */

export const REPORT_SIZE = 64
export const ROWS = 6
export const COLS = 21
export const LAYERS = 4
/** Profiles the keyboard holds. */
export const PROFILES = 4
/** Colours per custom lighting packet, actions per macro packet. */
export const PER_PACKET = 15

export const Cmd = {
  Device: 1,
  Global: 2,
  Layout: 3,
  Performance: 4,
  Lighting: 5,
  Advanced: 6,
  Macro: 7,
  Gamepad: 16,
} as const

const Glob = {
  Reset: 1,
  Profile: 3,
  System: 4,
  ReportRate: 5,
  Calibration: 6,
  LightingAreas: 8,
  DoubleLighting: 10,
  SpaceLeds: 11,
  RtPrecision: 12,
  LightingSleep: 13,
  MacroSpace: 14,
  ShakeOptimization: 16,
} as const

const READ = 1
const WRITE = 2

// ----------------------------------------------------------------- bytes

export function packet(...bytes: number[]): Uint8Array {
  if (bytes.length > REPORT_SIZE) throw new RangeError(`Report too long: ${bytes.length} bytes`)
  const out = new Uint8Array(REPORT_SIZE)
  bytes.forEach((b, i) => {
    if (!Number.isInteger(b) || b < 0 || b > 255) throw new RangeError(`Invalid byte ${i}: ${b}`)
    out[i] = b
  })
  return out
}

export function u16(value: number): [number, number] {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) throw new RangeError(`Invalid 16-bit integer: ${value}`)
  return [value & 255, value >> 8]
}

const rd16 = (d: Uint8Array, i: number) => d[i] | (d[i + 1] << 8)
/** A saved file may hold anything: `null` would otherwise count as 0. */
function mmToRaw(mm: number) {
  if (typeof mm !== 'number') throw new RangeError(`Invalid distance: ${mm}`)
  return u16(Math.round(mm * 1000))
}
/** Position in a list of `count` elements. */
function below(count: number, value: number, what: string): number {
  if (!Number.isInteger(value) || value < 0 || value >= count) throw new RangeError(`Invalid ${what}: ${value}`)
  return value
}
const at = (row: number, col: number) => [below(ROWS, row, 'row'), below(COLS, col, 'column')]
/** One value more or less would shift all the bytes that follow. */
function exactly<T>(list: T[], count: number): T[] {
  if (!Array.isArray(list) || list.length !== count) throw new RangeError(`Expected ${count} values`)
  return list
}
const rawToMm = (d: Uint8Array, i: number) => rd16(d, i) / 1000
const list16 = (d: Uint8Array, from: number, count: number) => Array.from({ length: count }, (_, i) => rd16(d, from + i * 2))

// ---------------------------------------------------------------- device

export interface DeviceInfo {
  type: number
  subType: number
  boardId: string
  firmware: string
  pcb: string
  bootMode: boolean
}

export const getDeviceInfo = () => packet(Cmd.Device, 2)
export const parseDeviceInfo = (d: Uint8Array): DeviceInfo => ({
  type: d[2],
  subType: d[3],
  boardId: Array.from(d.slice(4, 8), (b) => b.toString(16).padStart(2, '0')).join(''),
  firmware: Array.from(d.slice(8, 12)).join('.'),
  pcb: Array.from(d.slice(12, 16)).join('-'),
  bootMode: d[16] === 255,
})

// ---------------------------------------------------------------- global

export type System = 'WIN' | 'MAC'
export const getSystem = () => packet(Cmd.Global, Glob.System, READ)
const SYSTEMS: System[] = ['WIN', 'MAC']
export const setSystem = (s: System) => packet(Cmd.Global, Glob.System, WRITE, below(SYSTEMS.length, SYSTEMS.indexOf(s), 'system'))
/** Never guessed: the keys of the other mode would be shown, and written. */
export const parseSystem = (d: Uint8Array): System => SYSTEMS[below(SYSTEMS.length, d[3], 'system')]

export const REPORT_RATES = ['8 kHz', '4 kHz', '2 kHz', '1 kHz', '500 Hz', '250 Hz', '125 Hz'] as const
export const getReportRates = () => packet(Cmd.Global, Glob.ReportRate, 0)
export const parseReportRates = (d: Uint8Array): number[] =>
  Array.from(d.slice(4, 4 + d[3])).filter((r) => r < REPORT_RATES.length)
export const getReportRate = () => packet(Cmd.Global, Glob.ReportRate, READ)
export const setReportRate = (rate: number) => packet(Cmd.Global, Glob.ReportRate, WRITE, below(REPORT_RATES.length, rate, 'polling rate'))
export const parseByte3 = (d: Uint8Array) => d[3]

export const getProfileCount = () => packet(Cmd.Global, Glob.Profile, 0)
export const getProfile = () => packet(Cmd.Global, Glob.Profile, READ)
export const setProfile = (index: number) => packet(Cmd.Global, Glob.Profile, WRITE, below(PROFILES, index, 'profile'))
export const getProfileName = (index: number) => packet(Cmd.Global, Glob.Profile, 3, below(PROFILES, index, 'profile'))
export const parseProfileName = (d: Uint8Array) =>
  new TextDecoder().decode(d.slice(4, 36).filter((b) => b !== 0 && b !== 255))
/** The name fits in 32 UTF-8 bytes and is cut between two characters. */
export function setProfileName(index: number, name: string) {
  const enc = new TextEncoder()
  const chars = Array.from(name)
  while (enc.encode(chars.join('')).length > 32) chars.pop()
  return packet(Cmd.Global, Glob.Profile, 4, below(PROFILES, index, 'profile'), ...enc.encode(chars.join('')))
}

export const setCalibration = (on: boolean) => packet(Cmd.Global, Glob.Calibration, on ? 0 : 1)
export const getRtPrecision = () => packet(Cmd.Global, Glob.RtPrecision, 0)
export const parseRtPrecision = (d: Uint8Array) => d[3] / 1000
export const getLightingSleep = () => packet(Cmd.Global, Glob.LightingSleep, 1)
export const setLightingSleep = (minutes: number) => packet(Cmd.Global, Glob.LightingSleep, 0, ...u16(minutes))
export const parseLightingSleep = (d: Uint8Array) => rd16(d, 3)
/** Macros of the only firmware accepted, for when the keyboard does not say how many it has. */
export const MACROS = 4
export const getMacroSpace = () => packet(Cmd.Global, Glob.MacroSpace, 0)
export const parseMacroSpace = (d: Uint8Array) => ({ count: d[3], actions: rd16(d, 4) })
export const getShakeOptimization = () => packet(Cmd.Global, Glob.ShakeOptimization, 1)
export const setShakeOptimization = (on: boolean) => packet(Cmd.Global, Glob.ShakeOptimization, 0, on ? 1 : 0)
export const parseShakeOptimization = (d: Uint8Array) => d[3] === 1
export const getDoubleLighting = () => packet(Cmd.Global, Glob.DoubleLighting, 0)
export const parseFlag = (d: Uint8Array) => d[3] !== 0
export const getSpaceLeds = () => packet(Cmd.Global, Glob.SpaceLeds, 0)
/** Number of LEDs under the space bar. */
export const parseSpaceLeds = (d: Uint8Array) => [1, 3, 5][d[3]] ?? 1
export const factoryReset = () => packet(Cmd.Global, Glob.Reset, 0)

export interface LightingArea {
  index: number
  /** Number of effects the zone offers. */
  effects: number
  rows: number
  cols: number
}
export const getLightingAreas = () => packet(Cmd.Global, Glob.LightingAreas, 0)
export const parseLightingAreas = (d: Uint8Array): LightingArea[] =>
  Array.from({ length: Math.min(d[3], 6) }, (_, i) => ({ index: d[4 + i * 4], effects: d[5 + i * 4], rows: d[6 + i * 4], cols: d[7 + i * 4] }))

// ---------------------------------------------------------------- layout

export interface KeyShape {
  row: number
  col: number
  /** Width code; 0 = no key here, 12 = knob. */
  ratio: number
}
export const getKeyShapes = (row: number) => packet(Cmd.Layout, 5, below(ROWS, row, 'row'))
export const parseKeyShapes = (d: Uint8Array): KeyShape[] =>
  Array.from({ length: COLS }, (_, i) => {
    const v = rd16(d, 3 + i * 2)
    return { row: ((v >> 11) & 31) / 4, col: ((v >> 4) & 127) / 4, ratio: v & 15 }
  })

export const getKeyRow = (layer: number, row: number) => packet(Cmd.Layout, 1, below(LAYERS, layer, 'layer'), below(ROWS, row, 'row'))
export const parseKeyRow = (d: Uint8Array) => list16(d, 4, COLS)
export const setKeyCode = (layer: number, row: number, col: number, code: number) =>
  packet(Cmd.Layout, 4, below(LAYERS, layer, 'layer'), ...at(row, col), ...u16(code))
export const getDefaultKeyRow = (system: System, layer: number, row: number) =>
  packet(Cmd.Layout, 6, ((system === 'MAC' ? 1 : 0) << 4) | below(LAYERS, layer, 'layer'), below(ROWS, row, 'row'))

// ----------------------------------------------------------- performance

export interface Performance {
  /** 0: fixed point. 1: Rapid Trigger. */
  mode: number
  press: number
  /** The keyboard replaces it with `press`, whatever is written: see docs/PROTOCOL.md. */
  release: number
  rtFirst: number
  rtPress: number
  rtRelease: number
  deadTop: number
  deadBottom: number
  axis: number
  calibrated: number
  axisId: number
  /** Full travel of the switch in µm, 0 when unknown. */
  axisRange: number
  axisCoefficient: number
}

export const getPerformance = (row: number, col: number) => packet(Cmd.Performance, 1, ...at(row, col))
export const parsePerformance = (d: Uint8Array): Performance => ({
  mode: d[4],
  press: rawToMm(d, 5),
  release: rawToMm(d, 7),
  rtFirst: rawToMm(d, 9),
  rtPress: rawToMm(d, 11),
  rtRelease: rawToMm(d, 13),
  deadTop: rawToMm(d, 15),
  deadBottom: rawToMm(d, 17),
  axis: d[19],
  calibrated: d[20],
  axisId: rd16(d, 21),
  axisRange: rd16(d, 23),
  axisCoefficient: rd16(d, 25),
})
/** `calibrated` is always written as 0, like the original software does. */
export const setPerformance = (row: number, col: number, p: Performance) =>
  packet(
    Cmd.Performance, 2, ...at(row, col), p.mode,
    ...mmToRaw(p.press), ...mmToRaw(p.release), ...mmToRaw(p.rtFirst), ...mmToRaw(p.rtPress),
    ...mmToRaw(p.rtRelease), ...mmToRaw(p.deadTop), ...mmToRaw(p.deadBottom),
    p.axis, 0, ...u16(p.axisId), ...u16(p.axisRange), ...u16(p.axisCoefficient),
  )

export const Live = { Adc: 0, Travel: 1, Calibration: 2, Status: 3 } as const
export const getLive = (kind: number, row: number) => packet(Cmd.Performance, 3, kind, below(ROWS, row, 'row'))
export const parseLive = (d: Uint8Array) => list16(d, 4, COLS)

// -------------------------------------------------------------- lighting

export interface Rgb {
  r: number
  g: number
  b: number
}
export interface KeyColor extends Rgb {
  custom: boolean
}
export interface Lighting {
  /** 0: off, 1: on. With double lighting: 1 lower, 2 upper, 3 both. */
  power: number
  mode: number
  brightness: number
  speed: number
  /** 0: forward. 1: backward. */
  direction: number
  colorIndex: number
}

export const getLighting = (area: number) => packet(Cmd.Lighting, READ, area, 0)
export const setLighting = (area: number, l: Lighting) =>
  packet(Cmd.Lighting, WRITE, area, 0, l.power, l.mode, l.brightness, l.speed, l.direction, l.colorIndex)
export const parseLighting = (d: Uint8Array): Lighting => ({
  power: d[4],
  mode: d[5],
  brightness: d[6],
  speed: d[7],
  direction: d[8],
  colorIndex: d[9],
})

/** Palette of 8 colours, stored as B, G, R, H. H is kept as it is. */
export interface PaletteColor extends Rgb {
  h: number
}
export const getPalette = (area: number) => packet(Cmd.Lighting, READ, area, 1)
export const setPalette = (area: number, colors: PaletteColor[]) =>
  packet(Cmd.Lighting, WRITE, area, 1, ...exactly(colors, 8).flatMap((c) => [c.b, c.g, c.r, c.h]))
export const parsePalette = (d: Uint8Array): PaletteColor[] =>
  Array.from({ length: 8 }, (_, i) => ({ b: d[4 + i * 4], g: d[5 + i * 4], r: d[6 + i * 4], h: d[7 + i * 4] }))

/** Above it, a full colour at full brightness overflows in the keyboard and the LED loses it: see docs/PROTOCOL.md. */
export const MAX_CORRECTION = 100
export const getColorCorrection = (area: number) => packet(Cmd.Lighting, READ, area, 2)
export const setColorCorrection = (area: number, c: Rgb) => packet(Cmd.Lighting, WRITE, area, 2, c.r, c.g, c.b)
export const parseColorCorrection = (d: Uint8Array): Rgb => ({ r: d[4], g: d[5], b: d[6] })

export const getCustomColors = (area: number, index: number) => packet(Cmd.Lighting, 3, area, index)
export const setCustomColors = (area: number, index: number, all: KeyColor[]) =>
  packet(
    Cmd.Lighting, 4, area, index,
    ...all.slice(index * PER_PACKET, (index + 1) * PER_PACKET).flatMap((c) => [c.b, c.g, c.r, c.custom ? 255 : 0]),
  )
export const parseCustomColors = (d: Uint8Array): KeyColor[] =>
  Array.from({ length: PER_PACKET }, (_, i) => ({
    b: d[4 + i * 4], g: d[5 + i * 4], r: d[6 + i * 4], custom: d[7 + i * 4] === 255,
  }))

// ---------------------------------------------------------- advanced keys

export interface Pos {
  row: number
  col: number
}
export type Advanced =
  | { kind: 'none' }
  | { kind: 'dks'; codes: number[]; phases: number[]; depths: number[] }
  | { kind: 'mpt'; codes: number[]; depths: number[] }
  | { kind: 'mt'; codes: number[]; time: number }
  | { kind: 'tgl'; code: number; time: number }
  | { kind: 'end'; codes: number[]; time: number }
  | { kind: 'socd'; other: Pos; codes: number[]; time: number; priority: number }
  | { kind: 'rs'; other: Pos; codes: number[]; time: number }
  /** A function that the app does not know: what the keyboard said, from its kind on. Never written. */
  | { kind: 'unknown'; raw: number[] }
export type AdvancedKind = Advanced['kind']

const KINDS: AdvancedKind[] = ['none', 'dks', 'mpt', 'mt', 'tgl', 'end', 'socd', 'rs']
/** Complementary values written on each key of a SOCD pair. */
const SOCD_BYTES = [[0, 0], [1, 2], [2, 1], [3, 3]]

export const getAdvanced = (row: number, col: number) => packet(Cmd.Advanced, READ, ...at(row, col), 0)

/** Returns one report, or two for pairs (SOCD and RS): one per key. */
export function setAdvanced(row: number, col: number, a: Advanced): Uint8Array[] {
  const head = (r: number, c: number) => [Cmd.Advanced, WRITE, ...at(r, c), KINDS.indexOf(a.kind)]
  const codes = (list: number[], count: number) => exactly(list, count).flatMap((c) => u16(c))
  switch (a.kind) {
    case 'none':
      return [packet(...head(row, col))]
    case 'dks':
      return [packet(...head(row, col), ...codes(a.codes, 4), ...exactly(a.phases, 4), ...exactly(a.depths, 2).flatMap(mmToRaw))]
    case 'mpt':
      return [packet(...head(row, col), ...codes(a.codes, 3), ...exactly(a.depths, 3).flatMap(mmToRaw))]
    case 'tgl':
      return [packet(...head(row, col), ...u16(a.code), ...u16(a.time))]
    case 'mt':
    case 'end':
      return [packet(...head(row, col), ...codes(a.codes, 2), ...u16(a.time))]
    case 'socd':
    case 'rs': {
      const { other } = a
      const tail = a.kind === 'socd' ? SOCD_BYTES[below(SOCD_BYTES.length, a.priority, 'SOCD priority')] : undefined
      const extra = (i: number) => (tail ? [tail[i]] : [])
      return [
        packet(...head(row, col), ...at(other.row, other.col), ...codes(a.codes, 2), ...u16(a.time), ...extra(0)),
        packet(...head(other.row, other.col), row, col, ...codes([...a.codes].reverse(), 2), ...u16(a.time), ...extra(1)),
      ]
    }
    default:
      throw new RangeError(`Invalid function: ${(a as Advanced).kind}`)
  }
}

export function parseAdvanced(d: Uint8Array): Advanced {
  switch (KINDS[d[4]]) {
    case 'dks':
      return { kind: 'dks', codes: list16(d, 5, 4), phases: Array.from(d.slice(13, 17)), depths: [rawToMm(d, 17), rawToMm(d, 19)] }
    case 'mpt':
      return { kind: 'mpt', codes: list16(d, 5, 3), depths: [rawToMm(d, 11), rawToMm(d, 13), rawToMm(d, 15)] }
    case 'mt':
      return { kind: 'mt', codes: list16(d, 5, 2), time: rd16(d, 9) }
    case 'tgl':
      return { kind: 'tgl', code: rd16(d, 5), time: rd16(d, 7) }
    case 'end':
      return { kind: 'end', codes: list16(d, 5, 2), time: rd16(d, 9) }
    case 'socd':
      return { kind: 'socd', other: { row: d[5], col: d[6] }, codes: list16(d, 7, 2), time: rd16(d, 11), priority: d[13] }
    case 'rs':
      return { kind: 'rs', other: { row: d[5], col: d[6] }, codes: list16(d, 7, 2), time: rd16(d, 11) }
    case 'none':
      return { kind: 'none' }
    default:
      return { kind: 'unknown', raw: Array.from(d.slice(4)) }
  }
}

// ---------------------------------------------------------------- macros

export interface MacroAction {
  down: boolean
  /** Delay in ms, 0 to 32767. */
  delay: number
  code: number
}
export interface MacroMode {
  valid: boolean
  actions: number
  repeat: number
  mode: number
}
export const getMacroMode = (id: number) => packet(Cmd.Macro, 1, id)
export const setMacroMode = (id: number, m: MacroMode) =>
  packet(Cmd.Macro, 2, id, m.valid ? 1 : 0, ...u16(m.actions), ...u16(m.repeat), m.mode)
export const parseMacroMode = (d: Uint8Array): MacroMode => ({
  valid: d[3] === 1, actions: rd16(d, 4), repeat: rd16(d, 6), mode: d[8],
})
export const getMacroData = (id: number, index: number) => packet(Cmd.Macro, 3, id, index)
export const setMacroData = (id: number, index: number, all: MacroAction[]) =>
  packet(
    Cmd.Macro, 4, id, index,
    ...all.slice(index * PER_PACKET, (index + 1) * PER_PACKET).flatMap((a) => {
      if (!Number.isInteger(a.delay) || a.delay < 0 || a.delay > 32767) throw new RangeError(`Invalid macro delay: ${a.delay}`)
      return [...u16(a.code), ...u16(a.delay | (a.down ? 0x8000 : 0))]
    }),
  )
export const parseMacroData = (d: Uint8Array): MacroAction[] =>
  Array.from({ length: PER_PACKET }, (_, i) => {
    const hi = rd16(d, 6 + i * 4)
    return { code: rd16(d, 4 + i * 4), delay: hi & 0x7fff, down: (hi & 0x8000) !== 0 }
  })

// --------------------------------------------------------------- gamepad

export interface Gamepad {
  xbox: boolean
  classic: boolean
  enabled: boolean
  mode: number
  /** Announced USB identities, [vendor, product], zero when unknown. */
  xboxId: [number, number]
  classicId: [number, number]
}
export const getGamepad = () => packet(Cmd.Gamepad, READ)
export const setGamepad = (mode: 0 | 2) => packet(Cmd.Gamepad, WRITE, mode)
export const parseGamepad = (d: Uint8Array): Gamepad => ({
  xbox: (d[2] & 1) !== 0,
  classic: (d[2] & 2) !== 0,
  enabled: (d[2] & 128) !== 0,
  mode: d[3],
  xboxId: [d[4] | (d[5] << 8), d[6] | (d[7] << 8)],
  classicId: [d[8] | (d[9] << 8), d[10] | (d[11] << 8)],
})
