import { describe, expect, it } from 'vitest'
import { clearedWith, initial, isPair, mirrored, problem, type Adv } from './functions'
import { en } from '../i18n/en'
import { setAdvanced, type Advanced } from '../protocol/codec'
import type { Key } from '../protocol/keyboard'

const m = en.adv
const key = (col: number, advanced: Advanced = { kind: 'none' }) => ({ row: 2, col, codes: [col + 10, 0, 0, 0], advanced }) as Key
const at = (col: number) => ({ row: 2, col })
const socd = (priority = 0): Extract<Adv, { kind: 'socd' }> => ({ kind: 'socd', other: at(3), codes: [11, 13], time: 5, priority })
const rs: Extract<Adv, { kind: 'rs' }> = { kind: 'rs', other: at(3), codes: [11, 13], time: 5 }
const unknown: Advanced = { kind: 'unknown', raw: [9, 1] }

describe('a new function', () => {
  it('starts with the action of its key', () => {
    for (const kind of ['mpt', 'mt', 'end', 'dks'] as const) expect(initial(kind, [key(1)])).toMatchObject({ kind, codes: [11, 0].concat(kind === 'mpt' ? [0] : kind === 'dks' ? [0, 0] : []) })
    expect(initial('tgl', [key(1)])).toMatchObject({ kind: 'tgl', code: 11 })
  })
  it('holds both keys of a pair', () => {
    for (const kind of ['socd', 'rs'] as const) {
      expect(isPair(kind)).toBe(true)
      expect(initial(kind, [key(1), key(3)])).toMatchObject({ kind, other: at(3), codes: [11, 13], time: 0 })
    }
    expect(isPair('mt')).toBe(false)
  })
  it('can be saved at once, except DKS, which needs a step', () => {
    for (const kind of ['socd', 'rs', 'mpt', 'mt', 'tgl', 'end'] as const) expect(problem(initial(kind, [key(1), key(3)]), m)).toBe('')
    expect(problem(initial('dks', [key(1)]), m)).toBe(m.needPhase)
  })
})

describe('what prevents saving', () => {
  it('DKS: a step set on an empty action does not count, and the depths must increase', () => {
    const dks: Adv = { kind: 'dks', codes: [4, 0, 0, 0], phases: [1, 0, 0, 0], depths: [1.5, 3] }
    expect(problem(dks, m)).toBe('')
    expect(problem({ ...dks, phases: [0, 1, 0, 0] }, m)).toBe(m.needPhase)
    expect(problem({ ...dks, depths: [2, 2] }, m)).toBe(m.needOrder)
  })
  it('MPT: the three depths must increase', () => {
    const mpt: Adv = { kind: 'mpt', codes: [4, 0, 0], depths: [0.5, 1.5, 3] }
    expect(problem({ ...mpt, depths: [1.5, 1.5, 3] }, m)).toBe(m.needDepths)
    expect(problem({ ...mpt, depths: [0.5, 3, 3] }, m)).toBe(m.needDepths)
    expect(problem({ ...mpt, codes: [0, 0, 0] }, m)).toBe(m.needOne)
  })
  it('a pair: an action on each key, and a priority that the app knows', () => {
    expect(problem({ ...rs, codes: [11, 0] }, m)).toBe(m.needBoth)
    expect(problem({ ...socd(), codes: [0, 13] }, m)).toBe(m.needBoth)
    expect(problem(socd(3), m)).toBe('')
    expect(problem(socd(4), m)).toBe(m.needPriority)
  })
  it('the others: one action', () => {
    expect(problem({ kind: 'mt', codes: [0, 0], time: 200 }, m)).toBe(m.needOne)
    expect(problem({ kind: 'mt', codes: [0, 4], time: 200 }, m)).toBe('')
    expect(problem({ kind: 'tgl', code: 0, time: 200 }, m)).toBe(m.needAction)
  })
})

describe('the other key of a pair', () => {
  it('holds the first one, with the actions and the priority the other way round', () => {
    expect(mirrored(rs, key(1))).toEqual({ ...rs, other: at(1), codes: [13, 11] })
    expect([0, 1, 2, 3].map((p) => mirrored(socd(p), at(1)))).toEqual([0, 2, 1, 3].map((priority) => ({ ...socd(priority), other: at(1), codes: [13, 11] })))
  })
  it('gives the first one back when seen from there, and does not change it', () => {
    const a = socd(1)
    expect(mirrored(mirrored(a, at(1)), at(3))).toEqual(a)
    expect(a).toEqual(socd(1))
  })
  it('is what the keyboard receives for that key', () => {
    for (const a of [rs, ...[0, 1, 2, 3].map(socd)]) expect(setAdvanced(2, 1, a)[1]).toEqual(setAdvanced(2, 3, mirrored(a, at(1)))[0])
  })
})

describe('the keys that lose their function', () => {
  const mt: Advanced = { kind: 'mt', codes: [4, 5], time: 200 }
  const cols = (ids: string[], keys: Key[]) => clearedWith(ids, keys).map((k) => k.col)

  it('are the chosen ones that have one', () => {
    expect(cols(['2-1', '2-2'], [key(1, mt), key(2), key(4, mt)])).toEqual([1])
    expect(cols(['9-9'], [key(1, mt)])).toEqual([])
  })
  it('include the other key of a pair, once', () => {
    const keys = [key(1, rs), key(3, mirrored(rs, at(1)))]
    expect(cols(['2-1'], keys)).toEqual([1, 3])
    expect(cols(['2-3', '2-1'], keys)).toEqual([3, 1])
  })
  it('include a function that the app does not know only if its key was chosen alone', () => {
    expect(cols(['2-1'], [key(1, unknown)])).toEqual([1])
    expect(cols(['2-1', '2-2'], [key(1, unknown), key(2, mt)])).toEqual([2])
    expect(cols(['2-1'], [key(1, rs), key(3, unknown)])).toEqual([1])
  })
})
