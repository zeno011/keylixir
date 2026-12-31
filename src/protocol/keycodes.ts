/**
 * 16-bit codes of the keyboard. Below 0x100 they are HID usages, shown with the legends printed on
 * the French AZERTY keycaps. Names that depend on the language are in the catalogs (`keys`).
 */
import { text, type Messages } from '../i18n'

const LABELS: Record<number, string> = {
  4: 'Q', 5: 'B', 6: 'C', 7: 'D', 8: 'E', 9: 'F', 10: 'G', 11: 'H', 12: 'I', 13: 'J', 14: 'K', 15: 'L', 16: ', ?',
  17: 'N', 18: 'O', 19: 'P', 20: 'A', 21: 'R', 22: 'S', 23: 'T', 24: 'U', 25: 'V', 26: 'Z', 27: 'X', 28: 'Y', 29: 'W',
  30: '& 1', 31: 'é 2', 32: '" 3', 33: "' 4", 34: '( 5', 35: '- 6', 36: 'è 7', 37: '_ 8', 38: 'ç 9', 39: 'à 0',
  43: 'Tab', 45: ') °', 46: '= +', 47: '^ ¨', 48: '$ £',
  49: '* µ', 50: '# ~', 51: 'M', 52: 'ù %', 53: '²', 54: '; .', 55: ': /', 56: '! §',
  72: 'Pause', 79: '→', 80: '←', 81: '↓', 82: '↑', 84: 'Num /', 85: 'Num *', 86: 'Num -', 87: 'Num +',
  98: 'Num 0', 99: 'Num .', 100: '< >', 101: 'Menu', 102: 'Power', 103: 'Num =',
  224: 'Ctrl', 226: 'Alt', 227: 'Win', 230: 'Alt Gr',
  4434: 'Mission Control', 8425: 'Vol +', 8426: 'Vol -', 65282: 'Alt + Tab', 61697: 'Fn', 61698: 'Fn2', 61699: 'Fn3',
  // Xbox gamepad: no longer offered, but a key may already hold one of these buttons.
  21264: 'A', 21280: 'B', 21312: 'X', 21376: 'Y', 21008: 'Start', 21024: 'Select', 21252: 'Guide', 21249: 'LB', 21250: 'RB', 21504: 'LT', 21760: 'RT',
}
for (let i = 0; i < 12; i++) LABELS[58 + i] = `F${i + 1}`
for (let i = 0; i < 12; i++) LABELS[104 + i] = `F${i + 13}`
for (let i = 0; i < 9; i++) LABELS[89 + i] = `Num ${i + 1}`
export const MACRO_BASE = 62720
export const FACTORY_RESET = 61952
const TRANSPARENT = 1
for (let i = 0; i < 16; i++) LABELS[MACRO_BASE + i] = `Macro ${i + 1}`

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
/** The keys by kind, in the order of their AZERTY legends: the HID codes follow the places of the letters on a US keyboard. */
const BASIC = [
  [20, ...range(5, 15), 51, 17, 18, 19, 4, ...range(21, 25), 29, 27, 28, 26],
  range(30, 39),
  [16, 54, 55, 56, 45, 46, 47, 48, 49, 50, 52, 53, 100],
  [40, 41, 42, 43, 44, 76, 73],
  [80, 82, 81, 79, 74, 77, 75, 78],
  [224, 228, 225, 229, 226, 230, 227, 231, 57, 101, 70, 71, 72],
  [...range(58, 69), ...range(104, 115)],
  [83, 98, ...range(89, 97), 99, 88, 87, 86, 85, 84, 103],
]

interface Group {
  id: keyof Messages['groups']
  codes: number[]
  /** The same codes, in small groups. */
  parts?: number[][]
}
/**
 * What a key can be given. Left out, but still named for a key that already holds them: Calibrate (61955), which could leave the
 * keyboard silent; Mac mode (61954) and Mission Control (4434), of no use on Windows; Lock Win (61961), which seemed to do nothing.
 */
export const GROUPS: Group[] = [
  { id: 'basic', codes: BASIC.flat(), parts: BASIC },
  { id: 'special', codes: [0, 1, 61696, 61697, 61698, 61699] },
  { id: 'media', codes: [8303, 8304, 8373, 8374, 8375, 8397, 8418, 8425, 8426, 8579, 8586, 8594, 8596, 8739, 8740, 8737] },
  { id: 'system', codes: [6187, 4905, 6151, 6152, 6165, 65282] },
  { id: 'mouse', codes: [16384, 16640, 16896, 17152, 17408, 17664, 17920, 18176, 18432, 18688, 18945, 19201] },
  { id: 'light', codes: [...range(62208, 62216), ...range(62224, 62232)] },
  { id: 'control', codes: [FACTORY_RESET, 61953, 61957, 61958, 61959, 61960] },
  { id: 'macro', codes: range(MACRO_BASE, MACRO_BASE + 15) },
]
export const GAMEPAD_GROUPS: Group[] = [
  { id: 'classic', codes: [49153, 49154, 49156, 49160, 49168, 49184, 49216, 49280, 49409, 49410, 49412, 49416, 54017, 54021, 54023, 54019, 52992, 52993, 52994, 52995, 52736, 49664, 49665, 50176, 50177, 50688, 50689, 51200, 51201, 51712, 51713, 52224, 52225] },
]

