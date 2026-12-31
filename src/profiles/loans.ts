import { parseBackup, type Backup } from '../protocol/backup'
import type { System } from '../protocol/codec'
import { LAYERS, keyId } from '../protocol/keyboard'

/**
 * A profile saved in the app needs a place in the keyboard while its game runs: the app borrows a slot, and gives it back afterwards.
 * Here are the decisions only. They never guess: a slot whose content is not recognised is not written to.
 */

/** What a comparison names, for the user. */
export type Part = 'keys' | 'sensitivity' | 'advanced' | 'macros' | 'lighting'
type Content = Pick<Backup, 'keys' | 'codes' | 'macros' | 'areas'>

/**
 * What the slot holds once `wanted` was copied over `original`. Only the keys of the saved profile are written, and its colour
 * correction only if it was accepted: see `restoreBackup`.
 */
export function afterCopy(original: Backup, wanted: Backup, keepCorrection: boolean): Backup {
  const keys = new Map(wanted.keys.map((k) => [keyId(k), k]))
  const areas = new Map(wanted.areas.map((a) => [a.area.index, a]))
  return {
    ...original,
    profile: wanted.profile,
    // Those of the mode the keyboard is in: the only ones that can be written, and read again.
    codes: Object.fromEntries(Object.entries(original.codes).map(([system, grid]) => [system, wanted.codes[system as System] ?? grid])),
    keys: original.keys.map((k) => keys.get(keyId(k)) ?? k),
    macros: original.macros.map((m, i) => wanted.macros[i] ?? m),
    areas: original.areas.map((a) => {
      const copied = areas.get(a.area.index)
      return copied ? { ...copied, correction: keepCorrection ? a.correction : copied.correction } : a
    }),
  }
}

