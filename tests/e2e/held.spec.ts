import { expect, test } from './app'
import { plug, sent, TWO_KEYS } from './keyboard'

test('the profile only changes once the keys are released, and the app says what it waits for', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { replies: { ...TWO_KEYS, '2,3,0,0': [2, 3, 0, 2] } })
  await expect(app.activeProfile()).toBeVisible()
  const hold = (state: number) => page.evaluate((state) => {
    (window as unknown as { replies: Record<string, number[]> }).replies['4,3,3,3'] = [4, 3, 3, 3, 0, 0, state, 0]
  }, state)
  const changes = async () => (await sent(app)).filter((c) => c === '2,3,2').length
  await hold(2)
  await app.activeProfile().selectOption({ index: 1 })
  await expect(page.getByText('Release all the keys to continue…')).toBeVisible()
  expect(await changes()).toBe(0)
  await hold(0)
  await expect.poll(changes).toBe(1)
  await expect(page.getByText('Release all the keys to continue…')).toHaveCount(0)
})

test('a pair of keys is only removed once both are released: half of it never stays in the keyboard', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { replies: { ...TWO_KEYS, '6,1,3,1': [6, 1, 3, 1, 6, 3, 3, 4, 0, 7, 0, 0, 0, 1], '6,1,3,3': [6, 1, 3, 3, 6, 3, 1, 7, 0, 4, 0, 0, 0, 2] } })
  await app.open('Advanced')
  const pair = page.locator('.board .caption', { hasText: 'SOCD' })
  await expect(pair).toHaveCount(2)
  // The second key that is written is the one held.
  const hold = (state: number) => page.evaluate((state) => {
    (window as unknown as { replies: Record<string, number[]> }).replies['4,3,3,3'] = [4, 3, 3, 3, 0, 0, 0, 0, 0, 0, state, 0]
  }, state)
  const removals = async () => (await sent(app)).filter((c) => c === '6,2,3').length
  await hold(2)
  await page.locator('[data-key="3-1"]').click()
  await page.getByRole('button', { name: 'Remove the function' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Release all the keys to continue…')).toBeVisible()
  expect(await removals()).toBe(0)
  await hold(0)
  await expect(pair).toHaveCount(0)
  expect(await removals()).toBe(2)
})
