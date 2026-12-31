import type { Messages } from '../i18n'
import type { Kind } from '../lesson/lesson'
import type { Advanced, Pos } from '../protocol/codec'
import { keyId, type Key } from '../protocol/keyboard'

/** What the page of the advanced functions can edit. */
export type Adv = Exclude<Advanced, { kind: 'unknown' }>
type Pair = Extract<Adv, { other: Pos }>

/** SOCD and RS take two keys. */
export const isPair = (k: Kind) => k === 'socd' || k === 'rs'

/** A new function, before the user changes it. `b` is only used by the functions of a pair. */
export function initial(kind: Kind, [a, b]: Key[]): Adv {
  const own = a.codes[0]
  const pair = () => ({ other: { row: b.row, col: b.col }, codes: [own, b.codes[0]], time: 0 })
  switch (kind) {
    case 'dks': return { kind, codes: [own, 0, 0, 0], phases: [0, 0, 0, 0], depths: [1.5, 3] }
    case 'mpt': return { kind, codes: [own, 0, 0], depths: [0.5, 1.5, 3] }
    case 'mt': return { kind, codes: [own, 0], time: 200 }
    case 'tgl': return { kind, code: own, time: 200 }
    case 'end': return { kind, codes: [own, 0], time: 0 }
    case 'socd': return { kind, ...pair(), priority: 0 }
    case 'rs': return { kind, ...pair() }
  }
}

/** Why a function cannot be saved yet, or nothing. */
export function problem(a: Adv, m: Messages['adv']): string {
  if (a.kind === 'dks' && !a.codes.some((c, i) => c && a.phases[i])) return m.needPhase
  if (a.kind === 'dks' && a.depths[0] >= a.depths[1]) return m.needOrder
  if (a.kind === 'mpt' && !(a.depths[0] < a.depths[1] && a.depths[1] < a.depths[2])) return m.needDepths
  if ((a.kind === 'socd' || a.kind === 'rs') && a.codes.some((c) => !c)) return m.needBoth
  if (a.kind === 'socd' && !m.priorities[a.priority]) return m.needPriority
  if ('codes' in a && !a.codes.some(Boolean)) return m.needOne
  if (a.kind === 'tgl' && !a.code) return m.needAction
  return ''
}

/** The function of a pair as its other key holds it. `from` is the key that `a` was written for. */
export function mirrored(a: Pair, from: Pos): Pair {
  const mirror = { ...a, other: { row: from.row, col: from.col }, codes: [...a.codes].reverse() }
  // Seen from the other key, priority A becomes priority B.
  if (mirror.kind === 'socd') mirror.priority = [0, 2, 1, 3][mirror.priority]
  return mirror
}

/** The keys that lose their function with those of `ids`: also the other key of a pair. A function that the app does not know only goes if its key was chosen alone. */
export function clearedWith(ids: string[], keys: Key[]): Key[] {
  const byId = (id: string) => keys.find((k) => keyId(k) === id)
  const all = new Set(ids)
  for (const id of ids) {
    const a = byId(id)?.advanced
    if (a && 'other' in a) all.add(keyId(a.other))
  }
  return [...all].flatMap((id) => {
    const k = byId(id)
    return !k || k.advanced.kind === 'none' || (k.advanced.kind === 'unknown' && (ids.length > 1 || id !== ids[0])) ? [] : [k]
  })
}
