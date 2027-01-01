/** Main process: the parts that do not need Electron. */
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCalibrations } from '../electron/calibration.cjs'
import { isOurPage, parseMenu, parseNotice, parseProfiles, parseQuestion } from '../electron/calls.cjs'
import { parseCard } from '../electron/card.cjs'
import { createWatcher, normalize, parsePrograms, programFrom, runningPrograms } from '../electron/games.cjs'
import { createLibrary } from '../electron/library.cjs'
import { createLoans } from '../electron/loans.cjs'
import { contentPolicy, pageFile } from '../electron/page.cjs'
import { latestVersion, parseVersion, releasePage } from '../electron/updates.cjs'
import { MAX_LOG, SETTLED, createTrouble } from '../electron/trouble.cjs'


describe('card in the corner of the screen', () => {
  it('only keeps what it knows how to show', () => {
    expect(parseCard({ kind: 'profile', title: 'x'.repeat(300), detail: 'Active', calm: 1, colours: { mark: '#9fe5fb', panel: 'url(x)', text: 3 }, more: 1 }))
      .toEqual({ kind: 'profile', title: 'x'.repeat(200), detail: 'Active', calm: false, colours: { mark: '#9fe5fb' } })
    for (const card of [null, undefined, {}, { kind: 'toString' }, { kind: 'other' }]) expect(parseCard(card)).toBeNull()
  })
})

describe('calls of the page', () => {
  const from = (url: string, parent: unknown = null) => isOurPage({ senderFrame: { url, parent } })
  it('are only accepted from the main frame of the app', () => {
    for (const url of ['app://keyz', 'app://keyz/index.html']) {
      expect(from(url)).toBe(true)
      expect(from(url, { url: 'app://keyz/index.html' })).toBe(false)
    }
    for (const url of ['https://example.test/', 'app://keyz.example.test/', 'app://other/index.html', 'file:///C:/index.html', 'about:blank', '']) expect(from(url)).toBe(false)
    expect(isOurPage({ senderFrame: null })).toBe(false)
  })
  it('keep what the app sends', () => {
    expect(parseMenu({ on: true, open: 'Open', quit: 'Quit' })).toEqual({ on: true, open: 'Open', quit: 'Quit' })
    expect(parseProfiles({ names: ['One', 'Two'], current: 1, free: true })).toEqual({ names: ['One', 'Two'], current: 1, free: true })
    expect(parseProfiles({ names: [], current: 0, free: false })).toEqual({ names: [], current: 0, free: false })
    expect(parseNotice({ title: 'New', body: 'Click', version: '1.2.3' })).toEqual({ title: 'New', body: 'Click' })
    expect(parseQuestion({ title: 'Quit?', body: 'Macros', stay: 'Cancel', leave: 'Quit' })).toEqual({ title: 'Quit?', body: 'Macros', stay: 'Cancel', leave: 'Quit' })
    expect(parseQuestion(null)).toBeNull()
  })
  it('have their texts cut when they are too long', () => {
    const long = 'x'.repeat(1_000_000)
    expect(parseMenu({ on: true, open: long, quit: long })).toEqual({ on: true, open: 'x'.repeat(200), quit: 'x'.repeat(200) })
    expect(parseProfiles({ names: [long], current: 0 }).names).toEqual(['x'.repeat(200)])
    expect(parseNotice({ title: long, body: long })).toEqual({ title: 'x'.repeat(200), body: 'x'.repeat(2000) })
    expect(Object.values(parseQuestion({ title: long, body: long, stay: long, leave: long })!).map((t) => t.length)).toEqual([200, 2000, 200, 200])
  })
  it('are refused with a value of another type, or too many profiles', () => {
    for (const odd of [undefined, 3, 'text', [], {}, { title: 1, body: 'x' }, { title: 'x', body: {} }, { names: 'x', current: 0 }, { names: [1], current: 0 }, { names: ['x'], current: '0' }, { names: Array(17).fill('x'), current: 0 }])
      for (const parse of [parseMenu, parseProfiles, parseNotice, parseQuestion]) expect(() => parse(odd)).toThrow(TypeError)
    for (const parse of [parseMenu, parseProfiles, parseNotice]) expect(() => parse(null)).toThrow(TypeError)
  })
})

