import { expect, test, type TestApp } from './app'
import { plugWhole } from './whole'

const FIRMWARE = [0, 0, 2, 0]
const button = (app: TestApp, name: string) => app.page.getByRole('button', { name, exact: true })
const dialog = (app: TestApp) => app.page.getByRole('dialog')
/** What the simulated keyboard holds, in its first profile. */
const held = (app: TestApp, key: string) => app.page.evaluate((k) =>
  (window as unknown as { keyboard: { store: Map<string, number[]> } }).keyboard.store.get(`0:${k}`), key)

test.describe('macros', () => {
  const rows = (app: TestApp) => app.page.locator('.actions-list > li')
  /** What each action shows: its way, its key and its delay. */
  const actions = async (app: TestApp) => rows(app).evaluateAll((all) => all.map((li) =>
    [...[...li.querySelectorAll('button')].slice(0, 2).map((b) => b.textContent), li.querySelector('input')!.value].join(' ')))
  /** Reads the macros again: the page keeps nothing once it is left. */
  const reopen = async (app: TestApp) => {
    await app.open('Settings')
    await app.open('Macros')
  }

  test.beforeEach(async ({ app }) => {
    await app.connect()
    await app.open('Macros')
    await button(app, 'Add a key').click()
    await rows(app).first().getByRole('spinbutton').fill('35')
    await button(app, 'Save to the keyboard').click()
    await expect(app.page.getByText('Macro saved')).toBeVisible()
  })

  test('an action is moved, given another key and deleted, and the keyboard keeps the result', async ({ app }) => {
    expect(await actions(app)).toEqual(['↓ Press Q 35', '↑ Release Q 20'])
    await expect(rows(app).first().getByRole('button', { name: 'Move up' })).toBeDisabled()
    await expect(rows(app).last().getByRole('button', { name: 'Move down' })).toBeDisabled()
    await rows(app).first().getByRole('button', { name: 'Move down' }).click()
    expect(await actions(app)).toEqual(['↑ Release Q 20', '↓ Press Q 35'])
    await rows(app).last().getByRole('button', { name: 'Move up' }).click()
    expect(await actions(app)).toEqual(['↓ Press Q 35', '↑ Release Q 20'])
    await rows(app).first().getByRole('button', { name: 'Move down' }).click()
    await rows(app).last().getByRole('button', { name: 'Q', exact: true }).click()
    await rows(app).last().getByRole('searchbox').fill('f12')
    await rows(app).last().locator('.codes').getByRole('button', { name: 'F12', exact: true }).click()
    await button(app, 'Save to the keyboard').click()
    await reopen(app)
    await expect.poll(() => actions(app)).toEqual(['↑ Release Q 20', '↓ Press F12 35'])
    await rows(app).first().getByRole('button', { name: 'Delete' }).click()
    await button(app, 'Save to the keyboard').click()
    await reopen(app)
    await expect.poll(() => actions(app)).toEqual(['↓ Press F12 35'])
  })

  test('the same delay is given to every action', async ({ app }) => {
    await app.page.getByLabel('Same delay everywhere').fill('50')
    await button(app, 'Apply').click()
    expect(await actions(app)).toEqual(['↓ Press Q 50', '↑ Release Q 50'])
  })

  test('a macro is cleared after a confirmation, and the others stay', async ({ app }) => {
    const { page } = app
    await page.getByRole('button', { name: /^Macro 2/ }).click()
    await button(app, 'Add a key').click()
    await button(app, 'Save to the keyboard').click()
    await expect(page.getByText('4 of 112 actions used')).toBeVisible()
    await button(app, 'Clear').click()
    await expect(dialog(app)).toContainText('Clear macro 2?')
    await dialog(app).getByRole('button', { name: 'Cancel' }).click()
    await expect(rows(app)).toHaveCount(2)
    await button(app, 'Clear').click()
    await dialog(app).getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(page.getByText('Macro cleared')).toBeVisible()
    await reopen(app)
    await expect(page.getByText('2 of 112 actions used')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Macro 1/ })).toContainText('2 actions')
    await expect(page.getByRole('button', { name: /^Macro 2/ })).toContainText('Empty')
  })

  test('more actions than the keyboard can hold are not saved', async ({ app }) => {
    const { page } = app
    while (await rows(app).count() <= 112) await button(app, 'Add a key').click()
    await expect(page.getByText('The macro memory is full.')).toBeVisible()
    await expect(button(app, 'Save to the keyboard')).toBeDisabled()
    while (await rows(app).count() > 112) await rows(app).last().getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText('112 of 112 actions used')).toBeVisible()
    await expect(button(app, 'Save to the keyboard')).toBeEnabled()
  })
})

