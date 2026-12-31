import { describe, expect, it, vi } from 'vitest'
import { GameSwitcher, NO_AUTOMATION, activeGame, loadSaved, orderOfUse, parseAutomation, switchTo, type Automation, type Game, type SwitcherState } from './automation'
import { browserLibrary } from './library'
import { createBackup } from '../protocol/backup'
import { Keyboard } from '../protocol/keyboard'
import { MockKeyboard } from '../protocol/mock'
import { Transport } from '../protocol/transport'

const game = (exe: string, target: Game['target'] = { slot: 1 }): Game => ({ exe, name: exe, target })
const automation = (a: Partial<Automation>): Automation => ({ ...NO_AUTOMATION, ...a })

describe('choice of the game', () => {
  const a = automation({ games: [game('a.exe'), game('b.exe', { slot: 2 }), game('none.exe', null)] })
  const seen = (running: string[], front = '', used = '') => ({ running, front, used })
  it('keeps the order in which the games were used, a start being a use', () => {
    expect(orderOfUse(['b', 'a'], seen(['a', 'c']))).toEqual(['a', 'c'])
    expect(orderOfUse(['b', 'a'], seen(['a', 'b']))).toEqual(['b', 'a'])
    expect(orderOfUse(['a', 'b'], seen(['a', 'b'], 'a', 'a'))).toEqual(['b', 'a'])
    // Not yet long enough in front, then the desktop: nothing changes.
    expect(orderOfUse(['a', 'b'], seen(['a', 'b'], 'a'))).toEqual(['a', 'b'])
    expect(orderOfUse(['a', 'b'], seen(['a', 'b']))).toEqual(['a', 'b'])
  })
  it('does not let a game that starts behind take over, but gives it the next turn', () => {
    const order = orderOfUse(['c', 'a'], seen(['a', 'b', 'c'], 'a', 'a'))
    expect(order).toEqual(['c', 'b', 'a'])
    expect(orderOfUse(order, seen(['b', 'c']))).toEqual(['c', 'b'])
    // Seen in front from its start: it is the one being played.
    expect(orderOfUse(['a'], seen(['a', 'b'], 'b'))).toEqual(['a', 'b'])
  })
  it('goes on with the game in front when the app opens, or with the one it knew', () => {
    expect(orderOfUse(null, seen(['a', 'b', 'c'], 'a'), 'b')).toEqual(['c', 'b', 'a'])
    expect(orderOfUse(null, seen(['a', 'b', 'c']), 'b')).toEqual(['a', 'c', 'b'])
    expect(orderOfUse(null, seen(['a', 'b']), 'gone')).toEqual(['a', 'b'])
  })
  it('follows the last game used, then goes back to the one still open', () => {
    expect(activeGame(a, ['a.exe', 'b.exe'])?.exe).toBe('b.exe')
    expect(activeGame(a, ['a.exe'])?.exe).toBe('a.exe')
    expect(activeGame(a, [])).toBeNull()
  })
  it('uses a saved profile without anything else to choose', () => {
    expect(activeGame(automation({ games: [game('a.exe'), game('b.exe', { saved: 'id' })] }), ['a.exe', 'b.exe'])?.exe).toBe('b.exe')
  })
  it('ignores a game without a profile', () => expect(activeGame(a, ['a.exe', 'none.exe'])?.exe).toBe('a.exe'))
})

describe('saved settings', () => {
  it('come back as they were', () => {
    const a = automation({ enabled: false, defaultSlot: 2, games: [game('a.exe'), game('b.exe', { saved: 'id' }), game('c.exe', null)] })
    expect(parseAutomation(JSON.stringify(a))).toEqual(a)
  })
  it('do not break the app when damaged', () => {
    for (const bad of [null, '', '{', '4', '[]', 'null', '{"games":4}']) expect(parseAutomation(bad)).toEqual(NO_AUTOMATION)
    expect(parseAutomation('{"defaultSlot":9,"games":[{"exe":4},null,{"exe":"a.exe","name":"A","target":{"slot":12}}]}'))
      .toEqual(automation({ games: [{ exe: 'a.exe', name: 'A', target: null }] }))
  })
  it('forget the slot that an older version asked for', () => {
    const a = automation({ games: [game('a.exe', { saved: 'id' })] })
    expect(parseAutomation(JSON.stringify({ ...a, gameSlot: 3, gameSlotLost: true }))).toEqual(a)
  })
})

/** Drives the switcher with a fake keyboard connection; `loaded` lists every change asked. */
function setup(games: Game[], load = async (_: Game | null) => true, ready = async () => {}) {
  const a = automation({ games })
  const loaded: (string | null)[] = []
  let memory: string | null = null
  const now: { state: SwitcherState | null } = { state: { kb: {}, automation: a, game: null, owed: false } }
  const switcher = new GameSwitcher({
    state: () => now.state,
    memory: { get: () => memory, set: (v) => { memory = v } },
    load: (g) => { loaded.push(g?.exe ?? null); return load(g) },
    ready,
  })
  const play = (g: Game | null) => { if (now.state) now.state = { ...now.state, game: g }; return switcher.sync() }
  return { a, loaded, now, play, switcher }
}

