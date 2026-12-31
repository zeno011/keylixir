import { describe, expect, it } from 'vitest'
import { changes, common } from './common'
import type { Performance } from '../protocol/codec'

const perf = (p: Partial<Performance> = {}): Performance => ({
  mode: 0, press: 1.2, release: 1.2, rtFirst: 0.6, rtPress: 0.3, rtRelease: 0.3, deadTop: 0.1, deadBottom: 0.1,
  axis: 0, calibrated: 1, axisId: 0, axisRange: 3400, axisCoefficient: 0, ...p,
})

describe('a setting of several keys', () => {
  it('is the same on one key, and on keys that agree', () => {
    expect(common([perf()], 'press')).toEqual({ same: 1.2 })
    expect(common([perf(), perf({ deadTop: 0 })], 'press')).toEqual({ same: 1.2 })
    expect(common([perf({ deadTop: 0 }), perf({ deadTop: 0 })], 'deadTop')).toEqual({ same: 0 })
  })
  it('gives its two ends when the keys differ, whatever their order', () => {
    for (const presses of [[0.5, 1.2, 0.8], [1.2, 0.8, 0.5]]) expect(common(presses.map((press) => perf({ press })), 'press')).toEqual({ from: 0.5, to: 1.2 })
    expect(common([perf(), perf({ mode: 1 })], 'mode')).toEqual({ from: 0, to: 1 })
  })
})

describe('a change', () => {
  it('is only written to the keys that do not have it yet', () => {
    expect(changes(perf(), { press: 1.2, release: 1.2 })).toBe(false)
    expect(changes(perf({ release: 1 }), { press: 1.2, release: 1.2 })).toBe(true)
    expect(changes(perf(), { mode: 1 })).toBe(true)
    expect(changes(perf(), {})).toBe(false)
  })
})
