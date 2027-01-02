import type { CSSProperties } from 'react'
import { Button, Select, setCalm, useCalm } from '../liquid'
import { AppError, LANGUAGES, currentLanguage, setLanguage, useText, type Language } from '../i18n'
import { REPORT_RATES, type System } from '../protocol/codec'
import { ClosedError, SendError } from '../protocol/transport'
import { desktop } from '../desktop'
import { RELEASES, releasePage } from '../updates'
import { version } from '../../package.json'
import { useStore, type Settings } from '../state'
import { GREYS, setTheme, THEME_IDS, THEMES, tint, useTheme, type Theme } from '../ui/theme'
import { setCard, useCard } from '../card'
import { Choice, Switch } from '../ui/ui'
import { GamepadMode } from './GamepadMode'
import { Missing } from './reading'
import { useSaveAll } from './saveAll'
import { wait } from '../wait'

const SLEEP = [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 120]

export function SettingsPage() {
  const m = useText()
  const { kb, info, settings, patch, run, change, giveUp, choose, notify, loans, applyRate, live, setLive, updates } = useStore()
  const saveAll = useSaveAll()
  const calm = useCalm()
  const theme = useTheme()
  const card = useCard()
  const changeRate = (rate: number) => run(async () => {
    if (await applyRate(rate)) patch({ settings: { ...settings, rate } })
  }, m.common.saved)
  const set = (p: Partial<Settings>, write: () => Promise<unknown>) =>
    run(async () => {
      await write()
      patch({ settings: { ...settings, ...p } })
    }, m.common.saved)
  // What was borrowed can only be put back in the mode in which it was read.
  // Not `run`: giving back what was borrowed may have changed the active profile, and this setting belongs to none of them.
  const switchSystem = (system: System) => loans.apart(() => change(async () => {
    await kb.setSystem(system)
    // Some firmwares go back to the previous mode by themselves after about 50 ms.
    await wait(300)
    if ((await kb.settings()).system !== system) throw new AppError((x) => x.errors.systemRefused)
  }))
  const reset = async () => {
    const answer = await choose(m.settings.resetTitle, m.settings.resetBody, m.settings.resetSave, m.settings.resetErase)
    if (!answer) return
    // What could not be saved is said: the user then decides again.
    if (answer === 'first' && !(await saveAll())) return notify(m.settings.resetStopped, 'error')
    const erase = () => kb.factoryReset().catch((e) => {
      // Never sent: nothing is erased.
      if (e instanceof SendError) throw e
      // What is left on the keyboard is not known. The welcome page says it for as long as needed, so `change` shows nothing.
      giveUp(kb, m.errors.resetUnsure)
      throw new ClosedError()
    })
    // Not `run`: this belongs to no profile, and saving them all has just changed the active one. Everything is read again afterwards:
    // by itself, the app only notices a reset that changes the active profile.
    await change(async () => {
      await erase()
      // What the games borrowed was erased with the rest, and must not come back.
      await loans.forget()
      notify(m.settings.resetDone)
    })
  }
  return (
    <div className="columns">
    <div className="stack">
      <section>
        <h2>{m.settings.system}</h2>
        <p className="muted">{m.settings.systemHint}</p>
        <Choice<System> label={m.settings.system} value={settings.system} options={[{ value: 'WIN', name: 'Windows' }, { value: 'MAC', name: 'Mac' }]}
          onChange={switchSystem} />
        {settings.rate === null || !settings.rates.length ? <Missing name={m.settings.rate} /> : (
          <div className="field"><span>{m.settings.rate}</span>
            <Select label={m.settings.rate} value={settings.rate} options={settings.rates.map((r) => ({ value: r, name: REPORT_RATES[r] }))} onChange={(v) => void changeRate(Number(v))} />
          </div>
        )}
        {settings.sleep === null ? <Missing name={m.settings.sleep} /> : (
          <div className="field"><span>{m.settings.sleep}</span>
            <Select label={m.settings.sleep} value={settings.sleep} onChange={(v) => { const sleep = Number(v); void set({ sleep }, () => kb.setSleep(sleep)) }}
              options={[...[...new Set([...SLEEP, settings.sleep])].filter(Boolean).sort((a, b) => a - b).map((n) => ({ value: n, name: m.settings.minutes(n) })), { value: 0, name: m.settings.never }]} />
          </div>
        )}
        {settings.antiGhost === null ? <Missing name={m.settings.ghost} /> : (
          <Switch name={m.settings.ghost} hint={m.settings.ghostHint} checked={settings.antiGhost}
            onChange={(antiGhost) => set({ antiGhost }, () => kb.setAntiGhost(antiGhost))} />
        )}
      </section>
      <GamepadMode />
    </div>
    <div className="stack">
      <section>
        <h2>{m.settings.display}</h2>
        <div className="themes"><span>{m.settings.theme}</span>
          <Choice<Theme> label={m.settings.theme} value={theme} onChange={setTheme} options={THEME_IDS.map((id) => ({
            value: id, name: m.settings.themes[id],
            mark: <i className="sample" style={{ '--from': THEMES[id].from, '--to': THEMES[id].to, '--ground': tint(GREYS['--bg'], id) } as CSSProperties} />,
          }))} />
          <small>{m.settings.themeHint}</small>
        </div>
        <Switch name={m.light.live} hint={m.light.liveHint} checked={live} onChange={setLive} />
        <Switch name={m.settings.calm} hint={calm.system ? m.settings.calmSystem : m.settings.calmHint} checked={calm.on} disabled={calm.system} onChange={setCalm} />
        {desktop && <Switch name={m.card.choice} hint={m.card.choiceHint} checked={card} onChange={setCard} />}
      </section>
      <section>
        <h2>{m.settings.language}</h2>
        <Choice<Language> label={m.settings.language} value={currentLanguage()} options={LANGUAGES} onChange={setLanguage} />
      </section>
      <section>
        <h2>{m.settings.info}</h2>
        <dl><dt>{m.settings.app}</dt><dd>{version}</dd><dt>{m.settings.firmware}</dt><dd>{info.firmware}</dd><dt>{m.settings.board}</dt><dd>{info.boardId}</dd><dt>{m.settings.circuit}</dt><dd>{info.pcb}</dd></dl>
        <p className="muted">{m.app.independent}</p>
        {updates.newer && <p>{m.updates.available(updates.newer)} <a href={releasePage(updates.newer)} target="_blank" rel="noreferrer">{m.updates.see}</a></p>}
        <div className="actions">
          {desktop && <Button disabled={updates.checking} onClick={async () => {
            const found = await updates.check()
            if (found === 'none') notify(m.updates.none)
            if (found === 'failed') notify(m.updates.failed, 'error')
          }}>{m.updates.check}</Button>}
          <a href={RELEASES} target="_blank" rel="noreferrer">{m.updates.all}</a>
        </div>
        {desktop && <Switch name={m.updates.choice} hint={m.updates.choiceHint} checked={updates.on} onChange={updates.setOn} />}
      </section>
      <section>
        <h2>{m.settings.reset}</h2>
        <p className="muted">{m.settings.resetHint}</p>
        <Button className="danger" onClick={reset}>{m.settings.resetButton}</Button>
      </section>
    </div>
    </div>
  )
}
