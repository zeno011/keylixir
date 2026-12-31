import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ calm: false }))
vi.mock('./calm', () => ({ calm: () => state.calm }))

/** A clock and a screen moved by hand: no test waits, and none depends on the speed of the computer. */
let frames = new Map<number, (time: number) => void>()
const page = { hidden: false }
function play(ms: number) {
  for (let t = 0; t < ms; t += 16) {
    vi.advanceTimersByTime(16)
    const due = [...frames.values()]
    frames.clear()
    for (const draw of due) draw(performance.now())
  }
}
async function load() {
  vi.resetModules()
  return import('./flow')
}

beforeEach(() => {
  state.calm = page.hidden = false
  frames = new Map()
  let id = 0
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] })
  vi.stubGlobal('document', page)
  vi.stubGlobal('requestAnimationFrame', (draw: (time: number) => void) => { frames.set(++id, draw); return id })
  vi.stubGlobal('cancelAnimationFrame', (at: number) => { frames.delete(at) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps a number within its limits, from 0 to 1 unless told otherwise', async () => {
  const { clamp, smooth } = await load()
  expect([-1, 0.3, 2].map((v) => clamp(v))).toEqual([0, 0.3, 1])
  expect([-9, 4, 9].map((v) => clamp(v, -5, 5))).toEqual([-5, 4, 5])
  expect([-1, 0, 0.5, 1, 2].map(smooth)).toEqual([0, 0, 0.5, 1, 1])
})

it('reaches its level with a swell, then stops asking for frames', async () => {
  const { flow, REST } = await load()
  let level = 0, swell = 0, highest = 0
  const surface = flow({ y: 0 }, ({ y }, s) => { level = y; swell = s; highest = Math.max(highest, s); return true })
  surface.to({ y: 100 })
  play(100)
  expect(level).toBeGreaterThan(0)
  expect(level).toBeLessThan(100)
  play(10_000)
  expect([level, swell, frames.size]).toEqual([100, REST, 0])
  expect(highest).toBeGreaterThan(REST)
})

it('goes to its level at once, without a frame, with reduced movement', async () => {
  const { flow } = await load()
  state.calm = true
  const seen: number[] = []
  const surface = flow({ y: 0 }, ({ y }) => { seen.push(y); return true })
  surface.to({ y: 100 })
  surface.stir()
  expect([seen, frames.size]).toEqual([[100], 0])
})

it('keeps its waves moving at rest, except when nobody sees them', async () => {
  const { flow } = await load()
  const draw = vi.fn(() => true)
  const surface = flow({ y: 0 }, draw)
  surface.show()
  const drawn = (ms: number) => { draw.mockClear(); play(ms); return draw.mock.calls.length }
  expect(drawn(1000)).toBeGreaterThan(12)
  page.hidden = true
  expect(drawn(1000)).toBe(0)
  page.hidden = false
  state.calm = true
  expect(drawn(1000)).toBe(0)
  state.calm = false
  expect(drawn(1000)).toBeGreaterThan(12)
  surface.stop()
  expect(drawn(1000)).toBe(0)
})

it('moves its waves 15 times per second at rest, at their own speed', async () => {
  const { flow, DRIFT } = await load()
  const phases: number[] = []
  flow({ y: 0 }, (_, _swell, _wave, phase) => { phases.push(phase); return true }).show()
  play(3000)
  expect(phases.length).toBeGreaterThan(40)
  expect(phases.length).toBeLessThan(50)
  // About one step less at the ends.
  const way = phases.at(-1)! - phases[0]
  expect(way / (3 * DRIFT)).toBeGreaterThan(0.9)
  expect(way / (3 * DRIFT)).toBeLessThan(1.05)
})

it('does not draw again a surface that has nothing to show', async () => {
  const { flow } = await load()
  const draw = vi.fn(() => false)
  flow({ y: 0 }, draw).show()
  play(1000)
  expect(draw).toHaveBeenCalledOnce()
})

it('does not draw a surface out of sight, and shows where it is when it comes back', async () => {
  let report: (all: { target: object; isIntersecting: boolean }[]) => void = () => {}
  vi.stubGlobal('IntersectionObserver', class { constructor(answer: typeof report) { report = answer } observe() {} unobserve() {} })
  const { flow } = await load()
  const element = {}
  let draws = 0, last = 0
  const surface = flow({ y: 0 }, ({ y }) => { draws++; last = y; return true }, element as Element)
  surface.show()
  report([{ target: element, isIntersecting: false }])
  draws = 0
  surface.to({ y: 100 })
  play(3000)
  expect(draws).toBe(0)
  report([{ target: element, isIntersecting: true }])
  expect(draws).toBe(1)
  expect(last).toBeCloseTo(100, 0)
  play(1000)
  expect(draws).toBeGreaterThan(10)
})

it('moves at most once per pace, whatever the rate of the screen', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] })
  const { flow } = await load()
  /** A screen at 165 frames per second, for one second. */
  const fast = () => {
    for (let t = 0; t < 1000; t += 6) {
      vi.advanceTimersByTime(6)
      const due = [...frames.values()]
      frames.clear()
      for (const draw of due) draw(performance.now())
    }
  }
  const count = (pace?: number) => {
    let draws = 0
    const surface = flow({ y: 0 }, () => { draws++; return true }, undefined, pace)
    surface.show()
    draws = 0
    // Moved again before it settles, as in a lesson.
    for (let i = 0; i < 4; i++) { surface.to({ y: i % 2 ? 0 : 100 }); fast() }
    surface.stop()
    return draws / 4
  }
  expect(count()).toBeGreaterThan(140)
  const paced = count(1000 / 60)
  expect(paced).toBeGreaterThan(50)
  // One more at the start of each move, on the next frame of the screen.
  expect(paced).toBeLessThanOrEqual(64)
})

it('gives the three shapes of a surface: the one behind, the body and the bright line', async () => {
  const { layers } = await load()
  // A flat wave leaves only the levels: the surface behind is higher by 1 and half of its swell.
  const flat = { y: 10, width: 4, bottom: 30, swell: 2, wave: () => 0 }
  const body = 'M0.0 10.00L3.0 10.00L4.0 10.00'
  expect(layers(flat)).toEqual(['M0.0 8.00L3.0 8.00L4.0 8.00L4 30L0 30Z', `${body}L4 30L0 30Z`, body])
  // Placed further, with its own swell behind.
  expect(layers({ ...flat, x: 100, back: 4 })).toEqual(['M100.0 7.00L103.0 7.00L104.0 7.00L104 30L100 30Z', 'M100.0 10.00L103.0 10.00L104.0 10.00L104 30L100 30Z', 'M100.0 10.00L103.0 10.00L104.0 10.00'])
  // On a crest, each one rises with its own swell.
  expect(layers({ ...flat, wave: () => 1, back: 4 }).map((d) => d.slice(0, 10))).toEqual(['M0.0 11.40', 'M0.0 12.00', 'M0.0 12.00'])
})
