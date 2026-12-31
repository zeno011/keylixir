import { useEffect, useRef, useState } from 'react'
import { AppError, useText } from '../i18n'
import type { Gamepad } from '../protocol/codec'
import { isIdentity } from '../protocol/transport'
import { useStore } from '../state'
import { Choice } from '../ui/ui'
import { wait } from '../wait'
import { Missing, useReading } from './reading'

/** Time left for the keyboard to restart, as on the website. */
const RESTART = 3000

/** Its own section of the settings: it reads the keyboard by itself, and waits for its restart. */
export function GamepadMode() {
  const m = useText()
  const { kb, read: attempt, confirm } = useStore()
  /** null when the keyboard did not answer. */
  const [pad, setPad] = useState<Gamepad | 'reading' | null>('reading')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const { failed, again } = useReading(async (current) => {
    setPad('reading')
    const found = await kb.gamepad()
    if (current()) setPad(found)
  }, [kb])
  if (pad === 'reading' || !pad?.classic)
    return (
      <section>
        <h2>{m.settings.gamepad}</h2>
        {failed || pad === null ? <Missing again={again} /> : <p className="muted">{pad === 'reading' ? m.settings.gamepadHint : m.settings.gamepadNone}</p>}
      </section>
    )
  const mode = pad.enabled ? pad.mode : 0

  /** If the keyboard changes identity, this page closes and the app reconnects by itself. */
  const restart = async (write: () => Promise<unknown>) => {
    setBusy(true)
    let failure: unknown
    await write().catch((e) => { failure = e })
    await wait(RESTART)
    if (!alive.current) return
    await attempt(async () => {
      if (failure) throw failure
      setPad(await kb.gamepad())
    })
    setBusy(false)
  }
  const change = async (next: number) => {
    const [vendor, product] = pad.classicId
    if (next && vendor && !isIdentity(vendor, product))
      return attempt(async () => { throw new AppError((x) => x.errors.gamepadIdentity([vendor, product].map((n) => n.toString(16).padStart(4, '0')).join(':'))) })
    if (next && !(await confirm(m.settings.gamepadTitle, m.settings.gamepadBody, m.settings.enable))) return
    await restart(() => kb.exclusive(() => kb.setGamepad(next ? 2 : 0)))
  }
  return (
    <section>
      <h2>{m.settings.gamepad}</h2>
      <p className="muted">{m.settings.gamepadHint}</p>
      {mode === 1 && <p className="warn">{m.settings.gamepadXbox}</p>}
      {busy ? <p role="status">{m.settings.restarting}</p> : (
        // Xbox mode is not offered: Windows has no driver for the identity the keyboard then takes.
        <Choice label={m.settings.gamepad} value={mode} onChange={(next) => void change(next)}
          options={[{ value: 0, name: m.settings.off }, { value: 2, name: m.settings.on }]} />
      )}
    </section>
  )
}
