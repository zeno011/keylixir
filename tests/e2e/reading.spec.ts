import { expect, test, type TestApp } from './app'
import { plug, TWO_KEYS } from './keyboard'

/** The keyboard answers this command again. */
const answer = (app: TestApp, command: string) => app.page.evaluate((c) => (window as unknown as { hush: Set<string> }).hush.delete(c), command)

for (const [name, command, there] of [['Macros', '2,14,0', 'Macro 1'], ['Macros', '7,1,0', 'Macro 1'], ['Lighting', '2,8,0', 'Effect'], ['Lighting', '5,1,0', 'Effect']] as const)
  test(`${name} says that it is being read, then that it could not be, and can be tried again (${command})`, async ({ app }) => {
    const { page } = app
    await plug(app, [0, 0, 2, 0], { silent: command, replies: { ...TWO_KEYS, '2,8,0,0': [2, 8, 0, 1, 0, 21, 6, 21], '2,14,0,0': [2, 14, 0, 2, 64, 0] } })
    await expect(page.getByRole('navigation')).toBeVisible()
    await app.open(name)
    await expect(page.locator('main').getByText('Reading the keyboard')).toBeVisible()
    const failed = page.getByText('This page could not be read.')
    await expect(failed).toBeVisible({ timeout: 10_000 })
    // The page still says so once the error is closed.
    await page.getByRole('button', { name: 'OK', exact: true }).click()
    await expect(failed).toBeVisible()
    await answer(app, command)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.locator('main').getByText(there).first()).toBeVisible()
    await expect(failed).toHaveCount(0)
  })

test('a zone that cannot be read leaves the one before it on screen, and can be asked for again', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { silent: '5,1,1', replies: { ...TWO_KEYS, '2,8,0,0': [2, 8, 0, 2, 0, 21, 6, 21, 1, 5, 1, 8] } })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Lighting')
  const zone = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(zone('Keys')).toHaveAttribute('aria-pressed', 'true')
  await zone('Decor').click()
  await expect(zone('Decor')).toHaveAttribute('aria-pressed', 'true')
  await expect(zone('Keys')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
  await expect(page.getByText('This page could not be read.')).toHaveCount(0)
  await expect(page.getByText('Effect', { exact: true })).toBeVisible()
  await answer(app, '5,1,1')
  await zone('Decor').click()
  await expect(page.getByRole('button', { name: 'LED 1', exact: true })).toBeVisible()
  await expect(zone('Decor')).toHaveAttribute('aria-pressed', 'true')
})

for (const [name, command] of [['Polling rate', '2,5,0'], ['Polling rate', '2,5,1'], ['Turn the lighting off after', '2,13,1'], ['Phantom press protection', '2,16,1'], ['Gamepad mode', '16,1,0']] as const)
  test(`a setting that the keyboard did not give is said, and asked for again: ${name} (${command})`, async ({ app }) => {
    const { page } = app
    await plug(app, [0, 0, 2, 0], { silent: command, replies: { ...TWO_KEYS, '16,1,0,0': [16, 1, 3, 0] } })
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 10_000 })
    await app.open('Settings')
    const missing = page.getByText('The keyboard did not give this setting.')
    await expect(missing).toHaveCount(1, { timeout: 10_000 })
    await expect(page.getByText(name, { exact: true })).toHaveCount(1)
    await answer(app, command)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(missing).toHaveCount(0)
    await expect(page.getByText(name).first()).toBeVisible()
  })

test('without knowing whether the keyboard has two lights, no switch can turn one off by mistake', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { silent: '2,10,0', replies: { ...TWO_KEYS, '2,8,0,0': [2, 8, 0, 1, 0, 21, 6, 21], '2,10,0,0': [2, 10, 0, 1] } })
  await expect(page.getByRole('navigation')).toBeVisible({ timeout: 10_000 })
  await app.open('Lighting')
  await expect(page.getByText('The keyboard did not give this setting.')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Lighting on' })).toHaveCount(0)
  await answer(app, '2,10,0')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('The keyboard did not give this setting.')).toHaveCount(0)
  await expect(page.getByRole('switch', { name: /^Upper/ })).toBeVisible()
})
