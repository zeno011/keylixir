import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type TestApp } from './app'
import { plugWhole } from './whole'

const FIRMWARE = [0, 0, 2, 0]
const names = (app: TestApp) => app.activeProfile().locator('option')
const OWN = ['Profile 1', 'Profile 2', 'Profile 3', 'Profile 4']
const accept = (app: TestApp, name: string) => app.page.getByRole('dialog').getByRole('button', { name }).click()

/** What the disk holds of the borrowed places. */
async function loans(app: TestApp) {
  const folder = path.join(await app.electron.evaluate(({ app: main }) => main.getPath('userData')), 'loans')
  // A cut may leave a file that was being written: nothing reads it.
  return async () => (await readdir(folder)).filter((name) => !name.endsWith('.tmp'))
}

/** A game with a saved profile runs, in the place of the second one. `lights`: effect of the first profiles, other than the factory one. */
async function play(app: TestApp, lights: number[] = []) {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await page.evaluate((modes) => {
    const { keyboard } = window as unknown as { keyboard: { store: Map<string, number[]> } }
    modes.forEach((mode, i) => keyboard.store.set(`${i}:light:0:0`, [1, mode, 80, 50, 0, 0]))
  }, lights)
  await app.open('Profiles')
  await page.getByRole('button', { name: 'Save the active profile' }).click()
  const field = page.getByRole('textbox', { name: 'Name of saved profile “Profile 1”' })
  await field.fill('Shooter')
  await field.press('Enter')
  await app.programs('shooter.exe')
  await page.getByRole('button', { name: 'Add a game' }).click()
  await page.getByRole('button', { name: 'shooter.exe' }).click()
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Shooter' })
  await expect(page.getByText('shooter: “Shooter” loaded')).toBeVisible()
  await expect(names(app)).toHaveText(['Profile 1', 'Shooter', 'Profile 3', 'Profile 4'])
  await expect(app.activeProfile()).toBeEnabled()
}