describe('new versions', () => {
  const answer = (body: unknown, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  it('takes only the version from the answer', async () => {
    expect(await latestVersion(answer({ tag_name: 'v1.2.3', draft: false, prerelease: false, html_url: 'https://elsewhere.test' }))).toBe('1.2.3')
    expect(releasePage('1.2.3')).toMatch(/^https:\/\/github\.com\/[\w-]+\/keylixir\/releases\/tag\/v1\.2\.3$/)
  })
  it('refuses what is not a published version', async () => {
    for (const body of [{ tag_name: 'v1.2.3', draft: true }, { tag_name: 'v1.2.3', prerelease: true }, { tag_name: '1.2.3/../../x' }, { tag_name: 'v1.2' }, { tag_name: 3 }, {}, null, '<html>'])
      await expect(latestVersion(answer(body))).rejects.toThrow(/Not a published version|JSON/)
    await expect(latestVersion(answer({ tag_name: 'v1.2.3' }, 404))).rejects.toThrow('404')
    expect(parseVersion('v1.2.3-beta')).toBeNull()
  })
})

describe('library', () => {
  let dir: string
  beforeEach(async () => { dir = path.join(await mkdtemp(path.join(tmpdir(), 'keylixir-test-')), 'profiles') })
  afterEach(() => rm(path.dirname(dir), { recursive: true, force: true }))

  it('keeps profiles on disk', async () => {
    const library = createLibrary(dir)
    expect(await library.list()).toEqual([])
    const a = await library.save({ name: ' Shooter ', board: 'x', data: '{"a":1}' })
    await library.save({ name: 'Racing', board: 'x', data: '2' })
    const again = createLibrary(dir)
    expect((await again.list()).map((p) => p.name)).toEqual(['Racing', 'Shooter'])
    expect(await again.read(a.id)).toBe('{"a":1}')
    await again.save({ id: a.id, name: 'Shooter', board: 'x', data: '3' })
    await again.rename(a.id, 'FPS')
    expect([(await again.list()).map((p) => p.name), await again.read(a.id)]).toEqual([['FPS', 'Racing'], '3'])
    await again.remove(a.id)
    expect(await again.list()).toHaveLength(1)
    expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })
  it('keeps a whole profile when two saves reach it at once', async () => {
    const library = createLibrary(dir)
    const { id } = await library.save({ name: 'P', board: 'x', data: '' })
    for (let i = 0; i < 30; i++) {
      // The longer one first: written over the same file, the shorter one would leave its end.
      await Promise.all([library.save({ id, name: 'P', board: 'x', data: 'a'.repeat(90_000) }), library.save({ id, name: 'P', board: 'x', data: 'b'.repeat(30_000) })])
      expect(await library.read(id)).toBe('b'.repeat(30_000))
    }
  })
  it('keeps the new content of a profile that is renamed at the same moment', async () => {
    const library = createLibrary(dir)
    const { id } = await library.save({ name: 'P', board: 'x', data: 'old' })
    await Promise.all([library.rename(id, 'New name'), library.save({ id, name: 'P', board: 'x', data: 'new' })])
    expect(await library.read(id)).toBe('new')
    await Promise.all([library.save({ id, name: 'P', board: 'x', data: 'newer' }), library.rename(id, 'New name')])
    expect([await library.read(id), (await library.list())[0].name]).toEqual(['newer', 'New name'])
  })
  it('keeps the name of a profile that is saved without one', async () => {
    const library = createLibrary(dir)
    const { id } = await library.save({ name: 'P', board: 'x', data: 'old' })
    // Asked for one after the other: the save finds the new name.
    const [, saved] = await Promise.all([library.rename(id, 'New name'), library.save({ id, board: 'x', data: 'new' })])
    expect([saved.name, (await library.list())[0].name, await library.read(id)]).toEqual(['New name', 'New name', 'new'])
    await library.remove(id)
    await expect(library.save({ id, board: 'x', data: 'late' })).rejects.toThrow('ENOENT')
    expect(await library.list()).toEqual([])
    await expect(library.save({ board: 'x', data: '1' })).rejects.toThrow('Invalid profile name')
  })
  it('goes on after an operation that failed', async () => {
    const library = createLibrary(dir)
    const failed = library.read('nothing'), saved = library.save({ name: 'P', board: 'x', data: '1' })
    await expect(failed).rejects.toThrow('Invalid profile id')
    expect((await saved).name).toBe('P')
  })
  it('says that a date is missing, rather than a text that is not one', async () => {
    const library = createLibrary(dir)
    const { id } = await library.save({ name: 'P', board: 'x', data: '1' })
    await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ name: 'P', board: 'x', data: '1' }))
    expect((await library.list())[0].savedAt).toBe('')
  })
  it('never leaves its folder', async () => {
    const library = createLibrary(dir)
    for (const id of ['../../secret', 'C:\\x', '', 4, null, `${'a'.repeat(8)}`]) {
      await expect(library.read(id)).rejects.toThrow('Invalid profile id')
      await expect(library.remove(id)).rejects.toThrow('Invalid profile id')
      await expect(library.save({ id: id ?? 0, name: 'x', board: 'x', data: '' })).rejects.toThrow('Invalid profile id')
    }
  })
  it('refuses invalid content and skips damaged files', async () => {
    const library = createLibrary(dir)
    const { id } = await library.save({ name: 'ok', board: 'x', data: '1' })
    await writeFile(path.join(dir, `${id.replace(/^.{8}/, '00000000')}.json`), '{ half')
    await writeFile(path.join(dir, 'notes.json'), '{}')
    await writeFile(path.join(dir, `${id.replace(/^.{8}/, '11111111')}.json`), '{"name":4}')
    expect((await library.list()).map((p) => p.name)).toEqual(['ok'])
    const damaged = (await library.damaged()).sort()
    expect(damaged.map((f) => [path.dirname(f), path.basename(f).slice(0, 8)])).toEqual([[dir, '00000000'], [dir, '11111111']])
    for (const f of damaged) await expect(library.read(path.basename(f, '.json'))).rejects.toThrow('Damaged profile')
    expect(await readFile(damaged[0], 'utf8')).toBe('{ half')
    expect(await library.read(id)).toBe('1')
    await expect(library.save({ name: '  ', board: 'x', data: '' })).rejects.toThrow('name')
    await expect(library.save({ name: 'x', board: 'x' })).rejects.toThrow('Invalid profile')
    await expect(library.save({ name: 'x', board: 'x', data: 'x'.repeat(5_000_001) })).rejects.toThrow('Invalid profile')
  })
})

