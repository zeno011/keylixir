import { describe, expect, it } from 'vitest'
import { always, isWrite, setup, withFolder } from './borrower.setup'
import { differences } from './loans'
import { findSaved, readAll } from './saveAll'
import { serialize } from './files'
import type { Backup } from '../protocol/backup'

withFolder()

const none = () => undefined
const backups = (copies: Awaited<ReturnType<typeof readAll>>) => copies.map((c) => ('backup' in c ? c.backup : null)) as Backup[]

describe('saving every profile', () => {
  it('reads the four of them, writes to none, and comes back to the active one', async () => {
    const { port, kb, before } = await setup()
    await kb.setProfile(2)
    port.sent = []
    const copies = await readAll(kb, none)
    expect(copies.map((c) => c.name)).toEqual(['Mine 1', 'Mine 2', 'Mine 3', 'Mine 4'])
    expect(backups(copies).map((b, i) => differences(b, before[i]))).toEqual([[], [], [], []])
    expect((await kb.profiles()).current).toBe(2)
    expect(port.sent.filter(isWrite)).toEqual([])
    // Each change of profile wears the memory: three to see the others, one to come back.
    expect(port.sent.filter((d) => d[0] === 2 && d[1] === 3 && d[2] === 2).map((d) => d[3])).toEqual([0, 1, 3, 2])
  })
  it('gives what a borrowed slot held before, without going there', async () => {
    const { port, kb, borrower, before, one, playing } = await setup()
    await borrower.play(one, playing(one), always)
    port.sent = []
    const copies = await readAll(kb, (slot) => borrower.heldOf(slot))
    expect(copies[1].name).toBe('Mine 2')
    expect(backups(copies).map((b, i) => differences(b, before[i]))).toEqual([[], [], [], []])
    // The game keeps its profile.
    expect((await kb.profiles()).current).toBe(1)
  })
  it('names the slot that waits for an answer, and the one with an unknown function, and still gives the others', async () => {
    const { port, kb } = await setup()
    const reply = port['reply'].bind(port) as (q: Uint8Array) => number[] | null
    Object.assign(port, { reply: (q: Uint8Array) => (q[0] === 6 && q[1] === 1 && q[2] === 3 && q[3] === 1 && port['profile'] === 3 ? [6, 1, 3, 1, 99, 1] : reply(q)) })
    const copies = await readAll(kb, (slot) => (slot === 2 ? { name: 'Mine 3', original: null } : undefined))
    expect(copies.map((c) => 'backup' in c)).toEqual([true, true, false, false])
    expect((await kb.profiles()).current).toBe(0)
  })
  it.each([true, false])('stops when Fn changes the profile, and leaves the one just chosen (announced: %s)', async (announced) => {
    const { port, kb, transport } = await setup()
    transport.onEvent = (d) => { if (announced && d[0] === 2 && d[1] === 3) kb.announced(d[3]) }
    const send = port.sendReport.bind(port)
    let done = false
    port.sendReport = async (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      // While the macros of the second profile are read.
      if (!done && port['profile'] === 1 && q[0] === 7) {
        done = true
        port.pressProfileKey(3)
      }
      return send(id, data)
    }
    await expect(readAll(kb, none)).rejects.toThrow('No profile was saved')
    expect((await kb.profiles()).current).toBe(3)
  })
  it('comes back to the active profile when the keyboard no longer answers something', async () => {
    const { port, kb } = await setup()
    const reply = port['reply'].bind(port) as (q: Uint8Array) => number[] | null
    Object.assign(port, { reply: (q: Uint8Array) => (q[0] === 7 && port['profile'] === 1 ? null : reply(q)) })
    await expect(readAll(kb, none)).rejects.toThrow('did not answer')
    expect((await kb.profiles()).current).toBe(0)
  })
})

describe('a profile already saved', () => {
  it('has the same name and the same content', async () => {
    const { library, before, board } = await setup()
    const save = (name: string, backup: Backup) => library.save({ name, board, data: serialize(backup) })
    expect(await findSaved(library, 'Mine 1', before[0])).toBeNull()
    const painted = structuredClone(before[0])
    painted.areas[0].colors[2] = { r: 1, g: 2, b: 3, custom: true }
    await save('Mine 1', painted)
    expect(await findSaved(library, 'Mine 1', before[0])).toBeNull()
    await save('Mine 1', before[1])
    await save('Other', before[0])
    await library.save({ name: 'Mine 1', board, data: '{ half' })
    expect(await findSaved(library, 'Mine 1', before[0])).toBeNull()
    const { id } = await save('Mine 1', before[0])
    expect(await findSaved(library, 'Mine 1', before[0])).toBe(id)
  })
})
