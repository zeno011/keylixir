import { useState } from 'react'
import { useText } from '../i18n'
import { Button, Field, Fold, Sign } from '../liquid'
import type { Performance } from '../protocol/codec'
import { useStore } from '../state'
import { NameField } from '../ui/ui'
import { BUILT_IN, isOn, parsePresets, valuesOf, type Preset, type Values } from './presetValues'

const NAMES = Object.keys(BUILT_IN) as (keyof typeof BUILT_IN)[]

/** Ready-made sensitivities for the selected keys, and those of the user, kept on this PC. */
export function Presets({ perfs, step, onApply }: { perfs: Performance[]; step: number; onApply: (values: Values) => void }) {
  const m = useText()
  const { demo, confirm } = useStore()
  // The demo has its own, so that trying it never changes the real ones.
  const place = demo ? 'keylixir-presets-demo' : 'keylixir-presets'
  const [own, setOwn] = useState(() => parsePresets(localStorage.getItem(place)))
  const [name, setName] = useState('')
  const keep = (next: Preset[]) => {
    localStorage.setItem(place, JSON.stringify(next))
    setOwn(next)
  }
  const values = valuesOf(perfs)
  const button = (key: string, text: string, preset: Values) => (
    <Button key={key} disabled={!perfs.length} aria-pressed={isOn(preset, perfs, step)} onClick={() => onApply(preset)}>{text}</Button>
  )
  const remove = async (p: Preset) => {
    if (await confirm(m.presets.deleteTitle(p.name), m.presets.deleteBody, m.common.delete)) keep(own.filter((x) => x !== p))
  }
  return (
    <section>
      <h2>{m.presets.title}</h2>
      <p className="muted">{m.presets.hint}</p>
      <div className="actions" role="group" aria-label={m.presets.title}>
        {NAMES.map((id) => button(id, m.presets.names[id], BUILT_IN[id]))}
        {own.map((p) => button(p.id, p.name, p.values))}
      </div>
      <Fold name={m.presets.mine}>
        {own.length > 0 && (
          <ul className="rows">
            {own.map((p) => (
              <li key={p.id}>
                <NameField label={m.presets.nameOf(p.name)} value={p.name} onSave={(next) => keep(own.map((x) => (x === p ? { ...p, name: next } : x)))} />
                <Button aria-label={m.presets.remove(p.name)} title={m.presets.remove(p.name)} onClick={() => void remove(p)}><Sign name="cross" /></Button>
              </li>
            ))}
          </ul>
        )}
        {values ? (
          <form className="actions" onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            keep([...own, { id: crypto.randomUUID(), name: name.trim(), values }])
            setName('')
          }}>
            <Field aria-label={m.presets.newName} placeholder={m.presets.newName} maxLength={32} value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" disabled={!name.trim()}>{m.presets.save}</Button>
          </form>
        ) : <p className="muted">{perfs.length ? m.presets.mixed : m.presets.pick}</p>}
      </Fold>
    </section>
  )
}
