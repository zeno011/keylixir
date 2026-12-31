import { expect, test, type TestApp } from './app'
import { plugWhole } from './whole'

const caption = (app: TestApp, id: string) => app.page.locator(`[data-key="${id}"] .caption`)
const undo = (app: TestApp) => app.page.getByRole('button', { name: 'Undo', exact: true })
const redo = (app: TestApp) => app.page.getByRole('button', { name: 'Redo', exact: true })
const point = (app: TestApp) => app.page.getByRole('textbox', { name: /^Actuation/ })
/** What the simulated keyboard holds for the point of a key, in mm. */
const held = (app: TestApp, id: string) => app.page.evaluate((id) => {
  const { keyboard } = window as unknown as { keyboard: { store: Map<string, number[]> } }
  const perf = keyboard.store.get(`0:perf:${id.replace('-', ':')}`)
  return perf ? (perf[1] | (perf[2] << 8)) / 1000 : null
}, id)

test('one gesture on several keys is undone and redone at once, down to the keyboard', async ({ app }) => {
  const { page } = app
  await plugWhole(app, [0, 0, 2, 0])
  await app.open('Sensitivity')
  await expect(undo(app)).toBeDisabled()
  const start = await caption(app, '3-1').textContent()
  await page.locator('[data-key="3-1"]').click()
  await page.locator('[data-key="3-3"]').click()
  await point(app).fill('2.5')
  // In the field, the shortcut belongs to what is being typed.
  await page.keyboard.press('Control+z')
  await point(app).fill('2.5')
  await point(app).press('Enter')
  await expect(caption(app, '3-3')).toHaveText('2.5')
  expect(await held(app, '3-1')).toBe(2.5)

  await undo(app).click()
  await expect(page.getByText('Undone: Sensitivity')).toBeVisible()
  await expect(caption(app, '3-1')).toHaveText(start!)
  await expect(caption(app, '3-3')).toHaveText(start!)
  expect(await held(app, '3-1')).toBe(Number(start))
  await expect(undo(app)).toBeDisabled()
  await page.keyboard.press('Control+y')
  await expect(caption(app, '3-1')).toHaveText('2.5')
  await expect(redo(app)).toBeDisabled()
  await page.keyboard.press('Control+z')
  await expect(caption(app, '3-1')).toHaveText(start!)
})

test('the actions of the keys are undone too, also after restoring them all, but not on another profile', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  const q = page.locator('[data-key="3-1"]')
  const name = await q.getAttribute('title')
  const change = async () => {
    await q.click()
    await page.getByRole('searchbox').or(page.getByPlaceholder('Search for a key')).first().fill('F9')
    await page.getByRole('button', { name: 'F9', exact: true }).last().click()
    await expect(q).not.toHaveAttribute('title', name!)
  }
  await change()
  const changed = await q.getAttribute('title')
  // The search field has the focus: the shortcut is for the page only once out of it.
  await undo(app).click()
  await expect(q).toHaveAttribute('title', name!)
  await redo(app).click()
  await expect(q).toHaveAttribute('title', changed!)

  await q.click()
  await page.getByRole('button', { name: 'Restore the factory keys' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('Factory keys restored')).toBeVisible()
  await expect(q).toHaveAttribute('title', name!)
  await undo(app).click()
  await expect(q).toHaveAttribute('title', changed!)

  await app.activeProfile().selectOption('1')
  await expect(undo(app)).toBeDisabled()
  await expect(redo(app)).toBeDisabled()
})
