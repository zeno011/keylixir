import { readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadSaved, type Game } from './automation'
import { afterLoading, mayReplace, type Answers } from './balance'
import type { Playing } from './borrower'
import { always, folder, game, isWrite, setup, withFolder } from './borrower.setup'
import { differences } from './loans'
import { correctionOf, createBackup, paintingOf, type Backup } from '../protocol/backup'

withFolder()

describe('a saved profile in a borrowed slot', () => {
  it('is placed in a free slot, and the original comes back when the game closes', async () => {
    const { kb, borrower, storage, board, one, playing, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    expect(await kb.profiles()).toMatchObject({ current: 1, names: ['Mine 1', 'Shooter', 'Mine 3', 'Mine 4'] })
    expect(await storage.list(board)).toMatchObject([{ slot: 1, original: { name: 'Mine 2' }, state: { state: 'placed' } }])
    expect(borrower.view.loans).toEqual([{ slot: 1, name: 'Mine 2', saved: expect.any(String) }])
    await borrower.rest(0)
    expect((await kb.profiles()).current).toBe(0)
    await untouched()
    // The same place each time.
    await borrower.play(one, playing(one), always)
    expect((await kb.profiles()).current).toBe(1)
  })
  it('keeps the original on disk before the first write', async () => {
    const { port, borrower, storage, board, before, one, playing } = await setup()
    const send = port.sendReport.bind(port)
    port.sendReport = (id, data) => {
      if (isWrite(new Uint8Array(data as ArrayBuffer))) throw new Error('unplugged')
      return send(id, data)
    }
    await expect(borrower.play(one, playing(one), always)).rejects.toThrow('could not be sent')
    const [loan] = await storage.list(board)
    expect(loan.state?.state).toBe('copying')
    expect(differences(JSON.parse(loan.original!.data), before[1])).toEqual([])
  })
  it.each([[0, 1], [1, 0]])('leaves every slot as it was after two games closed in the order %i, %i', async (first) => {
    const { port, kb, borrower, one, two, playing, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await borrower.play(two, playing(one, two), always)
    expect((await kb.profiles()).names).toEqual(['Mine 1', 'Shooter', 'Racing', 'Mine 4'])
    // Both are in place: going from one to the other writes nothing.
    port.sent = []
    await borrower.play(one, playing(one, two), always)
    await borrower.play(two, playing(one, two), always)
    expect(port.sent.filter(isWrite)).toEqual([])
    expect((await kb.profiles()).current).toBe(2)
    const left = first === 0 ? two : one
    await borrower.play(left, playing(left), always)
    await borrower.rest(0)
    await untouched()
  })
  it('does not disturb the game in progress when another one closes', async () => {
    const { port, kb, borrower, one, two, playing, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await borrower.play(two, playing(one, two), always)
    port.sent = []
    await borrower.play(two, playing(two), always)
    expect(port.sent.filter((d) => isWrite(d) || (d[0] === 2 && d[1] === 3 && d[2] === 2))).toEqual([])
    expect((await kb.profiles()).current).toBe(2)
    await borrower.rest(0)
    await untouched()
  })
  it('gives way to the profile of the keyboard that a game uses as it is', async () => {
    const { kb, borrower, one, untouched, before, contents } = await setup()
    const own = [1, 2, 3].map((slot) => game(`own${slot}.exe`, { slot }))
    const list = (...running: Game[]): Playing => ({ defaultSlot: 0, games: [one, ...own], running })
    await borrower.play(one, list(one), always)
    expect((await kb.profiles()).current).toBe(1)
    await borrower.play(own[0], list(one, own[0]), always)
    expect((await kb.profiles()).current).toBe(1)
    expect(differences((await contents())[1], before[1])).toEqual([])
    await borrower.rest(0)
    await untouched()
  })
  it('reuses the slot used the longest time ago when all are taken, and keeps the first original', async () => {
    const { kb, borrower, library, before, board, playing, untouched, one, two } = await setup()
    const more = await Promise.all(['Third', 'Fourth'].map(async (name) => game(name, { saved: (await library.save({ name, board, data: JSON.stringify({ ...before[3], profile: name }) })).id })))
    const all = [one, two, ...more]
    for (const [i, g] of all.entries()) await borrower.play(g, playing(...all.slice(0, i + 1)), always)
    expect((await kb.profiles()).names).toEqual(['Mine 1', 'Fourth', 'Racing', 'Third'])
    await borrower.rest(0)
    await untouched()
  })
  it('is copied again when it was replaced in the app meanwhile', async () => {
    const { kb, borrower, library, keys, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    const next = await saved(a)
    next.codes.WIN![0][keys[30].row][keys[30].col] = 77
    await library.save({ id: a, name: 'Shooter', board: next.board, data: JSON.stringify(next) })
    await borrower.play(one, playing(one), always)
    expect((await kb.layerCodes())[0][keys[30].row][keys[30].col]).toBe(77)
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(77)
    await borrower.rest(0)
    await untouched()
  })
  it('explains what is missing, and borrows nothing', async () => {
    const { kb, borrower, library, before, playing, untouched } = await setup()
    await expect(borrower.play(game('x', { saved: '00000000-0000-4000-8000-000000000000' }), playing(), always)).rejects.toThrow('no longer exists')
    const mac = await library.save({ name: 'Mac', board: before[0].board, data: JSON.stringify({ ...before[0], codes: { MAC: before[0].codes.WIN } }) })
    await expect(borrower.play(game('x', { saved: mac.id }), playing(), always)).rejects.toThrow('does not contain the Windows keys')
    expect((await kb.profiles()).current).toBe(0)
    await untouched()
  })
  it.each<[string, (b: Backup) => void]>([
    ['a key', (b) => { b.keys.pop() }],
    ['a lighting zone', (b) => { b.areas.pop() }],
    ['a macro', (b) => { b.macros.pop() }],
  ])('refuses a saved profile without %s, like a loading by hand, before it borrows anything', async (_, spoil) => {
    const { port, kb, connect, library, storage, board, before, playing, untouched } = await setup()
    const incomplete = structuredClone(before[0])
    incomplete.codes.WIN![0][incomplete.keys[0].row][incomplete.keys[0].col] = 9
    spoil(incomplete)
    const data = JSON.stringify(incomplete)
    const { id } = await library.save({ name: 'Cut', board, data })
    // A new start of the app, which knows nothing of the keyboard yet.
    const { kb: fresh, borrower, transport } = await connect()
    port.sent = []
    await expect(borrower.play(game('x', { saved: id }), playing(), always)).rejects.toThrow('is incomplete')
    await expect(loadSaved(fresh, data, 'Cut')).rejects.toThrow('is incomplete')
    const changesProfile = (d: Uint8Array) => d[0] === 2 && d[1] === 3 && d[2] === 2
    expect(port.sent.filter((d) => isWrite(d) || changesProfile(d))).toEqual([])
    expect(await storage.list(board)).toEqual([])
    expect(borrower.view.loans).toEqual([])
    await transport.close()
    expect((await kb.profiles()).current).toBe(0)
    await untouched()
  })
})

describe('changes made during a game', () => {
  it('go to its saved profile, at once or when it closes, and never to the original', async () => {
    const { kb, borrower, keys, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    await borrower.keep()
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    // With Fn, which says nothing.
    const [area] = await kb.areas()
    const { lighting } = await kb.area(area)
    await kb.setLighting(area.index, { ...lighting, brightness: lighting.brightness - 1 })
    await borrower.rest(0)
    expect((await saved(a)).areas[0].lighting.brightness).toBe(lighting.brightness - 1)
    expect((await saved(a)).profile).toBe('Shooter')
    await untouched()
    await borrower.play(one, playing(one), always)
    expect((await kb.layerCodes())[0][keys[30].row][keys[30].col]).toBe(55)
  })
  it('leave the profile the name that the user gives it at that moment', async () => {
    const { kb, borrower, library, keys, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    const { read } = library
    // After the list was read, and before the save.
    library.read = async (id) => {
      const data = await read(id)
      await library.rename(a, 'New name')
      return data
    }
    await borrower.rest(0)
    library.read = read
    expect((await library.list()).find((p) => p.id === a)?.name).toBe('New name')
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    await untouched()
  })
  it.each(['read', 'save'] as const)('are dropped with a profile deleted right before its %s, and the slot is given back all the same', async (step) => {
    const { kb, borrower, library, keys, a, one, playing, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    const { read, save } = library
    if (step === 'read') library.read = async (id) => { await library.remove(a); return read(id) }
    else library.save = async (profile) => { await library.remove(a); return save(profile) }
    await borrower.rest(0)
    expect((await library.list()).map((p) => p.name)).toEqual(['Racing'])
    await untouched()
  })
  it('are not dropped when the file of the profile cannot be read for a moment', async () => {
    const { kb, borrower, library, keys, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    const file = path.join(folder, 'profiles', `${a}.json`), text = await readFile(file, 'utf8')
    const { read } = library
    library.read = async (id) => { await writeFile(file, '{ half'); return read(id) }
    await expect(borrower.rest(0)).rejects.toThrow('Damaged profile')
    library.read = read
    await writeFile(file, text)
    await borrower.rest(0)
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    await untouched()
  })
  it('stop the return when they cannot be saved, and are tried again', async () => {
    const { kb, borrower, library, keys, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    const { save } = library
    library.save = async () => { throw new Error('disk full') }
    await expect(borrower.rest(0)).rejects.toThrow('disk full')
    library.save = save
    await borrower.rest(0)
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    await untouched()
  })
  it('do not include the colour correction that was left out', async () => {
    const { kb, borrower, library, before, keys, a, one, playing, saved, untouched } = await setup()
    const old = structuredClone(before[0])
    old.areas.forEach((x) => { x.correction = { r: 60, g: 20, b: 30 } })
    await library.save({ id: a, name: 'Shooter', board: old.board, data: JSON.stringify(old) })
    const loaded = await borrower.play(one, playing(one), () => false)
    expect(loaded).toEqual({ id: a, value: correctionOf(old), aside: true })
    expect((await createBackup(kb, 'x')).areas.map((x) => x.correction)).toEqual(before[1].areas.map((x) => x.correction))
    await kb.setKeyCode(0, keys[30], 55)
    await borrower.rest(0)
    const now = await saved(a)
    expect(now.codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    expect(now.areas.map((x) => x.correction)).toEqual(old.areas.map((x) => x.correction))
    await untouched()
  })
  it('include the colour correction when the user changes it, which answers the question about it', async () => {
    const { kb, borrower, corrected, a, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), () => false)
    const [area] = await kb.areas()
    await kb.setCorrection(area.index, { r: 77, g: 25, b: 25 })
    await borrower.rest(0)
    const now = await saved(a)
    expect(now.areas[0].correction).toEqual({ r: 77, g: 25, b: 25 })
    expect(corrected).toEqual([[a, correctionOf(now)]])
    await untouched()
  })
  it('include a colour correction that was left out, once the user changes it', async () => {
    const { kb, borrower, library, corrected, before, a, one, playing, saved, untouched } = await setup()
    const old = structuredClone(before[0])
    old.areas.forEach((x) => { x.correction = { r: 60, g: 20, b: 30 } })
    await library.save({ id: a, name: 'Shooter', board: old.board, data: JSON.stringify(old) })
    await borrower.play(one, playing(one), () => false)
    const [first, ...others] = await kb.areas()
    await kb.setCorrection(first.index, { r: 77, g: 25, b: 25 })
    await borrower.keep()
    expect((await saved(a)).areas.map((x) => x.correction)).toEqual([{ r: 77, g: 25, b: 25 }, ...others.map(() => ({ r: 60, g: 20, b: 30 }))])
    // The other part still holds the one of the keyboard: its question is not answered.
    expect(corrected).toEqual([])
    for (const x of others) await kb.setCorrection(x.index, { r: 78, g: 25, b: 25 })
    await borrower.rest(0)
    const now = await saved(a)
    expect(now.areas.map((x) => x.correction.r)).toEqual([77, ...others.map(() => 78)])
    expect(corrected).toEqual([[a, correctionOf(now)]])
    await untouched()
  })
  it('are kept when the profile is copied again only for its colour correction', async () => {
    const { kb, borrower, library, before, keys, a, one, two, playing, saved, untouched } = await setup()
    const old = structuredClone(before[0])
    old.areas.forEach((x) => { x.correction = { r: 60, g: 20, b: 30 } })
    await library.save({ id: a, name: 'Shooter', board: old.board, data: JSON.stringify(old) })
    await borrower.play(one, playing(one), () => false)
    await kb.setKeyCode(0, keys[30], 55)
    await borrower.play(two, playing(one, two), always)
    // Meanwhile, the user has accepted it.
    await borrower.play(one, playing(one), always)
    expect((await kb.layerCodes())[0][keys[30].row][keys[30].col]).toBe(55)
    expect((await kb.correction((await kb.areas())[0].index))).toEqual({ r: 60, g: 20, b: 30 })
    await borrower.rest(0)
    expect((await saved(a)).codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    await untouched()
  })
  it('do not bring back a saved profile that was deleted', async () => {
    const { kb, borrower, library, keys, a, one, playing, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    await library.remove(a)
    await borrower.rest(0)
    expect((await library.list()).map((p) => p.name)).toEqual(['Racing'])
    await untouched()
  })
  it('cost nothing when there are none', async () => {
    const { port, borrower, library, one, playing } = await setup()
    await borrower.play(one, playing(one), always)
    const before = await library.list()
    port.sent = []
    await borrower.keep()
    expect(port.sent.filter(isWrite)).toEqual([])
    expect(await library.list()).toEqual(before)
  })
})

describe('an interruption', () => {
  it('while the game goes on keeps its profile in place', async () => {
    const { connect, transport, borrower, one, playing, port, a, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await transport.close()
    const next = await connect()
    port.sent = []
    await next.borrower.check((id) => id === a)
    await next.borrower.play(one, playing(one), always)
    expect(port.sent.filter(isWrite)).toEqual([])
    expect((await next.kb.profiles()).current).toBe(1)
    await next.borrower.rest(0)
    await untouched(next.kb)
  })
  it.each(['original', 'here'] as const)('followed by a change made elsewhere writes nothing, and does what the user answers: %s', async (answer) => {
    const { connect, transport, borrower, one, playing, port, kb, keys, before, contents, library, storage, board, untouched, a, saved } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[40], 99)
    await transport.close()
    const next = await connect()
    port.sent = []
    await next.borrower.check(() => false)
    expect(next.borrower.view.questions).toEqual([{ slot: 1, name: 'Mine 2', saved: a, parts: ['keys'], lost: false }])
    // The slot is not touched, not even for a game.
    await next.borrower.play(one, playing(one), always)
    expect((await next.kb.profiles()).current).toBe(2)
    await next.borrower.rest(0)
    expect((await contents(next.kb))[1].codes.WIN![0][keys[40].row][keys[40].col]).toBe(99)
    await next.borrower.settle(1, answer, (name) => `${name} (copy)`)
    expect(next.borrower.view.questions).toEqual([])
    expect(await storage.list(board)).toEqual([])
    const names = (await library.list()).map((p) => p.name)
    if (answer === 'original') {
      expect(names).toEqual(['Racing', 'Shooter'])
      await untouched(next.kb)
    } else {
      expect(names).toEqual(['Mine 2 (copy)', 'Racing', 'Shooter'])
      const copy = (await library.list()).find((p) => p.name === 'Mine 2 (copy)')!
      expect(differences(await saved(copy.id), before[1])).toEqual([])
      expect((await contents(next.kb))[1].codes.WIN![0][keys[40].row][keys[40].col]).toBe(99)
    }
    // Neither answer puts what came from elsewhere in the saved profile.
    expect((await saved(a)).codes.WIN![0][keys[40].row][keys[40].col]).not.toBe(99)
  })
  it('of the check itself leaves the active profile as it was', async () => {
    const { connect, transport, borrower, one, two, playing, storage } = await setup()
    await borrower.play(one, playing(one), always)
    await borrower.play(two, playing(one, two), always)
    await borrower.play(one, playing(one, two), always)
    await transport.close()
    const next = await connect()
    const close = storage.close
    storage.close = () => Promise.reject(new Error('disk'))
    await expect(next.borrower.check((id) => id === (one.target as { saved: string }).saved)).rejects.toThrow('disk')
    expect((await next.kb.profiles()).current).toBe(1)
    storage.close = close
  })
  it('that lost the original asks, and only offers to keep what is there', async () => {
    const { connect, transport, borrower, one, playing, port, storage, board } = await setup()
    await borrower.play(one, playing(one), always)
    await transport.close()
    await rm(path.join(folder, 'loans', `${board}-1.original.json`))
    const next = await connect()
    port.sent = []
    await next.borrower.check(() => true)
    expect(next.borrower.view.questions).toMatchObject([{ slot: 1, lost: true }])
    expect(port.sent.filter(isWrite)).toEqual([])
    await expect(next.borrower.settle(1, 'original', String)).rejects.toThrow('is lost')
    await next.borrower.settle(1, 'here', String)
    expect(await storage.list(board)).toEqual([])
  })
  it('is forgotten when the keyboard is reset: nothing comes back in it', async () => {
    const { borrower, storage, board, one, playing, port } = await setup()
    await borrower.play(one, playing(one), always)
    await borrower.forget()
    port.sent = []
    await borrower.rest(0)
    expect(port.sent.filter(isWrite)).toEqual([])
    expect(await storage.list(board)).toEqual([])
  })
})

describe('another profile loaded by hand in a borrowed slot', () => {
  it('is not saved as the one of the game, and the original still comes back', async () => {
    const { kb, borrower, library, keys, a, b, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    await kb.setKeyCode(0, keys[30], 55)
    const other = await saved(b)
    await borrower.replace(async () => { await loadSaved(kb, await library.read(b), 'Racing') })
    await kb.setKeyCode(0, keys[31], 56)
    await borrower.keep()
    await borrower.rest(0)
    // Changed before: kept. Loaded or changed after: in neither of the two.
    const { codes } = await saved(a)
    expect([20, 30, 31].map((i) => codes.WIN![0][keys[i].row][keys[i].col])).toEqual([41, 55, other.codes.WIN![0][keys[31].row][keys[31].col]])
    expect(await saved(b)).toEqual(other)
    await untouched()
  })
  it('is not mixed with it when the loading fails halfway', async () => {
    const { port, kb, borrower, library, a, b, one, playing, saved, untouched } = await setup()
    await borrower.play(one, playing(one), always)
    const before = await saved(a)
    const send = port.sendReport.bind(port)
    let count = 0
    await expect(borrower.replace(async () => {
      port.sendReport = (id, data) => {
        if (isWrite(new Uint8Array(data as ArrayBuffer)) && ++count > 1) throw new Error('unplugged')
        return send(id, data)
      }
      const other = JSON.parse(await library.read(b)) as Backup
      other.areas[0].lighting.mode = 5
      await loadSaved(kb, JSON.stringify(other), 'Racing')
    })).rejects.toThrow('could not be sent')
    port.sendReport = send
    await borrower.rest(0)
    expect(await saved(a)).toEqual(before)
    await untouched()
  })
})

describe('what is painted, which the four profiles share', () => {
  it('stays as it is through several games, and goes into no saved profile', async () => {
    const { kb, connect, borrower, library, before, a, b, one, two, playing, saved, untouched } = await setup()
    const [area] = await kb.areas()
    const paint = (cell: number) => before[0].areas[0].colors.map((x, i) => (i === cell ? { r: 1, g: 2, b: 3, custom: true } : x))
    const now = async () => paintingOf(await createBackup(kb, 'x'))
    for (const [id, name, cell] of [[a, 'Shooter', 2], [b, 'Racing', 3]] as const) {
      const own = await saved(id)
      own.areas[0].colors = paint(cell)
      await library.save({ id, name, board: own.board, data: JSON.stringify(own) })
    }
    const files = [await saved(a), await saved(b)]
    await kb.setColors(area.index, paint(4))
    const mine = await now()
    await borrower.play(one, playing(one), always)
    expect(await now()).toBe(mine)
    await borrower.play(two, playing(one, two), always)
    await borrower.play(one, playing(one, two), always)
    // Painted by the user during a game: for the whole keyboard too.
    await kb.setColors(area.index, paint(5))
    const later = await now()
    await borrower.keep()
    // The app stops there, and finds its profiles again the next time.
    const next = await connect()
    await next.borrower.check(() => false)
    expect(next.borrower.view).toEqual({ loans: [], questions: [] })
    expect(await now()).toBe(later)
    await untouched()
    expect([await saved(a), await saved(b)].map(paintingOf)).toEqual(files.map(paintingOf))
  })
  it('is not taken from the game when another setting is saved in its profile', async () => {
    const { kb, borrower, keys, before, a, one, playing, saved, untouched } = await setup()
    const [area] = await kb.areas()
    const own = paintingOf(await saved(a))
    await borrower.play(one, playing(one), always)
    await kb.setColors(area.index, before[0].areas[0].colors.map((x, i) => (i === 5 ? { r: 1, g: 2, b: 3, custom: true } : x)))
    await kb.setKeyCode(0, keys[30], 55)
    await borrower.rest(0)
    const after = await saved(a)
    expect(after.codes.WIN![0][keys[30].row][keys[30].col]).toBe(55)
    expect(paintingOf(after)).toBe(own)
    await untouched()
  })
})

describe('the colour correction of a saved profile', () => {
  it('waits for the answer of the user, then follows it', async () => {
    const { kb, borrower, library, before, a, one, playing, untouched } = await setup()
    const mine = before[1].areas.map((x) => x.correction), old = { r: 60, g: 20, b: 30 }
    const profile = structuredClone(before[0])
    profile.areas.forEach((x) => { x.correction = old })
    profile.areas[0].lighting.mode = 3
    await library.save({ id: a, name: 'Shooter', board: profile.board, data: JSON.stringify(profile) })
    let answers: Answers = {}
    const play = async () => {
      const loaded = await borrower.play(one, playing(one), (...x) => mayReplace(answers, ...x))
      answers = afterLoading(answers, loaded!.id, loaded!.value, loaded!.aside)
      const areas = await kb.areas()
      // All the rest is loaded at once.
      expect((await kb.area(areas[0])).lighting.mode).toBe(3)
      const now = await Promise.all(areas.map((x) => kb.correction(x.index)))
      await borrower.rest(0)
      return now
    }
    expect(await play()).toEqual(mine)
    expect(answers[a].use).toBeNull()
    answers = { [a]: { ...answers[a], use: 'keyboard' } }
    expect(await play()).toEqual(mine)
    expect(answers[a].use).toBe('keyboard')
    answers = { [a]: { ...answers[a], use: 'profile' } }
    expect(await play()).toEqual(mine.map(() => old))
    await untouched()
  })
})