test('the keys pressed during the test of the travel do nothing else', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Calibration')
  await button(app, 'Test the travel').click()
  await button(app, 'Start the test').click()
  const finish = button(app, 'Finish')
  await expect(finish).toBeFocused()
  // Enter held down repeats, and Space presses a button when it is released.
  for (const key of ['Enter', 'Enter', 'Enter']) {
    await page.keyboard.down(key)
    await expect(finish).toBeVisible()
  }
  await page.keyboard.up('Enter')
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await expect(finish).toBeFocused()
  await finish.click()
  // The keyboard works as before once it is over.
  await expect(button(app, 'Start the test')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(finish).toBeVisible()
})

test('the travel of the keys is measured without opening a calibration, until it is stopped', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.open('Calibration')
  const commands = (sub: number) => page.evaluate((s) =>
    (window as unknown as { keyboard: { sent: Uint8Array[] } }).keyboard.sent.filter((d) => (s === 6 ? d[0] === 2 : d[0] === 4) && d[1] === s).length, sub)
  const before = await commands(6)
  await button(app, 'Test the travel').click()
  await expect(page.getByText('press keys to see their travel')).toBeVisible()
  await button(app, 'Start the test').click()
  // The simulated keyboard pretends that the keys of the fourth row are being pressed.
  const caption = page.locator('[data-key="3-1"] .caption')
  await expect.poll(async () => Number(await caption.textContent())).toBeGreaterThan(1)
  await expect(page.locator('[data-key="2-1"] .caption')).toHaveText('0.00')
  const peak = page.locator('.live .big')
  await expect.poll(async () => parseFloat((await peak.textContent())!)).toBeGreaterThan(3)
  expect(await commands(6)).toBe(before)
  await button(app, 'Finish').click()
  await expect(button(app, 'Start the test')).toBeVisible()
  await page.waitForTimeout(300)
  const reads = await commands(3)
  await page.waitForTimeout(300)
  expect(await commands(3)).toBe(reads)
  // The deepest travel stays on screen, until the measurement changes.
  await expect(peak).toBeVisible()
  await button(app, 'Calibrate').click()
  await expect(peak).toHaveCount(0)
})

test('a saved profile is updated with the active one, after a confirmation, and keeps its name', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await button(app, 'Save the active profile').click()
  const field = page.getByRole('textbox', { name: 'Name of saved profile “Profile 1”' })
  await field.fill('Mine')
  await field.press('Enter')
  const saved = () => page.evaluate(async () => {
    const { library } = (window as unknown as { desktop: { library: { list(): Promise<{ profiles: { id: string; name: string }[] } | { id: string; name: string }[]>; read(id: string): Promise<string> } } }).desktop
    const found = await library.list()
    const all = Array.isArray(found) ? found : found.profiles
    return { names: all.map((p) => p.name), code: JSON.parse(await library.read(all[0].id)).codes.WIN[0][2][1] as number }
  })
  await expect.poll(async () => (await saved()).names).toEqual(['Mine'])
  const { code } = await saved()
  await app.open('Key map')
  await page.locator('[data-key="2-1"]').click()
  await page.getByRole('searchbox').fill('mute')
  await button(app, 'Mute').click()
  await expect(page.locator('[data-key="2-1"]')).toContainText('Mute')
  await app.open('Profiles')
  const update = async () => {
    await button(app, 'More for “Mine”').click()
    await button(app, 'Replace with the active profile').click()
  }
  await update()
  await expect(dialog(app)).toContainText('Replace “Mine”?')
  await dialog(app).getByRole('button', { name: 'Cancel' }).click()
  expect(await saved()).toEqual({ names: ['Mine'], code })
  await update()
  await dialog(app).getByRole('button', { name: 'Replace', exact: true }).click()
  await expect.poll(saved).toEqual({ names: ['Mine'], code: 8418 })
})

