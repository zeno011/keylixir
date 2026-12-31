import type { Performance } from '../protocol/codec'
import { DEFAULT_RANGE } from '../protocol/sizes'
import { changes } from './common'

const FIELDS = ['press', 'rtFirst', 'rtPress', 'rtRelease', 'deadTop', 'deadBottom'] as const
/** What a preset sets, in mm. What it leaves out stays as it is on the key. The calibration and the switch never belong to it. */
export type Values = Pick<Performance, 'mode'> & Partial<Pick<Performance, (typeof FIELDS)[number]>>
export interface Preset { id: string; name: string; values: Values }

/** Careful on purpose: very low values cause unwanted presses. */
export const BUILT_IN = {
  typing: { mode: 0, press: 2, deadTop: 0.1, deadBottom: 0.1 },
  gaming: { mode: 0, press: 1.2, deadTop: 0.1, deadBottom: 0.1 },
  rapid: { mode: 1, rtFirst: 1.2, rtPress: 0.3, rtRelease: 0.3, deadTop: 0.1, deadBottom: 0.1 },
} as const satisfies Record<string, Values>

/** The preset as this key can take it: each one has its own travel. `step` is the precision of the keyboard. */
export function fitted(values: Values, perf: Performance, step: number): Partial<Performance> {
  const travel = perf.axisRange ? perf.axisRange / 1000 : DEFAULT_RANGE
  const change: Partial<Performance> = { mode: values.mode }
  for (const field of FIELDS) {
    const wanted = values[field]
    if (wanted === undefined) continue
    const dead = field === 'deadTop' || field === 'deadBottom'
    change[field] = Number(Math.min(dead ? 1 : travel, Math.max(dead ? 0 : step, Math.round(wanted / step) * step)).toFixed(3))
  }
  // The keyboard keeps both the same.
  if (change.press !== undefined) change.release = change.press
  return change
}
/** Whether all these keys already are as the preset sets them. */
export const isOn = (values: Values, perfs: Performance[], step: number) => perfs.length > 0 && perfs.every((perf) => !changes(perf, fitted(values, perf, step)))

/** What a new preset takes from the keys. null when they do not all have the same values. */
export function valuesOf(perfs: Performance[]): Values | null {
  const [first] = perfs
  if (!first) return null
  const values: Values = { mode: first.mode === 1 ? 1 : 0 }
  for (const field of FIELDS) values[field] = first[field]
  return perfs.some((perf) => changes(perf, { ...values, mode: first.mode })) ? null : values
}

const isValues = (v: unknown): v is Values => {
  const values = v as Partial<Record<string, unknown>> | null
  return typeof values === 'object' && values !== null && (values.mode === 0 || values.mode === 1) &&
    FIELDS.every((field) => values[field] === undefined || (typeof values[field] === 'number' && values[field] >= 0 && values[field] <= 10))
}
/** The text may be damaged: a preset that cannot be read is left out, and the others stay. */
export function parsePresets(text: string | null): Preset[] {
  try {
    const all: unknown = JSON.parse(text ?? '[]')
    if (!Array.isArray(all)) return []
    return (all as (Partial<Preset> | null)[]).flatMap((p) => (typeof p?.id === 'string' && typeof p.name === 'string' && p.name.trim() && isValues(p.values)
      ? [{ id: p.id, name: p.name, values: Object.fromEntries((['mode', ...FIELDS] as const).flatMap((f) => (p.values![f] === undefined ? [] : [[f, p.values![f]]]))) as unknown as Values }] : []))
  } catch {
    return []
  }
}
