import { afterEach, describe, expect, it } from 'vitest'
import { GAMEPAD_GROUPS, GROUPS, label } from '../protocol/keycodes'
import { AppError, LANGUAGES, errorText, pickLanguage, setLanguage, text, type Language } from './'
import { en } from './en'
import { fr } from './fr'

afterEach(() => setLanguage('en'))

describe('choice of the language', () => {
  it.each<[string | null, string[], Language]>([
    ['fr', ['en-US'], 'fr'], ['xx', ['fr-CA', 'en'], 'fr'], [null, ['de-DE', 'fr'], 'fr'], [null, ['de-DE'], 'en'], [null, [], 'en'], ['toString', [], 'en'],
  ])('saved %s, system %s: %s', (saved, system, expected) => expect(pickLanguage(saved, system)).toBe(expected))
})

/** Every text of a catalog, with its path. Functions are called with sample values. */
function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') return texts(value(2, 'x'), path)
  return Object.entries(value as object).flatMap(([k, v]) => texts(v, `${path}.${k}`))
}

describe('catalogs', () => {
  it('have the same entries, none of them empty', () => {
    const [a, b] = [texts(en), texts(fr)]
    expect(b.map(([path]) => path)).toEqual(a.map(([path]) => path))
    expect([...a, ...b].filter(([, t]) => !t.trim())).toEqual([])
  })
  it.each(LANGUAGES)('$name: every key offered has a name', ({ value }) => {
    setLanguage(value)
    const codes = [...GROUPS, ...GAMEPAD_GROUPS].flatMap((g) => g.codes)
    expect(codes.filter((c) => label(c).startsWith('0x') || label(c) === text().unknownKey)).toEqual([])
  })
  it('writes plurals the way each language does', () => {
    expect([0, 1, 2].map(en.sense.selected)).toEqual(['0 keys selected', '1 key selected', '2 keys selected'])
    expect([0, 1, 2].map(fr.sense.selected)).toEqual(['0 touche sélectionnée', '1 touche sélectionnée', '2 touches sélectionnées'])
  })
})

it('translates an error when it is shown, not when it happens', () => {
  const error = new AppError((m) => m.errors.unplugged)
  expect([error.message, errorText(error)]).toEqual(['Keyboard unplugged.', 'Keyboard unplugged.'])
  setLanguage('fr')
  expect(errorText(error)).toBe('Clavier débranché.')
  expect(errorText(new Error('raw'))).toBe('raw')
})
