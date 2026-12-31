import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { COLS, MAX_CORRECTION, type KeyColor, type LightingArea, type Rgb } from '../protocol/codec'
import type { Key } from '../protocol/keyboard'
import { Brush, Dye } from '../ui/glassware'
import { Desk, useColourSource, type ColourMode, type Colours } from '../board/backlight'
import { Board } from '../board/board'
import { useText } from '../i18n'
import { Button, Fold, Liquid, Pour } from '../liquid'
import { SIDE_LEDS, Sides } from '../board/sides'
import { erases, stroke } from '../board/stroke'
import { useStore } from '../state'
import { fromHex, hex, inkOn } from '../ui/colour'
import { Choice, Slider, Switch } from '../ui/ui'
import { Missing, Reading, Unread } from './reading'
import { UndoButtons } from './Undo'
import { useZones } from './zones'

/** Place of the palette that the keyboard shows as a rainbow, whatever colour is stored there. */
const RAINBOW = 0

export function Lighting() {
  const m = useText()
  const { keys, settings, profiles, confirm, live, lightHistory } = useStore()
  const zones = useZones()
  const [paint, setPaint] = useState('#2f7dff')
  /** Off at first: a click made without looking at the toolbar must not paint. Only its button turns it on. */
  const [painting, setPainting] = useState(false)
  // Another profile shows other colours: the user chooses again.
  useEffect(() => setPainting(false), [profiles.current])
  /** A stroke goes on while the LEDs are drawn again. */
  const latest = useRef({ recolor: (_cells: number[], _erase: boolean) => {}, stroke: (_on: boolean) => {} })

  // Same layout while reading, so that the keyboard does not move.
  if (!zones.zone) return <><div className="toolbar brushes" /><Board keys={keys} />{zones.failed ? <Unread again={zones.again} /> : <Reading />}</>
  const { area, lighting, palette, correction, colors } = zones.zone
  const { areas, setLighting } = zones
  const main = area.index === 0
  const double = main && settings.doubleLighting
  /** Every click and stroke ends here, on the keys as on the LEDs. */
  const recolor = (cells: number[], erase: boolean) => {
    if (painting) zones.recolor(cells, (c) => (erase ? { ...c, custom: false } : { ...fromHex(paint), custom: true }))
  }
  latest.current = { recolor, stroke: zones.stroke }
  const cellOf = (k: Key) => k.row * COLS + k.col
  const paintKey = (k: Key, _first: boolean, erase: boolean) => {
    const cells = [cellOf(k)]
    // Several LEDs under the space bar: they use the neighbouring cells that have no key.
    if (k.codes[0] === 44 && settings.spaceLeds > 1)
      for (const d of [-2, -1, 1, 2]) {
        const col = k.col + d
        if (col >= 0 && col < COLS && !keys.some((o) => o.row === k.row && o.col === col)) cells.push(cellOf(k) + d)
      }
    recolor(cells, erase)
  }
  const setColor = (value: string) => void zones.setPalette(palette.map((c, i) => (i === lighting.colorIndex ? { ...c, ...fromHex(value) } : c)))
  // The index of an effect in the list is the value sent to the keyboard.
  const names = main ? m.light.effects : m.light.decor
  const count = Math.max(1, Math.min(area.effects || names.length, 32))
  const areaName = (a: LightingArea) => (a.index === 0 ? m.light.keys : m.light.decorZone(areas.length > 2 ? a.index : undefined))

  return (
    <>
      <div className="toolbar brushes">
        {areas.length > 1 && (
          <Choice label={m.light.zone} value={zones.index} onChange={zones.setIndex}
            options={areas.map((a, i) => ({ value: i, name: areaName(a) }))} />
        )}
        <ColorButton name={m.light.brush} value={paint} onPick={setPaint} />
        <Button className="paint" aria-pressed={painting} onClick={() => setPainting(!painting)}><Brush color={paint} />{m.light.paint}</Button>
        <Button onClick={async () => {
          if (!(await confirm(m.light.clearTitle, m.light.clearBody, m.light.clearAction))) return
          void zones.setColors(colors.map((c) => ({ ...c, custom: false })))
        }}>{m.light.clear}</Button>
        <UndoButtons past={lightHistory} go={zones.goBack} />
        <p className="muted">{painting ? m.light.painting : m.light.notPainting}</p>
      </div>
      <Preview key={area.index} area={area} painted={colors} mode={lighting.power === 0 ? 'off' : live ? 'live' : 'still'} version={zones.zone} quiet={main}>
        {(tint, listen) => main ? <Board keys={keys} desk={<Desk />} painting={painting} onKey={paintKey} onStroke={zones.stroke} drop={painting ? paint : undefined} onLed={listen} led={(k) => tint(cellOf(k))?.background as string | undefined} /> : colors.length === SIDE_LEDS ? <Sides tint={tint} painting={painting} onPaint={recolor} onStroke={zones.stroke} /> : (
          <div className="leds" style={{ gridTemplateColumns: `repeat(${area.cols}, 1fr)` }}
            onPointerDown={painting ? (e) => stroke(e, (button, _, erase) => latest.current.recolor([Number(button.dataset.paint)], erase), true, (on) => latest.current.stroke(on)) : undefined}>
            {colors.map((_, i) => (
              <button key={i} type="button" aria-label={m.light.led(i + 1)} style={tint(i)} data-paint={i}
                onClick={(e) => { if (!e.detail) recolor([i], false) }} onKeyDown={(e) => { if (erases(e)) recolor([i], true) }} />
            ))}
          </div>
        )}
      </Preview>
      <section key={`options-${area.index}`} className="two">
        <div>
          <h2>{m.light.effect}</h2>
          <div className="effects">
            <Pour index={lighting.mode} />
            {Array.from({ length: count }, (_, i) => (
              <button key={i} type="button" aria-pressed={lighting.mode === i} onClick={() => setLighting({ mode: i })}>{names[i] ?? m.light.effectNumber(i + 1)}</button>
            ))}
          </div>
        </div>
        <div>
          <h2>{m.light.options}</h2>
          {main && settings.doubleLighting === null ? <Missing name={m.light.on} /> : double ? (
            <>
              <Switch name={m.light.upper} checked={(lighting.power & 2) !== 0} onChange={() => setLighting({ power: lighting.power ^ 2 })} />
              <Switch name={m.light.lower} checked={(lighting.power & 1) !== 0} onChange={() => setLighting({ power: lighting.power ^ 1 })} />
            </>
          ) : <Switch name={m.light.on} checked={lighting.power !== 0} onChange={(on) => setLighting({ power: on ? 1 : 0 })} />}
          <Slider name={m.light.brightness} unit="%" min={0} max={100} step={1} value={lighting.brightness} onCommit={(v) => setLighting({ brightness: v })} />
          <Slider name={m.light.speed} unit="%" min={0} max={100} step={1} value={lighting.speed} onCommit={(v) => setLighting({ speed: v })} />
          <Switch name={m.light.reverse} checked={lighting.direction === 1} onChange={(on) => setLighting({ direction: on ? 1 : 0 })} />
          <h3>{m.light.colour}</h3>
          {lighting.mode === names.length - 1 ? (
            <p className="muted">{main ? m.light.brushHintKey : m.light.brushHintLed}</p>
          ) : <div className="palette">
            {palette.map((c, i) => (
              <Button key={i} low={0.5} className={i === RAINBOW ? 'rainbow' : undefined} aria-label={i === RAINBOW ? m.light.rainbow : m.light.colourNumber(i + 1, hex(c))} aria-pressed={i === lighting.colorIndex} style={{ '--dye': hex(c) } as CSSProperties} onClick={() => setLighting({ colorIndex: i })} />
            ))}
            {lighting.colorIndex !== RAINBOW && palette[lighting.colorIndex] && <ColorInput key={lighting.colorIndex} value={hex(palette[lighting.colorIndex])} onCommit={setColor} />}
          </div>}
          <Fold name={m.light.correction}>
            {([['r', m.light.red, '#ff5f57'], ['g', m.light.green, '#4fd07f'], ['b', m.light.blue, '#4d8dff']] as [keyof Rgb, string, string][]).map(([ch, name, tint]) => (
              <Slider key={ch} name={name} tint={tint} min={0} max={MAX_CORRECTION} step={1} value={correction[ch]} onCommit={(v) => zones.setCorrection({ ...correction, [ch]: v })} />
            ))}
          </Fold>
        </div>
      </section>
    </>
  )
}

