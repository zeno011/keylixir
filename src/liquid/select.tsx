import { Liquid } from './controls'
import { Pour } from './pour'

export interface Option { value: string | number; name: string; disabled?: boolean }
/** Height of a row of a menu, and of the tallest menu, in pixels. */
const ROW = 34
const TALLEST = 320

/**
 * Menu of the system, dressed by the style sheet: the keyboard works in it as everywhere else. It continues the glass of its
 * button, downwards or, without enough room, upwards.
 */
export function Select(p: {
  label: string
  value: string | number
  options: (Option | { group: string; options: Option[] })[]
  disabled?: boolean
  invalid?: boolean
  onChange: (value: string) => void
}) {
  const flat = p.options.flatMap((o) => ('group' in o ? o.options : [o]))
  const chosen = flat.findIndex((o) => String(o.value) === String(p.value))
  const row = (o: Option) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.name}</option>
  const orient = (select: HTMLSelectElement) => {
    const { top, bottom } = select.getBoundingClientRect()
    const below = innerHeight - bottom
    const needed = Math.min(TALLEST, (flat.length + p.options.filter((o) => 'group' in o).length + 0.5) * ROW)
    select.classList.toggle('upwards', below < needed && top > below)
  }
  return (
    <select aria-label={p.label} title={p.label} value={p.value} disabled={p.disabled} aria-invalid={p.invalid || undefined}
      onPointerDown={(e) => orient(e.currentTarget)} onKeyDown={(e) => orient(e.currentTarget)} onChange={(e) => p.onChange(e.target.value)}>
      <button type="button"><Liquid /><span>{flat[chosen]?.name}</span></button>
      <div className="menu">
        <Pour index={chosen} menu />
        {p.options.map((o) => ('group' in o ? <optgroup key={o.group} label={o.group}>{o.options.map(row)}</optgroup> : row(o)))}
      </div>
    </select>
  )
}
