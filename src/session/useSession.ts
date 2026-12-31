import { useCallback, useEffect, useRef, useState } from 'react'
import { endCutCalibration, type CutCalibration } from './calibration'
import { findKeyboard, isOurs, openReturning } from './connection'
import type { Notify } from '../ui/feedback'
import { AppError, UntestedError, errorText, text } from '../i18n'
import { isTested } from './firmware'
import { Keyboard, keyId, type Key } from '../protocol/keyboard'
import { MockKeyboard } from '../protocol/mock'
import { ClosedError, Transport, type HidPort } from '../protocol/transport'
import { Restart } from './restart'
import type { Session } from '../state'
import { wait } from '../wait'

const AUTO = 'keyz-auto-connect'
/** A keyboard that no longer answers must not hold the user who leaves it. */
const LEAVE_LIMIT = 1000

/** Connection to the keyboard: opening, reading, restarts, and everything that changes the active profile. */
export function useSession(notify: Notify) {
  const [session, setSession] = useState<Session | null>(null)
  /** The keys as the keyboard holds them, also before React has drawn the last change. */
  const latest = useRef<Key[]>([])
  /** Profile of the last reading, as `Session.generation`. */
  const loaded = useRef(0)
  const [progress, setProgress] = useState<number | null>(null)
  const [activity, setActivity] = useState('')
  /** A change of profile, or of a key, waits for keys to be released. */
  const [held, setHeld] = useState<'all' | 'some' | null>(null)
  /** `newer`: another version of the app may help. */
  const [error, setError] = useState<{ text: string; newer?: boolean } | null>(null)
  /** Operations in progress that change the active profile: the page must not write meanwhile. */
  const [changes, setChanges] = useState(0)
  const [restarting, setRestarting] = useState(false)
  const [restart] = useState(() => new Restart(setRestarting))
  /** To be said until the user closes it. */
  const [cutCalibration, setCutCalibration] = useState<CutCalibration | null>(null)
  /** Said once: each later reading of a keyboard that does not answer fails in the same way. */
  const saidUnsure = useRef(false)
  const [lightingVersion, setLightingVersion] = useState(0)
  const transport = useRef<Transport | null>(null)
  const device = useRef<HidPort | null>(null)
  const active = useRef<{ kb: Keyboard; demo: boolean } | null>(null)
  const connecting = useRef(false)
  /** Ends once the keyboard that the user left is closed. */
  const leaving = useRef<Promise<unknown>>(Promise.resolve())

  const applyRate = useCallback(async (kb: Keyboard, rate: number, demo: boolean) => {
    if (!demo) return restart.ask(rate, () => kb.setReportRate(rate))
    await kb.setReportRate(rate)
    return true
  }, [restart])

  /** Reads everything. Must run inside `kb.exclusive`. */
  const load = useCallback(async (kb: Keyboard, demo: boolean) => {
    if (restart.awaited) return
    setProgress(0)
    try {
      const info = await kb.info()
      if (info.bootMode) throw new AppError((m) => m.errors.updateMode)
      // Before anything else: the commands of another version are not known.
      if (!demo && !isTested(info)) throw new UntestedError((m) => m.errors.untested(info.firmware, info.boardId))
      const cut = demo ? null : await endCutCalibration(kb, info.boardId)
      if (cut && !(cut === 'unsure' && saidUnsure.current)) setCutCalibration(cut)
      if (cut) saidUnsure.current = cut === 'unsure'
      const settings = await kb.settings()
      const profiles = await kb.profiles()
      // A change from here on makes these values old: nothing based on them may be written, and they are read again.
      const { generation } = kb
      if (!restart.kept(settings.rate)) notify(text().errors.rateNotKept, 'error')
      const keys = await kb.keys(setProgress)
      if (!keys.length) throw new AppError((m) => m.errors.noKeys)
      if (active.current?.kb === kb) {
        latest.current = keys
        loaded.current = generation
        setSession({ kb, info, settings, profiles, keys, demo, generation })
      }
    } finally {
      setProgress(null)
    }
  }, [notify, restart])

  /**
   * Runs an operation that replaces or changes the active profile, then reads everything again, even
   * after a failure. Meanwhile the page is blocked: it still shows the old values.
   */
  const change = useCallback(async (action?: (kb: Keyboard) => Promise<unknown>, doing = '', failed?: () => void) => {
    const now = active.current
    if (!now) return false
    setChanges((n) => n + 1)
    try {
      await now.kb.exclusive(async () => {
        if (doing) setActivity(doing)
        try {
          await action?.(now.kb)
        } finally {
          setActivity('')
          await load(now.kb, now.demo)
        }
      })
      return true
    } catch (e) {
      if (!(e instanceof ClosedError)) {
        notify(errorText(e), 'error')
        failed?.()
      }
      return false
    } finally {
      setChanges((n) => n - 1)
    }
  }, [load, notify])

  /** Reads everything again if the page still shows another profile than the active one: the keyboard does not always announce a change. */
  const catchUp = useCallback(async (kb: Keyboard) => {
    // The reading that follows an announced change goes first.
    await kb.exclusive(async () => {})
    if (active.current?.kb === kb && kb.generation !== loaded.current) await change()
  }, [change])

  /** `orderly`: lets the operation in progress end first, such as a write, or the calibration that the keyboard must leave. */
  const disconnect = useCallback(async (orderly = false) => {
    const t = transport.current, kb = active.current?.kb
    transport.current = device.current = active.current = null
    // The page goes away, and with it the readings that go on until they are stopped.
    setSession(null)
    if (orderly && kb) await Promise.race([kb.exclusive(async () => {}), wait(LEAVE_LIMIT)])
    await t?.close().catch(() => {})
  }, [])

  /** `returning`: the keyboard was just plugged in again or has restarted. */
  const connect = useCallback(async (demo: boolean, returning = false) => {
    if (connecting.current) return
    connecting.current = true
    restart.connecting(returning)
    setError(null)
    try {
      // It may be the same keyboard: closed later, it would cut this connection.
      await leaving.current
      let port: HidPort
      let t: Transport
      if (returning) ({ port, transport: t } = await openReturning())
      else {
        port = demo ? Object.assign(new MockKeyboard(), { animate: true }) : await findKeyboard()
        t = new Transport(port)
      }
      const kb = new Keyboard(t)
      kb.onHeld = (on, all) => setHeld(on ? (all ? 'all' : 'some') : null)
      transport.current = t
      device.current = port
      active.current = { kb, demo }
      if (!returning) await t.open()
      // Nothing may be awaited between the end of `Transport.open`, which starts listening, and this line, also through `openReturning`:
      // a report of the keyboard comes as a separate task, so none can slip in between. A change made before the listening is not lost
      // either: `load` reads the active profile afterwards.
      t.onEvent = (d) => {
        if (d[0] === 2 && d[1] === 3) {
          kb.announced(d[3])
          void change(() => kb.ready())
        }
        // Under many readings, the keyboard sometimes sends its gamepad state, which nobody asked for, instead of the new profile.
        if (d[0] === 16 && d[1] === 1) void kb.moved().then((moved) => moved && change()).catch(() => {})
        if (d[0] === 5 && d[1] === 1) setLightingVersion((v) => v + 1)
      }
      await kb.exclusive(() => load(kb, demo))
      if (!demo) localStorage.setItem(AUTO, '1')
    } catch (e) {
      restart.giveUp()
      await disconnect()
      if (!(e instanceof ClosedError)) setError({ text: errorText(e), newer: e instanceof UntestedError })
    } finally {
      connecting.current = false
      restart.connected()
    }
  }, [change, disconnect, load, restart])

  // Up to 0.12.71, the app remembered a polling rate for each profile.
  useEffect(() => { for (const key of ['keyz-rates', 'keyz-rates-demo']) localStorage.removeItem(key) }, [])

  useEffect(() => {
    const { hid } = navigator
    if (!hid) return
    const gone = (e: HIDConnectionEvent) => {
      if ((e.device as unknown) !== device.current) return
      void disconnect()
      if (!restart.left(() => setError({ text: text().errors.notBack }))) setError({ text: text().errors.unplugged })
    }
    const back = (e: HIDConnectionEvent) => {
      if (isOurs(e.device) && !device.current && (restart.awaited || localStorage.getItem(AUTO))) void connect(false, true)
    }
    hid.addEventListener('disconnect', gone)
    hid.addEventListener('connect', back)
    if (localStorage.getItem(AUTO)) void connect(false)
    return () => {
      hid.removeEventListener('disconnect', gone)
      hid.removeEventListener('connect', back)
    }
  }, [connect, disconnect, restart])

  /** Leaves a keyboard whose state is no longer known. `why` stays on the welcome page until the next connection, which reads everything. */
  const giveUp = useCallback((kb: Keyboard, why: string) => {
    // Another connection has already taken its place.
    if (active.current && active.current.kb !== kb) return
    void disconnect()
    setError({ text: why })
  }, [disconnect])

  const patchKeys = useCallback((ids: string[], next: (k: Key) => Partial<Key>) => {
    const keys = latest.current = latest.current.map((k) => (ids.includes(keyId(k)) ? { ...k, ...next(k) } : k))
    setSession((s) => s && { ...s, keys })
  }, [])
  const latestKey = useCallback((k: Key) => latest.current.find((x) => keyId(x) === keyId(k)) ?? k, [])

  return {
    session, setSession, patchKeys, latestKey, progress, activity: held ? text().app.releaseKeys : activity, error, restarting, lightingVersion,
    errorSaid: useCallback(() => setError(null), []),
    changing: changes > 0,
    /** A change of profile waits for keys to be released. A game waits before its change begins, then writes its keys one by one. */
    heldBack: held === 'all' || (held === 'some' && changes > 0),
    setActivity, cutCalibration,
    calibrationSaid: useCallback(() => setCutCalibration(null), []),
    refreshLighting: useCallback(() => setLightingVersion((v) => v + 1), []),
    connect, change, catchUp, applyRate, giveUp,
    /** Once the operation in progress has ended, and the keyboard that the user left is closed. The calibration gives way. */
    atRest: useCallback(async () => { await Promise.all([leaving.current, active.current?.kb.exclusive(async () => {})]) }, []),
    /** Asked by the user: the app then stops connecting by itself. */
    leave: useCallback(() => {
      localStorage.removeItem(AUTO)
      // Here and not in `disconnect`, which also runs when the keyboard leaves for its expected restart.
      restart.giveUp()
      leaving.current = disconnect(true)
    }, [disconnect, restart]),
  }
}