/**
 * Follows the colours of the keyboard. Separate from the page, so that only the keys are drawn again. `quiet` draws
 * nothing again: the board listens to the new colours itself.
 */
function Preview(p: { area: LightingArea; painted: KeyColor[]; mode: ColourMode; version: unknown; quiet: boolean; children: (tint: (cell: number) => CSSProperties | undefined, listen: Colours['listen']) => ReactNode }) {
  const colours = useColourSource(p.area, p.mode, undefined, p.version)
  useSyncExternalStore(p.quiet ? still : colours.listen, () => (p.quiet ? null : colours.current))
  return p.children((cell) => {
    const c = p.painted[cell]?.custom ? p.painted[cell] : colours.current?.[cell]
    // An LED that is off keeps the normal colour of the key. A key just erased waits for the next reading.
    if (!c || (!p.painted[cell]?.custom && c.custom) || c.r + c.g + c.b === 0) return undefined
    return { background: hex(c), color: inkOn(c) }
  }, colours.listen)
}

/** For a component that draws nothing again when the colours change. */
const still = () => () => {}

/** Opens the colour picker. The real field lies invisible over the button, so that the picker opens next to it. */
function ColorButton({ name, value, onPick }: { name: string; value: string; onPick: (v: string) => void }) {
  return (
    <label className="button color">
      <Liquid /><Dye color={value} />{name}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} />
    </label>
  )
}

/** The colour picker fires on every move: only write after a pause. */
function ColorInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const m = useText()
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  useEffect(() => {
    if (draft === value) return
    const t = setTimeout(() => onCommit(draft), 250)
    return () => clearTimeout(t)
  }, [draft])
  return <ColorButton name={m.light.edit} value={draft} onPick={setDraft} />
}
