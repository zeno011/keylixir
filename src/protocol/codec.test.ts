import { describe, expect, it } from 'vitest'
import * as c from './codec'
import { createBackup } from './backup'
import { bytes, demo } from './protocol.setup'
import { isIdentity } from './transport'

describe('reports, compared byte by byte with the official software', () => {
  it('performance: little-endian distances in µm, calibration at 0', () => {
    const p: c.Performance = {
      mode: 1, press: 1.2, release: 1, rtFirst: 0.5, rtPress: 0.3, rtRelease: 0.005, deadTop: 0.1, deadBottom: 0,
      axis: 3, calibrated: 2, axisId: 258, axisRange: 3400, axisCoefficient: 7,
    }
    expect(bytes(c.setPerformance(2, 5, p), 27)).toEqual([
      4, 2, 2, 5, 1, 0xb0, 4, 0xe8, 3, 0xf4, 1, 0x2c, 1, 5, 0, 100, 0, 0, 0, 3, 0, 2, 1, 0x48, 0x0d, 7, 0,
    ])
    expect(c.parsePerformance(c.setPerformance(2, 5, p))).toEqual({ ...p, calibrated: 0 })
  })
  it('SOCD: two mirrored reports', () => {
    const [a, b] = c.setAdvanced(3, 1, { kind: 'socd', other: { row: 3, col: 3 }, codes: [4, 7], time: 10, priority: 1 })
    expect(bytes(a, 14)).toEqual([6, 2, 3, 1, 6, 3, 3, 4, 0, 7, 0, 10, 0, 1])
    expect(bytes(b, 14)).toEqual([6, 2, 3, 3, 6, 3, 1, 7, 0, 4, 0, 10, 0, 2])
  })
  it.each<c.Advanced>([
    { kind: 'none' },
    { kind: 'dks', codes: [4, 5, 0, 7], phases: [1, 24, 0, 255], depths: [1.5, 3] },
    { kind: 'mpt', codes: [4, 5, 6], depths: [0.5, 1.5, 3] },
    { kind: 'mt', codes: [4, 5], time: 200 },
    { kind: 'tgl', code: 4, time: 300 },
    { kind: 'end', codes: [4, 5], time: 20 },
    { kind: 'rs', other: { row: 1, col: 2 }, codes: [4, 5], time: 0 },
  ])('round trip of $kind', (a) => expect(c.parseAdvanced(c.setAdvanced(1, 1, a)[0])).toEqual(a))
  it('macro: bit 15 of the high word means pressed', () => {
    const data = [{ down: true, delay: 300, code: 4 }, { down: false, delay: 0, code: 4 }]
    expect(bytes(c.setMacroData(2, 0, data), 12)).toEqual([7, 4, 2, 0, 4, 0, 0x2c, 0x81, 4, 0, 0, 0])
    expect(c.parseMacroData(c.setMacroData(2, 0, data)).slice(0, 2)).toEqual(data)
  })
  it('lighting, and colours as B, G, R', () => {
    expect(bytes(c.setLighting(0, { power: 1, mode: 4, brightness: 80, speed: 50, direction: 1, colorIndex: 2 }), 10))
      .toEqual([5, 2, 0, 0, 1, 4, 80, 50, 1, 2])
    expect(bytes(c.setCustomColors(0, 0, [{ r: 1, g: 2, b: 3, custom: true }]), 8)).toEqual([5, 4, 0, 0, 3, 2, 1, 255])
  })
  it('profile name: 32 bytes without cutting a character', () => {
    expect(c.parseProfileName(c.setProfileName(0, 'é'.repeat(20)))).toBe('é'.repeat(16))
    expect(c.parseProfileName(c.setProfileName(0, 'a' + '😀'.repeat(10)))).toBe('a' + '😀'.repeat(7))
  })
  it('shape of the keys', () => {
    const d = c.packet(3, 5, 1, ...c.u16((4 << 11) | (5 << 4) | 2))
    expect(c.parseKeyShapes(d)[0]).toEqual({ row: 1, col: 1.25, ratio: 2 })
  })
  it('refuses an out of range value instead of truncating it', () => {
    expect(() => c.setKeyCode(0, 0, 0, 70000)).toThrow(RangeError)
    expect(() => c.setMacroData(0, 0, [{ down: true, delay: 40000, code: 4 }])).toThrow(RangeError)
  })
  it('reads the two systems, and takes no other value for one of them', () => {
    const answer = (value: number) => c.packet(2, 4, 1, value)
    expect(c.parseSystem(answer(0))).toBe('WIN')
    expect(c.parseSystem(answer(1))).toBe('MAC')
    for (let value = 2; value < 256; value++) expect(() => c.parseSystem(answer(value))).toThrow(`Invalid system: ${value}`)
  })
  it('refuses a profile, rate, system, layer, key or priority that does not exist', async () => {
    const { port, kb } = await demo()
    for (const i of [-1, 4, 1.5, NaN]) await expect(kb.setProfile(i)).rejects.toThrow('Invalid profile')
    for (const r of [-1, 7, 0.5]) await expect(kb.setReportRate(r)).rejects.toThrow('Invalid polling rate')
    await expect(kb.setSystem('LINUX' as c.System)).rejects.toThrow('Invalid system')
    expect(port.sent).toHaveLength(0)
    expect(() => c.setProfileName(4, 'x')).toThrow('Invalid profile')
    expect(() => c.setKeyCode(4, 0, 0, 4)).toThrow('Invalid layer')
    expect(() => c.setKeyCode(0, 6, 0, 4)).toThrow('Invalid row')
    expect(() => c.setAdvanced(0, 21, { kind: 'none' })).toThrow('Invalid column')
    const pair = { kind: 'socd', other: { row: 3, col: 3 }, codes: [4, 7], time: 0 } as const
    expect(() => c.setAdvanced(3, 1, { ...pair, codes: [4, 7], priority: 9 })).toThrow('Invalid SOCD priority')
    expect(() => c.setAdvanced(3, 1, { ...pair, codes: [4, 7], other: { row: 6, col: 0 }, priority: 1 })).toThrow('Invalid row')
  })
  it('shows a profile with an unknown value, but does not make a backup that would be refused later', async () => {
    const { port, kb } = await demo()
    const answer = c.setAdvanced(3, 1, { kind: 'socd', other: { row: 3, col: 3 }, codes: [4, 7], time: 0, priority: 1 })[0]
    answer[13] = 9
    await port.sendReport(0, new Uint8Array(answer))
    expect((await kb.keys()).find((k) => k.row === 3 && k.col === 1)!.advanced).toMatchObject({ kind: 'socd', priority: 9 })
    await expect(createBackup(kb, 'x')).rejects.toThrow('the advanced function of Q has a setting')
    // Choosing a priority again, or removing the function, is enough.
    await kb.setAdvanced({ row: 3, col: 1 }, { kind: 'none' })
    expect((await createBackup(kb, 'x')).profile).toBe('x')
  })
})