describe('borrowed slots', () => {
  const board = '00390025', original = { board, slot: 2, name: 'Mine', data: '{"a":1}' }
  const placed = { board, slot: 2, state: 'copying', saved: 'id', placed: '{"b":2}' }
  let dir: string
  beforeEach(async () => { dir = path.join(await mkdtemp(path.join(tmpdir(), 'keylixir-test-')), 'loans') })
  afterEach(() => rm(path.dirname(dir), { recursive: true, force: true }))
  const file = (kind: string) => path.join(dir, `${board}-2.${kind}.json`)

  it('keep the original and the state on disk, in a file each', async () => {
    const loans = createLoans(dir)
    expect(await loans.list(board)).toEqual([])
    await loans.open(original)
    expect(await loans.list(board)).toEqual([{ slot: 2, original: { name: 'Mine', data: '{"a":1}' }, state: null }])
    const before = await readFile(file('original'), 'utf8')
    await loans.setState(placed)
    await loans.setState({ ...placed, state: 'placed' })
    expect(await readFile(file('original'), 'utf8')).toBe(before)
    // The slot can be known from the original alone.
    expect(JSON.parse(before)).toEqual(original)
    expect(await createLoans(dir).list(board)).toEqual([{ slot: 2, original: { name: 'Mine', data: '{"a":1}' }, state: { state: 'placed', saved: 'id', placed: '{"b":2}' } }])
    expect(await loans.list('deadbeef')).toEqual([])
    await loans.close(board, 2)
    expect(await readdir(dir)).toEqual([])
    expect(await loans.list(board)).toEqual([])
  })
  it('never replace an original, even a damaged one, nor lose it with the state', async () => {
    const loans = createLoans(dir)
    await loans.open(original)
    await expect(loans.open({ ...original, data: 'other' })).rejects.toThrow('Already borrowed')
    await loans.setState(placed)
    await writeFile(file('state'), '{ half')
    expect(await loans.list(board)).toEqual([{ slot: 2, original: { name: 'Mine', data: '{"a":1}' }, state: null }])
    await loans.setState(placed)
    await writeFile(file('original'), '{ half')
    expect(await loans.list(board)).toEqual([{ slot: 2, original: null, state: { state: 'copying', saved: 'id', placed: '{"b":2}' } }])
    await expect(loans.open(original)).rejects.toThrow('Already borrowed')
    await expect(loans.setState({ ...placed, state: 'placed' })).rejects.toThrow('No original')
    await rm(file('original'))
    expect(await loans.list(board)).toMatchObject([{ slot: 2, original: null, state: { state: 'copying' } }])
    await expect(loans.open(original)).rejects.toThrow('Already borrowed')
  })
  it('do not trust an original that names another slot', async () => {
    const loans = createLoans(dir)
    await loans.open(original)
    await writeFile(file('original'), JSON.stringify({ ...original, slot: 1 }))
    expect(await loans.list(board)).toEqual([{ slot: 2, original: null, state: null }])
  })
  it('do not take a file that cannot be read now for a damaged one', async () => {
    const loans = createLoans(dir)
    await loans.open(original)
    await rm(file('original'))
    // Reading a folder fails with another error than a missing file, as for a file held by another program.
    await mkdir(file('original'))
    await expect(loans.list(board)).rejects.toThrow('EISDIR')
  })
  it('refuse what they do not know', async () => {
    const loans = createLoans(dir)
    for (const bad of [{ board: '../../x' }, { board: 4 }, { slot: -1 }, { slot: 16 }, { slot: 1.5 }, { slot: '2' }, { name: 4 }, { data: undefined }, { data: 'x'.repeat(5_000_001) }])
      await expect(loans.open({ ...original, ...bad })).rejects.toThrow('Invalid loan')
    await loans.open(original)
    for (const bad of [{ state: 'lost' }, { saved: 4 }, { placed: undefined }]) await expect(loans.setState({ ...placed, ...bad })).rejects.toThrow('Invalid loan')
    await expect(loans.close('../x', 2)).rejects.toThrow('Invalid loan')
  })
})