describe('moment of the change', () => {
  const [one, two] = [game('a.exe'), game('b.exe', { slot: 2 })]
  it('loads the profile once, then the default one when the game closes', async () => {
    const { loaded, play } = setup([one])
    await play(null)
    await play(one)
    await play(one)
    await play(null)
    await play(null)
    expect(loaded).toEqual(['a.exe', null])
  })
  it('changes nothing at start when no game is running', async () => {
    const { loaded, play } = setup([one])
    await play(null)
    expect(loaded).toEqual([])
  })
  it('waits for the keyboard', async () => {
    const { a, loaded, now, play, switcher } = setup([one])
    now.state = null
    await play(one)
    expect(loaded).toEqual([])
    now.state = { kb: {}, automation: a, game: one, owed: false }
    await switcher.sync()
    expect(loaded).toEqual(['a.exe'])
  })
  it('catches up with a game closed during the change', async () => {
    let finish = (_: boolean) => {}
    const { loaded, play } = setup([one, two], (g) => (g === one ? new Promise((r) => { finish = r }) : Promise.resolve(true)))
    const first = play(one)
    await vi.waitFor(() => expect(loaded).toEqual(['a.exe']))
    void play(two)
    void play(null)
    finish(true)
    await first
    expect(loaded).toEqual(['a.exe', null])
  })
  it('only makes the last change when others were asked while keys were held', async () => {
    let release = () => {}
    const { loaded, play } = setup([one, two], undefined, () => new Promise((r) => { release = r }))
    const first = play(one)
    void play(null)
    void play(two)
    release()
    // The state has changed: the keys are looked at again.
    await vi.waitFor(() => { release(); expect(loaded).toEqual(['b.exe']) })
    await first
    expect(loaded).toEqual(['b.exe'])
  })
  it('does nothing when the game was closed while keys were held', async () => {
    let release = () => {}
    const { loaded, play } = setup([one], undefined, () => new Promise((r) => { release = r }))
    const first = play(one)
    void play(null)
    release()
    await first
    expect(loaded).toEqual([])
  })
  it('does not insist after a failure, but tries again once the keyboard is back', async () => {
    let works = false
    const { loaded, now, play, switcher } = setup([one], async () => works)
    await play(one)
    await play(one)
    expect(loaded).toEqual(['a.exe'])
    works = true
    now.state = { ...now.state!, kb: {} }
    await switcher.sync()
    await switcher.sync()
    expect(loaded).toEqual(['a.exe', 'a.exe'])
  })
  it('gives back what was borrowed when the feature is turned off, once', async () => {
    const { a, loaded, now, play, switcher } = setup([one], async (g) => { now.state = { ...now.state!, owed: g !== null }; return true })
    await play(one)
    now.state = { ...now.state!, automation: { ...a, enabled: false } }
    await switcher.sync()
    await switcher.sync()
    expect(loaded).toEqual(['a.exe', null])
  })
  it.each([true, false])('tries once for each connection to give back what is still borrowed: enabled %s', async (enabled) => {
    const { a, loaded, now, switcher } = setup([one], async () => false)
    now.state = { kb: {}, automation: { ...a, enabled }, game: null, owed: true }
    await switcher.sync()
    await switcher.sync()
    expect(loaded).toEqual([null])
    now.state = { ...now.state, kb: {} }
    await switcher.sync()
    expect(loaded).toEqual([null, null])
  })
  it('forgets the game when the feature is turned off', async () => {
    const { a, loaded, now, play, switcher } = setup([one])
    await play(one)
    now.state = { ...now.state!, automation: { ...a, enabled: false }, game: null }
    await switcher.sync()
    now.state = { ...now.state, automation: a }
    await switcher.sync()
    expect(loaded).toEqual(['a.exe'])
  })
})

