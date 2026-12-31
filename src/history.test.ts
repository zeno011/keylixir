import { describe, expect, it } from 'vitest'
import { History, perfChanges, withChanges, type Entry } from './history'
import type { Key } from './protocol/keyboard'
import { keyId } from './protocol/keyboard'

const key = (col: number): Key => ({
  row: 3, col, codes: [4, 1, 1, 1],
  perf: { mode: 0, press: 1.2, release: 1.2, rtFirst: 0.6, rtPress: 0.3, rtRelease: 0.3, deadTop: 0.1, deadBottom: 0.1, axis: 0, calibrated: 1, axisId: 0, axisRange: 3400, axisCoefficient: 0 },
}) as unknown as Key

/** Two keys, as the keyboard holds them, and what a gesture does to them. */
function setup() {
  const keys = new Map([key(1), key(2)].map((k) => [keyId(k), k]))
  const [a, b] = keys.keys()
  const history = new History()
  let writes = 0, failAt = 0
  const write = async (k: Key, wanted: Entry) => {
    if (++writes === failAt) throw new Error('cut')
    keys.set(keyId(k), { ...k, ...withChanges(k, wanted) })
  }
  const press = (id: string, value: number): Entry => {
    const k = keys.get(id)!, perf = { ...k.perf, press: value, release: value }
    keys.set(id, { ...k, perf })
    return perfChanges(id, k.perf, perf)
  }
  return {
    a, b, keys, history, press,
    go: (way: 'undo' | 'redo') => history.apply(way, (id) => keys.get(id), write),
    failNext: () => { failAt = writes + 2 },
    points: () => [...keys.values()].map((k) => k.perf.press),
    can: () => [history.can('undo'), history.can('redo')],
  }
}

describe('what can be undone', () => {
  it('goes back one gesture at a time, and forward again', async () => {
    const { a, b, history, press, go, points, can } = setup()
    history.add([...press(a, 2), ...press(b, 2)])
    history.add(press(b, 3))
    await go('undo')
    expect(points()).toEqual([2, 2])
    await go('undo')
    expect(points()).toEqual([1.2, 1.2])
    expect(can()).toEqual([false, true])
    expect(await go('undo')).toBeNull()
    await go('redo')
    await go('redo')
    expect(points()).toEqual([2, 3])
    expect(can()).toEqual([true, false])
  })
  it('leaves alone what the gesture did not change on the same key', async () => {
    const { a, keys, history, press, go } = setup()
    history.add(press(a, 2))
    keys.set(a, { ...keys.get(a)!, perf: { ...keys.get(a)!.perf, deadTop: 0.5 } })
    await go('undo')
    expect(keys.get(a)!.perf).toMatchObject({ press: 1.2, release: 1.2, deadTop: 0.5 })
  })
  it('gives back the action of each layer', async () => {
    const { a, keys, history, go } = setup()
    keys.set(a, { ...keys.get(a)!, codes: [9, 1, 7, 1] })
    history.add([{ key: a, layer: 0, before: 4, after: 9 }, { key: a, layer: 2, before: 1, after: 7 }])
    await go('undo')
    expect(keys.get(a)!.codes).toEqual([4, 1, 1, 1])
  })
  it('is dropped when a key was changed in another way since, or is gone', async () => {
    const { a, b, keys, history, press, go, points, can } = setup()
    history.add([...press(a, 2), ...press(b, 2)])
    press(b, 2.5)
    expect(await go('undo')).toBe(false)
    expect(points()).toEqual([2, 2.5])
    expect(can()).toEqual([false, false])
    history.add(press(a, 3))
    keys.delete(a)
    expect(await go('undo')).toBe(false)
  })
  it('keeps the rest to do when it stops halfway, and can redo what was done', async () => {
    const { a, b, history, press, go, failNext, points, can } = setup()
    history.add([...press(a, 2), ...press(b, 2)])
    failNext()
    await expect(go('undo')).rejects.toThrow('cut')
    expect(points()).toEqual([1.2, 2])
    expect(can()).toEqual([true, true])
    await go('undo')
    expect(points()).toEqual([1.2, 1.2])
    await go('redo')
    await go('redo')
    expect(points()).toEqual([2, 2])
  })
  it('forgets what was undone once something new is done, and the oldest beyond 50', async () => {
    const { a, history, press, go, points, can } = setup()
    history.add(press(a, 2))
    await go('undo')
    history.add(press(a, 3))
    expect(can()).toEqual([true, false])
    history.add([])
    for (let i = 0; i < 60; i++) history.add(press(a, i % 2 ? 1 : 2))
    let undone = 0
    while (await go('undo')) undone++
    expect(undone).toBe(50)
    expect(points()[0]).toBe(1)
  })
  it('stays empty when it was cleared during the writing', async () => {
    const { a, keys, history, press, can } = setup()
    history.add(press(a, 2))
    await history.apply('undo', (id) => keys.get(id), async () => history.clear())
    expect(can()).toEqual([false, false])
  })
})
