import { describe, expect, it } from 'vitest'
import * as c from './codec'
import { createBackup, differsInColour, paintingOf, parseBackup, restoreBackup, type Backup } from './backup'
import { Keyboard } from './keyboard'
import { MockKeyboard } from './mock'
import { demo, isWrite } from './protocol.setup'

describe('an advanced function that the app does not know', () => {
  /** A function of kind 9 on Q. */
  const foreign = async () => {
    const all = await demo()
    const saved = await createBackup(all.kb, 'x')
    await all.port.sendReport(0, new Uint8Array(c.packet(6, 2, 3, 1, 9, 1, 2, 3)))
    all.port.sent = []
    return { ...all, saved }
  }
  const q = async (kb: Keyboard) => (await kb.keys()).find((k) => k.row === 3 && k.col === 1)!.advanced
  it('is kept as read, and never written', async () => {
    const { kb } = await foreign()
    const a = await q(kb)
    expect(a).toMatchObject({ kind: 'unknown' })
    expect('raw' in a && a.raw.slice(0, 5)).toEqual([9, 1, 2, 3, 0])
    expect(() => c.setAdvanced(3, 1, a)).toThrow('Invalid function')
  })
  it('prevents a backup, instead of being saved as nothing', async () => {
    const { kb } = await foreign()
    await expect(createBackup(kb, 'x')).rejects.toThrow('does not know the advanced function of Q')
  })
  it.each(['nothing', 'another function', 'a pair of which it is the other key'])('is not erased by a restoration with %s on its key', async (what) => {
    const { port, kb, saved } = await foreign()
    const at = (col: number) => saved.keys.find((k) => k.row === 3 && k.col === col)!
    if (what === 'another function') at(1).advanced = { kind: 'mt', codes: [4, 5], time: 200 }
    if (what.startsWith('a pair')) at(3).advanced = { kind: 'rs', other: { row: 3, col: 1 }, codes: [7, 4], time: 0 }
    saved.codes.WIN![0][2].fill(4)
    await expect(restoreBackup(kb, saved)).rejects.toThrow('Nothing was saved or changed')
    expect(port.sent.filter(isWrite)).toHaveLength(0)
    expect(await q(kb)).toMatchObject({ kind: 'unknown' })
  })
})

/** A place of the grid without a key. */
function hole({ keys }: Backup) {
  for (let row = 0; row < c.ROWS; row++)
    for (let col = 0; col < c.COLS; col++) if (!keys.some((k) => k.row === row && k.col === col)) return { row, col }
  throw new Error('The grid is full')
}

