import { useRef, useState } from 'react'
import { LitBoard } from '../board/backlight'
import { SenseDemo } from '../lesson/demo'
import { perfChanges, type Entry } from '../history'
import { useText } from '../i18n'
import { Button, Empty, Fold } from '../liquid'
import type { Performance } from '../protocol/codec'
import { keyId } from '../protocol/keyboard'
import { DEFAULT_RANGE } from '../protocol/sizes'
import { useStore } from '../state'
import { Slider, Switch } from '../ui/ui'
import { changes, common } from './common'
import type { Selection } from './Keys'
import { Presets } from './Presets'
import { fitted } from './presetValues'
import { Undo } from './Undo'

/** Movement keys of an AZERTY keyboard (WASD on QWERTY). */
const ZQSD = [26, 4, 22, 7]

export function Sensitivity({ selected, setSelected }: Selection) {
  const m = useText()
  const { kb, keys, settings, patchKeys, latestKey, run, history } = useStore()
  const [showDead, setShowDead] = useState(false)
  /** Up to date even before React has drawn the last key of a slide. */
  const latest = useRef(selected)
  latest.current = selected
  /** What the slide does, decided by its first key: it adds, or removes. */
  const adding = useRef(true)
  const reach = (id: string, first: boolean) => {
    const has = latest.current.includes(id)
    if (first) adding.current = !has
    if (has === adding.current) return
    latest.current = has ? latest.current.filter((x) => x !== id) : [...latest.current, id]
    setSelected(latest.current)
  }
  const chosen = keys.filter((k) => selected.includes(keyId(k)))
  const p = keys.find((k) => keyId(k) === selected.at(-1))?.perf
  const ranges = chosen.map((k) => (k.perf.axisRange ? k.perf.axisRange / 1000 : DEFAULT_RANGE))
  const max = ranges.length ? Math.min(...ranges) : DEFAULT_RANGE
  const step = settings.precision
  /** `change`: what is new, for each key when it depends on it. */
  const write = (change: Partial<Performance> | ((perf: Performance) => Partial<Performance>)) =>
    run(async () => {
      const written = new Map<string, Performance>()
      const entry: Entry = []
      try {
        for (const k of chosen) {
          const before = latestKey(k).perf
          const next = typeof change === 'function' ? change(before) : change
          if (!changes(before, next)) continue
          const perf = { ...before, ...next }
          await kb.setPerformance(k, perf)
          written.set(keyId(k), perf)
          entry.push(...perfChanges(keyId(k), before, perf))
        }
      } finally {
        // Together, also when it stops halfway: key by key, the page would show them as mixed meanwhile.
        if (written.size) patchKeys([...written.keys()], (k) => ({ perf: written.get(keyId(k))! }))
        history.add(entry)
      }
    })
  const perfs = chosen.map((k) => k.perf)
  const rapid = perfs.filter((x) => x.mode === 1).length
  /** The two modes do not have the same settings: one is chosen first. */
  const mixedMode = rapid > 0 && rapid < perfs.length
  const slider = (name: string, field: keyof Performance, min: number, top: number, change = (v: number): Partial<Performance> => ({ [field]: v })) => {
    const now = common(perfs, field)
    const mixed = 'from' in now
    return <Slider name={name} unit="mm" min={min} max={top} step={step} value={mixed ? now.from : now.same} mixed={mixed ? m.sense.mixed(now.from, now.to) : undefined} onCommit={(v) => write(change(v))} />
  }

  return (
    <>
      <div className="toolbar">
        <span>{selected.length > 0 && m.sense.selected(selected.length)}</span>
        <Button onClick={() => setSelected(keys.map(keyId))}>{m.sense.all}</Button>
        <Button onClick={() => setSelected(keys.map(keyId).filter((id) => !selected.includes(id)))}>{m.sense.invert}</Button>
        <Button onClick={() => setSelected(keys.filter((k) => ZQSD.includes(k.codes[0])).map(keyId))}>ZQSD</Button>
        <Button onClick={() => setSelected([])}>{m.sense.none}</Button>
        <Undo />
      </div>
      <LitBoard keys={keys} selected={selected} sliding onKey={(k, first) => reach(keyId(k), first)}
        caption={({ perf }) => (showDead ? `${perf.deadTop} / ${perf.deadBottom}` : perf.mode === 1 ? `RT ${perf.rtPress}/${perf.rtRelease}` : perf.press)} />
      <section className="two">
        <div>
          <h2>{m.sense.trigger}</h2>
          {p && <Switch name={m.sense.rapid} hint={mixedMode ? m.sense.mixedRapid(rapid, perfs.length) : m.sense.rapidHint} checked={p.mode === 1} mixed={mixedMode} onChange={(on) => write({ mode: on ? 1 : 0 })} />}
          {!p ? <Empty>{m.sense.select}</Empty> : mixedMode ? <p className="muted">{m.sense.chooseMode}</p> : p.mode === 1 ? (
            <>
              {slider(m.sense.first, 'rtFirst', step, max)}
              {slider(m.sense.press, 'rtPress', step, max)}
              {slider(m.sense.release, 'rtRelease', step, max)}
            </>
          ) : slider(m.sense.point, 'press', step, max, (v) => ({ press: v, release: v }))}
        </div>
        <div>
          <h2>{m.sense.dead}</h2>
          <Switch name={m.sense.showDead} hint={m.sense.showDeadHint} checked={showDead} onChange={setShowDead} />
          {p && slider(m.sense.top, 'deadTop', 0, 1)}
          {p && slider(m.sense.bottom, 'deadBottom', 0, 1)}
        </div>
      </section>
      <Presets perfs={perfs} step={step} onApply={(values) => void write((perf) => fitted(values, perf, step))} />
      <section><Fold name={m.sense.guide}><SenseDemo perf={p} rapid={p?.mode === 1} travel={max} /></Fold></section>
    </>
  )
}
