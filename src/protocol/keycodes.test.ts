import { describe, expect, it } from 'vitest'
import { GROUPS, acting, combo, fromDomCode, describe as hint, isMissingMacro, label, offered } from './keycodes'
import { setLanguage } from '../i18n'

const at = (layer: number, macros = 4) => offered({ layer, macros, gamepad: false }).flatMap((g) => g.codes)

describe('what a key can be given', () => {
  it('the macros of this keyboard, and no other', () => {
    expect(at(0).filter((c) => c >= 62720 && c < 62736)).toEqual([62720, 62721, 62722, 62723])
    expect(at(0, 2).filter((c) => c >= 62720 && c < 62736)).toHaveLength(2)
    expect([62719, 62723, 62724, 62735, 62736].map((c) => isMissingMacro(c, 4))).toEqual([false, false, true, true, false])
  })
  it('nothing transparent on the main layer, which has none below', () => {
    expect([0, 1, 2, 3].map((layer) => at(layer).includes(1))).toEqual([false, true, true, true])
  })
  it('a transparent key takes the layer right below, not the main one', () => {
    expect([0, 1, 2, 3].map((layer) => acting([20, 5, 1, 1], layer))).toEqual([20, 5, 5, 5])
    expect([0, 1, 2, 3].map((layer) => acting([20, 1, 1, 6], layer))).toEqual([20, 20, 20, 6])
    expect(acting([1, 1, 1, 1], 3)).toBe(1)
  })
  it('not the actions that are dangerous or of no use, which keep their names', () => {
    const left = [61955, 61961, 61954, 4434]
    expect(left.filter((c) => at(1).includes(c))).toEqual([])
    expect(left.map(label)).toEqual(['Calibrate', 'Lock Win', 'Mac mode', 'Mission Control'])
    expect(at(0)).toContain(combo(8, 43))
    expect(label(combo(8, 43))).toBe('Task view')
  })
  it('every key of a keyboard once, letters in the order of their legends', () => {
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
    const { codes, parts } = GROUPS[0]
    expect([...codes].sort((a, b) => a - b)).toEqual([...range(4, 101), ...range(103, 115), ...range(224, 231)])
    expect(parts!.flat()).toEqual(codes)
    expect(parts![0].map(label).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  })
})

describe('key codes', () => {
  it('AZERTY labels, combinations, physical keys', () => {
    expect(label(20)).toBe('A')
    expect(label(combo(3, 6))).toBe('Ctrl + Shift + C')
    expect([65282, 8740, 8737].map(label)).toEqual(['Alt + Tab', 'Page back', 'Search'])
    expect(label(61963)).toBe('No known effect')
    expect(hint(61963)).toContain('0xF20B')
    expect(label(0x2300)).toBe('0x2300')
    setLanguage('fr')
    expect(label(combo(3, 6))).toBe('Ctrl + Maj + C')
    setLanguage('en')
    expect([fromDomCode('KeyA'), fromDomCode('Digit0'), fromDomCode('Digit1'), fromDomCode('F12'), fromDomCode('F13'), fromDomCode('Numpad9')])
      .toEqual([4, 39, 30, 69, 104, 97])
  })
})
