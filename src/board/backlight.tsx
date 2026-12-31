import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentProps, type CSSProperties } from 'react'
import { Board } from './board'
import { insist, type Watch } from './insist'
import { paceOf } from './pace'
import { COLS, type KeyColor, type LightingArea } from '../protocol/codec'
import type { PreviewCuts } from './previewCuts'
import type { Keyboard } from '../protocol/keyboard'
import { LEFT, RIGHT, stripOf } from './sides'
import { useStore } from '../state'
import { hex } from '../ui/colour'
import { wait } from '../wait'

const KEY = 'keylixir-live-colours'

/** Whether the colours of the keyboard are followed on screen. One choice for every page, kept on this PC. */
export function useLiveChoice(): [boolean, (on: boolean) => void] {
  const [live, setLive] = useState(() => localStorage.getItem(KEY) !== '0')
  const change = useCallback((on: boolean) => {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, '0')
    setLive(on)
  }, [])
  return [live, change]
}

/** Time from one reading to the next, in ms, and the least rest left to the keyboard between two. */
const PERIOD = 1000 / 30
const REST = 5
/** The light on the desk is too blurred to need more. */
const DESK_PERIOD = 1000 / 15
/** For the fixed colours, in ms: time left to the keyboard to show a change, then the readings and the time between two. */
const SETTLE = 300
const SAMPLES = 6
const SAMPLE_PERIOD = 150

export type ColourMode = 'live' | 'still' | 'frozen' | 'off'

/** Whether two readings show the same colours: then nothing is drawn again. */
const same = (a: KeyColor[] | null, b: KeyColor[]) =>
  !!a && a.length === b.length && a.every((c, i) => c.r === b[i].r && c.g === b[i].g && c.b === b[i].b)

/** Colours read from the keyboard, given without drawing the page again: what shows them listens, and reads `current`. */
export interface Colours {
  readonly current: KeyColor[] | null
  listen: (change: () => void) => () => void
}

class Source implements Colours {
  private readonly changes = new Set<() => void>()
  constructor(public current: KeyColor[] | null) {}
  listen = (change: () => void) => {
    this.changes.add(change)
    return () => { this.changes.delete(change) }
  }
  set(next: KeyColor[] | null) {
    if (next === this.current) return
    this.current = next
    for (const change of this.changes) change()
  }
}

/** For a reading that lasts as long as an effect. */
function watching(preview: PreviewCuts): { watch: Watch; end: () => void } {
  const reader = {}
  let stop = false
  return {
    watch: { stopped: () => stop, hidden: () => document.hidden, cut: () => preview.cut(reader), back: () => preview.back(reader) },
    end: () => { stop = true; preview.left(reader) },
  }
}

/** Last colours of the keys, so that they do not blink when another page opens. */
const last = new WeakMap<Keyboard, KeyColor[]>()

/**
 * Colours shown by the keyboard, read again 30 times per second, or as often as the keyboard can, and 10 times once they no longer
 * change: see `paceOf`. A new `version`, a setting changed for example, starts again at the full pace. `off`
 * forgets them; `frozen` keeps the last ones without asking the keyboard anything. `still` reads them a few times, then
 * again only when `version` changes: the brightest reading stays, as an effect may be dark at that moment.
 *
 * Without an answer, the last colours stay and the reading is tried again: see `insist`.
 *
 * Nothing is read while the window is hidden or covered. Being behind another window is not enough to stop:
 * with two screens, the app stays in sight during a game.
 */
