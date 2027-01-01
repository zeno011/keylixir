import { describe, expect, it } from 'vitest'
import { afterCopy, atConnection, chooseSlot, differences, readLoan, verdict, type Loan, type Parties } from './loans'
import { createBackup, restoreBackup, type Backup } from '../protocol/backup'
import { Keyboard } from '../protocol/keyboard'
import { MockKeyboard } from '../protocol/mock'
import { Transport } from '../protocol/transport'

async function demo() {
  const port = new MockKeyboard()
  const transport = new Transport(port, 50)
  await transport.open()
  return { port, kb: new Keyboard(transport) }
}
/** Two profiles that differ in everything a copy writes. */
async function pair() {
  const { port, kb } = await demo()
  const original = await createBackup(kb, 'Mine')
  const wanted = structuredClone(original)
  wanted.profile = 'Shooter'
  const [a, b, d] = wanted.keys
  wanted.codes.WIN![0][a.row][a.col] = 8418
  wanted.codes.WIN![1][b.row][b.col] = 8418
  a.perf.press = a.perf.release = a.perf.press + 0.2
  b.perf.press = b.perf.release = b.perf.press + 0.2
  d.advanced = { kind: 'mt', codes: [4, 5], time: 200 }
  wanted.macros[0] = { ...wanted.macros[0], valid: true, data: [{ code: 4, down: true, delay: 10 }, { code: 4, down: false, delay: 10 }] as Backup['macros'][0]['data'] }
  wanted.areas[0].lighting.mode = original.areas[0].lighting.mode === 3 ? 1 : 3
  wanted.areas[0].correction = { r: 60, g: 20, b: 30 }
  wanted.areas[0].colors[2] = { r: 1, g: 2, b: 3, custom: true }
  return { port, kb, original, wanted }
}

describe('what a borrowed slot holds', () => {
  it.each([false, true])('is the profile placed there, once it was copied (keyboard correction kept: %s)', async (keep) => {
    const { kb, original, wanted } = await pair()
    const placed = afterCopy(original, wanted, keep)
    expect(await restoreBackup(kb, wanted, keep)).toBe(keep)
    const now = await createBackup(kb, 'Shooter')
    expect(differences(now, placed)).toEqual([])
    expect(verdict({ original, placed }, now)).toBe('placed')
    await restoreBackup(kb, original)
    expect(verdict({ original, placed }, await createBackup(kb, 'Mine'))).toBe('original')
  })
  it('does not depend on what is painted', async () => {
    const { original, wanted } = await pair()
    expect(differences({ ...original, areas: wanted.areas.map((a, i) => ({ ...original.areas[i], colors: a.colors })) }, original)).toEqual([])
  })
  it('is an interrupted copy at every moment of the way there and back', async () => {
    const { port, kb, original, wanted } = await pair()
    const placed = afterCopy(original, wanted, false)
    const send = port.sendReport.bind(port)
    const isWrite = (d: Uint8Array) => (d[0] === 3 && d[1] === 4) || ([4, 5, 6, 7].includes(d[0]) && [2, 4].includes(d[1]))
    for (const [from, to] of [[original, wanted], [placed, original]]) {
      let total = 0
      port.sendReport = (id, data) => { if (isWrite(new Uint8Array(data as ArrayBuffer))) total++; return send(id, data) }
      await restoreBackup(kb, from)
      total = 0
      await restoreBackup(kb, to)
      const all = total
      expect(all).toBeGreaterThan(8)
      for (let last = 1; last < all; last++) {
        port.sendReport = send
        await restoreBackup(kb, from)
        let count = 0
        port.sendReport = async (id, data) => {
          if (isWrite(new Uint8Array(data as ArrayBuffer)) && ++count > last) throw new Error('unplugged')
          return send(id, data)
        }
        await restoreBackup(kb, to).catch(() => {})
        port.sendReport = send
        expect(verdict({ original, placed }, await createBackup(kb, 'x')), `after ${last} writes`).not.toBe('other')
      }
    }
  }, 60000)
  it('is something else after a change made elsewhere, and what differs is named', async () => {
    const { original, wanted } = await pair()
    const placed = afterCopy(original, wanted, false)
    const now = structuredClone(placed)
    now.areas[0].lighting.brightness = original.areas[0].lighting.brightness + 1
    now.keys[5].perf.press += 0.3
    expect(verdict({ original, placed }, now)).toBe('other')
    expect(differences(now, placed)).toEqual(['sensitivity', 'lighting'])
  })
  it('holds the keys of its own mode only, also when the saved profile knows both', async () => {
    const { original, wanted } = await pair()
    const both = { ...wanted, codes: { ...wanted.codes, MAC: wanted.codes.WIN } }
    expect(verdict({ original, placed: afterCopy(original, both, false) }, wanted)).toBe('placed')
  })
  it('does not depend on what the keyboard changes by itself', async () => {
    const { original, wanted } = await pair()
    const now = structuredClone(wanted)
    now.profile = 'Renamed'
    now.firmware = 'newer'
    // The keyboard gives `release` the value of `press`, and loses `calibrated`. A cell that is not painted follows the effect.
    now.keys[3].perf.release = 9
    now.keys[3].perf.calibrated = 1 - now.keys[3].perf.calibrated
    now.areas[0].colors[7] = { r: 9, g: 9, b: 9, custom: false }
    // A code where there is no key.
    const free = { row: 0, col: wanted.codes.WIN![0][0].findIndex((_, col) => !wanted.keys.some((k) => k.row === 0 && k.col === col)) }
    expect(free.col).toBeGreaterThanOrEqual(0)
    now.codes.WIN![0][free.row][free.col] = 1234
    expect(verdict({ original, placed: afterCopy(original, wanted, false) }, now)).toBe('placed')
  })
  it('is not a cut macro when two macros are unknown, or one that the copy does not write', async () => {
    const { original, wanted } = await pair()
    const placed = afterCopy(original, wanted, false)
    const foreign = [{ code: 9, down: true, delay: 5 }, { code: 9, down: false, delay: 5 }]
    const one = structuredClone(original)
    one.macros[0] = { ...placed.macros[0], data: foreign }
    expect(verdict({ original, placed }, one)).toBe('mixed')
    // A cut only leaves a header of one side or the other.
    const header = structuredClone(one)
    header.macros[0].repeat = Math.max(original.macros[0].repeat, placed.macros[0].repeat) + 1
    expect(verdict({ original, placed }, header)).toBe('other')
    const longer = structuredClone(one)
    longer.macros[0].data = [...foreign, ...foreign]
    expect(verdict({ original, placed }, longer)).toBe('other')
    const two = structuredClone(one)
    two.macros[1] = { ...two.macros[1], data: foreign }
    expect(verdict({ original, placed }, two)).toBe('other')
    const elsewhere = structuredClone(original)
    elsewhere.macros[1] = { ...elsewhere.macros[1], data: foreign }
    expect(verdict({ original, placed }, elsewhere)).toBe('other')
  })
  it('cannot be told when the keyboard is in the other mode', async () => {
    const { original } = await pair()
    const now = structuredClone(original)
    now.codes = { MAC: now.codes.WIN }
    expect(verdict({ original, placed: original }, now)).toBe('other')
  })
})

