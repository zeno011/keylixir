import { useEffect, useState } from 'react'
import { useText } from '../i18n'
import { Button, Gauge, Link } from '../liquid'
import { useStore } from '../state'

/**
 * Reads the keyboard for a page when it opens, each time one of `needs` changes, and when asked `again`. `load` keeps what it read only
 * while `current` is true: the page may have closed, or be reading something else. What is on screen meanwhile is up to the page.
 * `fail` is for a second reading that follows this one.
 */
export function useReading(load: (current: () => boolean) => Promise<unknown>, needs: unknown[]) {
  const { read } = useStore()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    setFailed(false)
    void read(() => load(() => current)).then((ok) => { if (!ok && current) setFailed(true) })
    return () => { current = false }
  }, [...needs, attempt])
  return { failed, fail: () => setFailed(true), again: () => setAttempt((n) => n + 1) }
}

/** In the place of a page that is being read. Only seen after a moment, see the style sheet: the keyboard usually answers at once. */
export function Reading() {
  const m = useText()
  return <section className="reading" role="status"><span>{m.app.reading}</span><Gauge label={m.app.progress} /></section>
}

/** In the place of a page that could not be read. The error itself is in the corner, and may already be closed. */
export function Unread({ again }: { again: () => void }) {
  const m = useText()
  return <section className="unread" role="status"><p>{m.app.unread}</p><Button onClick={again}>{m.app.again}</Button></section>
}

/**
 * In the place of a setting whose answer did not come. The keyboard has it, since only tested firmwares are accepted: it was busy, for
 * example with a change of profile. Without `again`, the whole keyboard is read again.
 */
export function Missing({ name, again }: { name?: string; again?: () => void }) {
  const m = useText()
  const { change } = useStore()
  return (
    <div className="field missing" role="group" aria-label={name}>
      {name && <span>{name}</span>}
      <p className="muted">{m.app.missing}<Link onClick={again ?? (() => void change())}>{m.app.again}</Link></p>
    </div>
  )
}
