import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect } from 'vitest'
import { createLibrary } from '../../electron/library.cjs'
import { createLoans } from '../../electron/loans.cjs'
import type { Game } from './automation'
import { Borrower, type Playing } from './borrower'
import { differences } from './loans'
import { createBackup, type Backup } from '../protocol/backup'
import { Keyboard } from '../protocol/keyboard'
import { MockKeyboard } from '../protocol/mock'
import { Transport } from '../protocol/transport'

export const isWrite = (d: Uint8Array) => (d[0] === 3 && d[1] === 4) || ([4, 5, 6, 7].includes(d[0]) && [2, 4].includes(d[1])) || (d[0] === 2 && d[1] === 3 && d[2] === 4)
export const game = (exe: string, target: Game['target']): Game => ({ exe, name: exe, target })

export let folder: string
/** To be called at the top of a file of tests. */
export function withFolder() {
  beforeEach(async () => { folder = await mkdtemp(path.join(tmpdir(), 'keylixir-loans-')) })
  afterEach(() => rm(folder, { recursive: true, force: true }))
}

/** Four different profiles, and two saved ones. The files are the real ones: each `connect` is a new start of the app on the same keyboard. */
export async function setup() {
  const port = new MockKeyboard()
  const library = createLibrary(path.join(folder, 'profiles'))
  const storage = createLoans(path.join(folder, 'loans'))
  /** Colour corrections that the user changed during a game. */
  const corrected: [string, string][] = []
  const connect = async () => {
    const transport = new Transport(port, 50)
    await transport.open()
    const kb = new Keyboard(transport)
    // The rest that the memory of the keyboard needs before a change of profile: nothing to wait for here.
    Object.assign(kb, { saved: async () => {} })
    const board = (await kb.info()).boardId
    return { kb, transport, borrower: new Borrower(kb, board, storage, library, undefined, (...x) => corrected.push(x)) }
  }
  const { kb, borrower, transport } = await connect()
  const keys = await kb.keys()
  for (let i = 0; i < 4; i++) {
    await kb.setProfile(i)
    await kb.setKeyCode(0, keys[10], 100 + i)
    await kb.renameProfile(i, `Mine ${i + 1}`)
  }
  await kb.setProfile(0)
  const contents = async (k = kb) => {
    const { names, current } = await k.profiles()
    const all: Backup[] = []
    for (const [i, name] of names.entries()) {
      await k.setProfile(i)
      all.push(await createBackup(k, name))
    }
    await k.setProfile(current)
    return all
  }
  const before = await contents()
  const save = async (name: string, code: number) => {
    const b = structuredClone(before[0])
    b.codes.WIN![0][keys[20].row][keys[20].col] = code
    b.areas[0].lighting.mode = 3
    return (await library.save({ name, board: b.board, data: JSON.stringify({ ...b, profile: name }) })).id
  }
  const a = await save('Shooter', 41), b = await save('Racing', 42)
  const one = game('one.exe', { saved: a }), two = game('two.exe', { saved: b })
  const playing = (...running: Game[]): Playing => ({ defaultSlot: 0, games: [one, two], running })
  /** What the four slots hold is what they held before, names included. */
  const untouched = async (k = kb) => {
    const now = await contents(k)
    expect(now.map((x) => x.profile)).toEqual(before.map((x) => x.profile))
    expect(now.map((x, i) => differences(x, before[i]))).toEqual([[], [], [], []])
    expect(await storage.list(before[0].board)).toEqual([])
  }
  const saved = async (id: string) => JSON.parse(await library.read(id)) as Backup
  return { port, kb, transport, borrower, connect, library, storage, keys, before, contents, a, b, one, two, playing, untouched, saved, corrected, board: before[0].board }
}
export const always = () => true
