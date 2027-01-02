import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from 'react'
import { useText } from '../i18n'
import { Button, Field, Liquid, Pour, Sign, useTube } from '../liquid'
import { GROUPS, MODIFIERS, combo, label, describe } from '../protocol/keycodes'

/** Slider and field: only writes to the keyboard on release or on Enter. */
export function Slider(p: {
  name: string
  value: number
  /** Several values at once: `text` says which, and `value` is only where the thumb waits. Nothing is written until the user gives one. */
  mixed?: string
  min: number
  max: number
  step: number
  unit?: string
  /** Colour of the filling; the one of the app by default. */
  tint?: string
  /** The field goes back to `value` when the answer is false: what was refused must not be sent again by the next commit. */
  onCommit: (v: number) => void | Promise<boolean>
}) {
  const id = useId()
  const shown = p.mixed === undefined ? String(p.value) : ''
  const [draft, setDraft] = useState(shown)
  const number = draft === '' && p.mixed !== undefined ? p.value : Number(draft.replace(',', '.')) || 0
  const { view, stir } = useTube(Math.min(1, Math.max(0, (number - p.min) / (p.max - p.min || 1))))
  useEffect(() => setDraft(shown), [shown])
  const actual = useRef(shown)
  actual.current = shown
  const commit = async () => {
    const n = Number(draft.replace(',', '.'))
    if (draft.trim() === '' || !Number.isFinite(n)) return setDraft(shown)
    const v = Number(Math.min(p.max, Math.max(p.min, Math.round(n / p.step) * p.step)).toFixed(3))
    setDraft(String(v))
    if ((p.mixed !== undefined || v !== p.value) && await p.onCommit(v) === false) setDraft(actual.current)
  }
  const shared = { onBlur: commit, onChange: (e: { target: { value: string } }) => setDraft(e.target.value) }
  return (
    <div className="slider">
      <label htmlFor={id}>{p.name}{p.mixed !== undefined && <small>{p.mixed}</small>}</label>
      <span className="range" style={{ '--from': p.tint, '--to': p.tint } as CSSProperties}>
        <span className="groove"><svg ref={view} aria-hidden="true">
          <linearGradient id={`${id}-tint`}><stop stopColor="var(--from)" /><stop offset="1" stopColor="var(--to)" /></linearGradient>
          <g fill={`url(#${id}-tint)`}><path className="behind" /><path /><path className="crest" /></g>
        </svg></span>
        <input id={id} type="range" min={p.min} max={p.max} step={p.step} value={number} aria-valuetext={draft === '' ? p.mixed : undefined} {...shared} onChange={(e) => { stir(); setDraft(e.target.value) }} onPointerUp={commit} onKeyUp={commit} />
      </span>
      <Field aria-label={`${p.name}, ${p.unit ?? `${p.min}–${p.max}`}`} type="text" inputMode="decimal" unit={p.unit} placeholder={p.mixed === undefined ? undefined : '–'} value={draft} {...shared} onKeyDown={(e) => e.key === 'Enter' && commit()} />
    </div>
  )
}

/** `mixed`: on for a part of what it sets. It is then a checkbox, as a switch has no such state for a screen reader; a click turns everything on. */
export function Switch(p: { name: string; hint?: string; checked: boolean; mixed?: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  // A click clears it, also when the change is then refused.
  useEffect(() => { input.current!.indeterminate = !!p.mixed })
  return (
    <label className="switch">
      <input ref={input} type="checkbox" role={p.mixed ? undefined : 'switch'} checked={p.checked && !p.mixed} disabled={p.disabled}
        onChange={(e) => { const on = e.target.checked; e.target.indeterminate = !!p.mixed; p.onChange(on) }} />
      <span>
        {p.name}
        {p.hint && <small>{p.hint}</small>}
      </span>
    </label>
  )
}

export function Choice<T extends string | number>(p: { label: string; value: T; options: { value: T; name: string; /** Shown before the name. */ mark?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={p.label}>
      <Pour index={p.options.findIndex((o) => o.value === p.value)} />
      {p.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === p.value} onClick={() => o.value !== p.value && p.onChange(o.value)}>
          {o.mark}{o.name}
        </button>
      ))}
    </div>
  )
}

