import { AppError } from '../i18n'
import type { AreaState, Key, Keyboard, Layout, Macro } from './keyboard'
import { LAYERS, keyId } from './keyboard'
import * as c from './codec'
import { COLS, ROWS, type Pos, type System } from './codec'
import { label } from './keycodes'

/**
 * Backup of the active profile, for the active system only: when asked for the other mode, the
 * keyboard goes back to the first one after about 50 ms, and writes would go to the wrong place.
 */
export interface Backup {
  /** First name of the app, kept so that older backups can still be read. */
  format: 'keyz-manager'
  version: 1
  board: string
  firmware: string
  profile: string
  keys: (Pos & Pick<Key, 'perf' | 'advanced'>)[]
  codes: Partial<Record<System, number[][][]>>
  macros: Macro[]
  areas: AreaState[]
}

export async function createBackup(kb: Keyboard, profile: string): Promise<Backup> {
  const { check } = sameProfile(kb)
  // Known from here on, so that a change without a word can be found at the end.
  await kb.moved()
  const { system } = await kb.settings()
  const info = await kb.info()
  const read = await kb.keys()
  const keys = read.map(({ row, col, perf, advanced }) => ({ row, col, perf, advanced }))
  const codes = { [system]: await kb.layerCodes() }
  const { macros } = await kb.macros()
  const areas: AreaState[] = []
  for (const a of await kb.areas()) areas.push(await kb.area(a))
  // If Fn changed the profile meanwhile, this would be a mix of two profiles. The keyboard does not always say it.
  await kb.moved()
  check()
  const backup: Backup = { format: 'keyz-manager', version: 1, board: info.boardId, firmware: info.firmware, profile, keys, codes, macros, areas }
  // Better no backup than one that will be refused the day it is needed. The user can repair an advanced function: its key is named.
  refuseUnknown(read)
  const odd = read.filter((k) => !isEncodable(k))
  if (odd.length) throw new AppError((m) => m.errors.advancedUnknown(odd.map((k) => label(k.factory)).join(', '), m.nav.adv))
  checkValues(backup, (m) => m.errors.profileUnknown)
  return backup
}

/** The app can neither keep nor put back a function that it does not know: only the user decides to lose it. */
function refuseUnknown(keys: Key[]) {
  const unknown = keys.filter((k) => k.advanced.kind === 'unknown')
  if (unknown.length) throw new AppError((m) => m.errors.advancedForeign(unknown.map((k) => label(k.factory)).join(', '), m.nav.adv))
}

export function parseBackup(text: string, board: string): Backup {
  let b: Backup
  try {
    b = JSON.parse(text)
  } catch {
    throw new AppError((m) => m.errors.backupUnreadable)
  }
  // A file of the official website: it can only be read by the website, which writes it to the keyboard.
  if (typeof (b as { data?: unknown } | null)?.data === 'string' && b.format === undefined) throw new AppError((m) => m.errors.siteFile)
  if ((b as { format?: unknown } | null)?.format === 'keylixir-collection') throw new AppError((m) => m.errors.backupSeveral(m.profiles.addFile))
  if (b?.format !== 'keyz-manager' || b.version !== 1) throw new AppError((m) => m.errors.backupForeign)
  if (b.board !== board) throw new AppError((m) => m.errors.backupOtherBoard)
  const grid = (g: unknown) =>
    Array.isArray(g) && g.length === LAYERS &&
    g.every((l) => Array.isArray(l) && l.length === ROWS &&
      l.every((r) => Array.isArray(r) && r.length === COLS && r.every((v) => Number.isInteger(v) && v >= 0 && v <= 0xffff)))
  const pos = (p: Pos) => Number.isInteger(p?.row) && p.row >= 0 && p.row < ROWS && Number.isInteger(p.col) && p.col >= 0 && p.col < COLS
  const ok = typeof b.profile === 'string' && Array.isArray(b.keys) && b.keys.every((k) => pos(k) && k.perf && k.advanced) &&
    !!b.codes && Object.keys(b.codes).length > 0 && Object.keys(b.codes).every((s) => s === 'WIN' || s === 'MAC') && Object.values(b.codes).every(grid) &&
    Array.isArray(b.macros) && b.macros.length <= 16 && b.macros.every((m) => Array.isArray(m?.data)) &&
    Array.isArray(b.areas) && b.areas.every((a) => a?.area && a.lighting && a.correction && Array.isArray(a.palette) && Array.isArray(a.colors))
  if (!ok) throw new AppError((m) => m.errors.backupDamaged)
  // The last one would win without a word.
  if (hasTwice(b.keys.map(keyId)) || hasTwice(b.areas.map((a) => a.area.index))) throw new AppError((m) => m.errors.backupInvalid)
  checkValues(b)
  return b
}

