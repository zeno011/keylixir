import { useSyncExternalStore } from 'react'
import type { CutCalibration } from './calibration'
import { desktop } from '../desktop'
import type { Lasting } from '../ui/feedback'
import { useText } from '../i18n'

// Kept outside the hook: the answer must not be asked again.
let interrupted = false
const listeners = new Set<() => void>()
const set = (value: boolean) => { interrupted = value; for (const l of listeners) l() }
void desktop?.trouble.interrupted().then(set, console.warn)
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** What happened the last time the app stopped without warning. */
export function useStopNotices(calibration: CutCalibration | null, calibrationSaid: () => void): Lasting[] {
  const m = useText()
  const stopped = useSyncExternalStore(subscribe, () => interrupted)
  const notices: Lasting[] = []
  if (stopped) notices.push({ text: m.app.stopped, error: true, close: () => { set(false); desktop?.trouble.told().catch(console.warn) } })
  if (calibration) notices.push({ text: calibration === 'closed' ? m.app.cutClosed : m.app.cutUnsure, error: calibration === 'unsure', close: calibrationSaid })
  return notices
}