it('refuses to read a place that does not exist', () => {
  const wrong: Record<string, () => unknown> = {
    'row of shapes': () => c.getKeyShapes(c.ROWS), 'layer': () => c.getKeyRow(c.LAYERS, 0), 'row': () => c.getKeyRow(0, c.ROWS),
    // It would have asked for the keys of the other system.
    'default layer': () => c.getDefaultKeyRow('WIN', 16, 0), 'default row': () => c.getDefaultKeyRow('WIN', 0, c.ROWS),
    'sensitivity': () => c.getPerformance(0, c.COLS), 'advanced function': () => c.getAdvanced(c.ROWS, 0), 'live': () => c.getLive(c.Live.Travel, c.ROWS),
    'name of a profile': () => c.getProfileName(c.PROFILES),
  }
  const accepted = Object.keys(wrong).filter((name) => {
    try {
      return wrong[name]()
    } catch (e) {
      return !(e instanceof RangeError)
    }
  })
  expect(accepted).toEqual([])
})

describe('gamepad mode', () => {
  it('reads the USB identities the keyboard announces', () => {
    const d = new Uint8Array(64)
    d.set([16, 1, 131, 1, 0xa6, 0x1c, 0x08, 0x2c, 0xe3, 0x31, 0x20, 0x13])
    const pad = c.parseGamepad(d)
    expect(pad).toMatchObject({ xbox: true, classic: true, enabled: true, mode: 1, xboxId: [0x1ca6, 0x2c08], classicId: [0x31e3, 0x1320] })
    expect(isIdentity(...pad.xboxId) && isIdentity(...pad.classicId)).toBe(true)
    expect(isIdentity(0x31e3, 0x3925)).toBe(false)
  })
})
