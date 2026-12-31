import { expect, test } from './app'
import { plug, TWO_KEYS, writes } from './keyboard'

const FIRMWARE = [0, 0, 2, 0]

test('two quick changes of sensitivity on several keys are both kept', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: TWO_KEYS, slow: 400 })
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  for (const [name, value] of [['Top of travel', '0.2'], ['Bottom of travel', '0.3']]) {
    const field = page.locator('.slider', { hasText: name }).locator('input:not([type="range"])')
    await field.fill(value)
    await field.blur()
  }
  await expect.poll(async () => (await writes(app)).length).toBe(4)
  // Column of the key, then its two dead zones in µm.
  const last = (await writes(app)).slice(2).map((q) => [q[3], q[15] | (q[16] << 8), q[17] | (q[18] << 8)])
  expect(last).toEqual([[1, 200, 300], [3, 200, 300]])
})

test('two quick changes on two layers of a key are both shown', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: TWO_KEYS, slow: 400 })
  await app.open('Key map')
  await page.locator('.board .key').first().click()
  const code = (name: string) => page.locator('.codes').getByRole('button', { name, exact: true })
  const layer = (name: string) => page.getByRole('group', { name: 'Layer' }).getByRole('button', { name, exact: true })
  await code('E').click()
  await layer('Fn').click()
  await code('R').click()
  await expect(code('R')).toHaveAttribute('aria-pressed', 'true')
  await layer('Main').click()
  await expect(code('E')).toHaveAttribute('aria-pressed', 'true')
})
