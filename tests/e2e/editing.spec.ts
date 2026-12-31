import { expect, test } from './app'
import { plug, TWO_KEYS, writes } from './keyboard'

test('a key gets another action, and keeps it after a profile change', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  const key = page.locator('[data-key="2-1"]')
  await key.click()
  await page.getByRole('searchbox').fill('mute')
  await page.getByRole('button', { name: 'Mute', exact: true }).click()
  await expect(page.getByText('Key changed: Mute')).toBeVisible()
  await expect(key).toContainText('Mute')
  await app.activeProfile().selectOption('1')
  await expect(key).toContainText('A')
  await app.activeProfile().selectOption('0')
  await expect(key).toContainText('Mute')
})

test('only what this keyboard can do is offered to a key', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  await page.locator('[data-key="2-1"]').click()
  const codes = page.locator('.codes button')
  const names = async (search: string) => {
    await page.getByRole('searchbox').fill(search)
    return codes.allTextContents()
  }
  expect(await names('macro')).toEqual(['Macro 1', 'Macro 2', 'Macro 3', 'Macro 4'])
  for (const gone of ['Transparent', 'Calibrate', 'Lock Win', 'Mac mode', 'Mission']) expect(await names(gone), gone).toEqual([])
  expect(await names('task')).toEqual(['Task view', 'Task Manager'])
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: 'Layers', exact: true }).click()
  await expect(page.getByText('The key does nothing on this layer.')).toBeVisible()
  await expect(page.getByText('The key does the same as on the layer below.')).toBeHidden()
  await page.getByRole('button', { name: 'Fn', exact: true }).first().click()
  await expect(page.getByText('The key does the same as on the layer below.')).toBeVisible()
  expect(await names('Transparent')).toEqual(['Transparent'])
})

test('on Fn2, a transparent key shows its action of the Fn layer', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  const key = page.locator('[data-key="2-1"]')
  const layer = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
  await key.click()
  await layer('Fn')
  await page.getByRole('searchbox').fill('mute')
  await page.getByRole('button', { name: 'Mute', exact: true }).click()
  await expect(key).toContainText('Mute')
  await layer('Fn2')
  await expect(key).toContainText('Mute')
  await layer('Main')
  await expect(key).toContainText('A')
})

test('the factory reset is only given to a key after a confirmation', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  const key = page.locator('[data-key="2-1"]')
  await key.click()
  await page.getByRole('searchbox').fill('factory')
  const reset = page.getByRole('button', { name: 'Factory reset', exact: true })
  await reset.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('erase every profile')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(key).toContainText('A')
  await reset.click()
  await dialog.getByRole('button', { name: 'Use it anyway' }).click()
  await expect(key).toContainText('Factory reset')
})

test('a key with a macro that the keyboard does not have says so, until it gets another action', async ({ app }) => {
  const { page } = app
  // Macro 14 on Q. This keyboard says that it has three macros.
  await plug(app, [0, 0, 2, 0], { replies: { ...TWO_KEYS, '3,1,0,3': [3, 1, 0, 3, 0, 0, 0x0d, 0xf5, 0, 0, 7, 0], '2,14,0,0': [2, 14, 0, 3, 112, 0] } })
  await app.open('Key map')
  const key = page.locator('[data-key="3-1"]')
  await expect(key).toContainText('Macro 14')
  await key.click()
  const warning = page.getByText('This keyboard only has 3 macros: choose another action.')
  await expect(warning).toBeVisible()
  await page.getByRole('searchbox').fill('mute')
  await page.getByRole('button', { name: 'Mute', exact: true }).click()
  await expect(key).toContainText('Mute')
  await expect(warning).toBeHidden()
})

test('Rapid Trigger is set on several keys at once', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'ZQSD' }).click()
  await expect(page.getByText('4 keys selected')).toBeVisible()
  await page.getByRole('switch', { name: 'Rapid Trigger' }).click()
  await expect(page.locator('.board .caption', { hasText: 'RT ' })).toHaveCount(4)
})

