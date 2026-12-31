import { expect, test, type TestApp } from './app'
import { plug, sent, TWO_KEYS } from './keyboard'

/** Four profiles, the first one active. */
const FOUR = { ...TWO_KEYS, '2,3,0,0': [2, 3, 0, 4], '2,3,1,0': [2, 3, 1, 0] }

interface Item { label?: string; checked?: boolean; enabled?: boolean; type?: string; click?: () => void }
type Spy = { menu: Item[]; told: { title: string; body: string }[] }

/** Keeps the menu of the icon, and the notifications instead of showing them. Then lets the app stay next to the clock. */
async function icon(app: TestApp) {
  await app.electron.evaluate(({ Menu, Notification }) => {
    const spy: Spy = { menu: [], told: [] }
    Object.assign(globalThis, { spy })
    const build = Menu.buildFromTemplate.bind(Menu)
    Menu.buildFromTemplate = (items) => { spy.menu = items as Item[]; return build(items) }
    Notification.prototype.show = function show(this: Electron.Notification) { spy.told.push({ title: this.title, body: this.body }) }
  })
  await app.open('Profiles')
  await app.page.getByRole('switch', { name: 'Keep running when the window is closed' }).click()
}
/** The profiles of the menu: ">" before the active one, "-" before one that cannot be chosen. */
const menu = (app: TestApp) => app.electron.evaluate(() => (globalThis as unknown as { spy: Spy }).spy.menu
  .filter((i) => i.type === 'radio').map((i) => `${i.enabled ? '' : '-'}${i.checked ? '>' : ''}${i.label}`))
const choose = (app: TestApp, slot: number) => app.electron.evaluate((_, slot) => (globalThis as unknown as { spy: Spy }).spy.menu.filter((i) => i.type === 'radio')[slot].click!(), slot)
const told = (app: TestApp) => app.electron.evaluate(() => (globalThis as unknown as { spy: Spy }).spy.told)
const hide = async (app: TestApp) => {
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await expect.poll(() => app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(false)
}

test('a profile is chosen from the icon with the window hidden, and the menu follows what the keyboard holds', async ({ app }) => {
  const { page } = app
  await app.connect()
  await icon(app)
  await expect.poll(() => menu(app)).toEqual(['>Profile 1', 'Profile 2', 'Profile 3', 'Profile 4'])
  await page.getByRole('button', { name: 'Rename “Profile 3”' }).click()
  const name = page.getByRole('textbox', { name: 'Name of profile 3' })
  await name.fill('R&D')
  await name.press('Enter')
  await expect.poll(() => menu(app)).toEqual(['>Profile 1', 'Profile 2', 'R&&D', 'Profile 4'])
  await hide(app)
  await choose(app, 2)
  await expect(app.activeProfile()).toHaveValue('2')
  await expect.poll(() => menu(app)).toEqual(['Profile 1', 'Profile 2', '>R&&D', 'Profile 4'])
  expect(await told(app)).toEqual([])
  await page.getByRole('button', { name: 'Disconnect' }).evaluate((b: HTMLElement) => b.click())
  await expect.poll(() => menu(app)).toEqual([])
})

test('what is not saved waits for its profile, without a question', async ({ app }) => {
  const { page } = app
  await app.connect()
  await icon(app)
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  await choose(app, 1)
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/Macros \(Profile 1\)/)).toBeVisible()
})

test('nothing is chosen during a calibration, nor when it is already active', async ({ app }) => {
  await plug(app, [0, 0, 2, 0], { replies: FOUR })
  await icon(app)
  const changes = async () => (await sent(app)).filter((c) => c === '2,3,2').length
  await expect.poll(() => menu(app)).toHaveLength(4)
  const active = await menu(app)
  await choose(app, active.findIndex((n) => n.startsWith('>')))
  await app.open('Calibration')
  await app.page.getByRole('button', { name: 'Start calibration' }).click()
  await expect.poll(async () => (await menu(app)).every((n) => n.startsWith('-'))).toBe(true)
  await choose(app, 1)
  await app.page.waitForTimeout(500)
  expect(await changes()).toBe(0)
  await app.open('Settings')
  await expect.poll(async () => (await menu(app)).some((n) => n.startsWith('-'))).toBe(false)
})

test('a change that fails is told by Windows, only while the window is hidden', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { replies: FOUR, broken: '2,3,2' })
  await icon(app)
  await expect.poll(async () => (await menu(app)).filter((n) => !n.startsWith('-')).length).toBe(4)
  await choose(app, 1)
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 })
  expect(await told(app)).toEqual([])
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await hide(app)
  await expect.poll(async () => (await menu(app)).filter((n) => !n.startsWith('-')).length).toBe(4)
  await choose(app, 1)
  await expect.poll(async () => (await told(app)).length, { timeout: 20_000 }).toBe(1)
  expect((await told(app))[0].body).toBe('Click to open Keylixir and see why.')
  // The message waits in the window.
  await expect(page.getByRole('alert')).toHaveCount(1)
})