describe('backup', () => {
  it('restores the same profile after a reset', async () => {
    const { kb, port } = await demo()
    const [k] = await kb.keys()
    await kb.setKeyCode(1, k, 8418)
    await kb.setPerformance(k, { ...k.perf, mode: 1, rtPress: 0.15 })
    await kb.setAdvanced({ row: 3, col: 1 }, { kind: 'socd', other: { row: 3, col: 3 }, codes: [4, 7], time: 0, priority: 2 })
    await kb.setMacro(0, { valid: true, actions: 0, repeat: 2, mode: 1, data: Array.from({ length: 20 }, (_, i) => ({ down: i % 2 === 0, delay: i, code: 4 })) })
    port.sent = []
    const saved = await createBackup(kb, 'Test')
    expect(Object.keys(saved.codes)).toEqual(['WIN'])
    await kb.factoryReset()
    expect(await createBackup(kb, 'Test')).not.toEqual(saved)
    await restoreBackup(kb, parseBackup(JSON.stringify(saved), 'deadbeef'))
    // The simulated keyboard returns the calibration it was given (0), the real one keeps its own.
    const strip = (b: typeof saved) => ({ ...b, keys: b.keys.map((x) => ({ ...x, perf: { ...x.perf, calibrated: 0 } })) })
    expect(strip(await createBackup(kb, 'Test'))).toEqual(strip(saved))
    // The real keyboard leaves Mac mode at once: the app must never switch by itself.
    expect(port.sent.filter((d) => d[0] === 2 && d[1] === 4 && d[2] === 2)).toHaveLength(0)
    port.keepsMac = true
    await kb.setSystem('MAC')
    await expect(restoreBackup(kb, saved)).rejects.toThrow('Mac keys')
    await kb.setSystem('WIN')
    port.sent = []
    await restoreBackup(kb, saved)
    expect(port.sent.filter(isWrite)).toHaveLength(0)
  })
  it('stops when Fn changes the profile during the writing', async () => {
    const { kb, port, transport } = await demo()
    transport.onEvent = () => { kb.generation++ }
    const saved = await createBackup(kb, 'Test')
    saved.codes.WIN![0][2].fill(4)
    const send = port.sendReport.bind(port)
    let writes = 0
    port.sendReport = async (id, d) => {
      if (isWrite(new Uint8Array(d as ArrayBuffer)) && ++writes === 3) port.pressProfileKey(2)
      return send(id, d)
    }
    await expect(restoreBackup(kb, saved)).rejects.toThrow('while the app was writing it')
    expect(writes).toBeLessThanOrEqual(4)
  })
  it.each([[0, 'Nothing was written'], [2, 'only a part was written']])('sends nothing more when Fn is pressed while write %i waits its turn', async (before, message) => {
    const { kb, port, transport } = await demo()
    transport.onEvent = (d) => { if (d[0] === 2) kb.announced(d[3]) }
    const saved = await createBackup(kb, 'Test')
    saved.codes.WIN![0][2].fill(4)
    const write = kb.setKeyCode
    const send = port.sendReport.bind(port)
    let asked = 0
    // The write is decided and queued behind another command, during which Fn is pressed.
    kb.setKeyCode = (...a) => {
      if (asked++ === before) void kb.info()
      return write(...a)
    }
    port.sendReport = (id, data) => {
      const sending = send(id, data)
      if (asked > before && new Uint8Array(data as ArrayBuffer)[0] === 1) port.pressProfileKey(2)
      return sending
    }
    port.sent = []
    await expect(restoreBackup(kb, saved)).rejects.toThrow(message)
    expect(port.sent.filter(isWrite)).toHaveLength(before)
  })
  // Seen on the real keyboard: the write under way got no answer, and three went to the other profile before the app had read it.
  it.each(['its gamepad state', 'nothing'])('writes nothing in the new profile when the keyboard sends %s instead of announcing it', async (says) => {
    const { kb, port, transport } = await demo()
    transport.onEvent = (d) => { if (d[0] === 16) void kb.moved() }
    await kb.setProfile(2)
    const other = await createBackup(kb, 'Other')
    await kb.setProfile(0)
    const saved = await createBackup(kb, 'Test')
    saved.codes.WIN![0][2].fill(4)
    const send = port.sendReport.bind(port)
    let writes = 0
    port.sendReport = async (id, d) => {
      if (isWrite(new Uint8Array(d as ArrayBuffer)) && ++writes === 3) {
        const { emit } = port
        if (says === 'nothing') port.emit = () => {}
        port.pressProfileKey(2, true)
        port.emit = emit
      }
      return send(id, d)
    }
    await expect(restoreBackup(kb, saved)).rejects.toThrow('only a part was written')
    expect(writes).toBe(3)
    expect((await kb.profiles()).current).toBe(2)
    expect(await createBackup(kb, 'Other')).toEqual(other)
  })
  it('sends again a write left without an answer when the profile is still the same', async () => {
    const { kb, port } = await demo()
    const saved = await createBackup(kb, 'Test')
    saved.codes.WIN![0][2].fill(4)
    const send = port.sendReport.bind(port)
    let writes = 0
    port.sendReport = async (id, d) => {
      if (isWrite(new Uint8Array(d as ArrayBuffer)) && ++writes === 3) return
      return send(id, d)
    }
    await restoreBackup(kb, saved)
    expect((await kb.layerCodes())[0][2].slice(0, 3)).toEqual([4, 4, 4])
  })
  it('does not save a mix of two profiles when Fn is pressed during the reading', async () => {
    const { kb, port, transport } = await demo()
    transport.onEvent = (d) => { if (d[0] === 2) { kb.announced(d[3]); void kb.ready() } }
    const send = port.sendReport.bind(port)
    let pressed = false
    port.sendReport = (id, data) => {
      const sending = send(id, data)
      if (!pressed && new Uint8Array(data as ArrayBuffer)[0] === 4) { pressed = true; port.pressProfileKey(2) }
      return sending
    }
    await expect(createBackup(kb, 'Test')).rejects.toThrow('profile changed')
    expect((await createBackup(kb, 'Test')).keys.length).toBeGreaterThan(0)
  })
  /** Changes the profile without a word when the report number `at` that `when` accepts is sent, like Fn sometimes does. */
  const slip = (port: MockKeyboard, at: number, when: (q: Uint8Array) => boolean) => {
    const send = port.sendReport.bind(port)
    let seen = 0
    port.sendReport = (id, data) => {
      if (when(new Uint8Array(data as ArrayBuffer)) && ++seen === at) {
        const { emit } = port
        port.emit = () => {}
        port.pressProfileKey(2, true)
        port.emit = emit
      }
      return send(id, data)
    }
  }
  it('does not save a mix of two profiles when the keyboard says nothing of the change', async () => {
    const { kb, port } = await demo()
    slip(port, 1, (q) => q[0] === 4)
    await expect(createBackup(kb, 'Test')).rejects.toThrow('profile changed')
    expect((await createBackup(kb, 'Test')).keys.length).toBeGreaterThan(0)
  })
  it('does not save under the name of a profile that was left without a word before the reading', async () => {
    const { kb, port } = await demo()
    await kb.profiles()
    port.pressProfileKey(2, true)
    await expect(createBackup(kb, 'Test')).rejects.toThrow('profile changed')
  })
  it.each([
    ['the macros', (q: Uint8Array) => q[0] === 7, 'Nothing was written'],
    ['the keys', (q: Uint8Array) => q[0] === 4, 'Nothing was written'],
    ['the lighting', (q: Uint8Array) => q[0] === 5, 'only a part was written'],
  ])('writes nothing in the new profile when it changes without a word while %s are read', async (_, when, message) => {
    const { kb, port } = await demo()
    await kb.setProfile(2)
    const other = await createBackup(kb, 'Other')
    await kb.setProfile(0)
    const saved = await createBackup(kb, 'Test')
    saved.codes.WIN![0][2].fill(4)
    saved.areas.forEach((a) => { a.correction = { r: 1, g: 2, b: 3 } })
    slip(port, 1, when)
    await expect(restoreBackup(kb, saved)).rejects.toThrow(message)
    expect((await kb.profiles()).current).toBe(2)
    expect(await createBackup(kb, 'Other')).toEqual(other)
  })
  it('refuses a foreign or damaged file, or one from another model', async () => {
    const { kb } = await demo()
    const good = await createBackup(kb, 'x')
    expect(() => parseBackup('{', 'deadbeef')).toThrow('readable')
    expect(() => parseBackup('{}', 'deadbeef')).toThrow('Keylixir')
    expect(() => parseBackup(JSON.stringify(good), '00000000')).toThrow('another keyboard model')
    expect(() => parseBackup(JSON.stringify({ ...good, codes: { WIN: [] } }), 'deadbeef')).toThrow('damaged')
  })
  it('refuses what the keyboard does not have, or what is there twice, before any write', async () => {
    const { kb, port } = await demo()
    const good = await createBackup(kb, 'Test')
    expect(good.macros).toHaveLength(4)
    const [zone] = good.areas
    const cases: Record<string, (b: Backup) => void> = {
      'zone 99': (b) => { b.areas[0].area.index = 99 },
      'zone 5': (b) => { b.areas[0].area.index = 5 },
      'zone of another shape': (b) => { Object.assign(b.areas[0].area, { rows: zone.area.cols, cols: zone.area.rows }) },
      'zone twice': (b) => { b.areas.push(structuredClone(b.areas[0])) },
      'key twice': (b) => { b.keys.push(structuredClone(b.keys[0])) },
      'five macros': (b) => { b.macros.push(structuredClone(b.macros[0])) },
    }
    const outcomes: string[] = []
    for (const [name, spoil] of Object.entries(cases)) {
      const b = structuredClone(good)
      // Something to write in every part, so that a refusal that comes too late is seen.
      b.codes.WIN![0][b.keys[0].row][b.keys[0].col] = 5
      b.keys[0].perf.press = 3
      b.macros[0] = { ...b.macros[0], valid: true, actions: 1, data: [{ down: true, delay: 1, code: 4 }] }
      b.areas[0].lighting.brightness = 1
      spoil(b)
      port.sent = []
      const load = async () => restoreBackup(kb, parseBackup(JSON.stringify(b), 'deadbeef'))
      const outcome = await load().then(() => 'accepted', (e: Error) => e.message)
      outcomes.push(`${name}: ${outcome} ${port.sent.filter(isWrite).length}`)
    }
    expect(outcomes).toEqual(Object.keys(cases).map((name) => `${name}: This backup contains invalid values. Nothing was changed. 0`))
    const b = structuredClone(good)
    b.areas[0].area.index = 5
    await expect(differsInColour(kb, b)).rejects.toThrow('invalid values')
  })
  it.each<[string, (b: Backup) => void, string]>([
    ['a key', (b) => { b.keys.splice(3, 1) }, 'incomplete: the settings of a key are missing'],
    ['every key', (b) => { b.keys = [] }, 'incomplete: the settings of '],
    ['a lighting zone', (b) => { b.areas.pop() }, 'incomplete: a lighting zone is missing'],
    ['a macro', (b) => { b.macros.pop() }, 'incomplete: a macro is missing'],
    ['two macros', (b) => { b.macros.splice(1, 2) }, 'incomplete: 2 macros are missing'],
    ['a key, with another one where the keyboard has none', (b) => { Object.assign(b.keys[3], hole(b)) }, 'contains a key that this keyboard does not have'],
  ])('refuses a backup without %s before any write', async (_, spoil, message) => {
    const { kb, port } = await demo()
    const b = await createBackup(kb, 'Test')
    // Something to write in every part, so that a refusal that comes too late is seen.
    b.codes.WIN![0][b.keys[0].row][b.keys[0].col] = 5
    b.keys[0].perf.press = 3
    b.macros[0] = { ...b.macros[0], valid: true, actions: 1, data: [{ down: true, delay: 1, code: 4 }] }
    b.areas[0].lighting.brightness = 1
    spoil(b)
    const read = parseBackup(JSON.stringify(b), 'deadbeef')
    port.sent = []
    await expect(restoreBackup(kb, read)).rejects.toThrow(message)
    // Before the question about the colour correction, too.
    await expect(differsInColour(kb, read)).rejects.toThrow(message)
    expect(port.sent.filter(isWrite)).toEqual([])
  })
  it('refuses any invalid value, without cutting or replacing it', async () => {
    const { kb, port } = await demo()
    await kb.setMacro(0, { valid: true, actions: 0, repeat: 1, mode: 0, data: [{ down: true, delay: 5, code: 4 }] })
    const good = JSON.stringify(await createBackup(kb, 'x'))
    expect(parseBackup(good, 'deadbeef')).toEqual(JSON.parse(good))
    const bad: Record<string, (b: any) => void> = {
      'palette too long': (b) => b.areas[0].palette.push(b.areas[0].palette[0]),
      'palette too short': (b) => b.areas[0].palette.pop(),
      'too many colours': (b) => b.areas[0].colors.push(b.areas[0].colors[0]),
      'too few colours': (b) => b.areas[0].colors.pop(),
      'colour': (b) => { b.areas[0].colors[0].r = 256 },
      'painted': (b) => { b.areas[0].colors[0].custom = 'no' },
      'correction': (b) => { delete b.areas[0].correction },
      'brightness': (b) => { b.areas[0].lighting.brightness = 300 },
      'missing lighting mode': (b) => { delete b.areas[0].lighting.mode },
      'macro repeat': (b) => { b.macros[0].repeat = 70000 },
      'macro mode': (b) => { b.macros[0].mode = 'x' },
      'macro delay': (b) => { b.macros[0].data[0].delay = 1.5 },
      'macro press': (b) => { b.macros[0].data[0].down = 1 },
      'empty macro': (b) => { b.macros[0] = null },
      'profile name': (b) => { b.profile = 3 },
      'system': (b) => { b.codes.LINUX = b.codes.WIN },
      'distance': (b) => { b.keys[0].perf.press = null },
      'function': (b) => { b.keys[0].advanced = { kind: 'other' } },
      'function with too few codes': (b) => { b.keys[0].advanced = { kind: 'mt', codes: [4], time: 200 } },
      'pair outside the keyboard': (b) => { b.keys[0].advanced = { kind: 'rs', other: { row: 9, col: 0 }, codes: [4, 5], time: 0 } },
    }
    for (const [name, spoil] of Object.entries(bad)) {
      const b = JSON.parse(good)
      spoil(b)
      let refusal = 'accepted'
      try {
        parseBackup(JSON.stringify(b), 'deadbeef')
      } catch (e) {
        refusal = (e as Error).message
      }
      expect(`${name}: ${refusal}`).toMatch(/: This backup (contains invalid values|is incomplete or damaged)/)
    }
    const full = JSON.parse(good)
    full.macros[0].data = Array.from({ length: 1000 }, () => ({ down: true, delay: 5, code: 4 }))
    full.codes.WIN[0][0][0] = 5
    port.sent = []
    await expect(restoreBackup(kb, parseBackup(JSON.stringify(full), 'deadbeef'))).rejects.toThrow('invalid values')
    expect(port.sent.filter(isWrite)).toHaveLength(0)
  })
})

