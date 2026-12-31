import { useCallback, useEffect, useRef, useState } from 'react'
import { version } from '../package.json'
import { desktop } from './desktop'
import { text } from './i18n'
import { isDue, isNewer, parseKnown, type Known } from './updates'

const CHOICE = 'keylixir-update-check'
const KNOWN = 'keylixir-updates'
/** Time left to the start of the app, then between two looks at the date, in ms. */
const START = 30_000
const LOOK = 3600_000

/** Tells once of each new version. The main process asks GitHub; when, and what is done with the answer, is decided here. `playing`: not now. */
export function useUpdates(playing: boolean) {
  const [on, setOn] = useState(() => localStorage.getItem(CHOICE) !== '0')
  const [known, setKnown] = useState(() => parseKnown(localStorage.getItem(KNOWN)))
  const latest = useRef(known)
  const [started, setStarted] = useState(false)
  /** Version said on screen, until the user closes it. */
  const [shown, setShown] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  const keep = useCallback((change: Partial<Known>) => {
    latest.current = { ...latest.current, ...change }
    localStorage.setItem(KNOWN, JSON.stringify(latest.current))
    setKnown(latest.current)
  }, [])

  useEffect(() => {
    if (!desktop || !on) return
    const look = async () => {
      setStarted(true)
      if (!isDue(latest.current, Date.now())) return
      const found = await desktop!.updates.latest()
      if (found) keep({ checked: Date.now(), latest: found })
    }
    let again: ReturnType<typeof setInterval> | undefined
    const first = setTimeout(() => {
      void look()
      again = setInterval(() => void look(), LOOK)
    }, START)
    return () => {
      clearTimeout(first)
      clearInterval(again)
    }
  }, [on, keep])

  const newer = known.latest && isNewer(known.latest, version) ? known.latest : null
  useEffect(() => {
    if (!on || !started || playing || !newer || known.told === newer) return
    keep({ told: newer })
    setShown(newer)
    const { updates } = text()
    void desktop?.background.tell({ title: updates.available(newer), body: updates.click, version: newer })
  }, [on, started, playing, newer, known.told, keep])

  return {
    on, newer, shown, checking,
    close: useCallback(() => setShown(null), []),
    setOn: useCallback((next: boolean) => {
      if (next) localStorage.removeItem(CHOICE)
      else localStorage.setItem(CHOICE, '0')
      setOn(next)
    }, []),
    /** Asked by the user, also when the app must not ask by itself. */
    check: useCallback(async (): Promise<'newer' | 'none' | 'failed'> => {
      setChecking(true)
      try {
        const found = await desktop?.updates.latest()
        if (!found) return 'failed'
        // Said where the user is looking: no need to say it again.
        keep({ checked: Date.now(), latest: found, told: found })
        return isNewer(found, version) ? 'newer' : 'none'
      } finally {
        setChecking(false)
      }
    }, [keep]),
  }
}
