import { describe, expect, it } from 'vitest'
import { isDue, isNewer, parseKnown } from './updates'

describe('new versions', () => {
  it('compares numbers, not texts', () => {
    for (const [a, b] of [['0.12.10', '0.12.9'], ['0.13.0', '0.12.99'], ['1.0.0', '0.99.99']]) {
      expect(isNewer(a, b)).toBe(true)
      expect(isNewer(b, a)).toBe(false)
    }
    expect(isNewer('1.2.3', '1.2.3')).toBe(false)
  })
  it('asks once a day, also when the clock has gone back', () => {
    const known = { checked: 100_000_000, latest: '', told: '' }
    expect(isDue(known, 100_000_000 + 23 * 3600_000)).toBe(false)
    expect(isDue(known, 100_000_000 + 24 * 3600_000)).toBe(true)
    expect(isDue(known, 99_000_000)).toBe(true)
  })
  it('starts again from nothing when what was stored is damaged', () => {
    const nothing = { checked: 0, latest: '', told: '' }
    for (const text of [null, '', '{', 'null', '3', '{"checked":"x","latest":"<b>","told":4}']) expect(parseKnown(text)).toEqual(nothing)
    expect(parseKnown('{"checked":5,"latest":"1.2.3","told":"1.2.0"}')).toEqual({ checked: 5, latest: '1.2.3', told: '1.2.0' })
  })
})
