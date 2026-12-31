import { useText } from '../i18n'
import { savedOf, slotOf } from '../profiles/automation'
import { newGames, withGames, writeCollection, type Collection } from '../profiles/collection'
import { download, serialize } from '../profiles/files'
import { findSaved } from '../profiles/saveAll'
import { useStore } from '../state'

/** Games named in the question before the rest is only counted. */
const NAMED = 8

/** All the saved profiles and the games, to a file and back. */
export function useCollection() {
  const m = useText()
  const { info, profiles, library, automation, setAutomation, loans, read, choose, notify } = useStore()
  return {
    exportAll: () => read(async () => {
      const all = []
      for (const p of library.profiles) all.push({ ...p, data: await library.read(p.id) })
      download(m.profiles.collectionName, writeCollection(all, automation.games))
    }),
    /** Never replaces anything: neither a saved profile, nor a game of the list. */
    add: async (collection: Collection) => {
      let games = newGames(collection, automation.games)
      if (games.length) {
        const nameOf = (g: (typeof games)[number]) => {
          const slot = slotOf(g)
          // The slot may hold something else than on the other computer: its present name is said.
          if (slot !== null) return m.games.onKeyboard(loans.lent.find((l) => l.slot === slot)?.name ?? profiles.names[slot] ?? m.profiles.fallback(slot + 1))
          return collection.profiles.find((p) => p.id === savedOf(g))?.name
        }
        const list = games.slice(0, NAMED).map((g) => { const profile = nameOf(g); return profile === undefined ? g.name : m.profiles.gameWith(g.name, profile) }).join(', ')
        const answer = await choose(m.profiles.gamesTitle(games.length), m.profiles.gamesBody(list, games.length - NAMED), m.profiles.gamesAdd, m.profiles.gamesSkip)
        if (!answer) return
        if (answer === 'second') games = []
      }
      const ids = new Map<string, string>()
      let added = 0
      const done = await read(async () => {
        for (const { id, name, backup } of collection.profiles) {
          const known = await findSaved(library, name, backup)
          ids.set(id, known ?? (await library.save({ name, board: info.boardId, data: serialize(backup) })).id)
          if (!known) added++
        }
      })
      // A new try skips those already there.
      if (!done) return notify(m.profiles.partly(added, collection.profiles.length), 'error')
      if (games.length) setAutomation(withGames(automation, games, ids, profiles.current))
      notify([m.profiles.savedAll(added, collection.profiles.length - added), games.length > 0 && m.profiles.gamesAdded(games.length)].filter(Boolean).join(', '))
    },
  }
}