test('a game is found by its .exe file, and nothing is added when the choice is cancelled', async ({ app }) => {
  const { page } = app
  /** Takes the place of the Windows dialog, which a test cannot click. */
  const answer = (...filePaths: string[]) => app.electron.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = (async () => ({ canceled: !paths.length, filePaths: paths })) as typeof dialog.showOpenDialog
  }, filePaths)
  await app.connect()
  await app.open('Profiles')
  await button(app, 'Add a game').click()
  await answer()
  await button(app, 'Find the .exe file…').click()
  await expect(button(app, 'Find the .exe file…')).toBeVisible()
  await expect(page.getByRole('combobox', { name: /^Profile for/ })).toHaveCount(0)
  await answer('C:\\Games\\My Game\\Shooter.EXE')
  await button(app, 'Find the .exe file…').click()
  await expect(page.getByRole('combobox', { name: 'Profile for Shooter' })).toBeVisible()
  await expect(button(app, 'Find the .exe file…')).toHaveCount(0)
  // Recognised once it runs, whatever the case of its name.
  await page.getByRole('combobox', { name: 'Profile for Shooter' }).selectOption({ label: 'Profile 3' })
  await app.programs('>shooter.exe')
  await expect(app.activeProfile()).toHaveValue('2')
})

test('the action of an advanced function is chosen, written and removed from its place', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.open('Advanced')
  await page.locator('.list').getByRole('button', { name: /MT$/ }).click()
  await page.locator('[data-key="3-1"]').click()
  const slots = page.locator('.slots .slot')
  await expect(slots).toHaveCount(2)
  await slots.nth(1).click()
  await expect(slots.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('searchbox').fill('f12')
  await page.locator('.codes').getByRole('button', { name: 'F12', exact: true }).click()
  await expect(slots.nth(1)).toContainText('F12')
  await expect(slots.nth(0)).toContainText('Q')
  await button(app, 'Save').click()
  await expect.poll(async () => (await held(app, 'adv:3:1'))?.includes(69)).toBe(true)
  // Read again from the keyboard.
  await page.reload()
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await expect(slots.nth(1)).toContainText('F12')
  await page.locator('.slots').getByRole('button', { name: 'Clear', exact: true }).last().click()
  await expect(slots.nth(1)).not.toContainText('F12')
})

test('the lighting timeout and the phantom press protection are written, and read again', async ({ app }) => {
  const { page } = app
  await plugWhole(app, FIRMWARE)
  await app.open('Settings')
  const sleep = page.getByRole('combobox', { name: 'Turn the lighting off after' })
  const ghost = page.getByRole('switch', { name: 'Phantom press protection' })
  await sleep.selectOption({ label: 'Never' })
  await expect.poll(() => held(app, 'sleep')).toEqual([0, 0])
  const on = await ghost.isChecked()
  await ghost.click()
  await expect.poll(() => held(app, 'shake')).toEqual([on ? 0 : 1])
  // The whole keyboard is read again.
  await app.activeProfile().selectOption('1')
  await app.activeProfile().selectOption('0')
  await expect(app.activeProfile()).toBeEnabled()
  await expect(sleep).toHaveValue('0')
  await expect(ghost).toBeChecked({ checked: !on })
})

test('a layer key asks before it erases the actions of the layers above', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Key map')
  const key = page.locator('[data-key="2-1"]')
  const layer = (name: string) => button(app, name).first().click()
  const give = async (search: string, name: string) => {
    await page.getByRole('searchbox').fill(search)
    await page.locator('.codes').getByRole('button', { name, exact: true }).click()
  }
  await key.click()
  await layer('Fn')
  await give('mute', 'Mute')
  await expect(key).toContainText('Mute')
  await layer('Main')
  await give('fn2', 'Fn2')
  await expect(dialog(app)).toContainText('Use a layer key?')
  await dialog(app).getByRole('button', { name: 'Cancel' }).click()
  await expect(key).toContainText('A')
  await give('fn2', 'Fn2')
  await dialog(app).getByRole('button', { name: 'Continue' }).click()
  await expect(key).toContainText('Fn2')
  await layer('Fn')
  await expect(key).toContainText('Fn2')
  await expect(key).not.toContainText('Mute')
})
