/**
 * Records how the keyboard reacts to the factory reset of the app. Needs `npm run build` first.
 *
 *   node scripts/measure-reset.mjs                rehearsal on the real keyboard: the reset is held back, never sent
 *   node scripts/measure-reset.mjs --reset        the button of the app really ERASES the keyboard
 *   node scripts/measure-reset.mjs --fake=answers simulated keyboard; also: silent, leaves
 *
 * The script never asks for the reset itself: only the button of the app does. The app opens with an empty data folder, so the saved
 * profiles of the installed app are left alone. Everything exchanged, except the lighting, goes to `reset-<date>.log`, with a summary
 * once the window is closed.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron } from '@playwright/test'
import { plug, TWO_KEYS } from '../tests/e2e/keyboard.ts'

const root = path.join(import.meta.dirname, '..')
const FAKES = { answers: {}, silent: { silent: '2,1,0' }, leaves: { unplugged: '2,1,0', restart: { after: 1500 } } }
const args = process.argv.slice(2)
const real = args.includes('--reset')
const fake = args.find((a) => a.startsWith('--fake='))?.slice(7)
const stop = (why) => {
  console.error(why)
  process.exit(1)
}
if (args.some((a) => a !== '--reset' && !a.startsWith('--fake=')) || (fake !== undefined && (real || !Object.hasOwn(FAKES, fake)))) stop('Unknown or conflicting options: see the top of this file.')
if (!existsSync(path.join(root, 'dist', 'index.html'))) stop('Run `npm run build` first.')
// Two apps would talk to the keyboard at the same time.
if (!fake && process.platform === 'win32' && /keylixir\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq Keylixir.exe'], { encoding: 'utf8' })))
  stop('Quit Keylixir first, also next to the clock.')

/** Runs in the page, before the app. */
function record({ hold }) {
  const now = () => performance.timeOrigin + performance.now()
  const tell = (kind, data) => console.log(`@@${JSON.stringify({ at: now(), kind, data: data && Array.from(data) })}`)
  /** Set by the reset, until the keyboard answers a probe, leaves, or the app speaks again. */
  let probing = false
  const patched = new WeakSet()
  const patch = (device) => {
    if (patched.has(device)) return device
    patched.add(device)
    const send = device.sendReport.bind(device)
    device.addEventListener('inputreport', (e) => {
      const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength)
      if (d[0] === 5) return
      tell('received', d)
      if (d[0] === 1) probing = false
    })
    device.sendReport = async (id, data) => {
      probing = false
      if (data[0] === 2 && data[1] === 1) {
        if (hold) return tell('held back', data)
        tell('reset', data)
        probing = true
        // Not before the app has given up waiting for the answer, so as not to disturb what is measured.
        setTimeout(async () => {
          const probe = new Uint8Array(data.length)
          probe.set([1, 2])
          while (probing) {
            tell('probe', probe)
            await send(0, probe).catch(() => { probing = false })
            await new Promise((r) => setTimeout(r, 100))
          }
        }, 5100)
      } else if (data[0] !== 5) tell('sent', data)
      try {
        return await send(id, data)
      } catch (e) {
        tell('send failed', data)
        throw e
      }
    }
    return device
  }
  const { hid } = navigator
  for (const name of ['getDevices', 'requestDevice']) {
    const original = hid[name].bind(hid)
    hid[name] = async (...a) => (await original(...a)).map(patch)
  }
  hid.addEventListener('disconnect', () => { probing = false; tell('left USB') })
  hid.addEventListener('connect', ({ device: { productId: id } }) => tell('back on USB', [id >> 8, id & 255]))
}

