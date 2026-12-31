import { expect, test, type TestApp } from './app'
import { plug, sent, TWO_KEYS, type Fake } from './keyboard'

const NAMES = ['Desk', '<b>R&D</b>', 'Three', 'Four']
const FOUR = {
  ...TWO_KEYS, '2,3,0,0': [2, 3, 0, 4], '2,3,1,0': [2, 3, 1, 0],
  ...Object.fromEntries(NAMES.map((name, i) => [`2,3,3,${i}`, [2, 3, 3, i, ...Buffer.from(name)]])),
}
const connect = async (app: TestApp, fake: Fake = {}) => {
  await plug(app, [0, 0, 2, 0], { replies: FOUR, ...fake })
  await expect(app.activeProfile()).toBeEnabled()
}
/** Text of the card on screen, or null. */
const card = (app: TestApp) => app.electron.evaluate(async ({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('card.html'))
  return win?.isVisible() ? win.webContents.executeJavaScript(`document.querySelector('.on') && document.getElementById('title').textContent + ' | ' + document.getElementById('detail').textContent`) as Promise<string | null> : null
})
/** The window of the app itself: the list begins with the last one made. */
const act = (app: TestApp, what: 'minimize' | 'restore' | 'close') => app.electron.evaluate(({ BrowserWindow }, what) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))!
  // Later: closing may end the app before it answers.
  setTimeout(() => win[what]())
}, what)
const minimise = async (app: TestApp) => {
  await act(app, 'minimize')
  await expect.poll(() => app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isMinimized()))).toBe(true)
}
const showApp = (app: TestApp) => act(app, 'restore')
/** Fn changes the profile on the keyboard itself, which announces it. */
const fn = (app: TestApp, slot: number) => app.page.evaluate((slot) => {
  const w = window as unknown as { replies: Record<string, number[]>; report(...bytes: number[]): void }
  w.replies['2,3,1,0'] = [2, 3, 1, slot]
  w.report(2, 3, 1, slot)
}, slot)
const hold = (app: TestApp, state: number) => app.page.evaluate((state) => {
  (window as unknown as { replies: Record<string, number[]> }).replies['4,3,3,3'] = [4, 3, 3, 3, 0, 0, state, 0]
}, state)
/** The second profile for a game. */
const withGame = (app: TestApp) => app.page.addInitScript(() => localStorage.setItem('keylixir-automation', JSON.stringify({ enabled: true, defaultSlot: 0, games: [{ exe: 'shooter.exe', name: 'Shooter', target: { slot: 1 } }] })))

test('the profile that has just become active is shown while the app is minimised, for a moment', async ({ app }) => {
  await connect(app)
  await minimise(app)
  await app.page.waitForTimeout(500)
  expect(await card(app), 'nothing for the connection').toBeNull()
  await fn(app, 1)
  // As text: a name comes from the keyboard.
  await expect.poll(() => card(app)).toBe('<b>R&D</b> | Active profile')
  const seen = await app.electron.evaluate(({ BrowserWindow, screen }) => {
    const [win, main] = BrowserWindow.getAllWindows(), b = win.getBounds()
    return {
      corner: screen.getAllDisplays().some(({ workArea: a }) => Math.abs(b.x + b.width - a.x - a.width) < 3 && Math.abs(b.y + b.height - a.y - a.height) < 3),
      front: win.isAlwaysOnTop(), focus: win.isFocused() || win.isFocusable(), minimised: main.isMinimized(), own: win.webContents.session !== main.webContents.session,
    }
  })
  expect(seen).toEqual({ corner: true, front: true, focus: false, minimised: true, own: true })
  // The next one takes its place, and starts the time again.
  await fn(app, 2)
  await expect.poll(() => card(app)).toBe('Three | Active profile')
  await expect.poll(() => card(app)).toBeNull()

  await fn(app, 3)
  await expect.poll(() => card(app)).toBe('Four | Active profile')
  await showApp(app)
  await expect.poll(() => card(app), { timeout: 1500 }).toBeNull()
  await fn(app, 0)
  await expect(app.activeProfile()).toHaveValue('0')
  await app.page.waitForTimeout(500)
  expect(await card(app), 'the window is there').toBeNull()
})

test('the card can be turned off, and does not keep the app open', async ({ app }) => {
  await connect(app)
  await app.open('Settings')
  const choice = app.page.getByRole('switch', { name: 'Show the profile when it changes' })
  await choice.click()
  await minimise(app)
  await fn(app, 1)
  await expect(app.activeProfile()).toHaveValue('1')
  await app.page.waitForTimeout(500)
  expect(await card(app)).toBeNull()
  await showApp(app)
  await choice.click()
  await minimise(app)
  await fn(app, 2)
  await expect.poll(() => card(app)).toBe('Three | Active profile')
  const gone = app.electron.waitForEvent('close')
  await act(app, 'close')
  await gone
  await app.restart()
})

test('a game that cannot have its profile is told, and the profile found after it does not hide this', async ({ app }) => {
  await withGame(app)
  await connect(app, { broken: '2,3,2' })
  await minimise(app)
  // The keyboard has changed profile all the same.
  await app.page.evaluate(() => { (window as unknown as { replies: Record<string, number[]> }).replies['2,3,1,0'] = [2, 3, 1, 2] })
  await app.programs('>shooter.exe')
  await expect.poll(() => card(app)).toBe('Shooter | Profile not loaded')
  await app.page.waitForTimeout(3000)
  expect(await card(app)).toBe('Shooter | Profile not loaded')
  await expect.poll(() => card(app)).toBeNull()
})

test('a keyboard unplugged during the change is not a failure to tell', async ({ app }) => {
  await withGame(app)
  await connect(app, { unplugged: '2,3,2' })
  await minimise(app)
  await app.programs('>shooter.exe')
  await expect(app.page.getByRole('navigation')).toHaveCount(0)
  await app.page.waitForTimeout(700)
  expect(await card(app)).toBeNull()
})

test('a game that waits for the keys to be released says so, until they are', async ({ app }) => {
  await withGame(app)
  await connect(app)
  await minimise(app)
  await hold(app, 2)
  await app.programs('>shooter.exe')
  await expect(app.page.getByText('Release all the keys to continue…')).toBeAttached()
  expect(await card(app), 'keys are often held for a moment').toBeNull()
  await expect.poll(() => card(app)).toBe('Release the keys | The profile is about to change')
  await app.page.waitForTimeout(2500)
  expect(await card(app)).toBe('Release the keys | The profile is about to change')
  expect((await sent(app)).includes('2,3,2')).toBe(false)
  await app.page.evaluate(() => { (window as unknown as { replies: Record<string, number[]> }).replies['2,3,1,0'] = [2, 3, 1, 1] })
  await hold(app, 0)
  await expect.poll(() => card(app)).toBe('<b>R&D</b> | Active profile')
})
