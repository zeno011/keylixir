import { useEffect, useRef, useState } from 'react'
import { LitBoard } from '../board/backlight'
import { closeCalibration, openCalibration } from '../session/calibration'
import { desktop } from '../desktop'
import { useText } from '../i18n'
import { Button } from '../liquid'
import type { LiveRow } from '../protocol/keyboard'
import { DEFAULT_RANGE } from '../protocol/sizes'
import { useStore } from '../state'
import { Choice } from '../ui/ui'
import { wait } from '../wait'

type Mode = 'calibrate' | 'test'

export function Calibration() {
  const m = useText()
  const { kb, keys, run, demo, info } = useStore()
  const board = demo ? null : info.boardId
  const [mode, setMode] = useState<Mode>('calibrate')
  const [live, setLive] = useState<LiveRow[] | null>(null)
  const [active, setActive] = useState(false)
  const [peak, setPeak] = useState(0)
  const runRef = useRef(run)
  runRef.current = run
  const calibrating = mode === 'calibrate'

  // Reads continuously. The calibration is always closed on the way out, and it makes room as soon as
  // a profile change is waiting.
  useEffect(() => {
    if (!active) return
    let stop = false
    void runRef.current(async () => {
      try {
        if (calibrating) await openCalibration(kb, board)
        while (!stop && !kb.wanted) {
          const rows = calibrating ? await kb.calibration() : await kb.live()
          if (stop) break
          setLive(rows)
          setPeak((p) => Math.max(p, ...rows.flatMap((r) => r.travel)))
          await wait(15)
        }
      } finally {
        if (calibrating) await closeCalibration(kb, board)
      }
    }).then(() => { if (!stop) setActive(false) })
    return () => { stop = true }
  }, [active, calibrating, kb, board])
  // During the test the keyboard still types: Enter and Space would press the button that has the focus, Tab would move it.
  useEffect(() => {
    if (!active || calibrating) return
    const ignore = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', ignore, true)
    window.addEventListener('keyup', ignore, true)
    return () => {
      window.removeEventListener('keydown', ignore, true)
      window.removeEventListener('keyup', ignore, true)
    }
  }, [active, calibrating])
  // Nobody would see why the keyboard types nothing.
  useEffect(() => desktop?.background.onHidden(() => setActive(false)), [])

  const change = (next: Mode) => {
    setActive(false)
    setLive(null)
    setPeak(0)
    setMode(next)
  }

  return (
    <>
      <div className="toolbar">
        <span>{calibrating ? m.calibrate.help : m.calibrate.testHelp}</span>
        <Choice label={m.calibrate.measure} value={mode} onChange={change} options={[{ value: 'calibrate', name: m.calibrate.calibrate }, { value: 'test', name: m.calibrate.test }]} />
      </div>
      <LitBoard frozen={active}
        keys={keys}
        level={(k) => {
          const travel = live?.[k.row]?.travel[k.col] ?? 0
          return Math.min(1, travel / (k.perf.axisRange || DEFAULT_RANGE * 1000))
        }}
        caption={(k) => {
          const row = live?.[k.row]
          if (!calibrating) return row ? (row.travel[k.col] / 1000).toFixed(2) : ''
          const state = row ? row.status[k.col] : k.perf.calibrated
          return <span className={state ? 'good' : 'warn'}>{state === 0 ? m.calibrate.todo : state === 2 && row ? m.calibrate.done : m.calibrate.ok}</span>
        }}
      />
      <section className="live">
        <Button className={active ? '' : 'primary'} onClick={() => { if (!active) setPeak(0); setActive(!active) }}>
          {active ? m.calibrate.stop : calibrating ? m.calibrate.start : m.calibrate.startTest}
        </Button>
        {live && <p className="big">{(peak / 1000).toFixed(2)} mm <small>{m.calibrate.peak}</small></p>}
      </section>
    </>
  )
}