describe('what is painted', () => {
  it('belongs to the four profiles: a backup may leave it alone, and the app knows when it would change', async () => {
    const { kb } = await demo()
    const [area] = await kb.areas()
    const plain = await createBackup(kb, 'Plain')
    expect(await differsInColour(kb, plain)).toEqual({ correction: false, painting: false })
    await kb.setColors(area.index, plain.areas[0].colors.map((x, i) => (i === 2 ? { r: 1, g: 2, b: 3, custom: true } : x)))
    const painted = await createBackup(kb, 'Painted')
    await kb.setProfile(1)
    expect(paintingOf(await createBackup(kb, 'Other'))).toBe(paintingOf(painted))
    expect(await differsInColour(kb, plain)).toEqual({ correction: false, painting: true })
    await restoreBackup(kb, plain, false, true)
    expect(paintingOf(await createBackup(kb, 'Other'))).toBe(paintingOf(painted))
    await restoreBackup(kb, plain)
    await kb.setProfile(0)
    expect(paintingOf(await createBackup(kb, 'Plain'))).toBe(paintingOf(plain))
  })
})

describe('lighting event taken for the answer', () => {
  /** Sends a false report, as an event, just before the answer to the first `times` readings of this block. */
  const disturb = (port: MockKeyboard, block: number, times: number) => {
    const send = port.sendReport.bind(port)
    let n = 0
    port.sendReport = async (id, d) => {
      const q = new Uint8Array(d as ArrayBuffer)
      if (q[0] === 5 && q[1] === 1 && q[3] === block && n < times) port.emit(5, 1, q[2], block, 7, 7, 7, n++)
      return send(id, d)
    }
    return () => n
  }
  it.each([0, 1, 2])('a backup keeps the real values of block %i', async (block) => {
    const { kb, port } = await demo()
    const good = await createBackup(kb, 'x')
    const events = disturb(port, block, 2)
    expect(await createBackup(kb, 'x')).toEqual(good)
    expect(events()).toBe(2)
  })
  it('fails rather than keeping doubtful values', async () => {
    const { kb, port } = await demo()
    disturb(port, 0, Infinity)
    await expect(createBackup(kb, 'x')).rejects.toThrow('keeps changing')
  })
})

describe('a file of the official website', () => {
  it('is refused with what to do instead: the app has no means to read it', () => {
    const site = JSON.stringify({ data: 'U2FsdGVkX19zYWx0c2FsdA==' })
    expect(() => parseBackup(site, 'deadbeef')).toThrow('load it there, then save the profile here')
    expect(() => parseBackup('{"data":1}', 'deadbeef')).toThrow('not a Keylixir backup')
  })
})
