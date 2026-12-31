import { useCallback, useEffect, useState } from 'react'
import { desktop } from './desktop'
import { useText } from './i18n'

const KEY = 'keylixir-background'

/** Staying open next to the clock, and starting with Windows. Both are off until the user asks for them. */
export function useBackground() {
  const { open, quit } = useText().tray
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === '1')
  /** null when it is not available. */
  const [autostart, setAutostart] = useState<boolean | null>(null)
  useEffect(() => { void desktop?.background.autostart().then(setAutostart) }, [])
  useEffect(() => { void desktop?.background.set({ on, open, quit }) }, [on, open, quit])
  const changeAutostart = useCallback((next: boolean) => {
    setAutostart(next)
    void desktop?.background.setAutostart(next)
  }, [])
  return {
    on, autostart, setAutostart: changeAutostart,
    setOn: (next: boolean) => {
      if (next) localStorage.setItem(KEY, '1')
      else localStorage.removeItem(KEY)
      setOn(next)
      // Started hidden without its icon, the app could not be reached.
      if (!next && autostart) changeAutostart(false)
    },
  }
}
