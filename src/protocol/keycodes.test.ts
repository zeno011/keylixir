import { describe, expect, it } from 'vitest'
import { combo, fromDomCode, describe as hint, label } from './keycodes'
import { setLanguage } from '../i18n'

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
