import { expect, test } from './app'
import { plug, TWO_KEYS } from './keyboard'

test('the calibration starts and ends, and gives way to a profile change', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Calibration')
  await page.getByRole('button', { name: 'Start calibration' }).click()
  await expect(page.getByText('deepest travel measured')).toBeVisible()
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Start calibration' }).click()
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible()
  await app.activeProfile().selectOption('2')
  await expect(page.getByRole('button', { name: 'Start calibration' })).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('2')
})

test('gamepad mode turns on and off', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Settings')
  const mode = page.getByRole('group', { name: 'Gamepad mode' })
  await mode.getByRole('button', { name: 'On' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click()
  await expect(mode.getByRole('button', { name: 'On' })).toHaveAttribute('aria-pressed', 'true')
  await mode.getByRole('button', { name: 'Off' }).click()
  await expect(mode.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true')
})

test('a keyboard without the classic gamepad is said to have none', async ({ app }) => {
  await plug(app, [0, 0, 2, 0], { replies: TWO_KEYS })
  await app.open('Settings')
  await expect(app.page.getByRole('heading', { name: 'Gamepad mode' })).toBeVisible()
  await expect(app.page.getByText('Not available on this keyboard.')).toBeVisible()
  await expect(app.page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
})
