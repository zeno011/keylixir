import { describe, expect, it } from 'vitest'
import { always, isWrite, setup, withFolder } from './borrower.setup'

withFolder()

/** What is saved during a whole game, in this order. */
const SAVES = ['the original', 'the start of the copy', 'the end of the copy', 'the start of the return', 'the end of the loan']
/** What the next connection finds: nothing lent, the original in its place, or the profile of the game. */
type Found = 'nothing' | 'original' | 'game'

// `borrower.cuts.test.ts` cuts the connection at every write. Here the app itself stops, right before or right after a save.
describe('an app that stops', () => {
  it.each<['before' | 'after', number, Found]>([
    ['before', 0, 'nothing'], ['after', 0, 'original'],
    ['before', 1, 'original'], ['after', 1, 'original'],
    ['before', 2, 'game'], ['after', 2, 'game'],
    ['before', 3, 'game'], ['after', 3, 'game'],
    ['before', 4, 'original'], ['after', 4, 'nothing'],
  ])('%s save %i of a game loses nothing, whether the game still runs or not', async (side, step, found) => {
    const { port, connect, storage, library, board, one, playing, untouched, saved, a } = await setup()
    const wanted = JSON.stringify(await saved(a))
    for (const runs of [false, true]) {
      const { borrower, transport } = await connect()
      const real = { ...storage }, save = library.save, send = port.sendReport.bind(port)
      let count = 0, stopped = false
      const stop = () => {
        stopped = true
        throw new Error('stopped')
      }
      /** Once the app has stopped, it neither saves nor sends anything. */
      const once = <T extends unknown[]>(action: (...args: T) => Promise<void>) => async (...args: T) => {
        if (stopped) stop()
        const mine = count++ === step
        if (mine && side === 'before') stop()
        await action(...args)
        if (mine) stop()
      }
      Object.assign(storage, { open: once(real.open), setState: once(real.setState), close: once(real.close) })
      library.save = async (...args) => (stopped ? stop() as never : save(...args))
      port.sendReport = async (id, data) => (stopped ? stop() : send(id, data))
      await expect(borrower.play(one, playing(one), always).then(() => borrower.rest(0))).rejects.toThrow(/stopped|could not be sent/)
      expect({ save: SAVES[step], count }).toEqual({ save: SAVES[step], count: step + 1 })
      Object.assign(storage, real)
      library.save = save
      port.sendReport = send
      await transport.close()

      const next = await connect()
      expect(await storage.list(board)).toHaveLength(found === 'nothing' ? 0 : 1)
      port.sent = []
      await next.borrower.check(() => runs)
      expect(next.borrower.view.questions).toEqual([])
      const stays = runs && found === 'game'
      expect(next.borrower.view.loans.map((l) => l.saved)).toEqual(stays ? [a] : [])
      // Already in its place: neither the profile of the game nor the original is written again.
      if (stays || found === 'original') expect(port.sent.filter((d) => isWrite(d) && d[0] !== 2)).toEqual([])
      await next.borrower.rest(0)
      await untouched(next.kb)
      expect(JSON.stringify(await saved(a))).toBe(wanted)
      await next.transport.close()
    }
  }, 30000)
})

describe('two requests at the same moment', () => {
  it('run one after the other, and every slot gets its original back', async () => {
    const { kb, borrower, one, two, playing, untouched, a, b } = await setup()
    const order: string[] = []
    const ask = (name: string, action: () => Promise<unknown>) => kb.exclusive(async () => {
      order.push(`${name} starts`)
      await action()
      order.push(`${name} ends`)
    })
    await Promise.all([
      ask('one', () => borrower.play(one, playing(one, two), always)),
      ask('two', () => borrower.play(two, playing(one, two), always)),
    ])
    expect(order).toEqual(['one starts', 'one ends', 'two starts', 'two ends'])
    expect(borrower.view.loans.map(({ slot, saved }) => [slot, saved])).toEqual([[1, a], [2, b]])
    await Promise.all([ask('rest', () => borrower.rest(0)), ask('rest again', () => borrower.rest(0))])
    await untouched()
  })
  it('for the same profile borrow a single slot', async () => {
    const { kb, borrower, storage, board, one, playing, untouched } = await setup()
    await Promise.all([1, 2].map(() => kb.exclusive(() => borrower.play(one, playing(one), always))))
    expect(borrower.copies).toBe(1)
    expect(await storage.list(board)).toHaveLength(1)
    // The game closes while it is being loaded.
    await kb.exclusive(() => borrower.rest(0))
    await Promise.all([kb.exclusive(() => borrower.play(one, playing(one), always)), kb.exclusive(() => borrower.rest(0))])
    await untouched()
  })
  it('do not stop the next one when the first fails', async () => {
    const { kb, borrower, library, one, two, playing, untouched, a, b } = await setup()
    await library.remove(a)
    const [first] = await Promise.allSettled([
      kb.exclusive(() => borrower.play(one, playing(one, two), always)),
      kb.exclusive(() => borrower.play(two, playing(one, two), always)),
    ])
    expect(first).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining('no longer exists') } })
    expect(borrower.view.loans.map((l) => l.saved)).toEqual([b])
    await kb.exclusive(() => borrower.rest(0))
    await untouched()
  })
})
