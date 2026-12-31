import { useEffect, useState } from 'react'
import { LitBoard } from '../board/backlight'
import { advancedMark } from '../board/board'
import { Demo } from '../lesson/demo'
import { useText } from '../i18n'
import { useDraft } from '../drafts'
import type { Kind } from '../lesson/lesson'
import { Button, Fold, Link, Pour } from '../liquid'
import { keyId, type Key } from '../protocol/keyboard'
import { label } from '../protocol/keycodes'
import { rulesOf } from '../lesson/rules'
import { useStore } from '../state'
import { Choice, KeyPicker, Slider } from '../ui/ui'
import { clearedWith, initial, isPair, mirrored, problem, type Adv } from './functions'
import type { Selection } from './Keys'

const KINDS: Kind[] = ['socd', 'rs', 'dks', 'mpt', 'mt', 'tgl', 'end']
/** Bits of the DKS steps, in the order of `adv.phases`. The bottom of the travel uses two bits. */
const PHASES = [1, 2, 4, 24, 32, 64, 128]

export function Advanced({ selected, setSelected }: Selection) {
  const m = useText()
  const { kb, keys, patchKeys, run, confirm, mayLeave, drafts, profiles } = useStore()
  /** Changes left here when another profile took the place of this one. */
  const [kept] = useState(() => {
    const found = drafts.find(drafts.keyOf('adv', profiles.current))
    return found && (JSON.parse(found.value) as { kind: Kind; draft: Adv; selected: string[] })
  })
  const [kind, setKind] = useState<Kind>(kept?.kind ?? 'socd')
  const [draft, setDraft] = useState<Adv | null>(kept?.draft ?? null)
  /** The draft as it was before the user changed it. */
  const [origin, setOrigin] = useState<Adv | null>(null)
  useDraft('adv', profiles.current, draft && JSON.stringify(draft) !== JSON.stringify(origin) ? JSON.stringify({ kind, draft, selected }) : null)
  const begin = (a: Adv | null) => {
    setDraft(a)
    setOrigin(a)
  }
  const [slot, setSlot] = useState(0)
  const byId = (id: string) => keys.find((k) => keyId(k) === id)
  const pair = isPair(kind)

  const start = (ids: string[], k: Kind) => {
    setKind(k)
    setSelected(ids)
    setSlot(0)
    const chosen = ids.map(byId).filter((x): x is Key => !!x)
    begin(chosen.every((x) => x.advanced.kind !== 'unknown') && chosen.length === (isPair(k) ? 2 : 1) ? initial(k, chosen) : null)
  }
  /** Takes up the function already stored on a key. */
  const load = (key: Key) => {
    const a = key.advanced
    if (a.kind === 'none') return false
    if (a.kind === 'unknown') {
      start([keyId(key)], kind)
      return true
    }
    setKind(a.kind)
    setSelected('other' in a ? [keyId(key), keyId(a.other)] : [keyId(key)])
    setSlot(0)
    begin(a)
    return true
  }
  // The key chosen on another page is taken up here.
  useEffect(() => {
    if (kept) return setSelected(kept.selected)
    const key = byId(selected[0])
    if (key && !load(key)) start([selected[0]], kind)
  }, [])
  const pick = async (key: Key) => {
    if (!(await mayLeave())) return
    const id = keyId(key)
    if (selected.includes(id)) return start(key.advanced.kind === 'none' ? selected.filter((x) => x !== id) : [], kind)
    if (load(key)) return
    const free = selected.filter((x) => byId(x)?.advanced.kind === 'none')
    start([...free, id].slice(pair ? -2 : -1), kind)
  }
  const foreign = selected.some((id) => byId(id)?.advanced.kind === 'unknown')
  const existing = selected.some((id) => (byId(id)?.advanced.kind ?? 'none') !== 'none')

  const clear = async (ids: string[]) => {
    const removed = clearedWith(ids, keys)
    // Together: a wait between the two keys of a pair would leave half of it.
    if (removed.length) await kb.released(...removed)
    for (const k of removed) {
      await kb.setAdvanced(k, { kind: 'none' })
      patchKeys([keyId(k)], () => ({ advanced: { kind: 'none' } }))
    }
  }
  const save = async (a: Adv) => {
    const ok = await run(async () => {
      const key = byId(selected[0])!
      await clear(selected)
      await kb.setAdvanced(key, a)
      patchKeys([selected[0]], () => ({ advanced: a }))
      if ('other' in a) patchKeys([selected[1]], () => ({ advanced: mirrored(a, key) }))
    }, m.adv.saved)
    if (ok) setOrigin(a)
  }
  const remove = async () => {
    if (!(await confirm(m.adv.removeTitle, foreign && !draft ? m.adv.foreignBody : m.adv.removeBody, m.adv.removeAction))) return
    if (await run(() => clear(selected), m.adv.removed)) start([], kind)
  }

  const codes = !draft || draft.kind === 'none' ? [] : draft.kind === 'tgl' ? [draft.code] : draft.codes
  const setCode = (at: number, code: number) => {
    if (!draft || draft.kind === 'none') return
    setDraft(draft.kind === 'tgl' ? { ...draft, code } : { ...draft, codes: draft.codes.map((c, i) => (i === at ? code : c)) })
  }
  const issue = !draft ? '' : foreign ? m.adv.needKnown : problem(draft, m.adv)

  return (
    <>
      <div className="toolbar">
        <span>{draft ? m.adv.configure : pair ? (selected.length && !foreign ? m.adv.second : m.adv.selectTwo) : m.adv.selectOne}</span>
      </div>
      <LitBoard keys={keys} selected={selected} onKey={pick} caption={advancedMark} />
      <div className="split wide">
        <div className="list" role="group" aria-label={m.adv.function}>
          <Pour index={KINDS.indexOf(kind)} />
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={k === kind} onClick={async () => { if (k !== kind && (await mayLeave())) start(selected.slice(0, isPair(k) ? 2 : 1), k) }}>{m.adv.kinds[k].name}<small>{k.toUpperCase()}</small></button>
          ))}
        </div>
      <section>
        {foreign && !draft && (
          <div className="actions">
            <span className="warn">{m.adv.foreign}</span>
            <Button onClick={remove}>{m.adv.remove}</Button>
          </div>
        )}
        <p className="muted">{m.adv.kinds[kind].help}</p>
        <p className="warn">{m.adv.risk}</p>
        <Fold name={m.adv.games(rulesOf(kind).length)}>
          <ul className="rules">
            {rulesOf(kind).map(({ id, status, source }) => (
              <li key={id}>
                <span className={`status ${status}`}>{m.adv.status[status]}</span>
                <span><b>{m.adv.rules[id].name}</b>{m.adv.rules[id].text}</span>
                <a href={source} target="_blank" rel="noreferrer" aria-label={`${m.adv.source}: ${m.adv.rules[id].name}`}>{m.adv.source}</a>
              </li>
            ))}
          </ul>
          <p className="muted">{m.adv.rulesNote}</p>
        </Fold>
        {!draft || draft.kind === 'none' ? (
          <>
            <Fold name={m.adv.demo}><Demo key={kind} kind={kind} /></Fold>
            <p>{m.adv.editExisting}</p>
          </>
        ) : (
          <>
            {issue !== m.adv.needPriority && <Fold name={m.adv.demo}><Demo key={kind} kind={kind} priority={draft.kind === 'socd' ? draft.priority : undefined} depths={'depths' in draft ? draft.depths : undefined} /></Fold>}
            <div className="slots">
              {codes.map((c, i) => (
                <div key={i}>
                  <Button className="slot" aria-pressed={slot === i} onClick={() => setSlot(i)}><small>{m.adv.kinds[draft.kind as Kind].slots[i]}</small>{c ? label(c) : m.adv.empty}</Button>
                  {draft.kind === 'dks' && PHASES.map((mask, step) => {
                    const on = (draft.phases[i] & mask) === mask
                    return (
                      <label key={mask} className="check">
                        <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, phases: draft.phases.map((v, j) => (j !== i ? v : on ? v & ~mask : v | mask)) })} />
                        {m.adv.phases[step]}
                      </label>
                    )
                  })}
                  {!pair && codes.length > 1 && c !== 0 && <Link onClick={() => setCode(i, 0)}>{m.adv.clearSlot}</Link>}
                </div>
              ))}
            </div>
            {'depths' in draft && draft.depths.map((d, i) => (
              <Slider key={i} name={draft.kind === 'dks' ? [m.adv.minDepth, m.adv.maxDepth][i] : m.adv.depth(i + 1)} unit="mm" min={0.1} max={3.3} step={0.1} value={d}
                onCommit={(v) => setDraft({ ...draft, depths: draft.depths.map((x, j) => (j === i ? v : x)) })} />
            ))}
            {/* TGL also has a duration, but the website does not send it and no effect was seen. */}
            {'time' in draft && draft.kind !== 'tgl' && (
              <Slider name={draft.kind === 'mt' ? m.adv.hold : m.adv.delay} unit="ms" min={0} max={pair ? 50 : 1000} step={1} value={draft.time} onCommit={(time) => setDraft({ ...draft, time })} />
            )}
            {draft.kind === 'socd' && (
              <Choice label={m.adv.priority} value={draft.priority} onChange={(priority) => setDraft({ ...draft, priority })}
                options={m.adv.priorities.map((name, value) => ({ value, name }))} />
            )}
            <KeyPicker basicOnly value={codes[slot]} onPick={(code) => setCode(slot, code)} />
            <div className="actions">
              <Button className="primary" disabled={!!issue} onClick={() => save(draft)}>{m.common.save}</Button>
              {existing && <Button onClick={remove}>{m.adv.remove}</Button>}
              {issue && <span className="warn">{issue}</span>}
            </div>
          </>
        )}
      </section>
      </div>
    </>
  )
}
