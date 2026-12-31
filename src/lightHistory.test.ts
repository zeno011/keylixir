import { describe, expect, it } from 'vitest'
import { lightChanges, LightHistory } from './lightHistory'
import type { AreaState } from './protocol/keyboard'

const grey = { r: 9, g: 9, b: 9, custom: false }
const red = { r: 255, g: 0, b: 0, custom: true }
const blue = { r: 0, g: 0, b: 255, custom: true }

/** One zone of four LEDs, as the keyboard holds it. */
function setup() {
  const zone: AreaState = {
    area: { index: 0, effects: 20, rows: 1, cols: 4 },
    lighting: { power: 1, mode: 5, brightness: 80, speed: 50, direction: 0, colorIndex: 0 },
    palette: [], correction: { r: 50, g: 25, b: 25 }, colors: [grey, grey, grey, grey],
  }
  const past = new LightHistory()
  const set = (part: Partial<AreaState>) => {
    const [[name, next]] = Object.entries(part) as [['colors', AreaState['colors']]]
    const entry = lightChanges(0, name, zone[name], next)
    Object.assign(zone, part)
    if (entry) past.add(entry)
    return entry
  }
  return {
    zone, past, set,
    go: (way: 'undo' | 'redo', cut = false) => past.apply(way, async (i) => (i === 0 ? { ...zone } : null), async (_, next) => {
      if (cut) throw new Error('cut')
      Object.assign(zone, next)
    }),
    can: () => [past.can('undo'), past.can('redo')],
  }
}

describe('what can be undone on the lighting', () => {
  it('takes a stroke back at once, then brings it back', async () => {
    const { zone, set, go, can } = setup()
    set({ colors: [red, red, red, grey] })
    set({ colors: [red, blue, blue, grey] })
    expect(await go('undo')).toBe(true)
    expect(zone.colors).toEqual([red, red, red, grey])
    await go('undo')
    expect(zone.colors).toEqual([grey, grey, grey, grey])
    expect(can()).toEqual([false, true])
    expect(await go('undo')).toBeNull()
    await go('redo')
    await go('redo')
    expect(zone.colors).toEqual([red, blue, blue, grey])
  })
  it('does not mind the effect, which moves on the LEDs that are not painted', async () => {
    const { zone, set, go } = setup()
    expect(set({ colors: [{ ...grey, r: 100 }, grey, grey, grey] })).toBeNull()
    set({ colors: [red, red, grey, grey] })
    set({ colors: [red, { ...red, custom: false }, grey, grey] })
    zone.colors = [red, { ...grey, g: 200 }, { ...grey, b: 77 }, grey]
    expect(await go('undo')).toBe(true)
    expect(zone.colors).toEqual([red, red, { ...grey, b: 77 }, grey])
  })
  it('only touches the setting that was changed', async () => {
    const { zone, set, go } = setup()
    set({ lighting: { ...zone.lighting, mode: 2 } })
    zone.lighting = { ...zone.lighting, brightness: 10 }
    await go('undo')
    expect(zone.lighting).toMatchObject({ mode: 5, brightness: 10 })
    set({ correction: { r: 100, g: 25, b: 25 } })
    await go('undo')
    expect(zone.correction).toEqual({ r: 50, g: 25, b: 25 })
  })
  it('is dropped when the zone was changed in another way since', async () => {
    const { zone, set, go, can } = setup()
    set({ colors: [red, red, grey, grey] })
    zone.colors = [red, blue, grey, grey]
    expect(await go('undo')).toBe(false)
    expect(zone.colors).toEqual([red, blue, grey, grey])
    expect(can()).toEqual([false, false])
  })
  it('stays there to be tried again when the writing fails', async () => {
    const { zone, set, go, can } = setup()
    set({ colors: [red, grey, grey, grey] })
    await expect(go('undo', true)).rejects.toThrow('cut')
    expect(can()).toEqual([true, false])
    await go('undo')
    expect(zone.colors[0]).toEqual(grey)
  })
  it('says that everything was forgotten, even when there was nothing', () => {
    const { past } = setup()
    const { era } = past
    past.clear()
    expect(past.era).toBeGreaterThan(era)
  })
})
