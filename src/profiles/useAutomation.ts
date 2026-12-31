import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GameSwitcher, activeGame, orderOfUse, parseAutomation, savedOf, signature, type Automation } from './automation'
import { afterLoading, mayReplace, parseAnswers, without, type Answer, type Answers } from './balance'
import { Borrower, NO_LOANS, memoryLoans, type Playing, type View } from './borrower'
import { tellFailure } from '../card'
import { desktop, type Seen } from '../desktop'
import { errorText, text } from '../i18n'
import type { Library } from './library'
import { ClosedError } from '../protocol/transport'
import type { Session, Store } from '../state'

/** Rest after a change before it is saved in the profile of the game, in ms: they often come several at a time. */
const KEEP_DELAY = 2000

/** The demo has its own settings, so that trying it never changes the real ones. */
const suffix = (demo: boolean) => (demo ? '-demo' : '')
const configKey = (demo: boolean) => `keylixir-automation${suffix(demo)}`
const loadedKey = (demo: boolean) => `keylixir-loaded-game${suffix(demo)}`
const balanceKey = (demo: boolean) => `keylixir-white-balance${suffix(demo)}`
const readAnswers = (demo: boolean) => parseAnswers(localStorage.getItem(balanceKey(demo)))

/** Game whose profile was in place when the app was last open. */
function loadedGame(demo: boolean) {
  try {
    return String((JSON.parse(localStorage.getItem(loadedKey(demo)) ?? '[]') as unknown[])[0] ?? '')
  } catch {
    return ''
  }
}

