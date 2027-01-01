import { describe, expect, it, vi } from 'vitest'
import * as c from './codec'
import { bytes, demo } from './protocol.setup'
import { repeatOf, type Repeat } from './repeat'
import { TimeoutError } from './transport'

/** An answer full of zeros: enough for the values to be valid. */
const zeros = new Uint8Array(c.REPORT_SIZE)
type Commands = Partial<Record<Repeat, Record<string, Uint8Array | Uint8Array[]>>>
const COMMANDS: Commands = {
  read: {
    getDeviceInfo: c.getDeviceInfo(), getSystem: c.getSystem(), getReportRates: c.getReportRates(), getReportRate: c.getReportRate(),
    getProfileCount: c.getProfileCount(), getProfile: c.getProfile(), getProfileName: c.getProfileName(1), getRtPrecision: c.getRtPrecision(),
    getLightingSleep: c.getLightingSleep(), getMacroSpace: c.getMacroSpace(), getShakeOptimization: c.getShakeOptimization(),
    getDoubleLighting: c.getDoubleLighting(), getSpaceLeds: c.getSpaceLeds(), getLightingAreas: c.getLightingAreas(), getKeyShapes: c.getKeyShapes(1),
    getKeyRow: c.getKeyRow(1, 1), getDefaultKeyRow: c.getDefaultKeyRow('MAC', 1, 1), getPerformance: c.getPerformance(1, 1), getLive: c.getLive(3, 1),
    getLighting: c.getLighting(1), getPalette: c.getPalette(1), getColorCorrection: c.getColorCorrection(1), getCustomColors: c.getCustomColors(1, 1),
    getAdvanced: c.getAdvanced(1, 1), getMacroMode: c.getMacroMode(1), getMacroData: c.getMacroData(1, 1), getGamepad: c.getGamepad(),
  },
  setting: {
    setSystem: c.setSystem('WIN'), setReportRate: c.setReportRate(0), setProfile: c.setProfile(0), setProfileName: c.setProfileName(0, 'x'),
    setCalibration: [c.setCalibration(true), c.setCalibration(false)], setGamepad: c.setGamepad(0),
  },
  profile: {
    setLightingSleep: c.setLightingSleep(1), setShakeOptimization: c.setShakeOptimization(true), setKeyCode: c.setKeyCode(0, 0, 0, 4),
    setPerformance: c.setPerformance(0, 0, c.parsePerformance(zeros)), setLighting: c.setLighting(0, c.parseLighting(zeros)),
    setPalette: c.setPalette(0, Array(8).fill({ r: 0, g: 0, b: 0, h: 0 })), setColorCorrection: c.setColorCorrection(0, { r: 1, g: 1, b: 1 }),
    setCustomColors: c.setCustomColors(0, 0, []), setAdvanced: c.setAdvanced(0, 0, { kind: 'none' }),
    setMacroMode: c.setMacroMode(0, c.parseMacroMode(zeros)), setMacroData: c.setMacroData(0, 0, []),
  },
  once: { factoryReset: c.factoryReset() },
}

describe('what may be sent again', () => {
  it('is decided for every command of the app', () => {
    const all = Object.values(COMMANDS).flatMap((group) => Object.keys(group))
    // A new command must be added here, and to repeat.ts.
    expect(all.sort()).toEqual(Object.keys(c).filter((name) => /^(get|set)[A-Z]|^factoryReset$/.test(name)).sort())
    for (const [repeat, group] of Object.entries(COMMANDS))
      for (const [name, command] of Object.entries(group)) for (const p of [command].flat()) expect([name, repeatOf(p)]).toEqual([name, repeat])
  })
  it('does not include an unknown command', () => {
    for (const p of [[9, 9], [2, 3, 9], [2, 4, 0], [2, 99]]) expect(repeatOf(c.packet(...p))).toBe('once')
  })
})