describe('calibration left open', () => {
  it('is remembered for its own keyboard until it is closed', async () => {
    const dir = path.join(await mkdtemp(path.join(tmpdir(), 'keylixir-test-')), 'calibration')
    const marks = createCalibrations(dir)
    expect(await marks.isOpen('00390025')).toBe(false)
    await marks.close('00390025')
    await marks.open('00390025')
    await marks.open('00390025')
    expect([await createCalibrations(dir).isOpen('00390025'), await marks.isOpen('deadbeef')]).toEqual([true, false])
    // Cut while it was being written: it still counts.
    await writeFile(path.join(dir, '00390025.json'), '')
    expect(await marks.isOpen('00390025')).toBe(true)
    await marks.close('00390025')
    expect(await readdir(dir)).toEqual([])
    for (const bad of ['../../x', '', 4, null]) await expect(marks.open(bad)).rejects.toThrow('Invalid keyboard')
    await rm(path.dirname(dir), { recursive: true })
  })
})

describe('address of the page', () => {
  const dist = path.join(tmpdir(), 'dist')
  it('leads to a file of the folder only', () => {
    expect(pageFile(dist, 'app://keyz/assets/a%20b.js')).toBe(path.join(dist, 'assets', 'a b.js'))
    expect(pageFile(dist, 'app://keyz/%2e%2e%2fsecret')).toBe(403)
  })
  it('is refused when malformed', () => {
    for (const url of ['app://keyz/%', 'app://keyz/%E0%A4%A', 'nothing']) expect(pageFile(dist, url)).toBe(400)
  })
})

