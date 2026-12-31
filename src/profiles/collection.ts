import { parseAutomation, savedOf, type Automation, type Game } from './automation'
import type { SavedProfile } from '../desktop'
import { AppError, errorText } from '../i18n'
import { parseBackup, type Backup } from '../protocol/backup'

/** All the saved profiles of a keyboard model in one file, with the games. `id` only ties the two together inside the file. */
interface CollectionFile {
  format: 'keylixir-collection'
  version: 1
  profiles: { id: string; name: string; board: string; savedAt: string; data: string }[]
  games: Game[]
}
export interface Collection {
  profiles: { id: string; name: string; backup: Backup }[]
  games: Game[]
}

/** The names of the games and of their programs go in the file, never their folder: the app does not know it. */
export const writeCollection = (profiles: (SavedProfile & { data: string })[], games: Game[]) => JSON.stringify({
  format: 'keylixir-collection', version: 1,
  profiles: profiles.map(({ id, name, board, savedAt, data }) => ({ id, name, board, savedAt, data })),
  games: games.map(({ exe, name, target }) => ({ exe, name, target })),
} satisfies CollectionFile)

/** null when the file is of another kind. Everything is checked here: one bad profile refuses the file, and is named. */
export function parseCollection(text: string, board: string): Collection | null {
  let file: Partial<Record<keyof CollectionFile, unknown>> | null
  try {
    file = JSON.parse(text)
  } catch {
    return null
  }
  if (file?.format !== 'keylixir-collection') return null
  if (file.version !== 1) throw new AppError((m) => m.errors.collectionNewer)
  if (!Array.isArray(file.profiles) || !Array.isArray(file.games)) throw new AppError((m) => m.errors.backupDamaged)
  const profiles = (file.profiles as Partial<CollectionFile['profiles'][number]>[]).map((p) => {
    const { id, name, data } = p ?? {}
    if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || typeof data !== 'string') throw new AppError((m) => m.errors.backupDamaged)
    try {
      return { id, name: name.trim(), backup: parseBackup(data, board) }
    } catch (e) {
      throw new AppError((m) => m.errors.collectionProfile(name, errorText(e)))
    }
  })
  // The games would no longer say which one is meant.
  if (new Set(profiles.map((p) => p.id)).size < profiles.length) throw new AppError((m) => m.errors.backupDamaged)
  const { games } = parseAutomation(JSON.stringify({ games: file.games }))
  return { profiles, games: games.map((g) => (savedOf(g) !== null && !profiles.some((p) => p.id === savedOf(g)) ? { ...g, target: null } : g)) }
}

/** The games of the file that are not in the list yet, once each. One already there keeps its profile. */
export const newGames = ({ games }: Collection, own: Game[]) =>
  games.filter((g, i) => ![...own, ...games.slice(0, i)].some((o) => o.exe === g.exe))

/** Adds these games to the list, tied to the profiles as they are now saved: `ids` gives their new identifier. */
export const withGames = (automation: Automation, games: Game[], ids: Map<string, string>, active: number): Automation => ({
  ...automation,
  // Until now nothing depended on the default profile: start from the one in use, as when a game is added by hand.
  defaultSlot: automation.games.length ? automation.defaultSlot : active,
  games: [...automation.games, ...games.map((g) => {
    const old = savedOf(g), id = old !== null && ids.get(old)
    return old === null ? g : { ...g, target: id ? { saved: id } : null }
  })],
})
