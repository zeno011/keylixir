import type { LibraryStorage } from '../desktop'
import { AppError } from '../i18n'
import { differences } from './loans'
import { createBackup, paintingOf, parseBackup, type Backup } from '../protocol/backup'
import type { Keyboard } from '../protocol/keyboard'
import { ClosedError, SendError, ShortError, TimeoutError } from '../protocol/transport'

/** What a slot of the keyboard holds, or why it cannot be saved. */
export type Copy = { name: string } & ({ backup: Backup } | { problem: unknown })
/** A slot lent to a game: what it held before, or null when only the user can tell. undefined when it is not lent. */
export type Held = { name: string; original: Backup | null } | undefined

const isTransport = (e: unknown) => [ClosedError, SendError, ShortError, TimeoutError].some((kind) => e instanceof kind)

/**
 * Reads every profile of the keyboard, then goes back to the one that was active. Must run inside `kb.exclusive`. One that cannot be
 * saved does not prevent the others. If Fn changes the profile, everything stops there, and the choice of the user stays.
 */
export async function readAll(kb: Keyboard, heldOf: (slot: number) => Held): Promise<Copy[]> {
  const { names, current } = await kb.profiles()
  let { generation } = kb, active = current
  const stay = () => {
    if (kb.generation !== generation) throw new AppError((m) => m.profiles.allMoved)
  }
  const go = async (slot: number) => {
    // The keyboard does not always say that Fn changed the profile.
    await kb.moved()
    stay()
    if (slot === active) return
    await kb.setProfile(slot)
    generation++
    active = slot
    stay()
  }
  const copies: Copy[] = []
  try {
    // The active one first: one change of profile less.
    for (const slot of [current, ...names.map((_, i) => i).filter((i) => i !== current)]) {
      const held = heldOf(slot)
      if (held) {
        copies[slot] = held.original ? { name: held.name, backup: held.original } : { name: held.name, problem: new AppError((m) => m.profiles.unsettled) }
        continue
      }
      await go(slot)
      try {
        copies[slot] = { name: names[slot], backup: await createBackup(kb, names[slot]) }
      } catch (e) {
        stay()
        if (isTransport(e)) throw e
        copies[slot] = { name: names[slot], problem: e }
      }
    }
  } catch (e) {
    // What went wrong is what matters to the user.
    if (kb.generation === generation) await go(current).catch(() => {})
    throw e
  }
  await go(current)
  return copies
}

/** The saved profile of the same name that already holds the same content. */
export async function findSaved(library: Pick<LibraryStorage, 'list' | 'read'>, name: string, backup: Backup) {
  for (const p of await library.list()) {
    if (p.board !== backup.board || p.name !== name.trim()) continue
    try {
      const saved = parseBackup(await library.read(p.id), backup.board)
      if (!differences(saved, backup).length && paintingOf(saved) === paintingOf(backup)) return p.id
    } catch {
      // A damaged one does not count: this content is not safe there.
    }
  }
  return null
}
