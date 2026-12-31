import { useSyncExternalStore } from 'react'

/*
 * Reduced movement, for those it bothers: asked by the system or in the settings. The style sheet reads it on the page itself,
 * and the liquid stops its clock. The colours of the keyboard have their own setting.
 */

const KEY = 'keylixir-calm'
const now = { chosen: false, system: false, on: false }
let shown = { ...now }
const watchers = new Set<() => void>()

function update(change: Partial<typeof now>) {
  Object.assign(now, change)
  now.on = now.chosen || now.system
  shown = { ...now }
  document.documentElement.toggleAttribute('data-calm', now.on)
  for (const tell of watchers) tell()
}

export const calm = () => now.on

/** To be called once, before the first page is drawn. */
export function followCalm() {
  const system = matchMedia('(prefers-reduced-motion: reduce)')
  system.addEventListener('change', () => update({ system: system.matches }))
  update({ chosen: localStorage.getItem(KEY) === '1', system: system.matches })
}

/** Kept on this PC. */
export function setCalm(chosen: boolean) {
  if (chosen) localStorage.setItem(KEY, '1')
  else localStorage.removeItem(KEY)
  update({ chosen })
}

const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => { watchers.delete(tell) }
}
/** `on` is the result, `system` tells that the system asks for it. */
export const useCalm = () => useSyncExternalStore(watch, () => shown)
