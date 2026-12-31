import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import pkg from '../../package.json' with { type: 'json' }
import { expect, test as base, type TestApp } from './app'
import { plug } from './keyboard'

/** In the place of GitHub. `tag` null: the connection is cut without an answer. */
interface GitHub { tag: string | null; asked: IncomingHttpHeaders[] }
const test = base.extend<{ github: GitHub }>({
  // Before `app`, which takes its address from the environment.
  github: [async ({ language: _ }, use) => {
    const github: GitHub = { tag: 'v99.1.0', asked: [] }
    const server: Server = createServer((req, res) => {
      github.asked.push(req.headers)
      if (github.tag === null) return req.socket.destroy()
      res.end(JSON.stringify({ tag_name: github.tag, draft: false, prerelease: false, html_url: 'https://elsewhere.test/' }))
    })
    await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done) })
    const before = process.env.KEYLIXIR_TEST_UPDATES
    process.env.KEYLIXIR_TEST_UPDATES = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
    await use(github)
    process.env.KEYLIXIR_TEST_UPDATES = before
    server.close()
  }, { auto: true }],
})

/** Takes the clock of the page in hand, and what would open in the browser or be shown by Windows. */
async function start(app: TestApp) {
  await app.electron.evaluate(({ shell, Notification }) => {
    const spy = { opened: [] as string[], told: [] as Electron.Notification[] }
    Object.assign(globalThis, { spy })
    shell.openExternal = async (url) => { spy.opened.push(url) }
    Notification.prototype.show = function show(this: Electron.Notification) { spy.told.push(this) }
  })
  await app.page.clock.install()
  await app.page.reload()
}
const { version } = pkg
type Spy = { spy: { opened: string[]; told: Electron.Notification[] } }
const opened = (app: TestApp) => app.electron.evaluate(() => (globalThis as unknown as Spy).spy.opened)
const told = (app: TestApp) => app.electron.evaluate(() => (globalThis as unknown as Spy).spy.told.map((n) => n.title))
const line = (app: TestApp) => app.page.locator('.toast', { hasText: 'Keylixir 99.1.0 is available.' })
const HOUR = 3600_000
const PAGE = /^https:\/\/github\.com\/[\w-]+\/keylixir\/releases\/tag\/v99\.1\.0$/

test('a new version is told once, and its page opens in the browser', async ({ app, github }) => {
  await start(app)
  await app.page.clock.runFor(29_000)
  expect(github.asked).toEqual([])
  await app.page.clock.runFor(2000)
  await expect(line(app)).toBeVisible()
  // Nothing about the app, its version or the language of the PC.
  expect(github.asked).toHaveLength(1)
  expect(github.asked[0]).toMatchObject({ 'user-agent': 'Mozilla/5.0', 'accept-language': 'en' })
  expect(JSON.stringify(github.asked[0]).toLowerCase()).not.toMatch(new RegExp(`keylixir|electron|cookie|${version.replaceAll('.', '\\.')}`))
  await line(app).getByRole('link', { name: 'See what is new' }).click()
  await expect.poll(() => opened(app)).toEqual([expect.stringMatching(PAGE)])
  await expect(line(app)).toHaveCount(0)

  // Not again the same day, nor for the same version the next one.
  await app.page.clock.fastForward(22 * HOUR)
  expect(github.asked).toHaveLength(1)
  await app.page.clock.fastForward(3 * HOUR)
  await expect.poll(() => github.asked.length).toBe(2)
  await expect(line(app)).toHaveCount(0)
  await app.connect()
  await app.open('Settings')
  await expect(app.page.getByText('Keylixir 99.1.0 is available.')).toBeVisible()
  expect(await told(app)).toEqual([])
})

test('without a connection nothing is said, and the next question does not wait for tomorrow', async ({ app, github }) => {
  github.tag = null
  await start(app)
  await app.page.clock.runFor(31_000)
  await expect.poll(() => github.asked.length).toBeGreaterThan(0)
  await app.page.waitForTimeout(300)
  await expect(app.page.locator('.toast')).toHaveCount(0)
  github.tag = 'v99.1.0'
  await app.page.clock.fastForward(HOUR)
  await expect(line(app)).toBeVisible()
})

test('turned off, only the user asks', async ({ app, github }) => {
  github.tag = `v${version}`
  await start(app)
  await app.connect()
  await app.open('Settings')
  await app.page.getByRole('switch', { name: 'Tell me about new versions' }).click()
  await app.page.clock.fastForward(30 * HOUR)
  expect(github.asked).toEqual([])
  const check = app.page.getByRole('button', { name: 'Check now' })
  await check.click()
  await expect(app.page.getByText('There is no newer version')).toBeVisible()
  github.tag = null
  await check.click()
  await expect(app.page.getByRole('alert')).toContainText('Could not look for a new version')
  // One published before this one is not a new version.
  github.tag = 'v0.0.1'
  await check.click()
  await expect(app.page.getByText('There is no newer version')).toBeVisible()
  github.tag = 'v99.1.0'
  await check.click()
  await expect(app.page.getByText('Keylixir 99.1.0 is available.')).toBeVisible()
  await expect(line(app)).toHaveCount(0)
})

test('a game is not disturbed, and a window out of sight is replaced by a notification', async ({ app }) => {
  await app.page.evaluate(() => localStorage.setItem('keylixir-automation', JSON.stringify({ enabled: true, defaultSlot: 0, games: [{ exe: 'shooter.exe', name: 'Shooter', target: { slot: 1 } }] })))
  await start(app)
  await app.programs('>shooter.exe')
  await app.page.waitForTimeout(1000)
  await app.electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].minimize() })
  await app.page.clock.runFor(31_000)
  await expect.poll(() => app.page.evaluate(() => localStorage.getItem('keylixir-updates'))).toContain('99.1.0')
  await app.page.waitForTimeout(300)
  expect(await told(app)).toEqual([])
  await app.programs('')
  await expect.poll(() => told(app)).toEqual(['Keylixir 99.1.0 is available.'])
  await app.electron.evaluate(() => { (globalThis as unknown as Spy).spy.told[0].emit('click') })
  await expect.poll(() => opened(app)).toEqual([expect.stringMatching(PAGE)])
})

test('a keyboard that is not supported leads to the versions of the app', async ({ app }) => {
  await start(app)
  await plug(app, [0, 0, 3, 0])
  await app.page.getByRole('alert').locator('..').getByRole('link', { name: 'See all the versions' }).click()
  await expect.poll(() => opened(app)).toEqual([expect.stringMatching(/^https:\/\/github\.com\/[\w-]+\/keylixir\/releases$/)])
})
