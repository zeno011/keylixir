import { describe, expect, it } from 'vitest'
import { MAX_DELAY, recorder, whole } from './recording'
import type { MacroAction } from '../protocol/codec'

const A = 4
const B = 5
/** Plays presses and releases, and returns the actions they leave after `data`. */
function play(strokes: [down: boolean, code: number, now: number][], data: MacroAction[] = []) {
  const record = recorder()
  return strokes.reduce((all, stroke) => record(...stroke)?.(all) ?? all, data)
}

describe('recording a macro', () => {
  it('gives each action the time that passed before the next one', () => {
    expect(play([[true, A, 1000], [false, A, 1080.4], [true, B, 1200]])).toEqual([
      { down: true, delay: 80, code: A },
      { down: false, delay: 120, code: A },
      { down: true, delay: 0, code: B },
    ])
  })
  it('leaves out the release of a key that was held before it started', () => {
    expect(play([[false, A, 1000], [true, B, 5000], [false, B, 5010], [false, B, 5020]])).toEqual([
      { down: true, delay: 10, code: B },
      { down: false, delay: 0, code: B },
    ])
  })
  it('comes after the actions already there, and leaves their delays as they are', () => {
    const before = [{ down: true, delay: 30, code: B }, { down: false, delay: 40, code: B }]
    expect(play([[true, A, 1000], [false, A, 1050]], before)).toEqual([...before, { down: true, delay: 50, code: A }, { down: false, delay: 0, code: A }])
  })
  it('keeps the delays within what the keyboard takes', () => {
    expect(play([[true, A, 1000], [false, A, 1000], [true, B, 100000]]).map((a) => a.delay)).toEqual([1, MAX_DELAY, 0])
  })
})

it('a number that is typed stays whole and within the limits', () => {
  expect([2.6, -4, 50, Number.NaN].map((v) => whole(v, 1, 9))).toEqual([3, 1, 9, 1])
})
