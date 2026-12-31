import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useLiveChoice } from './board/backlight'
import { Brand } from './ui/brand'
import { Divider, Icon, PageDye, type IconName } from './ui/glassware'
import { History } from './history'
import { LightHistory } from './lightHistory'
import { failures } from './card'
import { useText } from './i18n'
import { useFeedback } from './ui/feedback'
import { useLibrary } from './profiles/library'
import { Button, Dyes, Gauge, Link, Pour, Select } from './liquid'
import { BalanceReminder } from './pages/balance'
import { Keys, type Tab } from './pages/Keys'
import { LoanReminder } from './pages/loans'
import { Macros } from './pages/Macros'
import { ProfilesPage } from './pages/Profiles'
import { SettingsPage } from './pages/Settings'
import { StoreContext, type Store } from './state'
import { useAutomation } from './profiles/useAutomation'
import { useBackground } from './useBackground'
import { useSession } from './session/useSession'
import { useWrites } from './session/useWrites'
import { useProfileCard } from './useProfileCard'
import { useTrayProfiles } from './useTrayProfiles'
import { RELEASES, releasePage } from './updates'
import { useUpdates } from './useUpdates'
import { useUnsaved } from './useUnsaved'
import { usePreviewCuts } from './board/previewCuts'
import { useStopNotices } from './session/stopNotices'
import { Welcome } from './Welcome'

/** The first pages share the keyboard shown on screen; the others stand on their own. */
const PAGES: { id: Tab | 'macro' | 'profiles' | 'settings'; icon: IconName }[] = [
  { id: 'light', icon: 'bulb' }, { id: 'map', icon: 'molecule' }, { id: 'sense', icon: 'dropper' }, { id: 'adv', icon: 'roundFlask' },
  { id: 'calibrate', icon: 'cylinder' },
  { id: 'macro', icon: 'tubes' }, { id: 'profiles', icon: 'flask' }, { id: 'settings', icon: 'scales' },
]
type Page = (typeof PAGES)[number]['id']

export function App() {
  const m = useText()
  const { notify, confirm, choose, view } = useFeedback()
  const connection = useSession(notify)
  const { session, progress, activity, error, restarting, changing, lightingVersion, refreshLighting, connect, change, giveUp, atRest, leave, heldBack, errorSaid, cutCalibration, calibrationSaid } = connection
  const library = useLibrary(session?.info.boardId)
  const { automation, setAutomation, running, lost, game, balance, loans, touched } = useAutomation(session, library, change, atRest, notify)
  const background = useBackground()
  const updates = useUpdates(running.length > 0)
  const [live, setLive] = useLiveChoice()
  const preview = usePreviewCuts()
  const [page, setPage] = useState<Page>('light')
  /** Same page with new values: the panels do not play their entrance again. */
  const [still, setStill] = useState(true)
  const shell = useRef<HTMLDivElement>(null)
  const { drafts, mayLeave, unsaved, kept } = useUnsaved(session, page, confirm)
  if (changing && !still) setStill(true)
  /** What the user knows that Windows no longer gives. Forgotten once it is back: the next time is another one. */
  const [lostSaid, setLostSaid] = useState<typeof lost>(null)
  if (!lost && lostSaid) setLostSaid(null)

  const [history] = useState(() => new History())
  const [lightHistory] = useState(() => new LightHistory())
  const forget = useCallback(() => { history.clear(); lightHistory.clear() }, [history, lightHistory])
  // What it holds belongs to one profile, of one keyboard, for one system.
  useEffect(() => forget, [forget, session?.kb, session?.profiles.current, session?.settings.system])

  const base = useWrites(connection, notify, touched, forget)
  useTrayProfiles(base, !changing && progress === null)
  useProfileCard(session, !changing && progress === null, heldBack, failures)
  const store: Store | null = base && { ...base, notify, confirm, choose, drafts, mayLeave, giveUp, lightingVersion, refreshLighting, preview: preview.cuts, live, setLive, library, automation, setAutomation, running, lost, game, balance, loans, background, updates, history, lightHistory }

  const go = async (id: Page) => {
    if (id !== page) {
      if (!(await mayLeave())) return
      setStill(false)
    }
    setPage(id)
    shell.current?.scrollTo(0, 0)
  }
  const lasting = useStopNotices(cutCalibration, calibrationSaid)
  if (preview.shown) lasting.push({ text: m.errors.previewCut, error: true, close: preview.close })
  if (lost && lost !== lostSaid) lasting.push({ text: m.games.unreadable[lost], error: true, close: () => setLostSaid(lost) })
  if (updates.shown) lasting.push({ text: m.updates.available(updates.shown), error: false, close: updates.close, link: { text: m.updates.see, to: releasePage(updates.shown), followed: updates.close } })
  if (error) lasting.push({ text: error.text, error: true, close: errorSaid, link: error.newer ? { text: m.updates.all, to: RELEASES } : undefined })

  return (
    <>
      <Dyes />
      {store ? (
        <StoreContext.Provider value={store}>
          <div className="shell" ref={shell}>
            <div className="bar">
              <Brand />
              <nav aria-label={m.nav.label}>
                {PAGES.map(({ id, icon }) => (
                  <Fragment key={id}>
                    {id === 'macro' && <Divider />}
                    <button type="button" aria-current={id === page ? 'page' : undefined} onClick={() => void go(id)}><Icon name={icon} />{m.nav[id]}</button>
                  </Fragment>
                ))}
                <PageDye profile={store.profiles.current} />
                <Pour index={PAGES.findIndex(({ id }) => id === page)} rise={12} />
              </nav>
              <div className="active-profile">
                {store.demo && <span className="badge">{m.app.demoBadge}</span>}
                <Select label={m.app.activeProfile} value={store.profiles.current} disabled={changing} options={store.profiles.names.map((name, value) => ({ value, name }))}
                  onChange={async (v) => { if (await mayLeave()) await change((kb) => kb.setProfile(Number(v))) }} />
                <Button onClick={async () => {
                  if (unsaved && !(await confirm(m.app.dropTitle, m.app.notSaved(unsaved), m.app.drop))) return
                  drafts.clear()
                  await loans.giveAllBack()
                  leave()
                }}>{m.app.disconnect}</Button>
              </div>
            </div>
            {/* While reading again, the page still shows the old values: it must not write them to the new profile. */}
            <main className={still ? 'still' : undefined} inert={changing || progress !== null}>
              <h1 className="sr">{m.nav[page]}</h1>
              <LoanReminder />
              <BalanceReminder />
              {kept && <p className="reminder" role="status">{m.app.kept(kept)}</p>}
              {!live && page !== 'macro' && page !== 'profiles' && page !== 'settings' && (
                <p className="reminder">{m.app.still}<Link onClick={() => void go('settings')}>{m.app.goLive}</Link></p>
              )}
              {page === 'macro' ? <Macros /> : page === 'profiles' ? <ProfilesPage /> : page === 'settings' ? <SettingsPage />
                : <Keys tab={page} openAdvanced={() => void go('adv')} />}
            </main>
          </div>
        </StoreContext.Provider>
      ) : (
        <Welcome progress={progress} restarting={restarting} connect={connect} />
      )}
      {view(lasting, (progress !== null || activity) && (
        <div className={`loading${activity ? ' now' : ''}`} role="status">
          <span>{activity || m.app.reading}</span>
          <Gauge label={m.app.progress} value={activity ? undefined : progress ?? undefined} />
        </div>
      ))}
    </>
  )
}
