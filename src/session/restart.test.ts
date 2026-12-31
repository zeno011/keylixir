import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RESTART_LIMIT } from './connection'
import { ClosedError } from '../protocol/transport'
import { Restart, STAY } from './restart'

let shown: boolean[], missing: ReturnType<typeof vi.fn<() => void>>, restart: Restart
const written = async () => {}
/** A keyboard that never answers the writing. */
const silent = () => new Promise<void>(() => {})

beforeEach(() => {
  vi.useFakeTimers()
  shown = []
  missing = vi.fn<() => void>()
  restart = new Restart((on) => shown.push(on))
})
afterEach(() => { vi.useRealTimers() })

it('a keyboard that stays has taken the rate at once', async () => {
  const asked = restart.ask(3, written)
  expect(restart.awaited).toBe(true)
  await vi.advanceTimersByTimeAsync(STAY)
  expect(await asked).toBe(true)
  expect(restart.awaited).toBe(false)
  expect(shown).toEqual([true, false])
  // Nothing is left to be checked.
  expect(restart.kept(0)).toBe(true)
})

it('a rate that could not be written is an error, once the keyboard is known to stay', async () => {
  const failure = new Error('usb')
  const asked = restart.ask(3, () => Promise.reject(failure)).catch((e: unknown) => e)
  await vi.advanceTimersByTimeAsync(STAY)
  expect(await asked).toBe(failure)
  expect(restart.awaited).toBe(false)
  expect(shown).toEqual([true, false])
  expect(restart.kept(0)).toBe(true)
})

it.each([['before its answer', silent], ['after it', written]])('a keyboard that leaves %s is awaited, and comes back with its rate', async (_, write) => {
  const asked = restart.ask(3, write)
  await vi.advanceTimersByTimeAsync(20)
  expect(restart.left(missing)).toBe(true)
  expect(await asked).toBe(false)
  expect(restart.awaited).toBe(true)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT - 1)
  restart.connecting(true)
  expect(restart.awaited).toBe(false)
  // Still said while the keyboard is read.
  expect(shown).toEqual([true])
  expect(restart.kept(3)).toBe(true)
  restart.connected()
  expect(shown).toEqual([true, false])
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT)
  expect(missing).not.toHaveBeenCalled()
})

it('a rate that was not kept is said once', async () => {
  void restart.ask(3, written)
  restart.left(missing)
  restart.connecting(true)
  expect(restart.kept(0)).toBe(false)
  expect(restart.kept(0)).toBe(true)
})

it('a rate that the keyboard did not give is unknown: nothing is said, then or later', () => {
  void restart.ask(3, written)
  restart.left(missing)
  restart.connecting(true)
  expect(restart.kept(null)).toBe(true)
  expect(restart.kept(0)).toBe(true)
})

it('a keyboard that does not come back is given up, with its rate', async () => {
  void restart.ask(3, written)
  restart.left(missing)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT)
  expect(missing).toHaveBeenCalledOnce()
  expect(restart.awaited).toBe(false)
  expect(shown).toEqual([true, false])
  expect(restart.kept(0)).toBe(true)
})

it('a return that fails forgets the rate, without a word', async () => {
  void restart.ask(3, written)
  restart.left(missing)
  restart.connecting(true)
  restart.giveUp()
  restart.connected()
  expect(restart.kept(0)).toBe(true)
  expect(shown.at(-1)).toBe(false)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT)
  expect(missing).not.toHaveBeenCalled()
})

it('another connection than the return does not look for the rate', () => {
  void restart.ask(3, written)
  restart.left(missing)
  restart.connecting(false)
  expect(restart.kept(0)).toBe(true)
})

it('a keyboard that leaves without having been asked to is not awaited', async () => {
  expect(restart.left(missing)).toBe(false)
  expect(restart.awaited).toBe(false)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT)
  expect(missing).not.toHaveBeenCalled()
  expect(shown).toEqual([])
})

it('the user can leave before the keyboard does: the change of rate is cut short', async () => {
  const asked = restart.ask(3, silent).catch((e: unknown) => e)
  restart.giveUp()
  expect(await asked).toBeInstanceOf(ClosedError)
  expect(restart.awaited).toBe(false)
  expect(shown).toEqual([true, false])
  // The restart comes all the same, but nobody waits for it.
  expect(restart.left(missing)).toBe(false)
  expect(restart.kept(0)).toBe(true)
})

it('the user can leave while the keyboard is away: its absence is no longer reported', async () => {
  const asked = restart.ask(3, written)
  restart.left(missing)
  restart.giveUp()
  expect(await asked).toBe(false)
  expect(restart.awaited).toBe(false)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT)
  expect(missing).not.toHaveBeenCalled()
  expect(shown).toEqual([true, false])
})

it('the limit of a first restart does not end the second one', async () => {
  void restart.ask(3, written)
  restart.left(missing)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT - 1000)
  restart.connecting(true)
  // Asked before the first connection has quite ended: it stays on the screen.
  void restart.ask(2, written)
  restart.connected()
  expect(shown).toEqual([true, true])
  restart.left(missing)
  await vi.advanceTimersByTimeAsync(RESTART_LIMIT - 1)
  expect(missing).not.toHaveBeenCalled()
  expect(restart.awaited).toBe(true)
  await vi.advanceTimersByTimeAsync(1)
  expect(missing).toHaveBeenCalledOnce()
})
