import { useEffect, useRef } from 'react'
import { desktop } from './desktop'
import { useDrafts, type Draft } from './drafts'
import { useText } from './i18n'
import type { Session, Store } from './state'

/** The changes not saved yet, and the questions asked before losing them: when leaving the page, and when quitting. */
export function useUnsaved(session: Session | null, page: string, confirm: Store['confirm']) {
  const m = useText()
  const drafts = useDrafts(session)
  const mayLeave = async (profile = session?.profiles.current ?? 0) => {
    const key = page === 'adv' || page === 'macro' ? drafts.keyOf(page, profile) : ''
    if (!drafts.find(key)) return true
    if (!(await confirm(m.app.dropTitle, m.app.dropBody, m.app.drop))) return false
    drafts.put(key, null)
    return true
  }
  const places = (list: Draft[]) => list.map((d) => `${m.nav[d.page]} (${d.profile})`).join(', ')
  const unsaved = places(Object.values(drafts.all))
  /** Those that are not on screen, for this keyboard. */
  const kept = places((['adv', 'macro'] as const).flatMap((p) => (session?.profiles.names ?? []).flatMap((_, i) =>
    (p === page && i === session?.profiles.current ? [] : drafts.all[drafts.keyOf(p, i)] ?? []))))
  useEffect(() => {
    if (!unsaved) return
    void desktop?.background.setUnsaved({ title: m.app.quitTitle, body: m.app.notSaved(unsaved), stay: m.common.cancel, leave: m.app.quit })
    return () => { void desktop?.background.setUnsaved(null) }
  }, [unsaved, m])
  const quitting = useRef(false)
  useEffect(() => desktop?.background.onQuitting(async () => {
    void desktop?.background.asked()
    // Already on screen: the user has only clicked again on the cross of the window.
    if (quitting.current) return
    quitting.current = true
    const leaves = await confirm(m.app.quitTitle, m.app.notSaved(unsaved), m.app.quit)
    quitting.current = false
    if (leaves) await desktop?.background.quit()
  }), [unsaved, m, confirm])
  return { drafts, mayLeave, unsaved, kept }
}
