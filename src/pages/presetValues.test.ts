import { describe, expect, it } from 'vitest'
import { BUILT_IN, fitted, isOn, parsePresets, valuesOf, type Values } from './presetValues'
import type { Performance } from '../protocol/codec'

const perf = (p: Partial<Performance> = {}): Performance => ({
  mode: 0, press: 1.5, release: 1.5, rtFirst: 0.6, rtPress: 0.4, rtRelease: 0.4, deadTop: 0, deadBottom: 0,
  axis: 2, calibrated: 1, axisId: 7, axisRange: 3400, axisCoefficient: 9, ...p,
})

describe('a preset', () => {
  it('only changes what it holds, never the switch nor the calibration', () => {
    expect(fitted(BUILT_IN.typing, perf(), 0.01)).toEqual({ mode: 0, press: 2, release: 2, deadTop: 0.1, deadBottom: 0.1 })
    expect(fitted(BUILT_IN.rapid, perf(), 0.01)).toEqual({ mode: 1, rtFirst: 1.2, rtPress: 0.3, rtRelease: 0.3, deadTop: 0.1, deadBottom: 0.1 })
  })
  it('stops at the travel of each key, and at the precision of the keyboard', () => {
    const deep: Values = { mode: 0, press: 3.8, rtPress: 0, deadTop: 2 }
    expect(fitted(deep, perf({ axisRange: 4000 }), 0.01)).toMatchObject({ press: 3.8, rtPress: 0.01, deadTop: 1 })
    expect(fitted(deep, perf({ axisRange: 3000 }), 0.01).press).toBe(3)
    // Unknown travel.
    expect(fitted(deep, perf({ axisRange: 0 }), 0.01).press).toBe(3.4)
    expect(fitted({ mode: 0, press: 1.234 }, perf(), 0.1).press).toBe(1.2)
  })
  it('is on once every key is as it sets it', () => {
    const set = { ...perf(), ...fitted(BUILT_IN.gaming, perf(), 0.01) }
    expect(isOn(BUILT_IN.gaming, [set, set], 0.01)).toBe(true)
    expect(isOn(BUILT_IN.gaming, [set, perf()], 0.01)).toBe(false)
    expect(isOn(BUILT_IN.gaming, [], 0.01)).toBe(false)
  })
  it('is made from keys that agree', () => {
    const values = { mode: 0, press: 1.5, rtFirst: 0.6, rtPress: 0.4, rtRelease: 0.4, deadTop: 0, deadBottom: 0 }
    expect(valuesOf([perf(), perf({ axisId: 1 })])).toEqual(values)
    expect(valuesOf([perf(), perf({ deadTop: 0.2 })])).toBeNull()
    expect(valuesOf([])).toBeNull()
  })
})

describe('the presets kept on the PC', () => {
  const good = { id: 'a', name: 'Mine', values: { mode: 1, rtPress: 0.2 } }
  it('come back, without those that are damaged', () => {
    const bad = [null, 3, { id: 'b' }, { ...good, name: ' ' }, { ...good, values: { mode: 2 } }, { ...good, values: { mode: 0, press: 'x' } }, { ...good, values: { mode: 0, press: -1 } }]
    expect(parsePresets(JSON.stringify([bad[0], good, ...bad]))).toEqual([good])
    // Nothing else than its values can reach a key.
    expect(parsePresets(JSON.stringify([{ ...good, values: { ...good.values, axisId: 3 } }]))).toEqual([good])
  })
  it('are none when the text cannot be read', () => {
    for (const text of [null, '{ half', '{}', 'null']) expect(parsePresets(text)).toEqual([])
  })
})
