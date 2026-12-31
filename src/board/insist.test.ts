import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { insist } from './insist'
import { ClosedError } from '../protocol/transport'

describe('a reading that is tried again', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  /** `answers` tells whether each attempt works; the last one is used again and again. */
  function start(answers: (boolean | Error)[]) {
    const at: number[] = [], asked: (number | undefined)[] = [], from = Date.now()
    const state = { stopped: false, hidden: false }
    const watch = { stopped: () => state.stopped, hidden: () => state.hidden, cut: vi.fn(), back: vi.fn() }
    const done = insist(async (attempts) => {
      const answer = answers[Math.min(at.length, answers.length - 1)]
      at.push(Date.now() - from)
      asked.push(attempts)
      if (answer !== true) throw answer || new Error('no answer')
      return 'colours'
    }, watch)
    return { at, asked, state, watch, done }
  }

  it('waits 2, 5, then 10 seconds, and asks only once each time', async () => {
    const { at, asked, state } = start([false])
    await vi.advanceTimersByTimeAsync(30_000)
    expect(at).toEqual([0, 2000, 7000, 17_000, 27_000])
    expect(asked).toEqual([undefined, 1, 1, 1, 1])
    state.stopped = true
    await vi.advanceTimersByTimeAsync(30_000)
    expect(at).toHaveLength(5)
  })
  it('says nothing of a single failure', async () => {
    const { watch, done } = start([false, true])
    await vi.advanceTimersByTimeAsync(2000)
    expect(await done).toBe('colours')
    expect(watch.cut).not.toHaveBeenCalled()
  })
  it('says a second one, then that it is over', async () => {
    const { watch, done } = start([false, false, true])
    await vi.advanceTimersByTimeAsync(2000)
    expect(watch.cut).toHaveBeenCalledOnce()
    expect(watch.back).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(await done).toBe('colours')
    expect(watch.back).toHaveBeenCalledOnce()
  })
  it('asks nothing and says nothing while the window is hidden', async () => {
    const { at, state, watch } = start([false])
    await vi.advanceTimersByTimeAsync(1000)
    state.hidden = true
    await vi.advanceTimersByTimeAsync(60_000)
    expect(at).toEqual([0])
    expect(watch.cut).not.toHaveBeenCalled()
    state.hidden = false
    await vi.advanceTimersByTimeAsync(500)
    expect(at).toHaveLength(2)
    state.stopped = true
    await vi.advanceTimersByTimeAsync(10_000)
  })
  it('ends with the connection, without a word', async () => {
    const { at, watch, done } = start([new ClosedError()])
    expect(await done).toBeUndefined()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(at).toHaveLength(1)
    expect(watch.cut).not.toHaveBeenCalled()
  })
})