const hasTwice = (list: unknown[]) => new Set(list).size < list.length

const isEncodable = (k: Pick<Key, 'row' | 'col' | 'advanced'>) => {
  try {
    c.setAdvanced(k.row, k.col, k.advanced)
    return true
  } catch {
    return false
  }
}

const flag = (v: unknown) => {
  if (typeof v !== 'boolean') throw new RangeError(`Expected true or false: ${v}`)
}

/** Encodes everything without sending it: an invalid value is refused before the first write. */
function checkValues(b: Backup, message: ConstructorParameters<typeof AppError>[0] = (m) => m.errors.backupInvalid) {
  try {
    for (const k of b.keys) {
      c.setPerformance(k.row, k.col, k.perf)
      c.setAdvanced(k.row, k.col, k.advanced)
    }
    for (const grid of Object.values(b.codes)) grid.flat(2).forEach((code) => c.u16(code))
    b.macros.forEach((m, id) => {
      flag(m.valid)
      m.data.forEach((a) => flag(a.down))
      c.setMacroMode(id, { ...m, actions: m.data.length })
      for (let p = 0; p * c.PER_PACKET < m.data.length; p++) c.setMacroData(id, p, m.data)
    })
    for (const a of b.areas) {
      c.setLighting(a.area.index, a.lighting)
      c.setPalette(a.area.index, a.palette)
      c.setColorCorrection(a.area.index, a.correction)
      if (a.colors.length !== a.area.rows * a.area.cols) throw new RangeError(`Invalid number of colours: ${a.colors.length}`)
      a.colors.forEach((x) => flag(x.custom))
      for (let p = 0; p * c.PER_PACKET < a.colors.length; p++) c.setCustomColors(a.area.index, p, a.colors)
    }
  } catch (e) {
    console.warn(e)
    throw new AppError(message)
  }
}

/**
 * Keeps an operation in the profile that is active now, which Fn may change at any time, also during a question to the user.
 * `check` fails if it did. `write` runs writes that are each checked just before they are sent; once one has left, the failure
 * is told by `partly`. `generation`: the profile to stay in, when it is not the one active now. One already sent when Fn is pressed cannot be stopped: see docs/PROTOCOL.md.
 */
