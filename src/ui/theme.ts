import { useSyncExternalStore } from 'react'

/*
 * Colours of the app: those of the liquid, and a tint for its greys. The first theme is the one of the style sheet, the others
 * replace its variables on the page. The keyboard drawn on screen, the profiles and the warnings keep their own colours.
 */

const KEY = 'keylixir-theme'

/** `from` and `to` are the two ends of the liquid, `grey` the hue and the saturation of the backgrounds, `glow` where the lights of the welcome page start and how far they go, in degrees, and their saturation. */
export const THEMES = {
  elixir: { from: '#9fe5fb', to: '#c8b7fb' },
  abyss: { from: '#8fdcff', to: '#8fb0ff', grey: [221, 30], glow: [195, 35] },
  absinthe: { from: '#d3f59a', to: '#7fe3b5', grey: [155, 17], glow: [85, 75] },
  amber: { from: '#ffe08a', to: '#ffb27a', grey: [30, 15], glow: [48, -28] },
  rose: { from: '#ffc2dd', to: '#d9b0ff', grey: [312, 14], glow: [335, -60] },
  mercury: { from: '#d0d8e3', to: '#9ba9bd', grey: [0, 0], glow: [215, 0, 14] },
  lagoon: { from: '#8ff2de', to: '#79cdf0', grey: [186, 24], glow: [165, 35] },
  aurora: { from: '#9af7b8', to: '#bcb0ff', grey: [240, 18], glow: [145, 115] },
  citrus: { from: '#f8f08c', to: '#aee67a', grey: [68, 13], glow: [58, 40] },
  nectar: { from: '#ffd09a', to: '#ff9fcb', grey: [345, 13], glow: [30, -60] },
  grenadine: { from: '#ffb3a6', to: '#ff8fa0', grey: [2, 17], glow: [10, -22] },
  amethyst: { from: '#dcc2ff', to: '#a8a0ff', grey: [265, 22], glow: [280, -35] },
} as const satisfies Record<string, { from: string; to: string; grey?: readonly [number, number]; glow?: readonly [number, number, number?] }>
export type Theme = keyof typeof THEMES
export const THEME_IDS = Object.keys(THEMES) as Theme[]

/** Greys of the style sheet that take the tint. */
export const GREYS = { '--bg': '#15171b', '--panel': '#1d2025', '--pop': '#282c34', '--cap': '#2b2f36', '--line': '#383d46', '--over': '#383e48' }
/** The grey shapes are drawings, which cannot read a variable: their colour is replaced in their text. */
export const SHADES = { '--shade': '2d323a', '--shade-over': '383e48' }

/** The same lightness in another tint. */
export function tint(grey: string, theme: Theme): string {
  const look = THEMES[theme]
  if (!('grey' in look)) return grey
  const [hue, saturation] = look.grey
  const parts = [1, 3, 5].map((i) => parseInt(grey.slice(i, i + 2), 16) / 255)
  const light = (Math.max(...parts) + Math.min(...parts)) / 2
  const reach = (saturation / 100) * Math.min(light, 1 - light)
  return `#${[0, 8, 4].map((n) => {
    const k = (n + hue / 30) % 12
    return Math.round(255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }).join('')}`
}

let current: Theme = 'elixir'
const watchers = new Set<() => void>()

function show(theme: Theme) {
  current = theme
  const { style } = document.documentElement
  const names = ['--accent', '--liquid-a', '--liquid-b', '--wave-a', '--wave-b', '--held', '--glow', '--glow-span', '--glow-tone', ...Object.keys(GREYS), ...Object.keys(SHADES)]
  for (const name of names) style.removeProperty(name)
  const look = THEMES[theme]
  if ('grey' in look) {
    for (const name of ['--accent', '--liquid-a', '--wave-a']) style.setProperty(name, look.from)
    for (const name of ['--liquid-b', '--wave-b']) style.setProperty(name, look.to)
    style.setProperty('--held', `color-mix(in srgb, ${look.to} 60%, #1c2c45)`)
    style.setProperty('--glow', String(look.glow[0]))
    style.setProperty('--glow-span', String(look.glow[1]))
    if (look.glow.length > 2) style.setProperty('--glow-tone', `${look.glow[2]}%`)
    for (const [name, grey] of Object.entries(GREYS)) style.setProperty(name, tint(grey, theme))
    const sheet = getComputedStyle(document.documentElement)
    for (const [name, grey] of Object.entries(SHADES)) style.setProperty(name, sheet.getPropertyValue(name).replaceAll(grey, tint(`#${grey}`, theme).slice(1)))
  }
  for (const tell of watchers) tell()
}

/** To be called once, before the first page is drawn. */
export function followTheme() {
  const kept = localStorage.getItem(KEY)
  show(THEME_IDS.find((id) => id === kept) ?? 'elixir')
}

/** Kept on this PC. */
export function setTheme(theme: Theme) {
  if (theme === 'elixir') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, theme)
  show(theme)
}

const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => { watchers.delete(tell) }
}
export const useTheme = () => useSyncExternalStore(watch, () => current)