describe('what the page may load', () => {
  const html = '<body>\n<style>\n  p { color: red }\n</style>\n</body>'

  it('holds the inline style of the page, whatever its ends of lines, and no other', () => {
    const policy = contentPolicy(html)
    expect(policy).toMatch(/style-src 'self' 'sha256-[\w+/]{43}=';/)
    expect(contentPolicy(html.replaceAll('\n', '\r\n'))).toBe(policy)
    expect(contentPolicy(html.replace('red', 'blue'))).not.toBe(policy)
    expect(policy).not.toContain('unsafe')
  })
  it('accepts no inline style when the page could not be read', () => {
    expect(contentPolicy('')).toContain("style-src 'self';")
  })
})

describe('errors once the app has started', () => {
  let folder: string
  beforeEach(async () => { folder = await mkdtemp(path.join(tmpdir(), 'keylixir-log-')); vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(async () => { vi.restoreAllMocks(); await rm(folder, { recursive: true, force: true }) })
  const log = () => readFile(path.join(folder, 'error.log'), 'utf8')

  it('adds each error to the log, and starts it again once it is too long', async () => {
    const { record } = createTrouble({ folder: () => folder, language: () => 'en', show: vi.fn() })
    record(new Error('first'))
    record('second')
    expect(await log()).toMatch(/first[^]*second/)
    await writeFile(path.join(folder, 'error.log'), 'x'.repeat(MAX_LOG + 1))
    record(new Error('third'))
    expect(await log()).toContain('third')
    expect(await log()).not.toContain('x'.repeat(100))
  })
  it('still says what happened when the log cannot be written, and asks only once at a time', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let answer = (_: { response: number }) => {}
    const show = vi.fn((_: { detail?: string }) => new Promise<{ response: number }>((r) => { answer = r }))
    const { pageGone } = createTrouble({ folder: () => path.join(folder, 'nothing'), language: () => 'fr-FR', show })
    const first = pageGone(new Error('crashed'))
    expect(await pageGone(new Error('again'))).toBeNull()
    expect(show).toHaveBeenCalledOnce()
    expect(show.mock.calls[0][0].detail).toContain('crashed')
    answer({ response: 1 })
    expect(await first).toBe('quit')
  })
  it('remembers a message that got no answer, or one answered just before the app was ended', async () => {
    vi.useFakeTimers()
    try {
      let answer = (_: { response: number }) => {}
      const run = () => createTrouble({ folder: () => folder, language: () => 'en', show: () => new Promise((r) => { answer = r }) })
      const first = run()
      expect(first.interrupted()).toBe(false)
      const asked = first.pageGone(new Error('crashed'))
      expect(run().interrupted()).toBe(true)
      answer({ response: 0 })
      await asked
      await vi.advanceTimersByTimeAsync(SETTLED - 1)
      const second = run()
      expect(second.interrupted()).toBe(true)
      // Another start of the app, which finds it open and leaves at once.
      second.quit()
      expect(run().interrupted()).toBe(true)
      await vi.advanceTimersByTimeAsync(1)
      expect(run().interrupted()).toBe(false)
      // Quitting with the message on the screen.
      void first.pageGone(new Error('crashed'))
      first.quit()
      expect(run().interrupted()).toBe(false)
    } finally { vi.useRealTimers() }
  })
  it('keeps what the previous run left until the user has been told, whatever this one shows', async () => {
    await writeFile(path.join(folder, 'unanswered'), '')
    const run = () => createTrouble({ folder: () => folder, language: () => 'en', show: () => new Promise(() => {}) })
    const next = run()
    next.unexpected(new Error('again'))
    next.quit()
    expect(run().interrupted()).toBe(true)
    next.told()
    expect(run().interrupted()).toBe(false)
  })
})

describe('running programs', () => {
  it('compares names without case or accents', () => expect([normalize('CS2.exe'), normalize('Café.exe')]).toEqual(['cs2.exe', 'caf?.exe']))
  it('lists the open programs once each, by name', () => {
    expect(parsePrograms('')).toEqual([])
    expect(parsePrograms('{"ProcessName":"osu!","Description":null,"MainWindowTitle":"osu! lazer"}')).toEqual([{ exe: 'osu!.exe', name: 'osu! lazer' }])
    expect(parsePrograms('[{"ProcessName":"b","Description":"B","MainWindowTitle":"x"},{"ProcessName":"B","Description":"B","MainWindowTitle":"y"},{"ProcessName":"a","Description":"A","MainWindowTitle":"z"}]'))
      .toEqual([{ exe: 'a.exe', name: 'A' }, { exe: 'b.exe', name: 'B' }])
    expect(() => parsePrograms('[{"ProcessName":')).toThrow('Unreadable list of programs')
    expect(parsePrograms('[null,4,{"Description":"x"},{"ProcessName":"a","Description":null,"MainWindowTitle":null}]')).toEqual([{ exe: 'a.exe', name: 'a' }])
    if (process.platform === 'win32') expect(programFrom('C:\\Games\\Osu!.EXE')).toEqual({ exe: 'osu!.exe', name: 'Osu!' })
  })
  it.runIf(process.platform === 'win32')('sees itself in the real list', async () => {
    const { names, front, error } = await runningPrograms()
    expect(names.has(path.basename(process.execPath).toLowerCase())).toBe(true)
    // Nothing may be in front on a locked session. Otherwise, it is one of the list.
    expect(!front || names.has(front)).toBe(true)
    expect([error, typeof front]).toEqual([undefined, 'string'])
  })
  it.runIf(process.platform === 'win32')('reads the real list with the Node.js of Electron too, without a window', async () => {
    // The koffi library is native: working with the Node.js of the tests does not prove that it works in the app.
    const electron = createRequire(import.meta.url)('electron') as string
    const script = 'console.log(JSON.stringify([[...require("./electron/processes.cjs").processNames().values()], require("./electron/windows.cjs").programInFront() >= 0, require("./electron/windows.cjs").storeApps() instanceof Map]))'
    const { stdout } = await promisify(execFile)(electron, ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, maxBuffer: 8_000_000 })
    const [list, ...others] = JSON.parse(stdout) as [string[], boolean, boolean]
    expect(others).toEqual([true, true])
    expect(list.map((name: string) => name.toLowerCase())).toContain(path.basename(electron).toLowerCase())
  }, 30_000)
  it('names the apps of the Store after their title, and leaves out what is never a game', () => {
    const json = JSON.stringify([
      { Id: 5, ProcessName: 'CalculatorApp', Description: 'CalculatorApp.exe', MainWindowTitle: '' },
      { Id: 6, ProcessName: 'ApplicationFrameHost', Description: 'Application Frame Host', MainWindowTitle: 'Calculator' },
      { Id: 7, ProcessName: 'TextInputHost', Description: 'Windows Input Experience', MainWindowTitle: 'Windows Input Experience' },
    ])
    expect(parsePrograms(json, new Map([[5, 'Calculator']]))).toEqual([{ exe: 'calculatorapp.exe', name: 'Calculator' }])
  })
  it('reads the program in front from the list of the tests', async () => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), 'keylixir-list-')), 'list.txt')
    await writeFile(file, 'One.exe\n>Two.exe\n')
    expect(await runningPrograms(file)).toEqual({ names: new Set(['one.exe', 'two.exe']), front: 'two.exe' })
    await writeFile(file, 'One.exe')
    expect(await runningPrograms(file)).toEqual({ names: new Set(['one.exe']), front: '' })
    await rm(path.dirname(file), { recursive: true })
  })
  it('only tells what changed among the watched programs', async () => {
    vi.useFakeTimers()
    let all: string[] | Error = ['a.exe', 'other.exe']
    const list = vi.fn(async () => { if (all instanceof Error) throw all; return { names: new Set(all), front: 'other.exe' } })
    const seen: unknown[] = []
    const failed = vi.fn()
    const watcher = createWatcher(list, (s) => seen.push(s), { interval: 100, failed })
    const state = (...running: string[]) => ({ running, front: '', used: '', lost: null })
    watcher.watch(['A.exe', 'b.exe'])
    await vi.advanceTimersByTimeAsync(250)
    all = new Error('busy')
    await vi.advanceTimersByTimeAsync(200)
    all = ['b.exe']
    await vi.advanceTimersByTimeAsync(200)
    expect(seen).toEqual([state('a.exe'), state('b.exe')])
    watcher.watch(['b.exe'])
    await vi.advanceTimersByTimeAsync(10)
    expect(seen.at(-1)).toEqual(state('b.exe'))
    watcher.watch([])
    const calls = list.mock.calls.length
    await vi.advanceTimersByTimeAsync(1000)
    expect([seen.at(-1), list.mock.calls.length]).toEqual([state(), calls])
    watcher.stop()
    vi.useRealTimers()
  })
  it('tells the game that has stayed in front for half a second, not the one that only passes', async () => {
    vi.useFakeTimers()
    let front = 'a.exe'
    const seen: { front: string; used: string }[] = []
    const watcher = createWatcher(async () => ({ names: new Set(['a.exe', 'b.exe', 'other.exe']), front }), (s) => seen.push(s), { interval: 100 })
    const used = () => seen.map((s) => s.used)
    watcher.watch(['a.exe', 'b.exe'])
    await vi.advanceTimersByTimeAsync(450)
    // At once for the one in front, which a game that starts behind must not disturb.
    expect(seen).toMatchObject([{ front: 'a.exe', used: '' }])
    await vi.advanceTimersByTimeAsync(100)
    expect(used()).toEqual(['', 'a.exe'])
    front = 'b.exe'
    await vi.advanceTimersByTimeAsync(350)
    front = 'other.exe'
    await vi.advanceTimersByTimeAsync(3000)
    expect(used()).toEqual(['', 'a.exe'])
    // The same game again: another one may have started meanwhile.
    front = 'a.exe'
    await vi.advanceTimersByTimeAsync(1200)
    expect(used()).toEqual(['', 'a.exe', 'a.exe'])
    watcher.stop()
    vi.useRealTimers()
  })
  it('does the same for the window in front, and still tells the games that start', async () => {
    vi.useFakeTimers()
    let front: string | null = 'a.exe', all = ['a.exe']
    const seen: unknown[] = [], failed = vi.fn()
    const watcher = createWatcher(async () => ({ names: new Set(all), front, error: new Error('no window') }), (s) => seen.push(s), { interval: 100, failed })
    watcher.watch(['a.exe', 'b.exe'])
    await vi.advanceTimersByTimeAsync(650)
    const before = seen.length
    // An isolated failure: the game known to be in front stays there.
    front = null
    await vi.advanceTimersByTimeAsync(200)
    front = 'a.exe'
    await vi.advanceTimersByTimeAsync(1000)
    expect([seen.length, failed.mock.calls.length]).toEqual([before, 1])
    front = null
    await vi.advanceTimersByTimeAsync(1000)
    all = ['a.exe', 'b.exe']
    await vi.advanceTimersByTimeAsync(100)
    front = 'b.exe'
    await vi.advanceTimersByTimeAsync(100)
    expect(seen.slice(before)).toEqual([
      { running: ['a.exe'], front: '', used: '', lost: 'window' },
      { running: ['a.exe', 'b.exe'], front: '', used: '', lost: 'window' },
      { running: ['a.exe', 'b.exe'], front: 'b.exe', used: '', lost: null },
    ])
    expect(failed).toHaveBeenCalledTimes(2)
    watcher.stop()
    vi.useRealTimers()
  })
  it('records a list that always fails once, tells the page after several failures, and says when it is back', async () => {
    vi.useFakeTimers()
    let broken = true
    const seen: unknown[] = [], failed = vi.fn()
    const watcher = createWatcher(async () => { if (broken) throw new Error('blocked'); return { names: new Set(['a.exe']), front: '' } }, (s) => seen.push(s), { interval: 100, failed })
    watcher.watch(['a.exe'])
    await vi.advanceTimersByTimeAsync(350)
    expect([seen, failed.mock.calls.length]).toEqual([[], 1])
    await vi.advanceTimersByTimeAsync(5000)
    expect(seen).toEqual([{ running: null, front: '', used: '', lost: 'programs' }])
    broken = false
    await vi.advanceTimersByTimeAsync(300)
    expect(seen.slice(1)).toEqual([{ running: ['a.exe'], front: '', used: '', lost: null }])
    expect(failed).toHaveBeenCalledTimes(1)
    broken = true
    await vi.advanceTimersByTimeAsync(300)
    expect(failed).toHaveBeenCalledTimes(2)
    watcher.stop()
    vi.useRealTimers()
  })
})
