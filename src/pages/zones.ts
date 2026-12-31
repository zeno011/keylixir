import { useEffect, useRef, useState } from 'react'
import type { Way } from '../history'
import { AppError, useText } from '../i18n'
import { lightChanges, type Part } from '../lightHistory'
import type { KeyColor, Lighting, LightingArea, PaletteColor, Rgb } from '../protocol/codec'
import type { AreaState } from '../protocol/keyboard'
import { useStore } from '../state'
import { useReading } from './reading'

/** The lighting zones of the keyboard, without their view: what the chosen one holds, and how to change it. Each change shows at once, then is written. */
export function useZones() {
  const m = useText()
  const { kb, run, read, lightingVersion, profiles, lightHistory: past, notify, refreshLighting } = useStore()
  const profile = useRef(profiles.current)
  profile.current = profiles.current
  const [areas, setAreas] = useState<LightingArea[]>([])
  const [index, setIndex] = useState(0)
  const [state, setState] = useState<(AreaState & { profile: number }) | null>(null)
  /** Colours on screen, and how to write them once the keyboard is free. */
  const painted = useRef<KeyColor[]>([])
  const waiting = useRef<(() => Promise<void>) | null>(null)
  /** For what can be undone: the last writing, those that failed, and the colours before the stroke under way. */
  const writing = useRef<Promise<unknown>>(Promise.resolve())
  const failures = useRef(0)
  /** Undoings under way. A change made meanwhile would start from what is about to go, and bring it back. */
  const going = useRef(0)
  const gesture = useRef<{ area: number; before: KeyColor[]; era: number; failures: number } | null>(null)

  /** `failed`: nothing could be shown, since the zones, or the first one, could not be read. */
  const { failed, fail, again } = useReading(async (current) => {
    const found = await kb.areas()
    if (current()) setAreas(found)
  }, [kb])
  useEffect(() => {
    const area = areas[index]
    let current = true
    // The old values stay on screen until the new ones arrive: the liquid needs the buttons of the zones to stay in place.
    if (area) void read(async () => {
      const s = await kb.area(area)
      if (current) setState({ ...s, profile: profiles.current })
    }).then((ok) => {
      // Back to the zone still on screen.
      if (ok || !current) return
      if (state) setIndex(Math.max(0, areas.findIndex((a) => a.index === state.area.index)))
      else fail()
    })
    return () => { current = false }
  }, [kb, areas, index, lightingVersion, profiles.current])

  /** Undoes or redoes the last gesture, in the zone where it was made, which comes on screen. */
  const goBack = async (way: Way) => {
    // Its colours are not all written: there is nothing to compare with yet.
    if (gesture.current) return
    going.current++
    try {
      // What was just painted goes in first: it is the last gesture.
      await writing.current
      // The page may not show what the keyboard holds.
      if (!(await (writing.current = applied(way)))) refreshLighting()
    } finally {
      going.current--
    }
  }
  const applied = (way: Way) =>
    run(async () => {
      let shown: AreaState | null = null
      const done = await past.apply(way, async (index) => {
        const area = areas.find((a) => a.index === index)
        return area ? kb.area(area) : null
      }, async (now, next) => {
        await write(now.area.index, next)
        shown = { ...now, ...next }
      })
      if (done === false) throw new AppError((x) => x.undo.lightChanged)
      if (!shown) return
      const { area } = shown as AreaState
      setIndex(areas.findIndex((a) => a.index === area.index))
      setState({ ...(shown as AreaState), profile: profiles.current })
      if (area.index === state?.area.index) painted.current = (shown as AreaState).colors
      notify(m.undo[way === 'undo' ? 'undone' : 'redone'](m.nav.light))
    })
  const write = async (area: number, next: Partial<AreaState>) => {
    if (next.lighting) await kb.setLighting(area, next.lighting)
    if (next.palette) await kb.setPalette(area, next.palette)
    if (next.correction) await kb.setCorrection(area, next.correction)
    if (next.colors) await kb.setColors(area, next.colors)
  }

  if (!state) return { zone: null, failed, again }
  const { area, lighting } = state
  const update = (p: Partial<AreaState>, write: () => Promise<unknown>) => {
    if (going.current || state.profile !== profile.current) return Promise.resolve(false)
    setState((s) => s && { ...s, ...p })
    const done = run(write).then(async (ok) => {
      if (!ok) {
        waiting.current = null
        failures.current++
      }
      // After a failure, show again what the keyboard really contains.
      if (!ok) await read(async () => {
        const s = await kb.area(area)
        if (state.profile === profile.current) setState((now) => (now?.area.index === area.index ? { ...s, profile: state.profile } : now))
      })
      return ok
    })
    writing.current = done
    return done
  }
  /** One setting, or a whole list, given at once: one gesture. */
  const set = async <P extends Part>(part: P, next: AreaState[P]) => {
    const { era } = past
    const change = lightChanges(area.index, part, state[part], next)
    const ok = await update({ [part]: next }, () => write(area.index, { [part]: next }))
    if (ok && change && past.era === era) past.add(change)
    return ok
  }
  painted.current = state.colors
  /** Changes the colour of these cells. A stroke paints faster than the keyboard writes: what was painted during a write goes in the next one. */
  const paint = (cells: number[], ink: (c: KeyColor) => KeyColor) => {
    if (going.current || state.profile !== profile.current) return
    const next = painted.current.map((c, i) => (cells.includes(i) ? ink(c) : c))
    painted.current = next
    setState((s) => s && { ...s, colors: next })
    const { generation } = kb
    const idle = !waiting.current
    waiting.current = () => {
      if (kb.generation !== generation) throw new AppError((x) => x.errors.profileChanged)
      return kb.setColors(area.index, next)
    }
    if (idle) void update({}, async () => {
      // Taken once the keyboard is free, with all that was painted until then.
      const write = waiting.current
      waiting.current = null
      await write?.()
    })
  }
  /** A stroke is one gesture, whatever the number of cells and of writes. It can be undone once all of it is in the keyboard, and not at all if a write failed. */
  const stroke = (on: boolean) => {
    if (on) {
      gesture.current = { area: area.index, before: painted.current, era: past.era, failures: failures.current }
      return
    }
    const made = gesture.current
    gesture.current = null
    if (!made || made.area !== area.index) return
    const change = lightChanges(made.area, 'colors', made.before, painted.current)
    if (change) void writing.current.then(() => { if (past.era === made.era && failures.current === made.failures) past.add(change) })
  }
  return {
    /** What was read last: a new object after each reading and each change. */
    zone: state, areas, index, setIndex, stroke, goBack,
    /** Without a stroke under way, such as with the keyboard, it is a gesture by itself. */
    recolor: (cells: number[], ink: (c: KeyColor) => KeyColor) => {
      const alone = !gesture.current
      if (alone) stroke(true)
      paint(cells, ink)
      if (alone) stroke(false)
    },
    setLighting: (change: Partial<Lighting>) => set('lighting', { ...lighting, ...change }),
    setPalette: (palette: PaletteColor[]) => set('palette', palette),
    setCorrection: (correction: Rgb) => set('correction', correction),
    /** All the colours of the zone at once. */
    setColors: (colors: KeyColor[]) => set('colors', colors),
  }
}
