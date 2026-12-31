import { execFile } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron } from '@playwright/test'
import { expect, test } from './app'

const ROOT = path.join(import.meta.dirname, '..', '..')
let data: string
test.beforeEach(async () => { data = await mkdtemp(path.join(tmpdir(), 'keylixir-start-')) })
test.afterEach(() => rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {}))

for (const [language, title] of [['fr', 'Keylixir n’a pas pu démarrer'], ['en-US', 'Keylixir could not start']])
  test(`the app says why it does not start when its page is missing, in ${language}`, async () => {
    // The real message waits for a click: it is written to a file instead.
    const stub = path.join(data, 'stub.cjs'), shown = path.join(data, 'shown.json')
    await writeFile(stub, `require('electron').dialog.showErrorBox = (...a) => require('node:fs').writeFileSync(${JSON.stringify(shown)}, JSON.stringify(a))`)
    const code = await new Promise((done) => {
      execFile(createRequire(import.meta.url)('electron') as unknown as string, ['-r', stub, `--user-data-dir=${data}`, `--lang=${language}`, ROOT],
        { env: { ...process.env, KEYLIXIR_TEST_DIST: path.join(data, 'nothing') }, timeout: 30_000 }, (e) => done(e ? e.code : 0))
    })
    expect(code).toBe(1)
    const [heading, body] = JSON.parse(await readFile(shown, 'utf8')) as [string, string]
    expect(heading).toBe(title)
    expect(body).toContain('startup-error.log')
    expect(await readFile(path.join(data, 'startup-error.log'), 'utf8')).toMatch(/ERR_(?!ABORTED)/)
  })

test('the window is not left empty when the code of the page is missing', async () => {
  const dist = path.join(data, 'dist')
  await cp(path.join(ROOT, 'dist'), dist, { recursive: true, filter: (file) => !file.endsWith('.js') })
  // As a computer that changes the ends of lines would build it.
  const index = path.join(dist, 'index.html')
  await writeFile(index, (await readFile(index, 'utf8')).replace(/\r?\n/g, '\r\n'))
  const electron = await _electron.launch({ args: [`--user-data-dir=${data}`, ROOT], env: { ...process.env as Record<string, string>, KEYLIXIR_TEST_DIST: dist } })
  const page = await electron.firstWindow()
  await expect(page.getByText('Keylixir could not start. Close the app, then install it again.')).toBeVisible()
  // Its style is the only inline one that the page accepts.
  await expect(page.locator('#late')).toHaveCSS('max-width', '560px')
  await page.screenshot({ path: test.info().outputPath('late.png') })
  await electron.close()
})

test('a page reloaded while it is still loading is not a failure', async () => {
  const stub = path.join(data, 'stub.cjs'), shown = path.join(data, 'shown.json')
  // Reloads at the worst moment, as soon as the window asks for its page.
  await writeFile(stub, `const { app, dialog } = require('electron')
    dialog.showErrorBox = (...a) => require('node:fs').writeFileSync(${JSON.stringify(shown)}, JSON.stringify(a))
    app.on('web-contents-created', (_, page) => page.once('did-start-loading', () => setImmediate(() => void page.loadURL('app://keyz/index.html').catch(() => {}))))`)
  const electron = await _electron.launch({ args: ['-r', stub, `--user-data-dir=${data}`, '--lang=fr', ROOT] })
  const page = await electron.firstWindow()
  await expect(page.getByRole('button', { name: 'Essayer sans clavier' })).toBeVisible()
  expect(await readFile(shown, 'utf8').catch(() => 'nothing shown')).toBe('nothing shown')
  await electron.close()
})

test('an error of the page is shown, with a way to reload it', async () => {
  const electron = await _electron.launch({ args: [`--user-data-dir=${data}`, '--lang=fr', ROOT] })
  const page = await electron.firstWindow()
  await page.addInitScript(() => {
    const { getItem } = Storage.prototype
    Storage.prototype.getItem = function (key) {
      if (key === 'keylixir-automation' && !sessionStorage.length) throw new Error('broken on purpose')
      return getItem.call(this, key)
    }
  })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Keylixir s’est arrêté à cause d’une erreur')
  await expect(page.getByRole('alert')).toContainText('broken on purpose')
  await page.screenshot({ path: test.info().outputPath('crash.png') })
  await page.evaluate(() => sessionStorage.setItem('repaired', '1'))
  await page.getByRole('button', { name: 'Recharger' }).click()
  await expect(page.getByRole('button', { name: 'Essayer sans clavier' })).toBeVisible()
  await electron.close()
})