describe('a loan found at the connection', () => {
  it('is decided from what the slot holds', async () => {
    const { original, wanted } = await pair()
    const placed = afterCopy(original, wanted, false)
    const mixed = { ...structuredClone(original), areas: placed.areas }
    const other = structuredClone(original)
    other.keys[5].perf.press += 0.3
    const loan = (state: 'copying' | 'placed' | 'returning'): Loan => ({ slot: 2, name: 'Mine', original, state: { state, saved: 'id', placed } })
    const decided = (now: Backup, running: boolean) => (['copying', 'placed', 'returning'] as const).map((state) => atConnection(loan(state), now, running))
    expect(decided(placed, true)).toEqual(['carry on', 'carry on', 'carry on'])
    expect(decided(placed, false)).toEqual(['return', 'return', 'return'])
    expect(decided(original, true)).toEqual(['forget', 'forget', 'forget'])
    expect(decided(mixed, true)).toEqual(['return', 'ask', 'return'])
    expect(decided(other, false)).toEqual(['ask', 'ask', 'ask'])
  })
  it('is left to the user when a part of it was lost, except when the original is back', async () => {
    const { original, wanted } = await pair()
    const placed = afterCopy(original, wanted, false)
    const orphan: Loan = { slot: 2, name: 'Mine', original, state: null }
    expect(atConnection(orphan, original, false)).toBe('forget')
    expect(atConnection(orphan, placed, false)).toBe('ask')
    const lost: Loan = { slot: 2, name: '', original: null, state: { state: 'returning', saved: 'id', placed } }
    for (const now of [original, placed]) expect(atConnection(lost, now, true)).toBe('ask')
    expect(atConnection({ ...lost, state: null }, original, false)).toBe('ask')
  })
  it('is read from the disk, and what cannot be used counts as lost', async () => {
    const { original, wanted } = await pair()
    const stored = { slot: 2, original: { name: 'Mine', data: JSON.stringify(original) }, state: { state: 'placed' as const, saved: 'id', placed: JSON.stringify(wanted) } }
    expect(readLoan(stored, original.board)).toEqual({ slot: 2, name: 'Mine', original, state: { state: 'placed', saved: 'id', placed: wanted } })
    expect(readLoan(stored, 'another')).toEqual({ slot: 2, name: 'Mine', original: null, state: null })
    expect(readLoan({ ...stored, state: { ...stored.state, placed: '{' } }, original.board)).toMatchObject({ original, state: null })
  })
})

describe('choice of the slot to borrow', () => {
  const base: Parties = { count: 4, defaultSlot: 0, lent: [], used: [], running: [], lastUse: [0, 0, 0, 0] }
  it.each([
    ['a slot that serves nothing', {}, 1],
    ['the one that already holds the profile', { lent: [{ slot: 2, saved: 'x' }] }, 2],
    ['not the default one', { defaultSlot: 1 }, 0],
    ['a free one before the one of a closed game', { used: [1, 2] }, 3],
    ['the one of a closed game before a running one', { used: [1, 2, 3], running: [1, 3] }, 2],
    ['not one that is lent, while another is free', { lent: [{ slot: 1, saved: 'y' }], running: [1] }, 2],
    ['the running one used the longest time ago', { lent: [1, 2, 3].map((slot) => ({ slot, saved: `y${slot}` })), running: [1, 2, 3], lastUse: [99, 30, 10, 20] }, 2],
    ['a lent one whose game is closed before a running one', { lent: [1, 2, 3].map((slot) => ({ slot, saved: `y${slot}` })), running: [1, 2], lastUse: [0, 1, 2, 50] }, 3],
    ['not one that waits for an answer', { blocked: [1, 2] }, 3],
    ['none when there is only the default one', { count: 1 }, null],
  ] as [string, Partial<Parties>, number | null][])('takes %s', (_, change, slot) => {
    expect(chooseSlot({ ...base, ...change }, 'x')).toBe(slot)
  })
})