/** A simulated keyboard that does what `lost` matches, but whose answer is lost `times` times. `then` runs right after. */
async function losing(lost: (d: Uint8Array) => boolean, times = 1, then = () => {}) {
  const all = await demo()
  const { port } = all
  const send = port.sendReport.bind(port), emit = port.emit.bind(port)
  let left = times
  port.sendReport = async (id, data) => {
    const q = new Uint8Array(data as ArrayBuffer)
    if (!lost(q) || left <= 0) return send(id, data)
    left--
    port.emit = () => {}
    await send(id, data)
    // The answer comes in a microtask.
    await new Promise((r) => setTimeout(r))
    port.emit = emit
    then()
  }
  const sent = (...first: number[]) => port.sent.filter((d) => bytes(d, first.length).join() === first.join()).length
  return { ...all, sent }
}
const starts = (...first: number[]) => (d: Uint8Array) => first.every((b, i) => d[i] === b)

describe('an answer lost after the keyboard did what it was asked', () => {
  it('to a reading: asked again, three times at most', async () => {
    const { kb, sent } = await losing(starts(1, 2), 2)
    expect((await kb.info()).boardId).toBe('deadbeef')
    expect(sent(1, 2)).toBe(3)
    const silent = await losing(starts(1, 2), 3)
    await expect(silent.kb.info()).rejects.toThrow(TimeoutError)
    expect(silent.sent(1, 2)).toBe(3)
  })
  it('to a setting of the whole keyboard: sent again, with the same result', async () => {
    const { kb, sent } = await losing(starts(2, 3, 2))
    await kb.setProfile(2)
    expect(sent(2, 3, 2)).toBe(2)
    expect((await kb.profiles()).current).toBe(2)
    const named = await losing(starts(2, 3, 4))
    await named.kb.renameProfile(3, 'Other')
    expect(named.sent(2, 3, 4)).toBe(2)
    expect((await named.kb.profiles()).names[3]).toBe('Other')
  })
  it('to the end of the calibration: sent again, also when a guard refuses everything', async () => {
    const { kb, sent } = await losing(starts(2, 6, 1))
    const guard = vi.fn(() => { throw new Error('refused') })
    await kb.guarded(guard, () => kb.setCalibration(false))
    expect(sent(2, 6, 1)).toBe(2)
    expect(guard).not.toHaveBeenCalled()
  })
  it.each([true, false])('to a write in the active profile: sent again after that profile was read (guarded: %s)', async (guarded) => {
    const { kb, port, sent } = await losing(starts(3, 4))
    const write = () => kb.setKeyCode(0, { row: 0, col: 2 } as never, 9)
    await (guarded ? kb.guarded(() => {}, write) : write())
    expect(sent(3, 4)).toBe(2)
    const order = port.sent.map((d) => bytes(d, 3).join()).filter((x) => x === '2,3,1' || x.startsWith('3,4'))
    expect(order).toEqual(['3,4,0', '2,3,1', '3,4,0'])
    expect((await kb.layerCodes())[0][0][2]).toBe(9)
  })
  it('to a write in the active profile: not sent again once Fn has changed it, even without a word', async () => {
    const all = await losing(starts(3, 4), 1, () => { (all.port as unknown as { profile: number }).profile = 1 })
    const { kb, sent } = all
    // The active profile is known, as in the app.
    await kb.profiles()
    await kb.setProfile(1)
    const other = (await kb.layerCodes())[0][0][2]
    await kb.setProfile(0)
    await expect(kb.setKeyCode(0, { row: 0, col: 2 } as never, 9)).rejects.toThrow('only a part was written')
    expect(sent(3, 4)).toBe(1)
    expect((await kb.layerCodes())[0][0][2]).toBe(other)
  })
  it('to a factory reset: never sent again, whatever is asked of the transport', async () => {
    const { transport, sent } = await losing(starts(2, 1))
    await expect(transport.request(c.factoryReset(), 3)).rejects.toThrow(TimeoutError)
    expect(sent(2, 1)).toBe(1)
  })
  it('to a write in the active profile: never sent again by the transport alone', async () => {
    const { transport, sent } = await losing(starts(3, 4))
    await expect(transport.request(c.setKeyCode(0, 0, 2, 9))).rejects.toThrow(TimeoutError)
    expect(sent(3, 4)).toBe(1)
  })
})
