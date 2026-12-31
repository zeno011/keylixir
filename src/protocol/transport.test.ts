import { describe, expect, it, vi } from 'vitest'
import * as c from './codec'
import { createBackup } from './backup'
import { Keyboard } from './keyboard'
import { MockKeyboard } from './mock'
import { bytes, demo } from './protocol.setup'
import { ClosedError, TimeoutError, Transport, type HidPort } from './transport'

it('refuses a truncated answer, whose end would be read as zeros', async () => {
  const { port, kb } = await demo()
  const listen = port.addEventListener.bind(port)
  const cut = new Keyboard(new Transport(Object.assign(port, {
    addEventListener: (type: 'inputreport', cb: (e: { data: DataView }) => void) =>
      listen(type, (e) => cb({ data: new DataView(e.data.buffer, e.data.byteOffset, 12) })),
  }), 50))
  await (cut as unknown as { t: Transport }).t.open()
  await expect(cut.info()).rejects.toThrow('incomplete answer')
  await expect(cut.gamepad()).rejects.toThrow('incomplete answer')
  expect((await kb.info()).boardId).toBe('deadbeef')
})

describe('transport', () => {
  /** A keyboard whose next `times` reports cannot be sent. */
  async function broken(times: number) {
    const all = await demo()
    const send = all.port.sendReport.bind(all.port)
    const attempts = vi.fn()
    all.port.sendReport = async (id, data) => {
      attempts()
      if (times-- > 0) throw new Error('Failed to write the report.')
      return send(id, data)
    }
    return { ...all, attempts }
  }
  it('sends again what could not be sent', async () => {
    const { kb, attempts } = await broken(1)
    expect((await kb.info()).boardId).toBe('deadbeef')
    expect(attempts).toHaveBeenCalledTimes(2)
  })
  it('gives up after three attempts, and goes on with the next command', async () => {
    const { kb, attempts } = await broken(3)
    await expect(kb.info()).rejects.toThrow('could not be sent')
    expect(attempts).toHaveBeenCalledTimes(3)
    expect((await kb.info()).boardId).toBe('deadbeef')
  })
  it('stops a long reading as soon as it is closed', async () => {
    const port = new MockKeyboard()
    const transport = new Transport(port, 60_000)
    await transport.open()
    const kb = new Keyboard(transport)
    const send = port.sendReport.bind(port)
    let left = 100
    // Unplugged in the middle: the last command never gets an answer.
    const last = new Promise<void>((reached) => {
      port.sendReport = async (id, data) => { if (left-- > 0) return send(id, data); reached() }
    })
    const outcome = (p: Promise<unknown>) => p.then(() => 'done', (e) => e)
    const reading = outcome(kb.keys())
    await last
    // Waiting its turn; it starts with an optional command, whose failures are otherwise ignored.
    const waiting = outcome(kb.settings())
    await transport.close()
    expect(await reading).toBeInstanceOf(ClosedError)
    expect(await waiting).toBeInstanceOf(ClosedError)
    expect(left).toBe(-1)
    await expect(kb.info()).rejects.toThrow(ClosedError)
  })
  it('does not take a factory reset that was cut for a success', async () => {
    const { port, transport, kb } = await demo()
    const reached = new Promise<void>((r) => { port.sendReport = async () => r() })
    const reset = kb.factoryReset().then(() => 'done', (e) => e)
    await reached
    await transport.close()
    expect(await reset).toBeInstanceOf(ClosedError)
  })
  it('waits longer for the answer to a factory reset, then reports it, without sending it again', async () => {
    vi.useFakeTimers()
    try {
      const { port, transport, kb } = await demo()
      const send = vi.fn(async () => {})
      port.sendReport = send
      let outcome: unknown = 'waiting'
      void kb.factoryReset().then(() => { outcome = 'done' }, (e) => { outcome = e })
      await vi.advanceTimersByTimeAsync(4900)
      expect(outcome).toBe('waiting')
      await vi.advanceTimersByTimeAsync(200)
      expect(outcome).toBeInstanceOf(TimeoutError)
      expect(send).toHaveBeenCalledOnce()
      await transport.close()
    } finally {
      vi.useRealTimers()
    }
  })
  it('lets the report being sent go before closing the port', async () => {
    const { port, transport, kb } = await demo()
    const close = vi.spyOn(port, 'close')
    let sent: (() => void) | undefined
    port.sendReport = () => new Promise<void>((r) => { sent = r })
    const reading = kb.info().catch((e) => e)
    await vi.waitFor(() => expect(sent).toBeDefined())
    const closing = transport.close()
    await new Promise((r) => setTimeout(r, 20))
    expect(close).not.toHaveBeenCalled()
    sent!()
    await closing
    expect(close).toHaveBeenCalledOnce()
    expect(await reading).toBeInstanceOf(ClosedError)
  })
  it('reads all the keys without wasted commands', async () => {
    const { port, kb } = await demo()
    const keys = await kb.keys()
    // Per row: the shapes, four layers and the factory keys. Then two per key. About 0.15 s on the real keyboard.
    expect(port.sent).toHaveLength(c.ROWS * 6 + keys.length * 2)
  })
  it('queues simultaneous commands', async () => {
    const { kb } = await demo()
    const [sys, info, prof] = await Promise.all([kb.settings(), kb.info(), kb.profiles()])
    expect([sys.system, info.boardId, prof.names.length]).toEqual(['WIN', 'deadbeef', 4])
  })
  it('does not take a spontaneous event for an answer', async () => {
    const { port, transport, kb } = await demo()
    const seen = vi.fn()
    transport.onEvent = seen
    const pending = kb.info()
    port.emit(2, 3, 1, 2)
    expect((await pending).boardId).toBe('deadbeef')
    expect(seen).toHaveBeenCalledOnce()
  })
  it.each([0, 3])('keeps the profile list when Fn is pressed during profile operation %i', async (op) => {
    const { port, transport, kb } = await demo()
    const names = ['One', 'Two', 'Three', 'Four']
    for (const [i, name] of names.entries()) await kb.renameProfile(i, name)
    const seen = vi.fn((d: Uint8Array) => { kb.generation++; void kb.ready(); return d })
    transport.onEvent = seen
    const send = port.sendReport.bind(port)
    let pressed = false
    port.sendReport = (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      const sent = send(id, data)
      if (!pressed && q[0] === 2 && q[1] === 3 && q[2] === op && (op !== 3 || q[3] === 1)) {
        pressed = true
        port.pressProfileKey(2)
      }
      return sent
    }
    expect(await kb.profiles()).toEqual({ names, current: 2 })
    expect(pressed).toBe(true)
    expect(seen).toHaveBeenCalledOnce()
    expect(bytes(seen.mock.calls[0][0], 4)).toEqual([2, 3, 1, 2])
    expect(kb.generation).toBe(1)
  })
  it.each<[string, Uint8Array, Uint8Array]>([
    ['a row of keys', c.getKeyRow(0, 1), c.getKeyRow(0, 2)],
    ['a layer', c.getKeyRow(0, 1), c.getKeyRow(1, 1)],
    ['the factory keys', c.getDefaultKeyRow('WIN', 0, 1), c.getDefaultKeyRow('WIN', 0, 2)],
    ['the shape of the keys', c.getKeyShapes(1), c.getKeyShapes(2)],
    ['the performance of a key', c.getPerformance(2, 1), c.getPerformance(2, 2)],
    ['an advanced function', c.getAdvanced(2, 1), c.getAdvanced(3, 1)],
    ['a live measurement', c.getLive(c.Live.Travel, 1), c.getLive(c.Live.Status, 1)],
    ['the colours', c.getCustomColors(0, 1), c.getCustomColors(0, 2)],
    ['a macro', c.getMacroMode(0), c.getMacroMode(1)],
    ['the actions of a macro', c.getMacroData(0, 0), c.getMacroData(0, 1)],
    ['a setting', c.getReportRates(), c.getReportRate()],
  ])('does not take a late answer for the next one: %s', async (_, first, second) => {
    const port = new MockKeyboard()
    const transport = new Transport(port, 20, 1)
    await transport.open()
    const events: Uint8Array[] = []
    transport.onEvent = (d) => events.push(d)
    // The keyboard answers the first question only once the second one has been asked.
    let asked = 0
    port.sendReport = async (_id: number, data: BufferSource) => {
      if (++asked === 1) return
      const q = new Uint8Array(data as ArrayBuffer)
      queueMicrotask(() => {
        port.emit(...first.slice(0, 4), 111)
        port.emit(...q.slice(0, 4), 222)
      })
    }
    await expect(transport.request(first)).rejects.toBeInstanceOf(TimeoutError)
    expect((await transport.request(second))[4]).toBe(222)
    expect(events.map((d) => d[4])).toEqual([111])
  })

  it('does not make up macros when their number cannot be read', async () => {
    const { port, kb } = await demo()
    const send = port.sendReport.bind(port)
    port.sendReport = async (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      if (q[0] !== 2 || q[1] !== 14) await send(id, data)
    }
    await expect(kb.macros()).rejects.toThrow('did not answer command 2-14')
  })

  it('knows how many macros a key can be given, also when the keyboard does not say it', async () => {
    const { port, kb } = await demo()
    expect((await kb.settings()).macros).toBe(4)
    port.sent = []
    expect((await kb.macros()).macros).toHaveLength(4)
    const answer = async (count?: number) => {
      const send = port.sendReport.bind(port)
      port.sendReport = async (id, data) => {
        const q = new Uint8Array(data as ArrayBuffer)
        if (q[0] !== 2 || q[1] !== 14) await send(id, data)
        else if (count !== undefined) queueMicrotask(() => port.emit(2, 14, 0, count, 112))
      }
      const { macros } = await kb.settings()
      port.sendReport = send
      return macros
    }
    expect([await answer(2), await answer(0), await answer()]).toEqual([2, 4, 4])
  })

  it('asks a profile name again when Fn leaves it without an answer', async () => {
    const { port, kb } = await demo()
    const names = ['One', 'Two', 'Three', 'Four']
    for (const [i, name] of names.entries()) await kb.renameProfile(i, name)
    const send = port.sendReport.bind(port)
    let lost = 0
    port.sendReport = async (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      if (q[0] === 2 && q[1] === 3 && q[2] === 3 && q[3] === 2 && !lost++) return
      return send(id, data)
    }
    expect((await kb.profiles()).names).toEqual(names)
    expect(lost).toBe(2)
  })
  it('finds a change of profile that the keyboard did not announce, and only that', async () => {
    const { port, transport, kb } = await demo()
    const answers: Promise<boolean>[] = []
    transport.onEvent = (d) => { if (d[0] === 16) answers.push(kb.moved()) }
    // Nothing read yet: there is nothing to compare with.
    port.emit(16, 1, 3, 0)
    expect(await answers[0]).toBe(false)
    await kb.profiles()
    port.emit(16, 1, 3, 0)
    expect(await answers[1]).toBe(false)
    expect(kb.generation).toBe(0)
    port.pressProfileKey(2, true)
    expect(await answers[2]).toBe(true)
    expect(kb.generation).toBe(1)
    // The changes made by the app are known.
    await kb.setProfile(1)
    port.emit(16, 1, 3, 0)
    expect(await answers[3]).toBe(false)
    expect(kb.generation).toBe(2)
  })
  it('finds it too when a reading under way sees the new profile first, and counts it once', async () => {
    const { port, transport, kb } = await demo()
    await kb.profiles()
    const answers: Promise<boolean>[] = []
    transport.onEvent = (d) => { if (d[0] === 16) answers.push(kb.moved()) }
    const send = port.sendReport.bind(port)
    port.sendReport = (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      if (!answers.length && q[0] === 2 && q[1] === 3 && q[2] === 1) {
        // The answer is on its way when the message arrives: this reading ends before the one of `moved`.
        const sent = send(id, data)
        port.emit(16, 1, 3, 0)
        return sent
      }
      return send(id, data)
    }
    port.pressProfileKey(2, true)
    answers.length = 0
    expect((await kb.profiles()).current).toBe(2)
    expect(await answers[0]).toBe(true)
    expect(kb.generation).toBe(1)
    // Announced as usual: counted once, not again by the reading.
    port.pressProfileKey(3)
    kb.announced(3)
    expect((await kb.profiles()).current).toBe(3)
    expect(kb.generation).toBe(2)
  })
  it('takes only a silence for a command that is missing', async () => {
    const { port, kb } = await demo()
    const send = port.sendReport.bind(port)
    let left = 0, silent = false
    port.sendReport = async (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      if (q[0] === 2 && q[1] === 5 && q[2] === 0) {
        if (silent) return
        if (left-- > 0) throw new Error('usb')
      }
      return send(id, data)
    }
    silent = true
    expect((await kb.settings()).rates).toEqual([])
    silent = false
    // A short failure of the cable: sent again.
    left = 1
    expect((await kb.settings()).rates).toHaveLength(7)
    left = Infinity
    await expect(kb.settings()).rejects.toThrow('could not be sent')
  })
  it('does not take another profile name for the requested name', async () => {
    const { port, transport, kb } = await demo()
    await kb.renameProfile(1, 'Two')
    const seen = vi.fn()
    transport.onEvent = seen
    const send = port.sendReport.bind(port)
    port.sendReport = (id, data) => {
      const sent = send(id, data)
      port.emit(2, 3, 3, 0, 87, 114, 111, 110, 103)
      return sent
    }
    expect(c.parseProfileName(await transport.request(c.getProfileName(1)))).toBe('Two')
    expect(seen).toHaveBeenCalledOnce()
  })
  it('does not guess the lights of the keyboard when their list does not come: a profile would be saved without its sides', async () => {
    const { transport, kb } = await demo()
    const request = transport.request.bind(transport)
    vi.spyOn(transport, 'request').mockImplementation(async (p, ...rest) => {
      if (p[0] === 2 && p[1] === 8) throw new TimeoutError(p)
      return request(p, ...rest)
    })
    await expect(createBackup(kb, 'Test')).rejects.toBeInstanceOf(TimeoutError)
  })
  it('does not take a lighting event for the answer to another lighting reading', async () => {
    const { port, transport, kb } = await demo()
    const [area] = await kb.areas()
    const { palette } = await kb.area(area)
    const seen = vi.fn()
    transport.onEvent = seen
    const pending = transport.request(c.getPalette(0))
    await Promise.resolve()
    port.emit(5, 1, 0, 0, 9, 9, 9)
    port.emit(5, 1, 1, 1, 9, 9, 9)
    expect(c.parsePalette(await pending)).toEqual(palette)
    expect(seen).toHaveBeenCalledTimes(2)
  })
  it('asks for a new reading when a lighting event took the place of the answer', async () => {
    const { port, transport } = await demo()
    const seen = vi.fn()
    transport.onEvent = seen
    const pending = transport.request(c.getLighting(0))
    await Promise.resolve()
    port.emit(5, 1)
    await pending
    await Promise.resolve()
    expect(bytes(seen.mock.calls[0][0], 8)).toEqual([5, 1, 0, 0, 1, 5, 80, 50])
  })
  it('loses no time on the commands the keyboard ignores after a profile change', async () => {
    const port = new MockKeyboard()
    const transport = new Transport(port)
    await transport.open()
    const kb = new Keyboard(transport)
    const started = performance.now()
    // The live preview keeps asking during the change: its command must wait too.
    const change = kb.setProfile(2)
    await vi.waitFor(() => expect(port.sent.some((d) => d[0] === 2 && d[1] === 3 && d[2] === 2)).toBe(true), { interval: 1 })
    const [, , profiles] = await Promise.all([change, kb.layerCodes(), kb.profiles()])
    expect(profiles.current).toBe(2)
    await kb.setProfile(0)
    port.pressProfileKey(1)
    await kb.ready()
    expect((await kb.profiles()).current).toBe(1)
    expect(performance.now() - started).toBeLessThan(700)
  })
  it('fails after three attempts without an answer, then still works', async () => {
    let mute = true
    const port = new MockKeyboard()
    const send = port.sendReport.bind(port)
    const spy = vi.fn(async (id: number, d: BufferSource) => (mute ? undefined : send(id, d)))
    port.sendReport = spy as HidPort['sendReport']
    const t = new Transport(port, 5)
    await t.open()
    await expect(t.request(c.getDeviceInfo())).rejects.toThrow('did not answer')
    expect(spy).toHaveBeenCalledTimes(3)
    mute = false
    expect((await t.request(c.getDeviceInfo()))[0]).toBe(1)
  })
})
