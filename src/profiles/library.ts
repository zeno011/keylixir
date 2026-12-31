import { useCallback, useEffect, useMemo, useState } from 'react'
import { desktop, type LibraryStorage, type SavedProfile } from '../desktop'
import { AppError } from '../i18n'

const KEY = 'keylixir-library'
/** Text that could not be read, kept aside by the next write. A number follows when there are several. */
const KEPT = `${KEY}-damaged`
/** Whether a place given by `damaged` holds the whole list, rather than one profile. */
export const isWholeList = (where: string) => where === KEY || where.startsWith(KEPT)
type Content = Omit<SavedProfile, 'id'> & { data: string }
/** A value may be damaged: `isContent` tells. */
type Stored = Record<string, unknown>

const isContent = (v: unknown): v is Content => {
  const p = v as Partial<Content> | null
  return typeof p?.name === 'string' && typeof p.board === 'string' && typeof p.data === 'string'
}
function parse(text: string | null): Stored | null {
  try {
    const v: unknown = JSON.parse(text ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Stored) : null
  } catch {
    return null
  }
}

/** Used when the page is opened in a browser: same behaviour, without files. */
export function browserLibrary(storage: Pick<Storage, 'getItem' | 'setItem'>): LibraryStorage {
  /** Copies of damaged lists, then the first free place. */
  const copies = () => {
    const found: string[] = []
    for (let n = 1; ; n++) {
      const place = n === 1 ? KEPT : `${KEPT}-${n}`
      if (storage.getItem(place) === null) return { found, free: place }
      found.push(place)
    }
  }
  const all = (): Stored => parse(storage.getItem(KEY)) ?? {}
  const write = (change: (s: Stored) => void) => {
    const text = storage.getItem(KEY)
    if (text !== null && !parse(text)) storage.setItem(copies().free, text)
    const next = all()
    change(next)
    storage.setItem(KEY, JSON.stringify(next))
  }
  const find = (id: string) => {
    const found = all()[id]
    if (!found) throw new AppError((m) => m.errors.libraryMissing)
    if (!isContent(found)) throw new AppError((m) => m.errors.libraryDamaged)
    return found
  }
  return {
    list: async () => Object.entries(all()).flatMap(([id, p]) => (isContent(p) ? [{ id, name: p.name, board: p.board, savedAt: p.savedAt }] : []))
      .sort((a, b) => a.name.localeCompare(b.name)),
    damaged: async () => [
      ...(parse(storage.getItem(KEY)) ? [] : [KEY]),
      ...copies().found,
      ...Object.entries(all()).flatMap(([id, p]) => (isContent(p) ? [] : [`${KEY}/${id}`])),
    ],
    read: async (id) => find(id).data,
    save: async ({ id: known, name: given, board, data }) => {
      const id = known ?? crypto.randomUUID(), name = given ?? find(id).name
      const savedAt = new Date().toISOString()
      write((s) => { s[id] = { name, board, savedAt, data } })
      return { id, name, board, savedAt }
    },
    rename: async (id, name) => {
      const found = find(id)
      write((s) => { s[id] = { ...found, name } })
    },
    remove: async (id) => write((s) => { delete s[id] }),
  }
}

/** The file errors of the main process are in English and technical: the user gets a clear sentence instead. */
const friendly = <T>(work: Promise<T>) => work.catch((e) => {
  console.warn(e)
  // Only the text of an error crosses from the main process: see `DAMAGED` in electron/library.cjs.
  const damaged = String(e).includes('Damaged profile')
  throw e instanceof AppError ? e : new AppError((m) => (damaged ? m.errors.libraryDamaged : m.errors.storage))
})

export interface Library extends LibraryStorage {
  /** Saved profiles made for the connected keyboard model. */
  profiles: SavedProfile[]
  /** Where the saved profiles that cannot be read are. */
  unreadable: string[]
}

/** Saved profiles of this keyboard model, kept up to date after each change. */
export function useLibrary(board: string | undefined): Library {
  const storage = useMemo(() => desktop?.library ?? browserLibrary(localStorage), [])
  const [all, setAll] = useState<SavedProfile[]>([])
  const [unreadable, setUnreadable] = useState<string[]>([])
  const refresh = useCallback(async () => {
    setAll(await storage.list())
    setUnreadable(await storage.damaged())
  }, [storage])
  useEffect(() => { refresh().catch((e) => console.warn(e)) }, [refresh])
  return useMemo(() => {
    const then = <T>(work: Promise<T>) => friendly(work.then(async (result) => { await refresh(); return result }))
    return {
      profiles: all.filter((p) => p.board === board),
      unreadable,
      list: () => friendly(storage.list()),
      damaged: () => friendly(storage.damaged()),
      read: (id) => friendly(storage.read(id)),
      save: (profile) => then(storage.save(profile)),
      rename: (id, name) => then(storage.rename(id, name)),
      remove: (id) => then(storage.remove(id)),
    }
  }, [all, board, refresh, storage, unreadable])
}
