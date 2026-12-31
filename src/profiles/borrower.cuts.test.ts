import { describe, expect, it } from 'vitest'
import { always, isWrite, setup, withFolder } from './borrower.setup'

withFolder()

// Alone in its file: the longest one, it runs beside the others.
describe('an interruption', () => {
  it('at any moment of a game leaves nothing behind once the keyboard is back', async () => {
    const { port, connect, one, playing, untouched, saved, a } = await setup()
    const send = port.sendReport.bind(port)
    const wanted = JSON.stringify((await saved(a)).codes)
    /** Counts the writes of a whole game, or cuts the connection at one of them. */
    const run = async (cut: number) => {
      let count = 0, dead = false
      const { borrower, transport } = await connect()
      port.sendReport = (id, data) => {
        if (isWrite(new Uint8Array(data as ArrayBuffer)) && ++count === cut) dead = true
        if (dead) throw new Error('unplugged')
        return send(id, data)
      }
      await borrower.play(one, playing(one), always).then(() => borrower.rest(0)).catch(() => {})
      port.sendReport = send
      await transport.close()
      return count
    }
    const total = await run(0)
    expect(total).toBeGreaterThan(5)
    for (let cut = 1; cut <= total; cut++) {
      await run(cut)
      const { kb, borrower, transport } = await connect()
      await borrower.check(() => false)
      expect(borrower.view.questions, `cut at write ${cut}`).toEqual([])
      await untouched(kb)
      expect(JSON.stringify((await saved(a)).codes)).toBe(wanted)
      await transport.close()
    }
  }, 60000)
})
