import { useSyncExternalStore } from 'react'
import { desktop } from './desktop'
import { text } from './i18n'
import { calm } from './liquid/calm'

/*
 * The card in the corner of the screen, for what the user would miss while the app is minimised or hidden. The main process knows
 * whether it is, and drops the card otherwise.
 */

const KEY = 'keylixir-card'
let on = localStorage.getItem(KEY) !== '0'
const watchers = new Set<() => void>()

/** Kept on this PC. */
export function setCard(next: boolean) {
  if (next) localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, '0')
  on = next
  if (!next) hideCard()
  for (const tell of watchers) tell()
}
const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => { watchers.delete(tell) }
}
export const useCard = () => useSyncExternalStore(watch, () => on)

export function showCard(kind: 'profile' | 'failed' | 'held', title: string, detail: string) {
  if (!on) return
  const sheet = getComputedStyle(document.documentElement)
  const colour = (name: string) => sheet.getPropertyValue(name).trim()
  void desktop?.background.showCard({
    kind, title, detail, calm: calm(),
    colours: { panel: colour('--panel'), line: colour('--line'), text: colour('--text'), muted: colour('--muted'), mark: colour(kind === 'failed' ? '--bad' : kind === 'held' ? '--warn' : '--accent') },
  })
}
export const hideCard = () => { void desktop?.background.hideCard() }

let failed = 0
/** How many changes have failed since the app is open. */
export const failures = () => failed
/** A change of profile failed: the card for the moment, the notification of Windows for whoever missed it. */
export function tellFailure(name: string) {
  failed++
  const { card, tray } = text()
  showCard('failed', name, card.failed)
  void desktop?.background.tell({ title: tray.failed(name), body: tray.failedBody })
}
