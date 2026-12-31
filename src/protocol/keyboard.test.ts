import { describe, expect, it } from 'vitest'
import * as c from './codec'
import { createBackup, restoreBackup, sameProfile } from './backup'
import { SAVE_DELAY } from './keyboard'
import { MockKeyboard } from './mock'
import { bytes, demo } from './protocol.setup'
import { ClosedError } from './transport'

describe('live preview', () => {
  it('reads the colours of the effect and keeps the painted keys', async () => {
    const { kb, port } = await demo()
    const [area] = await kb.areas()
    const painted = (await kb.colors(area)).map((x, i) => (i === 43 ? { r: 9, g: 8, b: 7, custom: true } : x))
    await kb.setColors(0, painted)
    port.animate = true
    const frame = await kb.colors(area)
    expect(frame).toHaveLength(126)
    expect(frame[43]).toEqual({ r: 9, g: 8, b: 7, custom: true })
    expect(frame.filter((x) => !x.custom && x.r + x.g + x.b > 0).length).toBe(125)
    await kb.setLighting(0, { ...(await kb.area(area)).lighting, mode: 20 })
    expect((await kb.colors(area)).filter((x) => x.r + x.g + x.b > 0)).toHaveLength(1)
  })
})

describe('keys held during a change of profile', () => {
  const changed = (port: MockKeyboard) => port.sent.some((d) => d[0] === 2 && d[1] === 3 && d[2] === 2)
  it('waits until they are released: a key with another code in the new profile would stay stuck', async () => {
    const { port, kb } = await demo()
    const told: boolean[][] = []
    kb.onHeld = (on, all) => told.push([on, all])
    port.held = [{ row: 3, col: 1 }, { row: 0, col: 0 }]
    const change = kb.setProfile(2)
    await new Promise((r) => setTimeout(r, 200))
    port.held = [{ row: 0, col: 0 }]
    await new Promise((r) => setTimeout(r, 500))
    expect(changed(port)).toBe(false)
    expect(told).toEqual([[true, true]])
    port.held = []
    await change
    expect(changed(port)).toBe(true)
    expect(told).toEqual([[true, true], [false, true]])
    expect((await kb.profiles()).current).toBe(2)
  })
  it('looks at the keys last, after the wait for the save', async () => {
    const { port, kb } = await demo()
    await kb.setSleep(5)
    port.sent = []
    await kb.setProfile(1)
    const at = port.sent.findIndex((d) => d[0] === 2 && d[1] === 3 && d[2] === 2)
    expect(port.sent.slice(at - 6, at).map((d) => bytes(d, 4))).toEqual([0, 1, 2, 3, 4, 5].map((row) => [4, 3, 3, row]))
  })
  it('does not rewrite a key while it is held, and does not wait for the others', async () => {
    const { port, kb } = await demo()
    const written = () => port.sent.filter((d) => d[0] === 3 && d[1] === 4).map((d) => bytes(d, 6).slice(2))
    port.held = [{ row: 3, col: 1 }]
    await kb.setKeyCode(0, { row: 3, col: 2 }, 5)
    const change = kb.setKeyCode(0, { row: 3, col: 1 }, 14)
    await new Promise((r) => setTimeout(r, 150))
    expect(written()).toEqual([[0, 3, 2, 5]])
    port.held = []
    await change
    expect(written()).toEqual([[0, 3, 2, 5], [0, 3, 1, 14]])
  })
  it.each([['adding', { kind: 'mt', codes: [14, 14], time: 200 }], ['removing', { kind: 'none' }]] as [string, c.Advanced][])('waits for the key before %s an advanced function', async (_, a) => {
    const { port, kb } = await demo()
    const written = () => port.sent.filter((d) => d[0] === 6 && d[1] === 2).map((d) => bytes(d, 4).slice(2))
    port.held = [{ row: 3, col: 1 }]
    await kb.setAdvanced({ row: 3, col: 2 }, a)
    const change = kb.setAdvanced({ row: 3, col: 1 }, a)
    await new Promise((r) => setTimeout(r, 150))
    expect(written()).toEqual([[3, 2]])
    port.held = []
    await change
    expect(written()).toEqual([[3, 2], [3, 1]])
  })
  it('waits until both keys of a pair are free at the same time, and never leaves half of it', async () => {
    const { port, kb } = await demo()
    const written = () => port.sent.filter((d) => d[0] === 6 && d[1] === 2).length
    const one = { row: 3, col: 1 }, two = { row: 2, col: 3 }
    port.held = [two]
    const change = kb.setAdvanced(one, { kind: 'socd', other: two, codes: [4, 7], time: 0, priority: 1 })
    await new Promise((r) => setTimeout(r, 100))
    expect(written()).toBe(0)
    port.held = [one]
    await new Promise((r) => setTimeout(r, 100))
    expect(written()).toBe(0)
    port.held = []
    await change
    expect(written()).toBe(2)
  })
  it('removes a pair while loading a profile only once both of its keys are free', async () => {
    const { port, kb } = await demo()
    const one = { row: 3, col: 1 }, two = { row: 3, col: 3 }
    const without = await createBackup(kb, 'Without')
    await kb.setAdvanced(one, { kind: 'socd', other: two, codes: [4, 7], time: 0, priority: 1 })
    port.sent = []
    const written = () => port.sent.filter((d) => d[0] === 6 && d[1] === 2).length
    port.held = [two]
    const load = restoreBackup(kb, without)
    await new Promise((r) => setTimeout(r, 200))
    expect(written()).toBe(0)
    port.held = []
    await load
    expect(written()).toBe(2)
  })
  it('writes nothing in another profile when Fn leaves the state of the key without an answer', async () => {
    const { port, kb } = await demo()
    await kb.moved()
    const send = port.sendReport.bind(port)
    let pressed = false
    port.sendReport = async (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      if (!pressed && q[0] === 4 && q[1] === 3) {
        pressed = true
        const { emit } = port
        // The keyboard does not announce the change.
        port.emit = () => {}
        port.pressProfileKey(1)
        port.emit = emit
      }
      return send(id, data)
    }
    const { write } = sameProfile(kb)
    await expect(write(() => kb.setKeyCode(0, { row: 3, col: 1 }, 14))).rejects.toThrow('Nothing was written')
    expect(pressed).toBe(true)
    expect(port.sent.some((d) => d[0] === 3 && d[1] === 4)).toBe(false)
  })
  it('stops waiting when the keyboard is closed', async () => {
    const { port, transport, kb } = await demo()
    port.held = [{ row: 3, col: 1 }]
    const change = kb.setProfile(2)
    await new Promise((r) => setTimeout(r, 50))
    await transport.close()
    await expect(change).rejects.toBeInstanceOf(ClosedError)
  })
})

describe('delayed saving in the keyboard', () => {
  it('waits for the save to finish before changing profile', async () => {
    const { kb, port } = await demo()
    const start = performance.now()
    await kb.setProfile(1)
    expect(performance.now() - start).toBeLessThan(200)
    await kb.setKeyCode(0, { row: 2, col: 1 }, 5)
    const written = performance.now()
    await kb.setProfile(0)
    expect(performance.now() - written).toBeGreaterThanOrEqual(SAVE_DELAY - 20)
    expect(Array.from(port.sent.findLast((p) => p[0] !== 1)!.slice(0, 4))).toEqual([2, 3, 2, 0])
  })
})
