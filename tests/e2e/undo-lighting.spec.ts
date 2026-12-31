import type { Locator } from '@playwright/test'
import { expect, test, type TestApp } from './app'
import { plug, TWO_KEYS } from './keyboard'
import { plugWhole } from './whole'

const FIRMWARE = [0, 0, 2, 0]
const undo = (app: TestApp) => app.page.getByRole('button', { name: 'Undo', exact: true })
const redo = (app: TestApp) => app.page.getByRole('button', { name: 'Redo', exact: true })
const key = (app: TestApp, n: number) => app.page.locator(`[data-key="3-${n}"]`)
async function brush(app: TestApp, colour: string) {
  await app.page.getByLabel('Brush colour').fill(colour)
  const paint = app.page.getByRole('button', { name: 'Paint', exact: true })
  if (await paint.getAttribute('aria-pressed') === 'false') await paint.click()
}
async function slide(from: Locator, to: Locator, button: 'left' | 'right' = 'left') {
  await from.hover()
  await from.page().mouse.down({ button })
  await to.hover()
  await from.page().mouse.up({ button })
}
/** Painted cells of a zone, as the simulated keyboard holds them. */
const held = (app: TestApp, zone = 0) => app.page.evaluate((zone) => {
  const { store } = (window as unknown as { keyboard: { store: Map<string, number[]> } }).keyboard
  return [...store].flatMap(([name, data]) => {
    const [, kind, area, part] = name.split(':')
    if (kind !== 'color' || Number(area) !== zone) return []
    return data.flatMap((v, i) => (i % 4 === 3 && v ? [(Number(part) - 3) * 15 + (i - 3) / 4] : []))
  }).length
}, zone)

test('a stroke is undone and redone at once, down to the keyboard, and what was erased comes back', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await expect(undo(app)).toBeDisabled()
  await brush(app, '#ff8800')
  const painted = page.locator('[data-key^="3-"][data-led="#ff8800"]')
  await slide(key(app, 1), key(app, 8))
  await expect(painted).toHaveCount(8)
  // Right after painting, the colour field or a key still has the focus.
  await page.keyboard.press('Control+z')
  await expect(page.getByText('Undone: Lighting')).toBeVisible()
  await expect(painted).toHaveCount(0)
  await expect.poll(() => held(app)).toBe(0)
  await expect(undo(app)).toBeDisabled()
  await redo(app).click()
  await expect(painted).toHaveCount(8)
  await expect.poll(() => held(app)).toBe(8)

  await slide(key(app, 3), key(app, 6), 'right')
  await expect(painted).toHaveCount(4)
  await key(app, 1).press('Delete')
  await expect(painted).toHaveCount(3)
  await page.getByRole('button', { name: 'Clear all', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(painted).toHaveCount(0)
  await expect(undo(app)).toBeEnabled()
  for (const left of [3, 4, 8, 0]) {
    await undo(app).click()
    await expect(painted).toHaveCount(left)
  }
  await expect.poll(() => held(app)).toBe(0)
})

test('several quick steps back are all made, also in the zone that is not on screen', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await page.getByRole('button', { name: 'Static', exact: true }).click()
  await brush(app, '#ff8800')
  await key(app, 1).click()
  await key(app, 3).click()
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await page.getByRole('button', { name: 'LED 3', exact: true }).click()
  await expect.poll(() => held(app, 1)).toBe(2)
  await app.open('Settings')
  await app.open('Lighting')
  await expect(undo(app)).toBeEnabled()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z')
  await expect(undo(app)).toBeDisabled()
  expect([await held(app), await held(app, 1)]).toEqual([0, 0])
  // The last step was on the keys: they are on screen, with their former effect.
  await expect(page.getByRole('button', { name: 'Keys', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Static', exact: true })).toHaveAttribute('aria-pressed', 'false')
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+y')
  await expect(redo(app)).toBeDisabled()
  expect([await held(app), await held(app, 1)]).toEqual([2, 2])
})

test('each page undoes its own changes, and another profile starts with none', async ({ app }) => {
  const { page } = app
  await app.connect()
  await brush(app, '#ff8800')
  await key(app, 1).click()
  await expect(undo(app)).toBeEnabled()
  await app.open('Key map')
  await expect(undo(app)).toBeDisabled()
  await page.keyboard.press('Control+z')
  await app.open('Lighting')
  await expect(key(app, 1)).toHaveAttribute('data-led', '#ff8800')
  await expect(undo(app)).toBeEnabled()
  await app.activeProfile().selectOption({ index: 1 })
  await expect(undo(app)).toBeDisabled()
})

test('lighting changed in another way since is left alone', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await brush(app, '#ff8800')
  await key(app, 1).click()
  await expect(undo(app)).toBeEnabled()
  // Without a word from the keyboard.
  await page.evaluate(() => {
    const { store } = (window as unknown as { keyboard: { store: Map<string, number[]> } }).keyboard
    for (const [name, data] of store) if (name.includes(':color:0:')) store.set(name, data.map((v, i) => (i % 4 === 0 && data[i + 3] ? 200 : v)))
  })
  await undo(app).click()
  await expect(page.getByText('This lighting was changed in another way since then.')).toBeVisible()
  await expect(undo(app)).toBeDisabled()
  expect(await held(app)).toBe(1)
})

test('a stroke whose writing failed cannot be undone, and the next one can', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { silent: '5,4,0', replies: { ...TWO_KEYS, '2,8,0,0': [2, 8, 0, 1, 0, 21, 6, 21] } })
  await brush(app, '#ff8800')
  await key(app, 1).click()
  await expect(key(app, 1)).not.toHaveAttribute('data-led', '#ff8800', { timeout: 10_000 })
  await expect(undo(app)).toBeDisabled()
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await page.evaluate(() => (window as unknown as { hush: Set<string> }).hush.clear())
  await key(app, 1).click()
  await expect(undo(app)).toBeEnabled()
})
