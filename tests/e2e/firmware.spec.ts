import { expect, test } from './app'
import { TWO_KEYS, plug, sent } from './keyboard'

for (const [what, firmware] of [['newer', [0, 0, 3, 0]], ['older', [0, 0, 1, 0]]] as const)
  test(`a ${what} firmware only receives the reading of its version`, async ({ app }) => {
    const { page } = app
    await plug(app, [...firmware])
    const refusal = page.getByRole('alert')
    await expect(refusal).toContainText(`firmware ${firmware.join('.')}, board 00390025`)
    await page.getByRole('button', { name: 'Connect the keyboard' }).click()
    await expect.poll(() => sent(app)).toEqual(['1,2,0', '1,2,0'])
    await expect(refusal).toContainText('wrote nothing')
    // Nothing more comes later either.
    await page.waitForTimeout(500)
    expect(await sent(app)).toEqual(['1,2,0', '1,2,0'])
    await expect(page.getByRole('navigation')).toHaveCount(0)
  })

test('unplugging during the reading stops it at once, and plugging in again starts over', async ({ app }) => {
  const { page } = app
  // The reading of the keys gets no answer.
  await plug(app, [0, 0, 2, 0], { silent: '3,5,0' })
  await expect.poll(() => sent(app)).toContain('3,5,0')
  const count = (await sent(app)).filter((c) => c === '1,2,0').length
  // Both in the same task, before the first attempt of the reading times out.
  await page.evaluate(async () => {
    const { tell } = window as unknown as { tell: (type: string) => void }
    tell('disconnect')
    await new Promise((r) => setTimeout(r, 50))
  })
  await expect(page.getByRole('alert')).toHaveText('Keyboard unplugged.')
  await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled({ timeout: 500 })
  await page.evaluate(() => (window as unknown as { tell: (type: string) => void }).tell('connect'))
  await expect.poll(async () => (await sent(app)).filter((c) => c === '1,2,0').length).toBe(count + 1)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a key with an unknown priority prevents saving, and can be repaired from the app', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], {
    replies: {
      ...TWO_KEYS,
      '6,1,3,1': [6, 1, 3, 1, 6, 3, 3, 4, 0, 7, 0, 0, 0, 9],
      '6,1,3,3': [6, 1, 3, 3, 6, 3, 1, 7, 0, 4, 0, 0, 0, 1],
    },
  })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Profiles')
  const save = page.getByRole('button', { name: 'Save the active profile' })
  await save.click()
  await expect(page.getByText('the advanced function of Q has a setting that the app does not know')).toBeVisible()

  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await expect(page.getByText('The app does not know the priority of this key')).toBeVisible()
  const keep = page.getByRole('button', { name: 'Save', exact: true })
  await expect(keep).toBeDisabled()
  await page.getByRole('group', { name: 'Priority' }).getByRole('button', { name: 'Neutral' }).click()
  await keep.click()
  await expect(page.getByText('The app does not know the priority of this key')).toHaveCount(0)
  await app.open('Profiles')
  await save.click()
  await expect(page.getByText('Profile saved in the app')).toBeVisible()
})

test('a function that the app does not know is shown and kept, until the user removes it', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { replies: { ...TWO_KEYS, '6,1,3,1': [6, 1, 3, 1, 9, 1, 2, 3] } })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Profiles')
  const save = page.getByRole('button', { name: 'Save the active profile' })
  await save.click()
  await expect(page.getByText('does not know the advanced function of Q')).toBeVisible()

  await app.open('Key map')
  const key = page.locator('[data-key="3-1"]')
  await expect(key.locator('.caption')).toHaveText('?')
  await key.click()
  await page.getByRole('button', { name: 'See this function' }).click()
  const text = page.getByText('The app does not know the function of this key')
  await expect(text).toBeVisible()
  await expect(page.getByText('Select the second key.')).toHaveCount(0)
  // No other function can take its place.
  const keep = page.getByRole('button', { name: 'Save', exact: true })
  for (const name of ['Tap or hold', 'Opposite keys']) {
    await page.getByRole('button', { name }).click()
    await expect(text).toBeVisible()
    await expect(keep).toHaveCount(0)
  }
  await page.locator('[data-key="3-3"]').click()
  await expect(text).toHaveCount(0)
  await expect(keep).toHaveCount(0)
  expect((await sent(app)).filter((c) => c.startsWith('6,2'))).toHaveLength(0)

  await key.click()
  await page.getByRole('button', { name: 'Remove the function' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('will not be able to put it back')
  await dialog.getByRole('button', { name: 'Remove' }).click()
  await expect(key.locator('.caption')).not.toHaveText('?')
  await app.open('Profiles')
  await save.click()
  await expect(page.getByText('Profile saved in the app')).toBeVisible()
})

test('a pair does not erase the unknown function of its other key', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], {
    replies: { ...TWO_KEYS, '6,1,3,1': [6, 1, 3, 1, 7, 3, 3, 4, 0, 7], '6,1,3,3': [6, 1, 3, 3, 9, 1, 2, 3] },
  })
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await expect(page.getByText('does not know the function of the other key of this pair')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Remove the function' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.locator('[data-key="3-1"] .caption')).not.toHaveText('RS')
  await expect(page.locator('[data-key="3-3"] .caption')).toHaveText('?')
  expect((await sent(app)).filter((c) => c.startsWith('6,2'))).toHaveLength(1)
})

test('the checked firmware connects', async ({ app }) => {
  await plug(app, [0, 0, 2, 0], { replies: TWO_KEYS })
  await expect(app.page.getByRole('navigation')).toBeVisible()
  // Connecting no longer writes a polling rate.
  expect(await sent(app)).not.toContain('2,5,2')
})
