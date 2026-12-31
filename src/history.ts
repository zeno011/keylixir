import type { Performance } from './protocol/codec'
import type { Key } from './protocol/keyboard'

/** Changes that can be undone: beyond, the oldest are forgotten. */
const LIMIT = 50

/** One value written to one key: its action on a layer, or a setting of its sensitivity. */
export type Change = { key: string; before: number; after: number } & ({ layer: number } | { field: keyof Performance })
/** All that one gesture of the user changed. */
export type Entry = Change[]
export type Way = 'undo' | 'redo'

const flip = (c: Change): Change => ({ ...c, before: c.after, after: c.before })
const now = (k: Key, c: Change) => ('layer' in c ? k.codes[c.layer] : k.perf[c.field])

/** What differs between two states of the sensitivity of a key. */
export const perfChanges = (key: string, before: Performance, after: Performance): Entry =>
  (Object.keys(after) as (keyof Performance)[]).filter((field) => before[field] !== after[field]).map((field) => ({ key, field, before: before[field], after: after[field] }))

/** What the user changed on the profile shown, newest last. In memory only. What an entry holds, and how it is written, is up to the subclass. */
export class Past<E> {
  private stacks: Record<Way, E[]> = { undo: [], redo: [] }
  private watchers = new Set<() => void>()
  /** Goes up each time everything is forgotten: what was started before must not be added after. */
  era = 0

  watch = (tell: () => void) => {
    this.watchers.add(tell)
    return () => { this.watchers.delete(tell) }
  }
  private tell() { for (const tell of this.watchers) tell() }

  add(entry: E) {
    this.stacks = { undo: [...this.stacks.undo, entry].slice(-LIMIT), redo: [] }
    this.tell()
  }
  clear = () => {
    this.era++
    if (!this.stacks.undo.length && !this.stacks.redo.length) return
    this.stacks = { undo: [], redo: [] }
    this.tell()
  }
  can = (way: Way) => this.stacks[way].length > 0
  protected last = (way: Way) => this.stacks[way].at(-1)

  /** `left` is still to do in the same way, `done` can now be done in the other. Not simply the last one: everything may have been cleared while it was being written. */
  protected replace(way: Way, entry: E, left: E | null = null, done: E | null = null) {
    const at = this.stacks[way].lastIndexOf(entry)
    if (at < 0) return
    const other: Way = way === 'undo' ? 'redo' : 'undo'
    this.stacks = {
      ...this.stacks,
      [way]: this.stacks[way].toSpliced(at, 1, ...(left ? [left] : [])),
      ...(done ? { [other]: [...this.stacks[other], done] } : {}),
    }
    this.tell()
  }
}

/** For the keys: their actions and their sensitivity. */
export class History extends Past<Entry> {
  /** Only what was really written: a gesture that stopped halfway gives its first part. */
  add(entry: Entry) {
    if (entry.length) super.add(entry)
  }

  /**
   * Applies the last entry: `write` receives a key and the values to give it. False, and the entry is dropped, when a key no longer
   * holds what was written: something else changed it since. If it stops halfway, the part that was done can be redone, and the rest is still to do.
   */
  async apply(way: Way, keyOf: (id: string) => Key | undefined, write: (k: Key, wanted: Change[]) => Promise<void>): Promise<Entry | false | null> {
    const entry = this.last(way)
    if (!entry) return null
    // What is wanted now is what was there before.
    const wanted = way === 'undo' ? entry.map(flip) : entry
    const intact = wanted.every((c) => { const k = keyOf(c.key); return k && now(k, c) === c.before })
    if (!intact) {
      this.replace(way, entry)
      return false
    }
    const done = new Set<string>()
    try {
      for (const id of new Set(wanted.map((c) => c.key))) {
        await write(keyOf(id)!, wanted.filter((c) => c.key === id))
        done.add(id)
      }
      return entry
    } finally {
      const part = (wanted: boolean) => {
        const some = entry.filter((c) => done.has(c.key) === wanted)
        return some.length ? some : null
      }
      this.replace(way, entry, part(false), part(true))
    }
  }
}

/** The key once these values are written. */
export function withChanges(k: Key, wanted: Change[]): Pick<Key, 'codes' | 'perf'> {
  const codes = [...k.codes], perf = { ...k.perf }
  for (const c of wanted) {
    if ('layer' in c) codes[c.layer] = c.after
    else (perf as Record<string, number>)[c.field] = c.after
  }
  return { codes, perf }
}