describe('on the simulated keyboard', () => {
  async function demo() {
    const port = new MockKeyboard()
    const transport = new Transport(port, 50)
    await transport.open()
    const kb = new Keyboard(transport)
    return { port, transport, kb }
  }
  it('uses a profile of the keyboard without writing to it', async () => {
    const { port, kb } = await demo()
    await switchTo(kb, 2)
    expect((await kb.profiles()).current).toBe(2)
    port.sent = []
    await switchTo(kb, 2)
    expect(port.sent.some((d) => d[0] === 2 && d[1] === 3 && d[2] === 2)).toBe(false)
    await expect(switchTo(kb, 9)).rejects.toThrow('does not exist')
    await expect(loadSaved(kb, '{', 'x')).rejects.toThrow('not a readable backup')
  })
  it.each(['announces it', 'says nothing'])('loads nothing in another profile when Fn is pressed at the start and the keyboard %s', async (says) => {
    const { port, transport, kb } = await demo()
    transport.onEvent = (d) => { if (d[0] === 2 && d[1] === 3) kb.announced(d[3]) }
    await kb.setProfile(1)
    const other = await createBackup(kb, 'Other')
    await kb.setProfile(0)
    const wanted = await createBackup(kb, 'Desk')
    wanted.areas[0].lighting.mode = 3
    const send = port.sendReport.bind(port)
    let pressed = false
    port.sendReport = (id, data) => {
      const q = new Uint8Array(data as ArrayBuffer)
      const sending = send(id, data)
      // Right after the number of profiles, before the active one is read.
      if (!pressed && q[0] === 2 && q[1] === 3 && q[2] === 0) {
        pressed = true
        const { emit } = port
        if (says === 'says nothing') port.emit = () => {}
        port.pressProfileKey(1)
        port.emit = emit
      }
      return sending
    }
    await expect(loadSaved(kb, JSON.stringify(wanted), 'Shooter')).rejects.toThrow('Nothing was written')
    expect(pressed).toBe(true)
    expect(await kb.profiles()).toEqual({ current: 1, names: ['Profile 1', 'Profile 2', 'Profile 3', 'Profile 4'] })
    expect(await createBackup(kb, 'Other')).toEqual(other)
  })
  it('never changes profile in the middle of another operation', async () => {
    const { kb } = await demo()
    const steps: string[] = []
    const slow = kb.exclusive(async () => {
      for (const n of [1, 2, 3]) {
        await kb.info()
        steps.push(`write ${n}`)
      }
    })
    expect(kb.wanted).toBe(false)
    const change = kb.exclusive(async () => { steps.push('change') })
    expect(kb.wanted).toBe(true)
    await Promise.all([slow, change])
    expect(steps).toEqual(['write 1', 'write 2', 'write 3', 'change'])
  })
  it('goes on after a failed operation', async () => {
    const { kb } = await demo()
    const next = vi.fn(async () => 'ok')
    await expect(kb.exclusive(async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(await kb.exclusive(next)).toBe('ok')
    expect(kb.wanted).toBe(false)
  })
})

describe('library in the browser', () => {
  it('creates, replaces, renames and removes', async () => {
    const store = new Map<string, string>()
    const library = browserLibrary({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) })
    const { id } = await library.save({ name: 'B', board: 'x', data: '1' })
    await library.save({ name: 'A', board: 'x', data: '2' })
    await library.save({ id, name: 'B', board: 'x', data: '3' })
    expect((await library.list()).map((p) => p.name)).toEqual(['A', 'B'])
    expect(await library.read(id)).toBe('3')
    await library.rename(id, 'C')
    expect((await library.list()).map((p) => p.name)).toEqual(['A', 'C'])
    expect((await library.save({ id, board: 'x', data: '4' })).name).toBe('C')
    expect(await library.read(id)).toBe('4')
    await library.remove(id)
    await expect(library.save({ id, board: 'x', data: '5' })).rejects.toThrow('no longer exists')
    await expect(library.read(id)).rejects.toThrow('no longer exists')
    expect(await library.damaged()).toEqual([])
  })
  it('still works when its text is damaged, and keeps that text', async () => {
    for (const bad of ['{ half', '[]', '4', 'null', '']) {
      const store = new Map([['keylixir-library', bad]])
      const library = browserLibrary({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) })
      expect([await library.list(), await library.damaged()]).toEqual([[], ['keylixir-library']])
      const { id } = await library.save({ name: 'A', board: 'x', data: '1' })
      expect(await library.read(id)).toBe('1')
      expect(store.get('keylixir-library-damaged')).toBe(bad)
      expect(await library.damaged()).toEqual(['keylixir-library-damaged'])
    }
  })
  it('keeps every damaged list, not only the last one', async () => {
    const store = new Map([['keylixir-library', '{ one']])
    const library = browserLibrary({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) })
    await library.save({ name: 'A', board: 'x', data: '1' })
    store.set('keylixir-library', '{ two')
    await library.save({ name: 'B', board: 'x', data: '1' })
    expect([store.get('keylixir-library-damaged'), store.get('keylixir-library-damaged-2')]).toEqual(['{ one', '{ two'])
    expect(await library.damaged()).toEqual(['keylixir-library-damaged', 'keylixir-library-damaged-2'])
  })
  it('loses a damaged profile only, and does not erase it', async () => {
    const store = new Map([['keylixir-library', '{"a":{"name":4},"b":{"name":"B","board":"x","savedAt":"","data":"1"}}']])
    const library = browserLibrary({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) })
    await library.rename('b', 'C')
    expect((await library.list()).map((p) => p.name)).toEqual(['C'])
    expect(await library.damaged()).toEqual(['keylixir-library/a'])
    await expect(library.read('a')).rejects.toThrow('damaged')
    expect(JSON.parse(store.get('keylixir-library')!).a).toEqual({ name: 4 })
  })
})