test('sliding over the keys selects them, or removes them when it starts on a selected one', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const on = page.locator('.board [aria-pressed="true"]')
  const centre = async (id: string) => {
    const b = (await page.locator(`[data-key="${id}"]`).boundingBox())!
    return [b.x + b.width / 2, b.y + b.height / 2] as const
  }
  const slide = async (from: string, to: string) => {
    await page.mouse.move(...(await centre(from)))
    await page.mouse.down()
    // In one jump, like a fast hand.
    await page.mouse.move(...(await centre(to)))
    await page.mouse.up()
  }
  await slide('3-1', '3-8')
  await expect(on).toHaveCount(8)
  // Not after the button is released.
  await page.mouse.move(...(await centre('3-10')))
  await expect(on).toHaveCount(8)
  // It starts on a free key: the selected ones on its way stay.
  await slide('3-10', '3-7')
  await expect(on).toHaveCount(10)
  // It starts on a selected key: the free ones on its way stay free.
  await slide('3-9', '3-11')
  await expect(on).toHaveCount(8)
  // One click, one change; the keyboard still works.
  await page.locator('[data-key="3-1"]').click()
  await expect(on).toHaveCount(7)
  await page.locator('[data-key="3-1"]').press('Enter')
  await expect(on).toHaveCount(8)
})

test('a value being typed goes to the keys selected until then, not to the next one', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const caption = (id: string) => page.locator(`[data-key="${id}"] .caption`)
  await page.locator('[data-key="3-1"]').click()
  await page.getByRole('textbox', { name: /^Actuation/ }).fill('0.5')
  await page.locator('[data-key="3-3"]').click()
  await expect(caption('3-1')).toHaveText('0.5')
  await expect(page.getByText('Mixed: 0.5 to 1.2 mm')).toBeVisible()
  await expect(caption('3-3')).toHaveText('1.2')
})

test('keys with different values say so, and take the value given, even the one of the last key', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const key = (id: string) => page.locator(`[data-key="${id}"]`)
  const caption = (id: string) => key(id).locator('.caption')
  const point = page.getByRole('textbox', { name: /^Actuation/ })
  const thumb = page.getByRole('slider', { name: /^Actuation/ })
  await key('3-1').click()
  await point.fill('0.5')
  await point.press('Enter')
  await expect(caption('3-1')).toHaveText('0.5')
  await key('3-3').click()
  await expect(page.getByText('Mixed: 0.5 to 1.2 mm')).toBeVisible()
  await expect(point).toHaveValue('')
  await expect(thumb).toHaveAttribute('aria-valuetext', 'Mixed: 0.5 to 1.2 mm')
  // Going through the controls without giving a value changes nothing.
  await point.focus()
  await point.press('Enter')
  await point.blur()
  await thumb.focus()
  await thumb.blur()
  await page.waitForTimeout(300)
  await expect(caption('3-1')).toHaveText('0.5')
  await expect(caption('3-3')).toHaveText('1.2')
  // The value that the last key already has.
  await point.fill('1.2')
  await point.press('Enter')
  await expect(caption('3-1')).toHaveText('1.2')
  await expect(page.getByText(/^Mixed/)).toHaveCount(0)
  await expect(point).toHaveValue('1.2')
})

test('Rapid Trigger on a part of the keys is shown as mixed, then turned on for all', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  await page.locator('[data-key="3-1"]').click()
  await page.getByRole('switch', { name: 'Rapid Trigger' }).click()
  await expect(page.locator('.board .caption', { hasText: 'RT ' })).toHaveCount(1)
  await page.locator('[data-key="3-3"]').click()
  const mixed = page.getByRole('checkbox', { name: 'Rapid Trigger' })
  await expect(mixed).toBeChecked({ indeterminate: true })
  // The dead zones do not depend on it.
  await expect(page.locator('.slider')).toHaveCount(2)
  await mixed.click()
  await expect(page.locator('.board .caption', { hasText: 'RT ' })).toHaveCount(2)
  await expect(page.getByRole('switch', { name: 'Rapid Trigger' })).toBeChecked()
  await expect(page.locator('.slider')).toHaveCount(5)
})

