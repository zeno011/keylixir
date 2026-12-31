import { useRef, useState } from 'react'
import { Tube } from '../ui/glassware'
import { MacroDemo } from '../lesson/demo'
import { useDraft } from '../drafts'
import { AppError, useText } from '../i18n'
import { Button, Field, Fold, Pour, Select, Sign } from '../liquid'
import type { MacroAction } from '../protocol/codec'
import type { Macro } from '../protocol/keyboard'
import { label } from '../protocol/keycodes'
import { useStore } from '../state'
import { KeyPicker } from '../ui/ui'
import { Reading, Unread, useReading } from './reading'
import { MAX_DELAY, useRecording, whole } from './recording'

const FOREVER = 65535

export function Macros() {
  const t = useText()
  const { kb, run, confirm, profiles, mayLeave, drafts } = useStore()
  const profile = useRef(profiles.current)
  profile.current = profiles.current
  const [all, setAll] = useState<{ capacity: number; macros: Macro[]; profile: number } | null>(null)
  const [id, setId] = useState(0)
  const [draft, setDraft] = useState<Macro | null>(null)
  const { recording, setRecording } = useRecording((change) => setDraft((d) => d && { ...d, data: change(d.data) }))
  const [editing, setEditing] = useState<number | null>(null)
  const [uniform, setUniform] = useState(20)
  const { failed, again } = useReading(async (current) => {
    setRecording(false)
    // The old macros stay on screen until the new ones arrive.
    const found = await kb.macros()
    if (!current()) return
    setAll({ ...found, profile: profiles.current })
    // Changes left here when another profile took the place of this one.
    const left = drafts.find(drafts.keyOf('macro', profiles.current))
    const kept = left && (JSON.parse(left.value) as { id: number; draft: Macro })
    if (kept) setId(kept.id)
    setDraft(kept ? kept.draft : found.macros[id])
    setEditing(null)
  }, [kb, profiles.current])

  const dirty = !!all && !!draft && JSON.stringify(draft) !== JSON.stringify(all.macros[id])
  useDraft('macro', all?.profile ?? profiles.current, all ? (dirty ? JSON.stringify({ id, draft }) : null) : undefined)
  if (!all || !draft) return failed ? <Unread again={again} /> : <Reading />
  const used = all.macros.reduce((n, m, i) => n + (i === id ? draft.data.length : m.data.length), 0)
  const setData = (data: MacroAction[]) => setDraft({ ...draft, data })
  const change = (i: number, p: Partial<MacroAction>) => setData(draft.data.map((a, j) => (j === i ? { ...a, ...p } : a)))
  const move = (i: number, by: number) => {
    const data = draft.data.slice()
    const [item] = data.splice(i, 1)
    data.splice(i + by, 0, item)
    setData(data)
    setEditing(null)
  }
  const add = () => {
    setData([...draft.data, { down: true, delay: uniform, code: 4 }, { down: false, delay: uniform, code: 4 }])
    setEditing(draft.data.length)
  }
  const open = async (i: number) => {
    setRecording(false)
    if (!(await mayLeave(all.profile))) return
    setEditing(null)
    setDraft(all.macros[i])
    setId(i)
  }
  const save = (m: Macro, success: string) =>
    run(async () => {
      if (all.profile !== profile.current) throw new AppError((x) => x.errors.profileChanged)
      const repeat = m.mode >= 4 ? FOREVER : whole(m.repeat === FOREVER ? 1 : m.repeat, 1, 9999)
      const saved = { ...m, repeat, actions: m.data.length, valid: m.data.length > 0 }
      await kb.setMacro(id, saved)
      setAll({ ...all, macros: all.macros.map((x, i) => (i === id ? saved : x)) })
      setDraft(saved)
    }, success)
  const held = draft.data.filter((a, i) => a.down && !draft.data.slice(i).some((b) => !b.down && b.code === a.code))

  return (
    <>
      <div className="toolbar"><span>{t.macro.used(used, all.capacity)}</span></div>
      <div className="split">
        <div className="list" role="group" aria-label={t.nav.macro}>
          <Pour index={id} />
          {all.macros.map((m, i) => ({ i, size: (i === id ? draft : m).data.length })).map(({ i, size }) => (
            <button key={i} type="button" aria-pressed={i === id} onClick={() => i !== id && open(i)}><Tube level={size ? Math.min(1, 0.25 + size / 60) : 0} bubbling={recording && i === id} />{t.macro.name(i + 1)}<small>{size ? t.macro.actions(size) : t.macro.empty}</small></button>
          ))}
        </div>
        <section>
          <div className="field"><span>{t.macro.trigger}</span>
            <Select label={t.macro.trigger} value={draft.mode} options={t.macro.modes.map((name, value) => ({ value, name }))} onChange={(v) => setDraft({ ...draft, mode: Number(v) })} />
          </div>
          {draft.mode < 4 && (
            <label className="field">{t.macro.repeat}
              <Field type="number" min={1} max={9999} value={draft.repeat === FOREVER ? 1 : draft.repeat} onChange={(e) => setDraft({ ...draft, repeat: whole(Number(e.target.value), 1, 9999) })} />
            </label>
          )}
          <Fold name={t.macro.guide}><MacroDemo mode={draft.mode} /></Fold>
          <div className="toolbar">
            <Button className={recording ? 'danger recording' : ''} onClick={(e) => { e.currentTarget.blur(); setRecording(!recording) }}>{recording ? t.macro.stopRecord : t.macro.record}</Button>
            <Button disabled={recording} onClick={add}>{t.macro.add}</Button>
            <label>{t.macro.sameDelay} <Field type="number" min={1} max={MAX_DELAY} value={uniform} onChange={(e) => setUniform(whole(Number(e.target.value), 1, MAX_DELAY))} /> ms</label>
            <Button disabled={!draft.data.length} onClick={() => setData(draft.data.map((a) => ({ ...a, delay: uniform })))}>{t.macro.apply}</Button>
          </div>
          {recording && <p className="warn" role="status">{t.macro.recording}</p>}
          <ol className="actions-list">
            {draft.data.map((a, i) => (
              <li key={i}>
                <Button onClick={() => change(i, { down: !a.down })}>{a.down ? t.macro.down : t.macro.up}</Button>
                <Button aria-pressed={editing === i} onClick={() => setEditing(editing === i ? null : i)}>{label(a.code)}</Button>
                <label>{t.macro.then} <Field type="number" aria-label={t.macro.delay} min={0} max={MAX_DELAY} value={a.delay} onChange={(e) => change(i, { delay: whole(Number(e.target.value), 0, MAX_DELAY) })} /> ms</label>
                <Button aria-label={t.macro.moveUp} disabled={!i} onClick={() => move(i, -1)}><Sign name="up" /></Button>
                <Button aria-label={t.macro.moveDown} disabled={i === draft.data.length - 1} onClick={() => move(i, 1)}><Sign name="down" /></Button>
                <Button aria-label={t.common.delete} onClick={() => { setEditing(null); setData(draft.data.filter((_, j) => j !== i)) }}><Sign name="cross" /></Button>
                {editing === i && <KeyPicker basicOnly value={a.code} onPick={(code) => { change(i, { code }); setEditing(null) }} />}
              </li>
            ))}
          </ol>
          {!draft.data.length && !recording && <p className="muted">{t.macro.emptyHint(id + 1)}</p>}
          {!recording && held.length > 0 && <p className="warn">{t.macro.held([...new Set(held.map((a) => label(a.code)))].join(', '))}</p>}
          <div className="actions">
            <Button className="primary" disabled={!dirty || recording || used > all.capacity} onClick={() => save(draft, t.macro.saved)}>{t.macro.save}</Button>
            <Button disabled={recording || !all.macros[id].data.length} onClick={async () => {
              if (await confirm(t.macro.clearTitle(id + 1), t.macro.clearBody, t.macro.clear)) await save({ ...draft, data: [] }, t.macro.cleared)
            }}>{t.macro.clear}</Button>
            {used > all.capacity && <span className="warn">{t.macro.full}</span>}
          </div>
        </section>
      </div>
    </>
  )
}
