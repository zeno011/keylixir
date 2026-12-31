import { execFile } from 'node:child_process'
import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron, type ElectronApplication } from '@playwright/test'
import { expect, test } from './app'

const ROOT = path.join(import.meta.dirname, '..', '..')
let data: string
const at = (name: string) => path.join(data, name)
const text = (name: string) => readFile(at(name), 'utf8').catch(() => '')
test.beforeEach(async () => {
  data = await mkdtemp(path.join(tmpdir(), 'keylixir-trouble-'))
  await cp(path.join(ROOT, 'dist'), at('dist'), { recursive: true })
  // The real messages wait for a click: they are written to a file, and the answer is read from another.
  await writeFile(at('stub.cjs'), `const { app, dialog } = require('electron'), fs = require('node:fs')
    const keep = (o) => fs.appendFileSync(${JSON.stringify(at('shown'))}, JSON.stringify(o) + '\\n'), answer = ${JSON.stringify(at('answer'))}
    dialog.showErrorBox = (title, body) => keep({ title, body })
    dialog.showMessageBox = async (o) => {
      keep(o)
      if (!o.buttons) return { response: 0 }
      // The file is there, but empty, just before it is written: that is not an answer yet.
      const given = () => fs.existsSync(answer) && fs.readFileSync(answer, 'utf8')
      while (!given()) await new Promise((r) => setTimeout(r, 50))
      return { response: Number(given()) }
    }
    if (process.env.BREAK_EARLY) app.on('web-contents-created', () => setImmediate(() => { throw new Error('broken on purpose') }))`)
})
test.afterEach(() => rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {}))

const args = (language: string) => ['-r', at('stub.cjs'), `--user-data-dir=${data}`, `--lang=${language}`, ROOT]
const env = () => ({ ...process.env as Record<string, string>, KEYLIXIR_TEST_DIST: at('dist') })
async function start(language = 'en-US') {
  const electron = await _electron.launch({ args: args(language), env: env() })
  const page = await electron.firstWindow()
  await expect(page.getByRole('button', { name: /Try without a keyboard|Essayer sans clavier/ })).toBeVisible()
  return { electron, page }
}
const shown = async () => (await text('shown')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as { message: string; detail: string; buttons?: string[] })
/** Asked to the window itself: Playwright no longer follows a page that crashed. */
const onScreen = (electron: ElectronApplication) => electron.evaluate(({ BrowserWindow }) => {
  const [win] = BrowserWindow.getAllWindows()
  return win.webContents.isCrashed() ? '' : win.webContents.executeJavaScript('document.body.innerText') as Promise<string>
})

for (const [language, message] of [['fr', 'Keylixir a rencontré une erreur'], ['en-US', 'Keylixir ran into an error']])
  test(`an unexpected error is said once and kept, and the app goes on, in ${language}`, async () => {
    const { electron, page } = await start(language)
    await electron.evaluate(() => { for (const n of [1, 2]) setTimeout(() => { throw new Error(`broken on purpose ${n}`) }, n * 100) })
    await expect.poll(() => text('error.log')).toContain('broken on purpose 2')
    const all = await shown()
    expect(all.map((o) => o.message)).toEqual([message])
    expect(all[0].detail).toContain('error.log')
    expect(await text('error.log')).toContain('broken on purpose 1')
    await page.getByRole('button', { name: /Try without a keyboard|Essayer sans clavier/ }).click()
    await expect(page.getByRole('navigation')).toBeVisible()
    await electron.close()
  })

test('an unexpected error before the page is there stops the app like any failure of the start', async () => {
  const code = await new Promise((done) => {
    execFile(createRequire(import.meta.url)('electron') as unknown as string, args('en-US'), { env: { ...env(), BREAK_EARLY: '1' }, timeout: 30_000 }, (e) => done(e ? e.code : 0))
  })
  expect(code).toBe(1)
  expect(await text('shown')).toContain('Keylixir could not start')
  expect(await text('startup-error.log')).toContain('broken on purpose')
})

test('a rejected promise is kept without a message, and quitting shows nothing', async () => {
  const { electron } = await start()
  await electron.evaluate(() => { setTimeout(() => { void Promise.reject(new Error('refused on purpose')) }, 50) })
  await expect.poll(() => text('error.log')).toContain('refused on purpose')
  const before = await text('error.log')
  await electron.close()
  expect(await shown()).toEqual([])
  expect(await text('error.log')).toBe(before)
})

test('a page that crashed can be reloaded, also when its window was hidden', async () => {
  const { electron } = await start()
  await electron.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.hide()
    win.webContents.forcefullyCrashRenderer()
  })
  await expect.poll(shown).toHaveLength(1)
  expect((await shown())[0]).toMatchObject({ message: 'The page of Keylixir has stopped', buttons: ['Reload', 'Quit'] })
  expect(await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(true)
  expect(await text('error.log')).toContain('render-process-gone')
  await writeFile(at('answer'), '0')
  await expect.poll(() => onScreen(electron)).toContain('Try without a keyboard')
  expect(await shown()).toHaveLength(1)
  await electron.close()
})

const STOPPED = 'Keylixir stopped unexpectedly last time.'
test('an app that stopped with a message on the screen says so at the next start, until it is closed', async () => {
  const { electron } = await start()
  await electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer() })
  await expect.poll(shown).toHaveLength(1)
  const gone = new Promise((r) => { electron.process().on('exit', r) })
  // Like the Task Manager: nothing runs after this.
  await electron.evaluate(() => { setTimeout(() => process.kill(process.pid, 'SIGKILL'), 50) })
  await gone
  let next = await start()
  await expect(next.page.getByText(STOPPED)).toBeVisible()
  await next.electron.close()
  // Not closed: said again. Also once a keyboard is there.
  next = await start()
  await next.page.getByRole('button', { name: 'Try without a keyboard' }).click()
  await expect(next.page.getByRole('navigation')).toBeVisible()
  await expect(next.page.getByText(STOPPED)).toBeVisible()
  await next.page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(next.page.getByText(STOPPED)).toBeHidden()
  await next.electron.close()
  next = await start()
  await next.page.waitForTimeout(500)
  await expect(next.page.getByText(STOPPED)).toBeHidden()
  await next.electron.close()
})

test('quitting with a message on the screen says nothing at the next start', async () => {
  const { electron } = await start()
  await electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer() })
  await expect.poll(shown).toHaveLength(1)
  await electron.close()
  const next = await start()
  await next.page.waitForTimeout(500)
  await expect(next.page.getByText(STOPPED)).toBeHidden()
  await next.electron.close()
})

test('a page that can no longer be loaded can be tried again, or left', async () => {
  const { electron, page } = await start()
  const gone = new Promise((r) => { electron.process().on('exit', r) })
  await rename(at('dist/index.html'), at('kept.html'))
  await page.evaluate(() => { setTimeout(() => location.reload(), 50) })
  await expect.poll(shown).toHaveLength(1)
  await rename(at('kept.html'), at('dist/index.html'))
  await writeFile(at('answer'), '0')
  await expect.poll(() => onScreen(electron)).toContain('Try without a keyboard')
  await rm(at('answer'))
  await rename(at('dist/index.html'), at('kept.html'))
  await electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.reload() })
  await expect.poll(shown).toHaveLength(2)
  await writeFile(at('answer'), '1')
  await gone
  expect(await shown()).toHaveLength(2)
})
