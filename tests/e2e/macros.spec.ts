import { expect, test } from './app'

test.beforeEach(async ({ app }) => {
  await app.connect()
  await app.open('Macros')
})

test('the release of the key that starts the recording is not recorded', async ({ app }) => {
  const { page } = app
  await page.getByRole('button', { name: 'Record from the keyboard' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible()
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Stop recording' }).click()
  await expect(page.locator('.actions-list > li')).toHaveText([/Press/, /Release/])
})

test('nor that of a key already held', async ({ app }) => {
  const { page } = app
  await page.keyboard.down('b')
  await page.getByRole('button', { name: 'Record from the keyboard' }).click()
  await page.keyboard.up('b')
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Stop recording' }).click()
  await expect(page.locator('.actions-list > li')).toHaveText([/Press/, /Release/])
})

test('a key that cannot be recorded is refused when it is pressed, not when it is released', async ({ app }) => {
  const { page } = app
  const refusal = page.getByRole('status').getByText('This key cannot be recorded.')
  const send = (type: string) => page.evaluate((t) => { window.dispatchEvent(new KeyboardEvent(t, { code: 'Unknown' })) }, type)
  await page.getByRole('button', { name: 'Record from the keyboard' }).click()
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible()
  await send('keyup')
  await page.waitForTimeout(300)
  // Read once: `toHaveCount` would wait until the message goes away.
  expect(await refusal.count()).toBe(0)
  await send('keydown')
  await expect(refusal).toBeVisible()
})
