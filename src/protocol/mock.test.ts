import { describe, expect, it, vi } from 'vitest'
import { demo } from './protocol.setup'

/** What was measured on the real keyboard: see docs/PROTOCOL.md. An error here is invisible in every other test. */
describe('the simulated keyboard answers like the real one', () => {
  it('for the macros and the precision', async () => {
    const { kb } = await demo()
    expect(await kb.settings()).toMatchObject({ macros: 4, precision: 0.01 })
    const { macros, capacity } = await kb.macros()
    expect([macros.length, capacity]).toEqual([4, 112])
  })
  it('for the release point, which is not kept', async () => {
    const { kb } = await demo()
    const [k] = await kb.keys()
    await kb.setPerformance(k, { ...k.perf, press: 2, release: 1, rtRelease: 0.4 })
    expect((await kb.keys())[0].perf).toMatchObject({ press: 2, release: 2, rtRelease: 0.4 })
  })
  it('for the painted colours, which its four profiles share', async () => {
    const { kb } = await demo()
    const [area] = await kb.areas()
    await kb.setColors(area.index, (await kb.colors(area)).map((x, i) => (i === 2 ? { r: 1, g: 2, b: 3, custom: true } : x)))
    await kb.setProfile(1)
    expect((await kb.colors(area))[2]).toEqual({ r: 1, g: 2, b: 3, custom: true })
  })
  it('for Mac mode, which it leaves by itself', async () => {
    const { kb } = await demo()
    await kb.setSystem('MAC')
    expect((await kb.settings()).system).toBe('MAC')
    await vi.waitFor(async () => expect((await kb.settings()).system).toBe('WIN'))
  })
  it('for a factory reset: a late answer, the first profile, and three settings that stay', async () => {
    const { transport, kb } = await demo()
    const events: number[][] = []
    transport.onEvent = (d) => { events.push(Array.from(d.slice(0, 2))) }
    await kb.setSleep(30)
    await kb.setAntiGhost(false)
    await kb.renameProfile(0, 'Mine')
    await kb.setProfile(2)
    const start = performance.now()
    await kb.factoryReset()
    expect(performance.now() - start).toBeGreaterThan(300)
    expect(events).toContainEqual([16, 1])
    const { names, current } = await kb.profiles()
    expect([names[0], current]).toEqual(['Profile 1', 0])
    expect(await kb.settings()).toMatchObject({ sleep: 30, antiGhost: false })
  })
})
