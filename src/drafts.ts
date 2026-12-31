import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore, type Session } from './state'

/** The pages whose changes are only saved with a button. */
export type DraftPage = 'adv' | 'macro'
export interface Draft {
  page: DraftPage
  /** Name of its profile. */
  profile: string
  /** What the page needs to show it again, as JSON. */
  value: string
}
const draftKey = ({ demo, info }: Session, page: DraftPage, profile: number) => `${demo}:${info.boardId}:${profile}:${page}`

/** The changes not saved yet, one per page and profile: they outlive a change of profile and a lost connection, not the app. */
export function useDrafts(session: Session | null) {
  const [all, setAll] = useState<Record<string, Draft>>({})
  /** Up to date even for a question asked before the last change. */
  const latest = useRef(all)
  const replace = useCallback((next: Record<string, Draft>) => {
    latest.current = next
    setAll(next)
  }, [])
  const keyOf = (page: DraftPage, profile: number) => (session ? draftKey(session, page, profile) : '')
  return {
    all,
    keyOf,
    find: (key: string): Draft | undefined => latest.current[key],
    put: useCallback((key: string, draft: Draft | null) => {
      if (latest.current[key]?.value === draft?.value) return
      const next = { ...latest.current }
      if (draft) next[key] = draft
      else delete next[key]
      replace(next)
    }, [replace]),
    clear: useCallback(() => replace({}), [replace]),
  }
}

/** Keeps the changes of a page as they are made. `value`: null when everything is saved, undefined while the page is still reading. */
export function useDraft(page: DraftPage, profile: number, value: string | null | undefined) {
  const { drafts, profiles } = useStore()
  const { put } = drafts
  const key = drafts.keyOf(page, profile)
  const name = profiles.names[profile]
  useEffect(() => {
    if (value !== undefined) put(key, value === null ? null : { page, profile: name, value })
  }, [put, key, page, name, value])
}
