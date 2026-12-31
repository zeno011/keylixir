import { useEffect, useState } from 'react'
import { text } from '../i18n'
import type { MacroAction } from '../protocol/codec'
import { fromDomCode } from '../protocol/keycodes'
import { useStore } from '../state'

export const MAX_DELAY = 32767
/** A whole number within the limits. What is not a number becomes the smallest one. */
export const whole = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v) || min))

type Change = (data: MacroAction[]) => MacroAction[]

/** One recording, without the page: what each press or release, at `now` in ms, changes in the actions. Nothing for one that is not recorded. */
export function recorder() {
  let last = 0
  /** Pressed since the recording started: what was held before, such as Enter on the button, is not recorded when it is released. */
  const pressed = new Set<number>()
  return (down: boolean, code: number, now: number): Change | null => {
    if (down) pressed.add(code)
    else if (!pressed.delete(code)) return null
    const gap = last ? whole(now - last, 1, MAX_DELAY) : 0
    last = now
    // The delay belongs to the action before it.
    return (data) => [...data.map((a, i) => (gap && i === data.length - 1 ? { ...a, delay: gap } : a)), { down, delay: 0, code }]
  }
}

/** While it records, every key goes to `add` instead of the page. Leaving the window stops it. `add` is the one of the moment the recording started. */
export function useRecording(add: (change: Change) => void) {
  const { notify } = useStore()
  const [recording, setRecording] = useState(false)
  useEffect(() => {
    if (!recording) return
    const record = recorder()
    const on = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      const code = fromDomCode(e.code)
      if (!code) {
        if (e.type === 'keydown') notify(text().macro.badKey, 'hint')
        return
      }
      const change = record(e.type === 'keydown', code, performance.now())
      if (change) add(change)
    }
    const stop = () => setRecording(false)
    window.addEventListener('keydown', on, true)
    window.addEventListener('keyup', on, true)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', on, true)
      window.removeEventListener('keyup', on, true)
      window.removeEventListener('blur', stop)
    }
  }, [recording])
  return { recording, setRecording }
}
