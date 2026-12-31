import { expect, test } from './app'
import { overflow, shrink } from './window'

test('each advanced function has its lesson, which follows the settings being made', async ({ app }) => {
  const { page } = app
  await shrink(app)
  await app.connect()
  await app.open('Advanced')
  const sent = page.locator('.output')
  // The lesson waits under its title, and stays open from one function to the next.
  await expect(sent.first()).toBeHidden()
  await page.getByText('How it works').click()
  for (const [kind, count] of [['RS', 2], ['DKS', 4], ['MPT', 3], ['MT', 2], ['TGL', 1], ['END', 2], ['SOCD', 2]] as const) {
    await page.locator('.list').getByRole('button', { name: new RegExp(`${kind}$`) }).click()
    await expect(sent).toHaveCount(count)
    // Out of the screen, the lesson stops.
    await sent.first().scrollIntoViewIfNeeded()
    await expect(page.locator('.output.on').first()).toBeVisible()
    expect(await overflow(app), kind).toBeLessThanOrEqual(0)
  }
  await page.getByText('Games concerned (4)').click()
  await expect(page.locator('.rules li').filter({ hasText: 'Valve’s official servers' })).toContainText('Forbidden')
  expect(await overflow(app), 'games').toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Neutral', exact: true }).click()
  await expect(page.getByText('Both held: neither is sent.')).toBeVisible()
  for (const id of ['3-1', '3-3']) await page.locator(`[data-key="${id}"]`).click()
  // The lesson opened before stays open while the function is set.
  await expect(page.getByText('Both held: the last one pressed wins.')).toBeVisible()
  await page.getByRole('button', { name: 'Key B', exact: true }).last().click()
  await expect(page.getByText('Both held: key B always wins.')).toBeVisible()
})

test('the layers have their lesson, with and without a selected key', async ({ app }) => {
  const { page } = app
  await shrink(app)
  await app.connect()
  await app.open('Key map')
  await page.getByText('How the layers work').click()
  await expect(page.locator('.layer')).toHaveCount(2)
  await page.locator('[data-key="3-1"]').click()
  await expect(page.locator('.layer')).toHaveCount(0)
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(page.locator('.layer')).toHaveCount(2)
  await expect(page.locator('.layer').first()).toBeHidden()
  await page.getByText('How the layers work').click()
  await page.locator('.layer').first().scrollIntoViewIfNeeded()
  await expect(page.locator('.output.on:not(.layer)')).toHaveText('F1')
  // The choices of the lesson only change the lesson.
  await page.locator('.lesson').getByRole('button', { name: 'None', exact: true }).click()
  await expect(page.getByText('F1 with Fn: nothing is sent.')).toBeVisible()
  await expect(page.locator('[data-key="3-1"]')).toContainText('Q')
  expect(await overflow(app)).toBeLessThanOrEqual(0)
})

test('the lesson on the sensitivity follows the settings of the key', async ({ app }) => {
  const { page } = app
  await shrink(app)
  await app.connect()
  await app.open('Sensitivity')
  await page.getByText('How it works').click()
  const lesson = page.locator('.lesson')
  await expect(lesson.getByRole('button', { name: 'Actuation point' })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-key="3-1"]').click()
  const point = page.getByLabel('Actuation point, mm')
  await point.fill('2.5')
  await point.press('Enter')
  await expect(lesson).toContainText('reached (2.5 mm)')
  // The keyboard lets go of the key at the same depth, whatever it is told: no other setting is offered.
  await expect(lesson).toContainText('above the actuation point (2.5 mm)')
  await expect(page.locator('.two > div').first().getByRole('slider')).toHaveCount(1)
  await page.getByRole('switch', { name: 'Rapid Trigger' }).click()
  await expect(lesson.getByRole('button', { name: 'Rapid Trigger' })).toHaveAttribute('aria-pressed', 'true')
  await lesson.getByRole('button', { name: 'Dead zones' }).click()
  await expect(page.locator('.zone')).toHaveCount(2)
  expect(await overflow(app)).toBeLessThanOrEqual(0)
})

test('the lesson on the macros follows the trigger', async ({ app }) => {
  const { page } = app
  await shrink(app)
  await app.connect()
  await app.open('Macros')
  await page.getByText('How this trigger works').click()
  await expect(page.locator('.output')).toHaveText(['A', 'B', 'C'])
  await page.getByLabel('Trigger', { exact: true }).selectOption('4')
  await expect(page.getByText('Key released: the macro stops at once.')).toBeVisible()
  await expect(page.locator('.output.on').first()).toBeVisible()
  expect(await overflow(app)).toBeLessThanOrEqual(0)
})
