import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GREYS, SHADES, THEMES, THEME_IDS, tint } from '../src/ui/theme'

const sheet = readFileSync('src/styles.css', 'utf8')
const light = (colour: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

it('replaces colours that are in the style sheet', () => {
  for (const [name, grey] of Object.entries(GREYS)) expect(sheet).toContain(`${name}: ${grey};`)
  for (const [name, grey] of Object.entries(SHADES)) expect(sheet.split('\n').find((line) => line.includes(` ${name}: `))).toContain(`%23${grey}`)
  expect(sheet).toContain(`--liquid-a: ${THEMES.elixir.from}; --liquid-b: ${THEMES.elixir.to};`)
})

describe.each(THEME_IDS)('theme %s', (id) => {
  it('stays readable', () => {
    for (const liquid of [THEMES[id].from, THEMES[id].to]) expect(contrast('#0c1420', liquid)).toBeGreaterThan(7)
    for (const ground of [...Object.values(GREYS).slice(0, 3), `#${SHADES['--shade']}`]) {
      for (const text of ['#eceef1', '#a2a9b4', THEMES[id].from]) expect(contrast(text, tint(ground, id)), `${text} on ${ground}`).toBeGreaterThan(4.5)
    }
  })
})