/** What can be given to a key of this layer, on a keyboard with this number of macros. */
export const offered = ({ layer, macros, gamepad }: { layer: number; macros: number; gamepad: boolean }): Group[] =>
  [...GROUPS, ...(gamepad ? GAMEPAD_GROUPS : [])].map((g) =>
    // The main layer has none below.
    g.id === 'special' && !layer ? { ...g, codes: g.codes.filter((c) => c !== TRANSPARENT) }
    : g.id === 'macro' ? { ...g, codes: g.codes.slice(0, macros) } : g)
/** What a key does on a layer: a transparent one takes the action of the layer below, which may be transparent too. */
export function acting(codes: number[], layer: number): number {
  while (layer && codes[layer] === TRANSPARENT) layer--
  return codes[layer]
}
/** A macro that this keyboard does not have: earlier versions offered 16 of them. */
export const isMissingMacro = (code: number, macros: number) => code >= MACRO_BASE + macros && code < MACRO_BASE + 16

/** Combination: 0x1000 | modifiers << 8 | key. `code` is the modifier key itself, for its name. */
export const MODIFIERS = [{ bit: 1, code: 224 }, { bit: 2, code: 225 }, { bit: 4, code: 226 }, { bit: 8, code: 227 }]
export const combo = (mods: number, key: number) => 0x1000 | (mods << 8) | key
/** Fn keys of a layer: changing one also affects the layers above. */
export const isLayerKey = (code: number) => code >= 61696 && code <= 61699

const hex = (code: number) => `0x${code.toString(16).toUpperCase().padStart(4, '0')}`
const named = (code: number): string | undefined => text().keys[code] ?? LABELS[code]

export function label(code: number): string {
  const name = named(code)
  if (name) return name
  if (code > 0x1000 && code < 0x2000) {
    const mods = MODIFIERS.filter((m) => (code >> 8) & m.bit).map((m) => named(m.code))
    return [...mods, named(code & 255) ?? `#${code & 255}`].join(' + ')
  }
  // Factory codes absent from the website and the manual; those tried (Fn + Z, Fn + Space) do nothing.
  return code >= 0xf000 ? text().unknownKey : hex(code)
}

/** Details shown on hover. */
export function describe(code: number): string {
  if (code === FACTORY_RESET) return text().factoryResetKey
  return code >= 0xf000 && !named(code) ? `${label(code)} (${hex(code)})` : label(code)
}

/** `KeyboardEvent.code` (physical position) to HID usage, to record macros. */
const DOM: Record<string, number> = {
  Enter: 40, Escape: 41, Backspace: 42, Tab: 43, Space: 44, Minus: 45, Equal: 46, BracketLeft: 47, BracketRight: 48,
  Backslash: 49, Semicolon: 51, Quote: 52, Backquote: 53, Comma: 54, Period: 55, Slash: 56, CapsLock: 57,
  PrintScreen: 70, ScrollLock: 71, Pause: 72, Insert: 73, Home: 74, PageUp: 75, Delete: 76, End: 77, PageDown: 78,
  ArrowRight: 79, ArrowLeft: 80, ArrowDown: 81, ArrowUp: 82, NumLock: 83, NumpadDivide: 84, NumpadMultiply: 85,
  NumpadSubtract: 86, NumpadAdd: 87, NumpadEnter: 88, Numpad0: 98, NumpadDecimal: 99, IntlBackslash: 100, ContextMenu: 101,
  ControlLeft: 224, ShiftLeft: 225, AltLeft: 226, MetaLeft: 227, ControlRight: 228, ShiftRight: 229, AltRight: 230, MetaRight: 231,
}
export function fromDomCode(code: string): number | undefined {
  if (/^Key[A-Z]$/.test(code)) return code.charCodeAt(3) - 65 + 4
  if (/^Digit[0-9]$/.test(code)) return code[5] === '0' ? 39 : 29 + Number(code[5])
  if (/^Numpad[1-9]$/.test(code)) return 88 + Number(code[6])
  const f = /^F(\d+)$/.exec(code)
  if (f) return Number(f[1]) <= 12 ? 57 + Number(f[1]) : 91 + Number(f[1])
  return DOM[code]
}