/** Follows the running games and loads their profiles. */
export function useAutomation(session: Session | null, library: Library, change: Store['change'], atRest: () => Promise<void>, notify: Store['notify']) {
  const demo = session?.demo ?? false
  const [configs, setConfigs] = useState(() => ({
    real: parseAutomation(localStorage.getItem(configKey(false))), demo: parseAutomation(localStorage.getItem(configKey(true))),
  }))
  const automation = demo ? configs.demo : configs.real
  const [answers, setAnswers] = useState(() => ({ real: readAnswers(false), demo: readAnswers(true) }))
  const [keepAnswers] = useState(() => (demo: boolean, change: (a: Answers) => Answers) => {
    const next = change(readAnswers(demo))
    localStorage.setItem(balanceKey(demo), JSON.stringify(next))
    setAnswers((c) => (demo ? { ...c, demo: next } : { ...c, real: next }))
  })
  /** Running games, the last one used at the end; null until the first answer. */
  const [order, setOrder] = useState<string[] | null>(null)
  /** What Windows no longer gives. */
  const [lost, setLost] = useState<Seen['lost']>(null)
  const game = order && automation.enabled ? activeGame(automation, order) : null

  const latest = useRef({ session, automation, game, order, lost, library, change, notify })
  latest.current = { session, automation, game, order, lost, library, change, notify }

  useEffect(() => desktop?.games.onSeen(({ running, front, used, lost }) => {
    setLost(lost)
    if (!running) return
    setOrder((before) => {
      const next = orderOfUse(before, { running, front, used }, before ? '' : loadedGame(latest.current.session?.demo ?? false))
      return before && next.join('|') === before.join('|') ? before : next
    })
  }), [])
  const programs = automation.enabled ? automation.games.map((g) => g.exe).join('|') : ''
  useEffect(() => { void desktop?.games.watch(programs ? programs.split('|') : []) }, [programs])

  /** Games whose profile was announced since they are open. */
  const told = useRef(new Set<string>())

  const kb = session?.kb, board = session?.info.boardId
  const [seen, setSeen] = useState<{ kb: unknown; view: View }>({ kb: null, view: NO_LOANS })
  const view = seen.kb === kb ? seen.view : NO_LOANS
  const borrower = useMemo(() => kb && board ? new Borrower(kb, board, (!demo && desktop?.loans) || memoryLoans(), {
    list: () => latest.current.library.list(),
    damaged: () => latest.current.library.damaged(),
    read: (id) => latest.current.library.read(id),
    save: (profile) => latest.current.library.save(profile),
  }, (next) => setSeen({ kb, view: next }), (id, value) => keepAnswers(demo, (a) => ({ ...a, [id]: { value, use: 'profile' } }))) : null, [kb, board, demo, keepAnswers])
  const current = useRef(borrower)
  current.current = borrower
  /** Connection whose loans were looked at: no game changes anything before. null again once the user leaves it. */
  const checked = useRef<object | null>(null)
  const playing = (): Playing => {
    const { automation: { games, defaultSlot }, order } = latest.current
    return { games, defaultSlot, running: games.filter((g) => order?.includes(g.exe)) }
  }
  const [switcher] = useState(() => new GameSwitcher({
    state: () => {
      const { session, automation, game, order } = latest.current
      return session && order && checked.current === session.kb ? { kb: session.kb, automation, game, owed: !!current.current?.view.loans.length } : null
    },
    memory: {
      get: () => localStorage.getItem(loadedKey(latest.current.session?.demo ?? false)),
      set: (v) => {
        const key = loadedKey(latest.current.session?.demo ?? false)
        if (v) localStorage.setItem(key, v)
        else localStorage.removeItem(key)
      },
    },
    ready: async () => { await latest.current.session?.kb.released() },
    load: async (next) => {
      const { automation, change, notify, session } = latest.current
      const borrower = current.current
      if (!borrower) return false
      const demo = session?.demo ?? false
      const m = text()
      let name = ''
      // Going back to a game that is already open says nothing, unless its profile has to be copied again.
      const first = !next || !told.current.has(next.exe), { copies } = borrower
      const ok = await change(async (kb) => {
        if (next) {
          const loaded = await borrower.play(next, playing(), (id, value) => mayReplace(readAnswers(demo), id, value))
          if (loaded) keepAnswers(demo, (a) => afterLoading(a, loaded.id, loaded.value, loaded.aside))
        } else await borrower.rest(automation.defaultSlot)
        const { names, current } = await kb.profiles()
        name = names[current]
      }, !next ? m.games.returning : first ? m.games.switching(next.name) : '', () => tellFailure(next?.name ?? session?.profiles.names[automation.defaultSlot] ?? ''))
      if (ok && next) told.current.add(next.exe)
      if (ok && (first || borrower.copies !== copies)) notify(next ? m.games.started(next.name, name) : m.games.ended(name))
      return ok
    },
  }))
  const wanted = game && signature(game)
  useEffect(() => { for (const exe of told.current) if (!order?.includes(exe)) told.current.delete(exe) }, [order])
  const known = order !== null
  useEffect(() => {
    if (!borrower || !known) return
    void (async () => {
      if (checked.current !== kb) {
        try {
          const uses = (saved: string) => latest.current.automation.enabled && playing().running.some((g) => savedOf(g) === saved)
          if (await borrower.pending() && !(await latest.current.change(() => borrower.check(uses), text().loans.checking))) return
        } catch (e) {
          // Without them, nobody knows what the slots held: nothing may be borrowed.
          return latest.current.notify(errorText(e), 'error')
        }
        if (current.current !== borrower) return
        // After a cut, the profile of a game still running may not be in place, whatever was remembered.
        const { game, session } = latest.current
        const saved = game ? savedOf(game) : null
        if (saved !== null && !borrower.view.loans.some((l) => l.saved === saved)) localStorage.removeItem(loadedKey(session?.demo ?? false))
        checked.current = kb ?? null
      }
      await switcher.sync()
    })()
  }, [switcher, borrower, kb, known, wanted, automation.enabled])

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Something may have been written to the active profile: if a game has lent it, its saved profile follows. */
  const touched = useCallback(() => {
    clearTimeout(timer.current)
    const borrower = current.current, kb = latest.current.session?.kb
    if (!kb || !borrower?.view.loans.length) return
    timer.current = setTimeout(() => {
      // Tried again when the game closes.
      kb.exclusive(() => borrower.keep()).catch((e) => { if (!(e instanceof ClosedError)) console.warn(e) })
    }, KEEP_DELAY)
  }, [])

  const borrowed = !demo && view.loans.length > 0
  useEffect(() => { void desktop?.background.setBorrowed(borrowed) }, [borrowed])
  /** The user leaves the keyboard: it gets back what it held. What could not be done waits for the next connection. */
  const giveAllBack = useCallback(async () => {
    const borrower = current.current
    clearTimeout(timer.current)
    checked.current = null
    if (!borrower?.view.loans.length || latest.current.session?.demo) return
    localStorage.removeItem(loadedKey(false))
    await latest.current.change(() => borrower.rest(latest.current.automation.defaultSlot), text().loans.returning)
  }, [])
  useEffect(() => desktop?.background.onReturning(() => { void giveAllBack().then(atRest).finally(() => desktop?.background.returned()) }), [giveAllBack, atRest])

  return {
    automation, game, running: order ?? [], lost, touched,
    loans: {
      lent: view.loans, questions: view.questions, giveAllBack,
      heldOf: (slot: number) => borrower?.heldOf(slot),
      settle: (slot: number, answer: 'original' | 'here') => change(async () => { await borrower?.settle(slot, answer, text().loans.copyName) }, answer === 'original' ? text().loans.returning : ''),
      /** Before this saved profile is deleted. */
      release: async (saved: string) => !view.loans.some((l) => l.saved === saved) || change(async () => { await borrower?.release(saved) }, text().loans.returning),
      /** Another profile takes the place of the active one. Inside `change`. */
      replace: async (action: () => Promise<unknown>) => { await (borrower ? borrower.replace(action) : action()) },
      /** Runs `action` once nothing is borrowed, then brings back the saved profile of the game. */
      apart: async (action: () => Promise<unknown>) => {
        if (view.loans.length && !(await change(() => borrower!.rest(automation.defaultSlot), text().loans.returning))) return
        if (game && savedOf(game) !== null) localStorage.removeItem(loadedKey(demo))
        await action()
        await switcher.sync()
      },
      /** After a reset of the keyboard. Inside `run`. */
      forget: async () => { await borrower?.forget() },
    },
    balance: {
      /** Saved profiles whose colour correction was left out: the user has not chosen yet. */
      waiting: Object.entries(demo ? answers.demo : answers.real).flatMap(([id, a]) => (a.use === null ? [id] : [])),
      answer: (id: string, answer: Answer) => keepAnswers(demo, (a) => ({ ...a, [id]: answer })),
      /** The saved profile was replaced or deleted. */
      forget: (id: string) => keepAnswers(demo, (a) => without(a, id)),
    },
    setAutomation: (next: Automation) => {
      localStorage.setItem(configKey(demo), JSON.stringify(next))
      setConfigs((c) => (demo ? { ...c, demo: next } : { ...c, real: next }))
    },
  }
}