const log = path.join(root, `reset-${new Date().toISOString().replace(/[:.]/g, '-')}.log`)
const events = []
const hex = (d) => Buffer.from(d).toString('hex').replace(/(00)+$/, '')
const data = mkdtempSync(path.join(tmpdir(), 'keylixir-reset-'))
const electron = await _electron.launch({ args: [`--user-data-dir=${data}`, root] })
const closed = new Promise((r) => { electron.on('close', r) })
const page = await electron.firstWindow()
page.on('console', (m) => {
  if (!m.text().startsWith('@@')) return
  const e = JSON.parse(m.text().slice(2))
  events.push(e)
  appendFileSync(log, `${new Date(e.at).toISOString()} ${e.kind.padEnd(11)} ${e.data ? hex(e.data) : ''}\n`)
  if (!['sent', 'received', 'probe'].includes(e.kind)) console.log(`${new Date(e.at).toLocaleTimeString()} ${e.kind}`)
})
if (fake) await plug({ page }, [0, 0, 2, 0], { rates: '{"0":0}', replies: { ...TWO_KEYS }, ...FAKES[fake] })
await page.addInitScript(record, { hold: !real && !fake })
await page.reload()
console.log(fake ? `Simulated keyboard: ${fake}.` : real ? 'THE RESET IS REAL: the button of the app erases the keyboard.' : 'Rehearsal: the reset is held back. The app says it is done, but nothing is erased.')
console.log('Connect, open Settings, use the reset button, wait until the page is back, then close the window.')
await closed
rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })

// The rehearsal has its summary too: it shows that everything can be read before the only real reset.
const start = events.findIndex((e) => e.kind === 'reset' || e.kind === 'held back')
if (start < 0) console.log(`The reset button was not used. Log: ${log}`)
else {
  const { at } = events[start]
  const after = events.slice(start + 1)
  const delay = (e) => (e ? `${Math.round(e.at - at)} ms after the reset` : 'no')
  /** Last answer to each reading, by the first four bytes of the command. */
  const answers = (list) => {
    const known = {}
    let asked = null
    for (const e of list) {
      if (e.kind === 'sent') asked = e.data
      else if (e.kind === 'received' && asked && e.data[0] === asked[0] && e.data[1] === asked[1]) {
        known[asked.slice(0, 4).join()] = e.data
        asked = null
      }
    }
    return known
  }
  const [was, is] = [answers(events.slice(0, start)), answers(after)]
  const NAMES = {
    '1,2,0,0': 'board and firmware', '2,3,0,0': 'number of profiles', '2,3,1,0': 'active profile', '2,3,3,0': 'profile 1', '2,3,3,1': 'profile 2',
    '2,3,3,2': 'profile 3', '2,3,3,3': 'profile 4', '2,4,1,0': 'system', '2,5,1,0': 'polling rate', '2,13,1,0': 'sleep delay', '2,16,1,0': 'phantom press protection',
  }
  const compare = (a, b) => (!a || !b ? 'not read' : hex(a) === hex(b) ? `same (${hex(a)})` : `${hex(a)} -> ${hex(b)}`)
  /** The keyboard only says whether a key is calibrated, not the values. */
  const calibrated = (known) => {
    const keys = Object.entries(known).filter(([k]) => k.startsWith('4,1,'))
    return `${keys.filter(([, d]) => d[20]).length} of ${keys.length}`
  }
  const back = after.find((e) => e.kind === 'back on USB')
  const next = after.findIndex((e) => e.kind === 'sent')
  const lastKey = after.findLast((e) => e.kind === 'received' && e.data[0] === 4 && e.data[1] === 1)
  const report = [
    events[start].kind === 'reset' ? 'The reset was sent.' : 'Rehearsal: the reset was held back.',
    `Answer to the reset: ${delay(after.find((e) => e.kind === 'received' && e.data[0] === 2 && e.data[1] === 1))}`,
    `Left USB: ${delay(after.find((e) => e.kind === 'left USB'))}`,
    `Back on USB: ${delay(back)}${back ? `, product ${hex(back.data)}` : ''}`,
    `First probe: ${delay(after.find((e) => e.kind === 'probe'))}`,
    `First answer to anything else: ${delay(after.find((e) => e.kind === 'received' && !(e.data[0] === 2 && e.data[1] === 1)))}`,
    `The app reads the keyboard again by itself: ${delay(after[next])}`,
    `Last key read by the app: ${delay(lastKey)}`,
    `Calibrated keys: ${calibrated(was)} before, ${calibrated(is)} after`,
    ...Object.entries(NAMES).map(([k, name]) => `${name}: ${compare(was[k], is[k])}`),
  ].join('\n')
  appendFileSync(log, `\n${report}\n`)
  console.log(`\n${report}\nLog: ${log}`)
}