export function useColourSource(area: LightingArea | null, mode: ColourMode, period = PERIOD, version?: unknown): Colours {
  const { kb, preview } = useStore()
  const [source] = useState(() => new Source(area?.index ? null : last.get(kb) ?? null))
  useEffect(() => {
    if (mode === 'off') {
      if (!area?.index) last.delete(kb)
      source.set(null)
    }
    if (mode !== 'live' || !area) return
    const { watch, end } = watching(preview)
    void (async () => {
      let due = performance.now(), alike = 0
      while (!watch.stopped()) {
        if (!document.hidden) {
          const next = await insist((attempts) => kb.colors(area, attempts), watch)
          if (!next) return
          // A fixed colour then costs only the reading.
          if (same(source.current, next)) alike++
          else {
            alike = 0
            if (area.index === 0) last.set(kb, next)
            source.set(next)
          }
        }
        // Follows the clock rather than the end of the reading, so that delays do not add up.
        const now = performance.now()
        due = Math.max(due + paceOf(period, alike), now + REST)
        await wait(due - now)
      }
    })()
    return end
  }, [kb, area, mode, period, version])

  useEffect(() => {
    if (mode !== 'still' || !area) return
    const { watch, end } = watching(preview)
    void (async () => {
      // After the writes under way, or the old colours would be read.
      await kb.exclusive(async () => {}).catch(() => {})
      if (source.current) await wait(SETTLE)
      let best = -1
      for (let i = 0; i < SAMPLES && !watch.stopped(); i++) {
        const next = await insist((attempts) => kb.colors(area, attempts), watch)
        if (!next) return
        const light = next.reduce((sum, c) => sum + c.r + c.g + c.b, 0)
        if (light > best * 1.1) {
          best = light
          if (area.index === 0) last.set(kb, next)
          source.set(next)
        }
        await wait(SAMPLE_PERIOD)
      }
    })()
    return end
  }, [kb, area, mode, version])
  return source
}

/** The same colours, drawing the component again at each change. */
export function useColours(area: LightingArea | null, mode: ColourMode, period = PERIOD, version?: unknown) {
  const source = useColourSource(area, mode, period, version)
  return useSyncExternalStore(source.listen, () => source.current)
}

/** A lighting zone, and whether it is on. */
function useZone(index: number) {
  const { kb, preview, lightingVersion, profiles } = useStore()
  const [area, setArea] = useState<LightingArea | null>(null)
  const [on, setOn] = useState(true)
  useEffect(() => {
    const { watch, end } = watching(preview)
    void insist(async (attempts) => {
      const zone = (await kb.areas(attempts))[index]
      return { zone, on: !!zone && (await kb.lighting(zone, attempts)).power !== 0 }
    }, watch).then((found) => {
      if (!found?.zone) return
      setArea((a) => a ?? found.zone)
      setOn(found.on)
    })
    return end
  }, [kb, index, lightingVersion, profiles.current])
  return { area, on, version: `${lightingVersion} ${profiles.current}` }
}

const modeOf = (live: boolean, on: boolean, frozen: boolean): ColourMode => (!on ? 'off' : frozen ? 'frozen' : live ? 'live' : 'still')

/** Light of the two edges of the keyboard, falling on the desk. Separate, so that it does not draw the keys again. */
export function Desk({ frozen = false }: { frozen?: boolean }) {
  const { live } = useStore()
  const { area, on, version } = useZone(1)
  const frame = useColours(area, modeOf(live, on, frozen), DESK_PERIOD, version)
  if (!frame) return null
  const color = (led: number) => {
    const c = frame[led]
    return c && c.r + c.g + c.b > 0 ? hex(c) : undefined
  }
  return <>{[LEFT, RIGHT].map((leds, i) => <span key={i} className="desk" style={{ '--strip': stripOf(leds, color, 'top', 'transparent') } as CSSProperties} aria-hidden="true" />)}</>
}

/** Keyboard lit by its own colours. `frozen` leaves it free for a measurement. */
export function LitBoard({ frozen = false, ...board }: ComponentProps<typeof Board> & { frozen?: boolean }) {
  const { live } = useStore()
  const { area, on, version } = useZone(0)
  // The board draws the new colours itself: the keys are not drawn again 30 times per second.
  const colours = useColourSource(area, modeOf(live, on, frozen), undefined, version)
  return (
    <Board {...board} desk={<Desk frozen={frozen} />} onLed={colours.listen} led={(k) => {
      const c = colours.current?.[k.row * COLS + k.col]
      return c && c.r + c.g + c.b > 0 ? hex(c) : undefined
    }} />
  )
}