export function sameProfile(kb: Keyboard, partly: ConstructorParameters<typeof AppError>[0] = (m) => m.errors.profileMoved, generation = kb.generation) {
  let sent = false
  const check = () => {
    if (kb.generation !== generation) throw new AppError(sent ? partly : (m) => m.errors.profileChanged)
  }
  return { check, write: <T>(action: () => Promise<T>) => kb.guarded(() => { check(); sent = true }, action) }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Cells that are not painted follow the effect: their colour changes all the time and means nothing. */
const painted = (colors: c.KeyColor[]) => colors.map(({ r, g, b, custom }) => (custom ? [r, g, b] : null))
/** What is painted in every zone, to compare two of them. The keyboard has only one painting, the same in its four profiles. */
export const paintingOf = (b: Pick<Backup, 'areas'>) => JSON.stringify(b.areas.map(({ area, colors }) => [area.index, painted(colors)]))

/** Colour correction of every zone, to compare two of them. */
export const correctionOf = (b: Pick<Backup, 'areas'>) => JSON.stringify(b.areas.map(({ area, correction: { r, g, b } }) => [area.index, r, g, b]))

/**
 * A backup holds exactly the keys, lighting zones and macros of the keyboard, empty macros included. A write to another zone would go
 * nobody knows where, and what is missing would leave a mix of two profiles. To be called before the first write.
 */
export function checkFits({ keys, areas, macros }: Layout, b: Backup) {
  const own = new Set(keys.map(keyId))
  if (!b.keys.every((k) => own.has(keyId(k)))) throw new AppError((m) => m.errors.backupOtherKeys)
  if (b.macros.length > macros || !b.areas.every(({ area }) => areas.some((o) => o.index === area.index && o.rows === area.rows && o.cols === area.cols)))
    throw new AppError((m) => m.errors.backupInvalid)
  // Nothing is there twice: `parseBackup` refuses it.
  const lacks = { keys: own.size - b.keys.length, areas: areas.length - b.areas.length, macros: macros - b.macros.length }
  if (lacks.keys) throw new AppError((m) => m.errors.backupNoKeys(lacks.keys))
  if (lacks.areas) throw new AppError((m) => m.errors.backupNoZones(lacks.areas))
  if (lacks.macros) throw new AppError((m) => m.errors.backupNoMacros(lacks.macros))
}

/** Tells whether the backup would change the colour correction of the active profile, and the painting of all of them. */
export async function differsInColour(kb: Keyboard, b: Backup) {
  checkFits(await kb.layout(), b)
  let correction = false, painting = false
  for (const a of b.areas) {
    correction ||= !same(await kb.correction(a.area.index), a.correction)
    painting ||= !same(painted(await kb.colors(a.area)), painted(a.colors))
  }
  return { correction, painting }
}

/**
 * Only writes what differs from the keyboard, to spare its memory. With `keepCorrection`, the keyboard keeps its colour correction:
 * the result tells whether the one of the backup is different. With `keepPainting`, it keeps what is painted, in its four profiles.
 * `generation`: as in `sameProfile`, for a caller that did something else since it chose the profile.
 */
export async function restoreBackup(kb: Keyboard, b: Backup, keepCorrection = false, keepPainting = false, generation = kb.generation) {
  let aside = false
  const { check, write } = sameProfile(kb, undefined, generation)
  // To be awaited after each reading: what differs must be written in the profile that was read. The keyboard does not always
  // say that Fn changed it, and a reading left without an answer is simply sent again.
  const still = async () => {
    await kb.moved()
    check()
  }
  await still()
  const { system } = await kb.settings()
  const codes = b.codes[system]
  if (!codes) throw new AppError((m) => m.errors.backupOtherSystem(system === 'MAC' ? 'Mac' : 'Windows'))
  const { macros, capacity } = await kb.macros()
  const areas = await kb.areas()
  if (b.macros.reduce((sum, m) => sum + m.data.length, 0) > capacity) throw new AppError((m) => m.errors.backupInvalid)
  const present = await kb.keys()
  checkFits({ keys: present, areas, macros: macros.length }, b)
  refuseUnknown(present)
  const saved = new Map(b.keys.map((k) => [keyId(k), k]))
  const now = await kb.layerCodes()
  await still()
  for (const k of present)
    for (let l = 0; l < LAYERS; l++) {
      const code = codes[l][k.row][k.col]
      if (code !== now[l][k.row][k.col]) await write(() => kb.setKeyCode(l, k, code))
    }
  const done = new Set<string>()
  for (const k of present) {
    const s = saved.get(keyId(k))!
    if (!same({ ...k.perf, calibrated: 0 }, { ...s.perf, calibrated: 0 })) await write(() => kb.setPerformance(k, s.perf))
    if (done.has(keyId(k)) || same(k.advanced, s.advanced)) continue
    // A pair goes in two writes, one for each key: no wait must come between them.
    if ('other' in k.advanced) await kb.released(k, k.advanced.other)
    await write(() => kb.setAdvanced(k, s.advanced))
    if ('other' in s.advanced) done.add(keyId(s.advanced.other))
  }
  for (const [i, m] of b.macros.entries()) if (!same(macros[i], m)) await write(() => kb.setMacro(i, m))
  for (const a of b.areas) {
    const i = a.area.index
    const was = await kb.area(a.area)
    await still()
    if (!same(was.palette, a.palette)) await write(() => kb.setPalette(i, a.palette))
    if (!same(was.correction, a.correction)) {
      if (keepCorrection) aside = true
      else await write(() => kb.setCorrection(i, a.correction))
    }
    if (!keepPainting && !same(painted(was.colors), painted(a.colors))) await write(() => kb.setColors(i, a.colors))
    if (!same(was.lighting, a.lighting)) await write(() => kb.setLighting(i, a.lighting))
  }
  return aside
}
