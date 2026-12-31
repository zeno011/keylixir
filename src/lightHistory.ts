import { Past, type Way } from './history'
import type { KeyColor } from './protocol/codec'
import type { AreaState } from './protocol/keyboard'

/** What the user can change in a lighting zone, each part being written on its own. */
export type Part = 'lighting' | 'palette' | 'correction' | 'colors'
/** All that one gesture changed in one part of one zone. `at`: the name of the setting, or the place in the list. */
export interface LightEntry { area: number; part: Part; changes: { at: string; before: unknown; after: unknown }[] }

const isColour = (v: unknown): v is KeyColor => typeof v === 'object' && v !== null && 'custom' in v
function same(a: unknown, b: unknown): boolean {
  // An LED that is not painted gives the colour of the effect at this moment: it changes by itself.
  if (isColour(a) && isColour(b) && !a.custom && !b.custom) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b
  return Object.entries(a).every(([k, v]) => v === (b as Record<string, unknown>)[k])
}

/** What differs between two states of a part. null when nothing does. */
export function lightChanges<P extends Part>(area: number, part: P, before: AreaState[P], after: AreaState[P]): LightEntry | null {
  const old = before as unknown as Record<string, unknown>
  const changes = Object.entries(after).filter(([at, v]) => !same(old[at], v)).map(([at, v]) => ({ at, before: old[at], after: v as unknown }))
  return changes.length ? { area, part, changes } : null
}

/** The part once these values are in it. The others stay as the keyboard holds them. */
function withValues(part: object, values: [string, unknown][]) {
  const next = (Array.isArray(part) ? [...part] : { ...part }) as Record<string, unknown>
  for (const [at, v] of values) next[at] = v
  return next
}

/** What was changed on the lighting, apart from the keys: undoing must only touch what the page shows. */
export class LightHistory extends Past<LightEntry> {
  /**
   * Applies the last entry: `read` gives what the keyboard holds in this zone, and `write` receives the new value of the part.
   * False, and the entry is dropped, when the zone no longer holds what was written. When the writing fails, the entry stays:
   * the next attempt compares again.
   */
  async apply(way: Way, read: (area: number) => Promise<AreaState | null>, write: (now: AreaState, next: Partial<AreaState>) => Promise<unknown>): Promise<boolean | null> {
    const entry = this.last(way)
    if (!entry) return null
    const [from, to] = way === 'undo' ? (['after', 'before'] as const) : (['before', 'after'] as const)
    const now = await read(entry.area)
    const held = now?.[entry.part] as unknown as Record<string, unknown> | undefined
    if (!now || !held || !entry.changes.every((c) => same(held[c.at], c[from]))) {
      this.replace(way, entry)
      return false
    }
    await write(now, { [entry.part]: withValues(held, entry.changes.map((c) => [c.at, c[to]])) })
    this.replace(way, entry, null, entry)
    return true
  }
}
