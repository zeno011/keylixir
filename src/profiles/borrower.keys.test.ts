import { describe, expect, it } from 'vitest'
import { always, isWrite, setup, withFolder } from './borrower.setup'
import { differences } from './loans'
import { createBackup } from '../protocol/backup'

withFolder()

/** As in the app: it only learns from the keyboard what the user does there. */
async function start() {
  const all = await setup()
  all.transport.onEvent = (d) => {
    if (d[0] === 2 && d[1] === 3) all.kb.announced(d[3])
    if (d[0] === 16) void all.kb.moved()
  }
  const wanted = await all.saved(all.a)
  /** The saved profile of the first game is what it was. */
  const kept = async () => expect(differences(await all.saved(all.a), wanted)).toEqual([])
  const reset = async () => {
    all.port.pressResetKey()
    // The app has seen that the active profile is another one.
    await all.kb.moved()
  }
  return { ...all, kept, reset }
}

describe('a profile changed with Fn while the app saves to the disk', () => {
  /** Calls `action` right after the save number `step`. */
  function after({ storage }: Pick<Awaited<ReturnType<typeof setup>>, 'storage'>, step: number, action: () => void) {
    let count = 0
    const once = <T extends unknown[]>(save: (...args: T) => Promise<void>) => async (...args: T) => {
      await save(...args)
      if (count++ === step) action()
    }
    Object.assign(storage, { open: once(storage.open), setState: once(storage.setState), close: once(storage.close) })
    return () => count
  }

  // The original, the start and the end of the copy, the start of the return, the end of the loan.
  it.each([0, 1, 2, 3, 4])('is never written to: save %i of a game', async (step) => {
    const all = await start()
    const { port, borrower, one, playing, untouched, kept } = all
    const saves = after(all, step, () => port.pressProfileKey(3))
    const said: string[] = []
    const attempt = (action: Promise<unknown>) => action.catch((e: Error) => { said.push(e.message) })
    await attempt(borrower.play(one, playing(one), always))
    await attempt(borrower.rest(0))
    expect(saves()).toBeGreaterThan(step)
    // Nothing is left to write after the end of a copy, nor after the end of the loan.
    expect(said).toEqual(step === 2 || step === 4 ? [] : ['The profile changed in the meantime. Nothing was written.'])
    await borrower.rest(0)
    expect(borrower.view).toEqual({ loans: [], questions: [] })
    await untouched()
    await kept()
  }, 20000)
  it('is not written to either when the user puts the original back', async () => {
    const all = await start()
    const { port, connect, transport, borrower, one, playing, untouched, kept, keys } = all
    await borrower.play(one, playing(one), always)
    await transport.close()
    const next = await connect()
    next.transport.onEvent = (d) => { if (d[0] === 2 && d[1] === 3) next.kb.announced(d[3]) }
    // Changed elsewhere meanwhile.
    await next.kb.setKeyCode(0, keys[30], 77)
    await next.borrower.check(() => false)
    expect(next.borrower.view.questions).toHaveLength(1)
    after(all, 0, () => port.pressProfileKey(3))
    await expect(next.borrower.settle(1, 'original', String)).rejects.toThrow('The profile changed in the meantime')
    await next.borrower.settle(1, 'original', String)
    await untouched(next.kb)
    await kept()
  }, 20000)
})

describe('a keyboard reset with its own keys during a game', () => {
  it.each(['original', 'here'] as const)('leaves the saved profile as it was, and asks: %s', async (answer) => {
    const { port, reset, kb, borrower, library, storage, board, one, playing, kept, before, contents } = await start()
    await borrower.play(one, playing(one), always)
    await reset()
    const factory = await createBackup(kb, 'Profile 1')
    port.sent = []
    await borrower.rest(0)
    expect(port.sent.filter((d) => isWrite(d) && d[0] !== 2)).toEqual([])
    await kept()
    expect(borrower.view.loans).toEqual([])
    expect(borrower.view.questions).toMatchObject([{ slot: 1, name: 'Mine 2', parts: ['keys', 'lighting'], lost: false }])
    expect(await storage.list(board)).toHaveLength(1)

    await borrower.settle(1, answer, (name) => `${name} (copy)`)
    const now = await contents()
    expect(differences(now[1], answer === 'original' ? before[1] : factory)).toEqual([])
    expect((await library.list()).map((p) => p.name).sort()).toEqual(['Racing', 'Shooter', ...(answer === 'here' ? ['Mine 2 (copy)'] : [])].sort())
    await kept()
  }, 20000)
  it('is recognised when the saved profile has the factory name of its place', async () => {
    const { reset, kb, keys, borrower, library, one, a, playing, saved } = await start()
    await library.rename(a, 'Profile 2')
    await borrower.play(one, playing(one), always)
    expect((await kb.profiles()).names[1]).toBe('Profile 2 (copy)')
    // What the user changes still goes to the saved profile, which keeps its name.
    await kb.setKeyCode(0, keys[30], 77)
    await borrower.keep()
    const changed = await saved(a)
    expect(changed.codes.WIN![0][keys[30].row][keys[30].col]).toBe(77)
    expect((await library.list()).map((p) => p.name).sort()).toEqual(['Profile 2', 'Racing'])
    await reset()
    await borrower.rest(0)
    expect(differences(await saved(a), changed)).toEqual([])
    expect(borrower.view.questions).toHaveLength(1)
  })
  it('is recognised after other changes in the same place', async () => {
    const { reset, kb, keys, borrower, one, playing, kept } = await start()
    await borrower.play(one, playing(one), always)
    await reset()
    await kb.setProfile(1)
    await kb.setKeyCode(0, keys[30], 77)
    await borrower.keep()
    await kept()
    await borrower.rest(0)
    await kept()
    expect(borrower.view.questions).toHaveLength(1)
  })
  it('gives the game its profile again when it comes back, in another place', async () => {
    const { reset, kb, borrower, one, two, a, b, playing, kept, saved } = await start()
    await borrower.play(one, playing(one), always)
    await reset()
    await borrower.play(one, playing(one), always)
    expect(borrower.view.questions.map((q) => q.slot)).toEqual([1])
    expect(borrower.view.loans).toMatchObject([{ slot: 2, saved: a }])
    expect(differences(await createBackup(kb, ''), await saved(a))).toEqual([])
    await kept()
    // The same for another game.
    const other = await saved(b)
    await borrower.play(two, playing(one, two), always)
    expect(differences(await createBackup(kb, ''), other)).toEqual([])
    await borrower.rest(0)
    await kept()
  }, 20000)
  it('asks nothing when its place held the factory settings before', async () => {
    const { reset, borrower, storage, board, one, playing, kept } = await start()
    await reset()
    await borrower.play(one, playing(one), always)
    await reset()
    await borrower.rest(0)
    await kept()
    expect(borrower.view).toEqual({ loans: [], questions: [] })
    expect(await storage.list(board)).toEqual([])
  })
})