test('only the keys whose sensitivity changes are written', async ({ app }) => {
  const { page } = app
  const perf = (press: number) => [0, press & 255, press >> 8, press & 255, press >> 8, 88, 2, 44, 1, 44, 1, 100, 0, 100, 0, 0, 1, 0, 0, 72, 13]
  await plug(app, [0, 0, 2, 0], { replies: { ...TWO_KEYS, '4,1,3,1': [4, 1, 3, 1, ...perf(500)], '4,1,3,3': [4, 1, 3, 3, ...perf(1200)] } })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await expect(page.getByText('Mixed: 0.5 to 1.2 mm')).toBeVisible()
  const point = page.getByRole('textbox', { name: /^Actuation/ })
  await point.fill('1.2')
  await point.press('Enter')
  await expect(page.getByText(/^Mixed/)).toHaveCount(0)
  expect((await writes(app)).map((w) => w.slice(0, 4))).toEqual([[4, 2, 3, 1]])
})

test('an advanced function is saved on a pair of keys, then removed', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await page.locator('[data-key="3-3"]').click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.board .caption', { hasText: 'SOCD' })).toHaveCount(2)
  await page.getByRole('button', { name: 'Remove the function' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect(page.locator('.board .caption', { hasText: 'SOCD' })).toHaveCount(0)
})

test('a macro is written by hand and kept', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  await page.getByRole('button', { name: 'Save to the keyboard' }).click()
  await expect(page.getByText('Macro saved')).toBeVisible()
  await app.open('Lighting')
  await app.open('Macros')
  await expect(page.getByText('2 of 112 actions used')).toBeVisible()
})

test('a number changes with its small arrows, and a step of an advanced function with its box', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  const delay = page.locator('.actions-list input[type=number]').first()
  const before = Number(await delay.inputValue())
  // The page slides a little while it opens: its arrows are measured once it is in place.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === 'settle').map((a) => a.finished)))
  const { x, y, width, height } = (await delay.boundingBox())!
  await page.mouse.click(x + width - 6, y + height / 2 - 6)
  await expect(delay).toHaveValue(String(before + 1))
  await page.mouse.click(x + width - 6, y + height / 2 + 6)
  await expect(delay).toHaveValue(String(before))

  await app.open('Advanced')
  // The macro is not saved.
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click()
  await page.getByRole('button', { name: /DKS/ }).click()
  await page.locator('[data-key="3-1"]').click()
  const step = page.locator('.check').first()
  await step.click()
  await expect(step.getByRole('checkbox')).toBeChecked()
})

test('sensitivity asks for a key before it shows anything to set', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const ask = page.getByText('Select one or more keys.')
  await expect(ask).toHaveCount(1)
  await expect(page.locator('.slider')).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Rapid Trigger' })).toHaveCount(0)
  await page.getByRole('switch', { name: 'Show on the keyboard' }).click()
  await expect(page.locator('[data-key="3-1"] .caption')).toContainText('/')
  await page.locator('[data-key="3-1"]').click()
  await expect(ask).toHaveCount(0)
  await expect(page.locator('.slider')).toHaveCount(3)
  await expect(page.getByRole('textbox', { name: /^Actuation/ })).toHaveValue(/^\d/)
  await page.getByRole('button', { name: 'None', exact: true }).click()
  await expect(ask).toBeVisible()
})

test('the right button of the mouse selects nothing on the sensitivity page', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const key = (n: number) => page.locator(`[data-key="3-${n}"]`)
  await key(1).click()
  await key(2).click({ button: 'right' })
  await key(3).hover()
  await page.mouse.down({ button: 'right' })
  await key(5).hover()
  await page.mouse.up({ button: 'right' })
  await expect(page.locator('.board [data-key][aria-pressed="true"]')).toHaveCount(1)
})