/** The order of the fields says nothing: it may be another one in an imported file. */
const text = (value: unknown): string =>
  value && typeof value === 'object' && !Array.isArray(value) ? JSON.stringify(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : JSON.stringify(value) ?? ''

/**
 * Every value that a copy writes, by its place, without what the keyboard changes by itself: `release` follows `press`, `calibrated`
 * is its own, and a cell that is not painted follows the effect. A code only counts where there is a key.
 */
function values({ keys, codes, macros, areas }: Content) {
  const all = new Map<string, string>()
  const add = (part: Part, place: string, value: unknown) => all.set(`${part}/${place}`, text(value))
  for (const k of keys) {
    add('sensitivity', keyId(k), { ...k.perf, release: 0, calibrated: 0 })
    add('advanced', keyId(k), k.advanced)
    for (const [system, grid] of Object.entries(codes))
      for (let l = 0; l < LAYERS; l++) add('keys', `${system}/${l}/${keyId(k)}`, grid[l][k.row][k.col])
  }
  macros.forEach(({ repeat, mode, data }, i) => {
    add('macros', `${i}`, { repeat, mode, length: data.length })
    data.forEach((action, n) => add('macros', `${i}/${n}`, action))
  })
  for (const { area, lighting, palette, correction: { r, g, b }, colors } of areas) {
    add('lighting', `${area.index}`, lighting)
    add('lighting', `${area.index}/palette`, palette)
    add('lighting', `${area.index}/correction`, [r, g, b])
    colors.forEach((x, i) => add('lighting', `${area.index}/${i}`, x.custom ? x : null))
  }
  return all
}

const PARTS: Part[] = ['keys', 'sensitivity', 'advanced', 'macros', 'lighting']

/** The parts that are not the same, in the order of the pages. */
export function differences(a: Content, b: Content): Part[] {
  const one = values(a), two = values(b)
  const places = [...new Set([...one.keys(), ...two.keys()])].filter((place) => one.get(place) !== two.get(place))
  return PARTS.filter((part) => places.some((place) => place.startsWith(`${part}/`)))
}

/**
 * What a borrowed slot holds: the profile placed there, its original, or a mix of the two. Such a mix is only a copy that was cut
 * short if one was under way: the caller knows it. `other`: nobody knows whose it is, so it must not be overwritten.
 */
export type Verdict = 'placed' | 'original' | 'mixed' | 'other'
export function verdict({ original, placed }: { original: Content; placed: Content }, now: Content): Verdict {
  const [mine, theirs, found] = [original, placed, now].map(values)
  const is = (other: Map<string, string>) => found.size === other.size && [...found].every(([place, value]) => other.get(place) === value)
  if (is(theirs)) return 'placed'
  if (is(mine)) return 'original'
  const strange = [...found].filter(([place, value]) => mine.get(place) !== value && theirs.get(place) !== value).map(([place]) => place)
  if (!strange.length) return 'mixed'
  // The header of a macro is written before its actions: a cut between the two leaves unknown actions under a known header, in one
  // macro that the copy was to change. Anything else that is unknown, a header included, comes from elsewhere.
  const macro = /^macros\/\d+\//.exec(strange[0])?.[0]
  const cut = macro !== undefined && strange.every((place) => place.startsWith(macro)) &&
    [...mine.keys(), ...theirs.keys()].some((place) => `${place}/`.startsWith(macro) && mine.get(place) !== theirs.get(place))
  return cut ? 'mixed' : 'other'
}

/** What the disk keeps of a borrowed slot: see electron/loans.cjs. null for a part that is missing or damaged. */
export interface StoredLoan {
  slot: number
  original: { name: string; data: string } | null
  state: { state: Progress; saved: string; placed: string } | null
}
/** Where the loans are kept: see electron/loans.cjs. */
export interface LoanStorage {
  list(board: string): Promise<StoredLoan[]>
  open(loan: { board: string; slot: number; name: string; data: string }): Promise<void>
  setState(loan: { board: string; slot: number } & NonNullable<StoredLoan['state']>): Promise<void>
  close(board: string, slot: number): Promise<void>
}
export type Progress = 'copying' | 'placed' | 'returning'
export interface Loan {
  slot: number
  /** Name of the slot before the loan. */
  name: string
  original: Backup | null
  /** `placed`: what was written there, not the saved profile as it is stored. */
  state: { state: Progress; saved: string; placed: Backup } | null
}

export function readLoan({ slot, original, state }: StoredLoan, board: string): Loan {
  const read = (data: string) => {
    try {
      return parseBackup(data, board)
    } catch {
      return null
    }
  }
  const placed = state && read(state.placed)
  return { slot, name: original?.name ?? '', original: original && read(original.data), state: state && placed && { ...state, placed } }
}

/**
 * What to do with a loan found at the connection, once its slot was read. `carry on`: the profile of a running game is in place.
 * `return`: put the original back. `forget`: it is there already. `ask`: write nothing, only the user can tell.
 */
export function atConnection({ original, state }: Loan, now: Content, running: boolean): 'carry on' | 'return' | 'forget' | 'ask' {
  if (!original) return 'ask'
  // Without the state, only the original can be recognised.
  if (!state) return verdict({ original, placed: original }, now) === 'placed' ? 'forget' : 'ask'
  switch (verdict({ original, placed: state.placed }, now)) {
    case 'placed': return running ? 'carry on' : 'return'
    case 'original': return 'forget'
    case 'mixed': return state.state === 'placed' ? 'ask' : 'return'
    default: return 'ask'
  }
}

export interface Parties {
  /** Number of slots in the keyboard. */
  count: number
  /** Never borrowed. */
  defaultSlot: number
  /** Slots already borrowed, and the saved profile each one holds. */
  lent: { slot: number; saved: string }[]
  /** Slots whose content waits for an answer of the user. */
  blocked?: number[]
  /** Slots that a game of the list uses as they are. */
  used: number[]
  /** Slots of the games that are running, borrowed or not. */
  running: number[]
  /** Last time each slot served a game: the oldest goes first. */
  lastUse: number[]
}

/** The slot for the saved profile `saved`. null when there is none left. */
export function chooseSlot({ count, defaultSlot, lent, blocked = [], used, running, lastUse }: Parties, saved: string): number | null {
  const present = lent.find((l) => l.saved === saved && l.slot < count && l.slot !== defaultSlot)
  if (present) return present.slot
  /** The higher, the more it disturbs. The profile of a running game is copied again when its turn comes back. */
  const cost = (slot: number) => (running.includes(slot) ? 3 : lent.some((l) => l.slot === slot) ? 2 : used.includes(slot) ? 1 : 0)
  const slots = Array.from({ length: count }, (_, slot) => slot).filter((slot) => slot !== defaultSlot && !blocked.includes(slot))
  return slots.sort((a, b) => cost(a) - cost(b) || (lastUse[a] ?? 0) - (lastUse[b] ?? 0) || a - b)[0] ?? null
}
