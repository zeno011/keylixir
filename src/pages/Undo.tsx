import { useEffect, useRef, useSyncExternalStore } from 'react'
import { withChanges, type Past, type Way } from '../history'
import { AppError, useText } from '../i18n'
import { Button } from '../liquid'
import { keyId } from '../protocol/keyboard'
import { useStore } from '../state'

/** Fields where Ctrl+Z belongs to what is being typed. */
const TYPING = 'input:not([type=checkbox], [type=range], [type=color]), textarea, [contenteditable]'

/** Undo and redo of the keys, for Key map and Sensitivity. */
export function Undo() {
  const m = useText()
  const { kb, history, latestKey, keys, patchKeys, run, notify } = useStore()
  const go = (way: Way) => run(async () => {
    const written = new Map<string, ReturnType<typeof withChanges>>()
    const keyOf = (id: string) => {
      const k = keys.find((x) => keyId(x) === id)
      return k && latestKey(k)
    }
    try {
      const entry = await history.apply(way, keyOf, async (k, wanted) => {
        const next = withChanges(k, wanted)
        if (wanted.some((c) => 'field' in c)) await kb.setPerformance(k, next.perf)
        for (const c of wanted) if ('layer' in c) await kb.setKeyCode(c.layer, k, c.after)
        written.set(keyId(k), next)
      })
      if (entry === false) throw new AppError((x) => x.undo.changed)
      // The other page may be the one that shows it.
      if (entry) notify(m.undo[way === 'undo' ? 'undone' : 'redone']('layer' in entry[0] ? m.nav.map : m.nav.sense))
    } finally {
      if (written.size) patchKeys([...written.keys()], (k) => written.get(keyId(k))!)
    }
  })
  return <UndoButtons past={history} go={go} />
}

/** For the pages that write each change to the keyboard at once: two buttons, and the usual shortcuts. */
export function UndoButtons({ past, go }: { past: Pick<Past<unknown>, 'watch' | 'can'>; go: (way: Way) => unknown }) {
  const m = useText()
  const canUndo = useSyncExternalStore(past.watch, () => past.can('undo'))
  const canRedo = useSyncExternalStore(past.watch, () => past.can('redo'))
  const place = useRef<HTMLSpanElement>(null)
  const latest = useRef(go)
  useEffect(() => { latest.current = go })

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey === e.metaKey) return
      const key = e.key.toLowerCase()
      const way = key === 'y' || (key === 'z' && e.shiftKey) ? 'redo' : key === 'z' ? 'undo' : null
      if (!way || (e.target instanceof Element && e.target.closest(TYPING))) return
      // A question is on screen, or the page is reading another profile.
      if (document.querySelector('dialog[open], [role=dialog]') || place.current?.closest('[inert]')) return
      e.preventDefault()
      void latest.current(way)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  return (
    <span className="actions undo" ref={place}>
      <Button disabled={!canUndo} title={m.undo.undoKeys} onClick={() => void go('undo')}>{m.undo.undo}</Button>
      <Button disabled={!canRedo} title={m.undo.redoKeys} onClick={() => void go('redo')}>{m.undo.redo}</Button>
    </span>
  )
}
