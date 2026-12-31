import { useEffect, useState } from 'react'
import { savedOf, type Game, type Target } from '../profiles/automation'
import { desktop, type Program } from '../desktop'
import { AppError, useText } from '../i18n'
import { Button, Empty, Link, Select, Sign } from '../liquid'
import { useStore } from '../state'
import { Switch } from '../ui/ui'

const encode = (t: Target | null) => (!t ? '' : 'slot' in t ? `slot:${t.slot}` : `saved:${t.saved}`)
const decode = (value: string): Target | null => {
  const [kind, id] = value.split(':')
  return kind === 'slot' ? { slot: Number(id) } : kind === 'saved' ? { saved: id } : null
}

/** The games that have their own profile. */
export function Games() {
  const m = useText()
  const { profiles, library, automation, setAutomation, running, lost, game: active, loans, notify, background } = useStore()
  const [picking, setPicking] = useState(false)
  const { games, defaultSlot } = automation
  /** Under their own names, also while a game borrows one. */
  const slots = profiles.names.map((name, i) => loans.lent.find((l) => l.slot === i)?.name ?? name)
  /** One list, wherever a profile is stored. A name found in both places says which one is meant. */
  const choices = [
    ...slots.map((name, i) => ({ value: `slot:${i}`, name })),
    ...library.profiles.map((p) => ({ value: `saved:${p.id}`, name: slots.includes(p.name) ? m.games.savedName(p.name) : p.name })),
  ]
  /** Its saved profile has been deleted. */
  const isGone = (g: Game) => savedOf(g) !== null && !library.profiles.some((p) => p.id === savedOf(g))
  const setGame = (exe: string, change: Partial<Game>) =>
    setAutomation({ ...automation, games: games.map((g) => (g.exe === exe ? { ...g, ...change } : g)) })

  const add = ({ exe, name }: Program) => {
    setPicking(false)
    if (games.some((g) => g.exe === exe)) return notify(m.games.already, 'hint')
    // Until now nothing depended on the default profile: start from the one in use.
    setAutomation({ ...automation, defaultSlot: games.length ? defaultSlot : profiles.current, games: [...games, { exe, name, target: null }] })
  }
  if (!desktop) return <section><h2>{m.games.title}</h2><p className="muted">{m.games.desktopOnly}</p></section>
  return (
    <section className="games">
      <h2>{m.games.title}</h2>
      <p className="muted">{m.games.hint}</p>
      {lost && <p className="error" role="status">{m.games.unreadable[lost]}</p>}
      {games.length > 0 ? (
        <ul className="rows">
          {games.map((g) => (
            <li key={g.exe} className={g.exe === active?.exe ? 'current' : undefined}>
              <span className="game" title={g.exe}><strong>{g.name}</strong><small>{g.exe}</small></span>
              {running.includes(g.exe) && <span className="badge on">{m.games.running}</span>}
              <Select label={m.games.profileFor(g.name)} value={isGone(g) ? '' : encode(g.target)}
                onChange={(v) => setGame(g.exe, { target: decode(v) })}
                options={[{ value: '', name: m.games.missing, disabled: true }, ...choices]} />
              <Button aria-label={m.games.remove(g.name)} title={m.games.remove(g.name)} onClick={() => setAutomation({ ...automation, games: games.filter((x) => x !== g) })}><Sign name="cross" /></Button>
            </li>
          ))}
        </ul>
      ) : !picking && <Empty>{m.games.empty}</Empty>}
      {picking ? <ProgramPicker known={games.map((g) => g.exe)} onPick={add} onClose={() => setPicking(false)} />
        : <Button className={games.length ? undefined : 'primary'} onClick={() => setPicking(true)}>{m.games.add}</Button>}

      {games.length > 0 && (
        <>
          <div className="field"><span>{m.games.defaultSlot}</span>
            <Select label={m.games.defaultSlot} value={defaultSlot} onChange={(v) => setAutomation({ ...automation, defaultSlot: Number(v) })}
              options={slots.map((name, value) => ({ value, name }))} />
          </div>
          <p className="muted">{m.games.defaultHint}</p>
          <Switch name={m.games.enable} hint={m.games.enableHint} checked={automation.enabled} onChange={(enabled) => setAutomation({ ...automation, enabled })} />
        </>
      )}
      {/* Also without a game: the menu of the icon changes profile. */}
      <Switch name={m.games.background} hint={m.games.backgroundHint} checked={background.on} onChange={background.setOn} />
      {background.autostart !== null && <Switch name={m.games.autostart} checked={background.autostart} disabled={!background.on} onChange={background.setAutostart} />}
    </section>
  )
}

function ProgramPicker({ known, onPick, onClose }: { known: string[]; onPick: (p: Program) => void; onClose: () => void }) {
  const m = useText()
  const { read } = useStore()
  const [programs, setPrograms] = useState<Program[] | null>(null)
  const search = () => {
    setPrograms(null)
    void read(async () => setPrograms(await desktop!.games.programs().catch((e) => {
      console.warn(e)
      throw new AppError((x) => x.errors.programs)
    }))).then((ok) => { if (!ok) setPrograms([]) })
  }
  useEffect(search, [])
  const offered = programs?.filter((p) => !known.includes(p.exe))
  return (
    <div className="program-picker" role="group" aria-label={m.games.pick}>
      <div className="toolbar">
        <h3>{m.games.pick}</h3>
        <Link disabled={!programs} onClick={search}>{m.games.refresh}</Link>
        <Link onClick={onClose}>{m.games.close}</Link>
      </div>
      <div className="offers">
        {!offered ? <p className="muted" role="status">{m.games.searching}</p>
          : offered.length ? offered.map((p) => <Button key={p.exe} onClick={() => onPick(p)}>{p.name}<small>{p.exe}</small></Button>)
          : <p className="muted">{m.games.noneOpen}</p>}
      </div>
      <p className="muted">{m.games.pickHint}</p>
      <Button onClick={() => void read(async () => {
        const found = await desktop!.games.browse()
        if (found) onPick(found)
      })}>{m.games.browse}</Button>
    </div>
  )
}
