/* Colours written as "#rrggbb", and the ink that can be read on them. */

export const hex = (c: { r: number; g: number; b: number }) => `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
export const fromHex = (h: string) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) })
export const inkOn = (c: { r: number; g: number; b: number }) => (c.r * 299 + c.g * 587 + c.b * 114 > 128000 ? '#15171b' : '#ffffff')
