import { describe, expect, it } from 'vitest'
import { play, playLayers, playMacro, playSense, SAMPLE, type Kind } from '../src/lesson/lesson'

/** Actions sent one after the other, without the repeats. */
const story = (...of: Parameters<typeof play>) => play(...of).map((f) => f.sent.map((v) => (v === 1 ? 1 : 0)).join('')).filter((s, i, all) => s !== all[i - 1]).join(' ')

describe('demonstrations of the advanced functions', () => {
  it('shows who wins for each priority, whichever key comes first', () => {
    expect(story('socd', { priority: 0 })).toBe('00 10 01 10 00 01 10 01 00')
    expect(story('socd', { priority: 1 })).toBe('00 10 00 01 10 01 00')
    expect(story('socd', { priority: 2 })).toBe('00 10 01 10 00 01 00')
    expect(story('socd', { priority: 3 })).toBe('00 10 00 10 00 01 00 01 00')
  })
  it('gives the turn to the deepest key', () => expect(story('rs')).toMatch(/^00 10 01 10/))
  it('sends each action at its depth', () => {
    expect(play('mpt').map((f) => f.step).filter((s, i, all) => s !== all[i - 1])).toEqual([-1, 0, 1, 2])
    expect(play('dks', { depths: [0.5, 2] }).map((f) => f.step).filter((s, i, all) => s !== all[i - 1])).toEqual([-1, 0, 1, 2, 3])
  })
  it('tells a tap from a hold', () => expect(story('mt')).toBe('00 10 00 01 00'))
  it('locks, then releases', () => expect(story('tgl')).toBe('0 1 0'))
  it('sends one action on press and one on release', () => expect(story('end')).toBe('00 10 00 01 00'))
  it.each<Kind>(['socd', 'rs', 'dks', 'mpt', 'mt', 'tgl', 'end'])('ends %s as it began, with the key up', (kind) => {
    const { depths, sent } = play(kind).at(-1)!
    expect([...depths, ...sent].every((v) => v === 0)).toBe(true)
  })
})

describe('demonstration of the layers', () => {
  const sent = (...of: Parameters<typeof playLayers>) => playLayers(...of).map((f) => f.sent.join('')).filter((s, i, all) => s !== all[i - 1]).join(' ')
  it('sends the action of the Fn layer, the one below, or nothing', () => {
    expect(sent('own')).toBe('00 10 00 01 00 10 00')
    expect(sent('clear')).toBe('00 10 00 10 00 10 00')
    expect(sent('none')).toBe('00 10 00 10 00')
  })
  it('follows its explanation in order', () => {
    expect(playLayers('own').map((f) => f.step).filter((s, i, all) => s !== all[i - 1])).toEqual([-1, 0, 1, 2, 3])
  })
})

const changes = (values: (string | number)[]) => values.filter((v, i) => v !== values[i - 1]).join(' ')

describe('demonstrations of the sensitivity', () => {
  const at = { ...SAMPLE, press: 2 }
  it('acts at the actuation point and lets go above it', () => {
    const frames = playSense('fixed', at)
    expect(changes(frames.map((f) => f.step))).toBe('-1 0 1 2')
    expect(frames.find((f) => f.sent[0])!.depths[0]).toBeGreaterThanOrEqual(2)
    const left = frames.find((f) => f.step === 2)!.depths[0]
    expect(left).toBeLessThan(2)
    expect(left).toBeGreaterThan(1.8)
  })
  it('counts the same movement once with a fixed point, three times with Rapid Trigger', () => {
    expect(playSense('rapid', SAMPLE).at(-1)!.counts).toEqual([1, 3])
  })
  it('only counts the movement between the dead zones', () => {
    for (const f of playSense('dead', SAMPLE)) if (f.sent[0]) expect(f.depths[0] > 0.3 && f.depths[0] < 3.1).toBe(true)
    expect(changes(playSense('dead', SAMPLE).map((f) => f.step)).replaceAll(' ', '')).toMatch(/^-10.*1.*2.*1.*0-1$/)
  })
  it('still acts with the most extreme settings, and ends released', () => {
    for (const v of [0.01, 3.4]) {
      const all = { press: v, rtFirst: v, rtPress: v, rtRelease: v, deadTop: 0, deadBottom: 1 }
      for (const view of ['fixed', 'rapid'] as const) {
        const frames = playSense(view, all)
        expect(frames.some((f) => f.sent.every(Boolean)), `${view} ${v}`).toBe(true)
        expect(frames.at(-1)!.sent.some(Boolean), `${view} ${v}`).toBe(false)
      }
    }
  })
})

describe('demonstration of the macros', () => {
  const notes = (mode: number) => changes(playMacro(mode).map((f) => 'ABC'[f.sent.indexOf(1)] ?? '.')).replace(/[. ]/g, '')
  it.each([[0, 'ABCABCABC'], [1, 'ABCABABCABCABC'], [2, 'ABCAB'], [3, 'ABCABC'], [4, 'ABCAB'], [5, 'ABCABC']])('mode %i plays %s', (mode, all) => expect(notes(mode)).toBe(all))
})
