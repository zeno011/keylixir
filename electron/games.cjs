const { execFile } = require('node:child_process')
const fs = require('node:fs/promises')
const path = require('node:path')
const { promisify } = require('node:util')

const run = promisify(execFile)
const INTERVAL = 500
/** Time a game must stay in front before it counts as used, in ms. Each change of profile is most likely a write to the permanent memory of the keyboard. */
const FRONT_REST = 500
/** Failed readings in a row before the page is told. */
const FAILURES = 5
/** Never games, although Windows lists them with a window: its touch keyboard, which always runs, and the frame around the apps of the Store. */
const NOT_GAMES = ['textinputhost.exe', 'applicationframehost.exe']

/**
 * Program names are compared in lower case. Every character outside ASCII counts as "?", as in the lists of games already saved.
 * @param {string} name
 */
const normalize = (name) => name.toLowerCase().replace(/[^\x20-\x7e]/g, '?')

/**
 * @typedef {{ names: Set<string>, front: string | null, error?: unknown }} Programs `front`: the one whose window is in front, or ''; null when it cannot be read, for the reason in `error`
 * @typedef {object} Seen
 * @property {string[] | null} running watched programs that run; null when it is not known
 * @property {string} front the one in front at this moment, or ''
 * @property {string} used the one that has stayed in front for FRONT_REST, or ''
 * @property {'programs' | 'window' | null} lost what can no longer be read: the list of programs, or the window in front
 */

/**
 * Names of the running programs, and the one in front. Only names and identifiers are read, as the Task Manager does: no game is
 * opened or modified.
 * @param {string} [file] text file with one name per line, used by the tests instead of the real list. The one in front begins with ">"; ">" alone stands for a window that cannot be read.
 * @returns {Promise<Programs>}
 */
async function runningPrograms(file) {
  if (file) {
    const lines = (await fs.readFile(file, 'utf8')).split(/\r?\n/).filter(Boolean)
    const plain = (/** @type {string} */ line) => normalize(line.replace(/^>/, ''))
    if (lines.includes('>')) return { names: new Set(lines.filter((line) => line !== '>').map(plain)), front: null, error: new Error('No window') }
    return { names: new Set(lines.map(plain)), front: plain(lines.find((line) => line.startsWith('>')) ?? '') }
  }
  if (process.platform !== 'win32') return { names: new Set(), front: '' }
  // Loaded here: the libraries only exist on Windows.
  const programs = require('./processes.cjs').processNames()
  const names = new Set([...programs.values()].map(normalize))
  try {
    return { names, front: normalize(programs.get(require('./windows.cjs').programInFront()) ?? '') }
  } catch (error) {
    // The games still count when they start.
    return { names, front: null, error }
  }
}

/**
 * Tells which of the watched programs are running and which one is used: once after each `watch`, then whenever it changes.
 * Nothing runs while the list is empty.
 * @param {() => Promise<Programs>} list
 * @param {(seen: Seen) => void} notify
 * @param {{ interval?: number, failed?: (error: unknown) => void }} [options] `failed`: called for the first failure in a row of each reading
 */
function createWatcher(list, notify, { interval = INTERVAL, failed = () => {} } = {}) {
  /** @type {string[]} */
  let watched = []
  let last = ''
  let turn = 0
  let front = '', since = 0, used = ''
  let failures = 0, blind = 0
  /** @type {Seen['lost']} */
  let lost = null
  const told = new Set()
  /** @param {string} what @param {unknown} e */
  const tell = (what, e) => {
    if (!told.has(what)) failed(e)
    told.add(what)
  }
  /** @type {NodeJS.Timeout | undefined} */
  let timer
  /** @param {number} mine @param {boolean} always */
  const check = async (mine, always) => {
    // A failed reading says nothing about the games: keep what is known and try again.
    const all = await list().catch((e) => {
      tell('programs', e)
      return null
    })
    if (mine !== turn) return
    if (all) told.delete('programs')
    if (all?.front === null) tell('window', all.error)
    else if (all) told.delete('window')
    failures = all ? 0 : failures + 1
    if (all) blind = all.front === null ? blind + 1 : 0
    const before = lost
    lost = failures >= FAILURES ? 'programs' : blind >= FAILURES ? 'window' : null
    if (all) {
      const running = watched.filter((exe) => all.names.has(exe))
      const known = all.front ?? (lost ? '' : front)
      const now = running.includes(known) ? known : ''
      if (now !== front) {
        front = now
        since = Date.now()
        used = ''
      }
      const settled = !!all.front && front !== '' && !used && Date.now() - since >= FRONT_REST
      if (settled) used = front
      if (always || settled || lost !== before || running.join('|') !== last) notify({ running, front, used, lost })
      last = running.join('|')
    } else if (lost !== before) notify({ running: null, front: '', used: '', lost })
    timer = setTimeout(() => void check(mine, always && !all), interval)
  }
  return {
    /** @param {string[]} programs */
    watch(programs) {
      clearTimeout(timer)
      turn++
      watched = [...new Set(programs.map(normalize))]
      if (watched.length) return void check(turn, true)
      last = front = used = ''
      failures = blind = 0
      lost = null
      notify({ running: [], front: '', used: '', lost })
    },
    stop() {
      clearTimeout(timer)
      turn++
    },
  }
}

/** @typedef {{ exe: string, name: string }} Program */

/** Those with a window, and those of the Store, whose window belongs to another program. @param {number[]} store identifiers */
const script = (store) => `[Console]::OutputEncoding = [Text.Encoding]::UTF8
$store = @(${store.join()})
Get-Process | Where-Object { ($_.MainWindowTitle -or $store -contains $_.Id) -and $_.Id -ne ${process.pid} } |
  Select-Object Id, ProcessName, Description, MainWindowTitle | ConvertTo-Json -Compress`

/** @param {string} json @param {Map<number, string>} [store] titles of the apps of the Store @returns {Program[]} */
function parsePrograms(json, store = new Map()) {
  /** @type {any[]} */
  let found
  try {
    found = json.trim() ? [JSON.parse(json)].flat() : []
  } catch {
    throw new Error('Unreadable list of programs')
  }
  /** @type {Map<string, Program>} */
  const programs = new Map()
  for (const p of found) {
    if (typeof p?.ProcessName !== 'string') continue
    const exe = normalize(`${p.ProcessName}.exe`)
    if (programs.has(exe) || NOT_GAMES.includes(exe)) continue
    programs.set(exe, { exe, name: String(store.get(p.Id) || p.Description || p.MainWindowTitle || p.ProcessName).trim() })
  }
  return [...programs.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Programs with a window, to choose a game from. @param {string} [file] */
async function openPrograms(file) {
  if (file) return [...(await runningPrograms(file)).names].map((exe) => ({ exe, name: path.parse(exe).name }))
  if (process.platform !== 'win32') return []
  const store = require('./windows.cjs').storeApps()
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script([...store.keys()])], { windowsHide: true, maxBuffer: 8_000_000, timeout: 15000 })
  return parsePrograms(stdout, store)
}

/** @param {string} file @returns {Program} */
const programFrom = (file) => ({ exe: normalize(path.basename(file)), name: path.parse(file).name })

module.exports = { createWatcher, normalize, openPrograms, parsePrograms, programFrom, runningPrograms }