/** Choice of a code: search, categories and combinations with modifiers. Without `groups`, only the keys of a keyboard. */
export function KeyPicker(p: { value?: number; onPick: (code: number) => void; groups?: typeof GROUPS; /** Shown under the layer keys. */ layers?: ReactNode }) {
  const m = useText()
  const groups = p.groups ?? [GROUPS[0]]
  const [tab, setTab] = useState(groups[0].id)
  const [query, setQuery] = useState('')
  const [mods, setMods] = useState(0)
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const group = groups.find((g) => g.id === tab) ?? groups[0]
  const found = groups.flatMap((g) => g.codes).filter((c) => fold(label(c)).includes(fold(query)))
  const parts = query ? [found] : group.parts ?? [group.codes]
  const final = (code: number) => (mods && GROUPS[0].codes.includes(code) ? combo(mods, code) : code)
  return (
    <div className="picker">
      <div className="picker-bar">
        <Field type="search" placeholder={m.picker.search} aria-label={m.picker.search} value={query} onChange={(e) => setQuery(e.target.value)} />
        {p.groups && (
          <div className="mods" role="group" aria-label={m.picker.combine}>
            <span>{m.picker.combine}</span>
            {MODIFIERS.map(({ bit, code }) => (
              <Button key={bit} aria-pressed={(mods & bit) !== 0} onClick={() => setMods(mods ^ bit)}>{label(code)}</Button>
            ))}
          </div>
        )}
      </div>
      {groups.length > 1 && !query && (
        <Choice label={m.picker.category} value={group.id} onChange={setTab} options={groups.map((g) => ({ value: g.id, name: m.groups[g.id] }))} />
      )}
      <div className="parts">
        {parts.map((codes, i) => (
          <div key={i} className="codes">
            {codes.map((c) => (
              <Button key={c} aria-pressed={final(c) === p.value} title={describe(c)} onClick={() => p.onPick(final(c))}>{label(c)}</Button>
            ))}
          </div>
        ))}
        {query && !found.length && <p className="muted">{m.picker.none(query)}</p>}
      </div>
      {group.id === 'special' && !query && p.layers}
    </div>
  )
}

/** Name that can be changed in place: the button only appears once something was typed. */
export function NameField(p: { label: string; value: string; onSave: (name: string) => void; onEscape?: () => void; onLeave?: () => void }) {
  const m = useText()
  const [draft, setDraft] = useState(p.value)
  useEffect(() => setDraft(p.value), [p.value])
  const next = draft.trim()
  /** Going from the field to its button is not leaving. */
  const left = (e: FocusEvent<HTMLInputElement | HTMLButtonElement>) => { if (!e.currentTarget.form?.contains(e.relatedTarget)) p.onLeave?.() }
  return (
    <form className="name" onSubmit={(e) => { e.preventDefault(); if (next && next !== p.value) p.onSave(next) }}>
      <Field aria-label={p.label} value={draft} maxLength={32} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => { if (!next) setDraft(p.value); left(e) }}
        onKeyDown={(e) => { if (e.key === 'Escape') { setDraft(p.value); p.onEscape?.() } }} />
      {next && next !== p.value && <Button type="submit" onBlur={left}>{m.common.rename}</Button>}
    </form>
  )
}

/** Button that opens a small list of actions used less often. A click on one of them closes it first: the focus is then free to go elsewhere. */
export function More({ name, hint, children }: { name: string; /** Said under the actions. */ hint?: string; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <Button className="more" aria-label={name} title={name} popoverTarget={id}><Sign name="more" /></Button>
      <div id={id} className="more-list" popover="auto" role="group" aria-label={name}
        onClickCapture={(e) => { if ((e.target as Element).closest('button, label')) e.currentTarget.hidePopover() }}>
        {children}
        {hint && <small>{hint}</small>}
      </div>
    </>
  )
}

export function FileButton(p: { name: string; onFile: (file: File) => void }) {
  return (
    <label className="button"><Liquid />{p.name}
      <input type="file" accept=".json" onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) p.onFile(file)
      }} />
    </label>
  )
}
