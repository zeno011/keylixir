import { useEffect, useRef } from 'react'
import { hideCard, showCard } from './card'
import { text } from './i18n'
import type { Session } from './state'

/** Wait before the card asks to release the keys, on top of the one of the window, in ms. Keys are often held while a game starts. */
const HELD_MORE = 1000

/**
 * Tells the profile that has just become active, and the keys that a change of profile waits for. `atRest`: nothing is being read or changed.
 * `failures`: how many changes have failed so far. The profile found after one of them is not the one asked for: the failure stays on screen.
 */
export function useProfileCard(session: Session | null, atRest: boolean, held: boolean, failures: () => number) {
  const kb = session?.kb, slot = session?.profiles.current ?? 0, name = session?.profiles.names[slot] ?? ''
  const known = useRef<{ kb: unknown; slot: number; name: string; failed: number } | null>(null)
  useEffect(() => {
    if (!atRest) return
    const before = known.current, failed = failures()
    known.current = { kb, slot, name, failed }
    // The first reading of a connection is not a change.
    if (!kb || before?.kb !== kb || before.failed !== failed || (before.slot === slot && before.name === name)) return
    showCard('profile', name, text().card.active)
  }, [kb, slot, name, atRest, failures])

  useEffect(() => {
    if (!held) return
    let shown = false
    const timer = setTimeout(() => {
      shown = true
      showCard('held', text().card.held, text().card.heldFor)
    }, HELD_MORE)
    return () => {
      clearTimeout(timer)
      if (shown) hideCard()
    }
  }, [held])
}
