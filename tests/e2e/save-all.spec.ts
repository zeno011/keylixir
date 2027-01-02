import { expect, test, type TestApp } from './app'
import { plugWhole } from './whole'

const FIRMWARE = [0, 0, 2, 0]
const saved = (app: TestApp) => app.page.getByRole('textbox', { name: /^Name of saved profile/ })
const answer = (app: TestApp, name: string) => app.page.getByRole('dialog').getByRole('button', { name }).click()
/** Gives the key Q of a profile an advanced function that the app does not know. */
const spoil = (app: TestApp, profile: number) => app.page.evaluate((profile) => {
  const { keyboard } = window as unknown as { keyboard: { store: Map<string, number[]> } }
  keyboard.store.set(`${profile}:adv:3:1`, [99, 1])
}, profile)
/** Number of factory resets received. */
const resets = (app: TestApp) => app.page.evaluate(() => (window as unknown as { keyboard: { sent: Uint8Array[] } }).keyboard.sent.filter((d) => d[0] === 2 && d[1] === 1).length)

test('the four profiles are saved at once, and only once', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.activeProfile().selectOption('2')
  await expect(app.activeProfile()).toBeEnabled()
  await app.open('Profiles')
  const all = page.getByRole('button', { name: 'Save all the profiles' })
  await all.click()
  await expect(page.getByText('4 profiles saved in the app')).toBeVisible()
  await expect(saved(app)).toHaveCount(4)
  await expect(app.activeProfile()).toHaveValue('2')
  await page.getByRole('button', { name: 'More for the saved profiles' }).click()
  await all.click()
  await expect(page.getByText('4 already saved')).toBeVisible()
  await expect(saved(app)).toHaveCount(4)
})

test('a factory reset can save the profiles first, and then erases', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.open('Settings')
  await page.getByRole('button', { name: 'Restore factory settings' }).click()
  await answer(app, 'Cancel')
  expect(await resets(app)).toBe(0)
  await page.getByRole('button', { name: 'Restore factory settings' }).click()
  await answer(app, 'Save all, then erase')
  await expect(page.getByText('Keyboard reset. Calibrate its keys again.')).toBeVisible()
  expect(await resets(app)).toBe(1)
  await app.open('Profiles')
  await expect(saved(app)).toHaveCount(4)
})

test('a factory reset goes back to the first profile', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.activeProfile().selectOption('2')
  await expect(app.activeProfile()).toBeEnabled()
  await app.open('Settings')
  await page.getByRole('button', { name: 'Restore factory settings' }).click()
  await answer(app, 'Erase without saving')
  await expect(page.getByText('Keyboard reset. Calibrate its keys again.')).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('0')
})

test('Mac mode is refused when the keyboard leaves it by itself', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.open('Settings')
  await page.getByRole('button', { name: 'Mac', exact: true }).click()
  await expect(page.getByText('The keyboard refused this mode')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Windows', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('a profile that cannot be saved is named, the others are saved, and nothing is erased', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await expect(page.getByRole('navigation')).toBeVisible()
  await spoil(app, 2)
  await app.open('Settings')
  await page.getByRole('button', { name: 'Restore factory settings' }).click()
  await answer(app, 'Save all, then erase')
  await expect(page.getByText('“Profile 3” was not saved.')).toBeVisible()
  await expect(page.getByText('Nothing was erased')).toBeVisible()
  expect(await resets(app)).toBe(0)
  await app.open('Profiles')
  await expect(saved(app)).toHaveCount(3)
})
