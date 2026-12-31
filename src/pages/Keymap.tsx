import { useEffect, useState } from 'react'
import { LitBoard } from '../board/backlight'
import { advancedMark } from '../board/board'
import { LayerDemo, Meanings } from '../lesson/demo'
import type { Entry } from '../history'
import { useText } from '../i18n'
import { Button, Fold } from '../liquid'
import { LAYERS, keyId, type Key } from '../protocol/keyboard'
import { FACTORY_RESET, acting, describe, isLayerKey, isMissingMacro, label, offered } from '../protocol/keycodes'
import { useStore } from '../state'
import { Choice, KeyPicker } from '../ui/ui'
import type { Selection } from './Keys'
import { Undo } from './Undo'

export function Keymap({ selected, setSelected, openAdvanced }: Selection & { openAdvanced: () => void }) {
  const m = useText()
  const { kb, keys, settings, patchKeys, latestKey, run, read, confirm, change, history } = useStore()
  const [layer, setLayer] = useState(0)
  const [gamepad, setGamepad] = useState(false)
  useEffect(() => {
    void read(async () => {
      const pad = await kb.gamepad()
      setGamepad(!!pad?.classic)
    })
  }, [kb])
  const key = keys.find((k) => keyId(k) === selected[0])

  const assign = async (k: Key, code: number) => {
    if (k.advanced.kind !== 'none' && !(await confirm(m.map.advancedTitle, m.map.advancedBody, m.map.advancedAction))) return
    if (code === FACTORY_RESET && !(await confirm(m.map.resetTitle, m.map.resetBody, m.map.resetAction))) return
    // A layer key must stay transparent above its layer, otherwise the layer is never released.
    const clears = isLayerKey(code)
    if (clears) {
      const loses = latestKey(k).codes.some((c, l) => l > layer && c !== 1)
      if (loses && !(await confirm(m.map.layerTitle, m.map.layerBody, m.map.layerAction))) return
    }
    await run(async () => {
      const before = latestKey(k).codes
      const codes = before.map((c, l) => (l === layer ? code : clears && l > layer ? 1 : c))
      const written: Entry = []
      try {
        for (let l = layer; l < LAYERS; l++) {
          if (codes[l] === before[l]) continue
          await kb.setKeyCode(l, k, codes[l])
          written.push({ key: keyId(k), layer: l, before: before[l], after: codes[l] })
        }
      } finally {
        // Also when it stops halfway: the page shows what the keyboard holds.
        patchKeys([keyId(k)], () => ({ codes: before.map((c, l) => written.find((w) => 'layer' in w && w.layer === l)?.after ?? c) }))
        history.add(written)
      }
    }, m.map.changed(label(code)))
  }
  const shown = (k: Key) => acting(k.codes, layer)
  const restore = async () => {
    const system = settings.system === 'MAC' ? 'Mac' : 'Windows'
    if (!(await confirm(m.map.restoreTitle, m.map.restoreBody(system), m.map.restoreAction))) return
    await run(async () => {
      const written: Entry = []
      try {
        await kb.restoreKeys(settings.system, keys.map(latestKey), (k, layer, after) => written.push({ key: keyId(k), layer, before: k.codes[layer], after }))
      } finally {
        history.add(written)
      }
    }, m.map.restored)
    await change()
  }

  return (
    <>
      <div className="toolbar">
        <span>{layer ? m.map.faded : key ? m.map.key(label(key.codes[0])) : m.map.select}</span>
        <Choice label={m.map.layer} value={layer} onChange={setLayer} options={[m.map.main, 'Fn', 'Fn2', 'Fn3'].map((name, value) => ({ value, name }))} />
        <Undo />
      </div>
      <LitBoard keys={keys} selected={selected} onKey={(k) => setSelected(selected[0] === keyId(k) ? [] : [keyId(k)])}
        text={(k) => label(shown(k))} title={(k) => describe(shown(k))}
        caption={advancedMark}
        style={(k) => (layer && k.codes[layer] === 1 ? { color: 'color-mix(in srgb, currentColor 60%, transparent)' } : undefined)} />
      <section>
        {key ? (
          <>
            {key.advanced.kind !== 'none' && (
              <div className="actions">
                <span>{key.advanced.kind === 'unknown' ? m.map.hasForeign : m.map.hasAdvanced}</span>
                <Button onClick={openAdvanced}>{key.advanced.kind === 'unknown' ? m.map.seeForeign : m.map.editAdvanced(key.advanced.kind.toUpperCase())}</Button>
              </div>
            )}
            {isMissingMacro(key.codes[layer], settings.macros) && <p>{m.map.missingMacro(settings.macros)}</p>}
            <KeyPicker value={key.codes[layer]} onPick={(c) => assign(key, c)} groups={offered({ layer, macros: settings.macros, gamepad })}
              layers={<><Meanings main={!layer} /><Fold name={m.map.guide}><LayerDemo /></Fold></>} />
          </>
        ) : (
          <>
            <div className="toolbar">
              <span>{m.map.hint}</span>
              <Button onClick={restore}>{m.map.restore}</Button>
            </div>
            <Fold name={m.map.guide}><LayerDemo /><Meanings /></Fold>
          </>
        )}
      </section>
    </>
  )
}