test('a borrowed profile renamed in the keyboard is renamed in the app too: the keyboard forgets it after the game', async ({ app }) => {
  const { page } = app
  await play(app)
  await page.getByRole('button', { name: 'Rename “Shooter”' }).click()
  const field = page.getByRole('textbox', { name: 'Name of profile 2' })
  await field.fill('Arena')
  await field.press('Enter')
  await expect(page.getByText('Profile renamed')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Name of saved profile “Arena”' })).toBeVisible()
  await app.programs()
  await expect(names(app)).toHaveText(OWN)
  await expect(page.getByRole('textbox', { name: 'Name of saved profile “Arena”' })).toBeVisible()
})

test('quitting during a game first gives the keyboard back what it held', async ({ app }) => {
  await play(app)
  const files = await loans(app)
  expect((await files()).sort()).toEqual(['00390025-1.original.json', '00390025-1.state.json'])
  const closed = app.electron.waitForEvent('close')
  await app.electron.evaluate(({ app: main }) => { main.quit() })
  await closed
  // Deleted only once the original was read again in the keyboard.
  expect(await files()).toEqual([])
})

for (const [name, busy, left] of [['is only slow gives everything back', 4000, 0], ['is frozen does not hold the app', Infinity, 2]] as const)
  test(`quitting during a game with changes not saved: a page that ${name}`, async ({ app }) => {
    const { page, electron } = app
    await play(app)
    const files = await loans(app)
    await app.open('Macros')
    await page.getByRole('button', { name: 'Add a key' }).click()
    await expect(page.locator('.actions-list li')).toHaveCount(2)
    // The Windows dialog, answered: shown here, it would wait on the screen for a click.
    await electron.evaluate(({ dialog }) => { dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox })
    const closed = electron.waitForEvent('close')
    void page.evaluate((ms) => { for (const end = Date.now() + ms; Date.now() < end;); }, busy).catch(() => {})
    await electron.evaluate(({ BrowserWindow }) => new Promise<void>((done) => { setTimeout(() => { BrowserWindow.getAllWindows()[0].close(); done() }, 300) }))
    await closed
    // What could not be given back is still known at the next connection.
    expect(await files()).toHaveLength(left)
  })

test('leaving the keyboard during a game gives it back too', async ({ app }) => {
  await play(app)
  const files = await loans(app)
  await app.page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(app.page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled()
  expect(await files()).toEqual([])
  // The game still runs: it finds its profile again.
  await app.page.getByRole('button', { name: 'Connect the keyboard' }).click()
  await expect(names(app)).toHaveText(['Profile 1', 'Shooter', 'Profile 3', 'Profile 4'])
})

test('an app cut short during a game puts the original back the next time, or goes on with the game', async ({ app }) => {
  await play(app)
  const files = await loans(app)
  // The game still runs.
  await app.page.reload()
  await expect(names(app)).toHaveText(['Profile 1', 'Shooter', 'Profile 3', 'Profile 4'])
  await expect(app.activeProfile()).toHaveValue('1')
  expect(await files()).toHaveLength(2)
  // It closes while the app is away.
  await app.page.goto('about:blank')
  await app.programs()
  await app.page.goto('app://keyz/index.html')
  await expect(names(app)).toHaveText(OWN)
  await expect(app.activeProfile()).toHaveValue('0')
  await expect.poll(files).toEqual([])
})

for (const [answer, second] of [['Put “Profile 2” back', 'Profile 2'], ['Keep what is there', 'Shooter']] as const)
  test(`a borrowed place changed elsewhere waits for the user: ${answer}`, async ({ app }) => {
    const { page } = app
    await play(app)
    const files = await loans(app)
    await page.goto('about:blank')
    await app.programs()
    // Another computer wrote to it meanwhile.
    await page.addInitScript(() => {
      if (location.protocol !== 'app:') return
      const kept = JSON.parse(localStorage.getItem('test-keyboard') ?? '{"store":[]}')
      if (localStorage.getItem('test-changed') || !kept.store.length) return
      localStorage.setItem('test-changed', '1')
      const { keyboard } = window as unknown as { keyboard: { store: Map<string, number[]> } }
      keyboard.store.set('1:light:0:0', [1, 3, 11, 12, 0, 0])
    })
    await page.goto('app://keyz/index.html')
    const reminder = page.getByText('A game had borrowed the place of “Profile 2” on the keyboard')
    await expect(reminder).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(app.activeProfile()).toHaveValue('0')
    expect(await files()).toHaveLength(2)
    await page.getByRole('button', { name: 'Choose', exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText('for “Shooter”')
    await expect(page.getByRole('dialog')).toContainText(': Lighting.')
    await page.screenshot({ path: test.info().outputPath('question.png') })
    await accept(app, answer)
    await expect(reminder).toHaveCount(0)
    await expect(names(app)).toHaveText(['Profile 1', second, 'Profile 3', 'Profile 4'])
    await expect.poll(files).toEqual([])
    await app.open('Profiles')
    await expect(page.getByRole('textbox', { name: 'Name of saved profile “Profile 2 (copy)”' })).toHaveCount(second === 'Shooter' ? 1 : 0)
  })

test('a keyboard reset with its own keys during a game: the saved profile stays, and the user is asked once the game closes', async ({ app }) => {
  const { page } = app
  await play(app, [3, 7])
  const saved = () => app.electron.evaluate(async ({ app: main }) => {
    const { readdir, readFile } = process.getBuiltinModule('node:fs/promises')
    const folder = `${main.getPath('userData')}/profiles`
    return Promise.all((await readdir(folder)).map((name) => readFile(`${folder}/${name}`, 'utf8')))
  })
  const before = await saved()
  expect(before).toHaveLength(1)
  await page.evaluate(() => { (window as unknown as { keyboard: { pressResetKey(): void } }).keyboard.pressResetKey() })
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(names(app)).toHaveText(OWN)
  await app.programs()
  const reminder = page.getByText('A game had borrowed the place of “Profile 2” on the keyboard')
  await expect(reminder).toBeVisible()
  expect(await saved()).toEqual(before)
  await page.getByRole('button', { name: 'Choose', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('perhaps by a factory reset')
  await accept(app, 'Put “Profile 2” back')
  await expect(reminder).toHaveCount(0)
  expect(await saved()).toEqual(before)
})

test('another key mode during a game: the place is given back first, and the game gets its profile again', async ({ app }) => {
  const { page } = app
  await play(app)
  const files = await loans(app)
  // Not this firmware, but another one might stay in Mac mode.
  await page.evaluate(() => { (window as unknown as { keyboard: { keepsMac: boolean } }).keyboard.keepsMac = true })
  await app.open('Settings')
  await page.getByText('Mac', { exact: true }).click()
  // Its profile only has the Windows keys: nothing is borrowed.
  await expect(page.getByText('This backup does not contain the Mac keys')).toBeVisible()
  await expect(names(app)).toHaveText(OWN)
  expect(await files()).toEqual([])
  await page.getByText('Windows', { exact: true }).click()
  await expect(names(app)).toHaveText(['Profile 1', 'Shooter', 'Profile 3', 'Profile 4'])
})
