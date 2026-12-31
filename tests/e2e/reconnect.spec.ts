import { mkdir, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type TestApp } from './app'
import { TWO_KEYS, plug, sent, writes as written } from './keyboard'

const FIRMWARE = [0, 0, 2, 0]
const RATE = '2,5,2'
const writes = async (app: TestApp) => (await sent(app)).filter((c) => c === RATE).length

/** Chooses another polling rate, which makes the keyboard restart. */
async function changeRate(app: TestApp) {
  await expect(app.page.getByRole('navigation')).toBeVisible()
  await app.open('Settings')
  await app.page.getByLabel('Polling rate').selectOption('3')
}

for (const [name, productId] of [['the same identity', 0x3925], ['another identity of the list', 0x3926]] as const)
  test(`the app finds the keyboard again after a change of rate, under ${name}`, async ({ app }) => {
    const { page } = app
    await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, restart: { after: 1500, productId } })
    await changeRate(app)
    await expect(page.getByText('The keyboard is restarting to change its polling rate')).toBeVisible()
    await expect(page.getByRole('navigation')).toBeVisible()
    await expect(page.getByLabel('Polling rate')).toHaveValue('3')
    await expect(page.getByText('did not keep the polling rate')).toHaveCount(0)
    expect(await writes(app)).toBe(1)
  })

test('a keyboard that does not keep its new rate is reported once, and stays usable', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, restart: { after: 500, keeps: false } })
  await changeRate(app)
  const message = page.getByText('The keyboard did not keep the polling rate you chose.')
  await expect(message).toBeVisible()
  await expect(page.getByLabel('Polling rate')).toHaveValue('0')
  expect(await writes(app)).toBe(1)
  // Forgotten: the next connection says nothing more.
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(message).toHaveCount(0)
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await page.getByRole('button', { name: 'Connect the keyboard' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  await expect(page.getByLabel('Polling rate')).toHaveValue('0')
  await expect(message).toHaveCount(0)
})

for (const [name, restart] of [['does not come back', { after: null }], ['comes back as an unknown device', { after: 500, productId: 0x9999 }]] as const)
  test(`a keyboard that ${name} after a change of rate is reported`, async ({ app }) => {
    const { page } = app
    // The app waits 15 seconds for it: the clock of the page is moved instead.
    await page.clock.install()
    await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, restart })
    await changeRate(app)
    await expect(page.getByText('The keyboard is restarting to change its polling rate')).toBeVisible()
    // The rate has been written, and the keyboard has left.
    await expect.poll(() => page.evaluate(async () => (await navigator.hid.getDevices()).some((d) => d.productId === 0x3925))).toBe(false)
    await page.clock.fastForward(16_000)
    await expect(page.getByRole('alert')).toHaveText('The keyboard did not come back after restarting. Plug it in again.')
    await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled()
  })

test('a keyboard that comes back without giving its rate is not said to have refused the new one', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, restart: { after: 1500 } })
  await changeRate(app)
  await expect(page.getByText('The keyboard is restarting to change its polling rate')).toBeVisible()
  await page.evaluate(() => { (window as unknown as { hush: Set<string> }).hush.add('2,5,1') })
  // The page says it in the place of the setting, and only there.
  const missing = page.getByRole('group', { name: 'Polling rate' })
  await expect(missing).toContainText('The keyboard did not give this setting.')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.evaluate(() => { (window as unknown as { hush: Set<string> }).hush.clear() })
  await missing.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByLabel('Polling rate')).toHaveValue('3')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('the rate asked before a return that failed is forgotten, and not looked for in what is connected next', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, restart: { after: 1500 } })
  await changeRate(app)
  await expect(page.getByText('The keyboard is restarting to change its polling rate')).toBeVisible()
  // Its very first reading, once it is back.
  await page.evaluate(() => { (window as unknown as { hush: Set<string> }).hush.add('1,2,0') })
  await expect(page.getByRole('alert')).toHaveText('The keyboard did not answer command 1-2.')
  await page.getByRole('button', { name: 'Try without a keyboard' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  await expect(app.activeProfile()).toBeEnabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('the rates that an older version kept for each profile are forgotten, and never written', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { rates: '{"0":3,"1":2}', replies: { ...TWO_KEYS, '2,3,0,0': [2, 3, 0, 2], '2,3,1,0': [2, 3, 1, 0] } })
  await expect(app.activeProfile()).toHaveValue('0')
  expect(await page.evaluate(() => localStorage.getItem('keyz-rates'))).toBeNull()
  await page.evaluate(() => { (window as unknown as { replies: Record<string, number[]> }).replies['2,3,1,0'] = [2, 3, 1, 1] })
  await app.activeProfile().selectOption('1')
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(app.activeProfile()).toBeEnabled()
  expect(await writes(app)).toBe(0)
})

test('the app does not come back to a keyboard that the user leaves during its restart', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { silent: RATE, replies: { ...TWO_KEYS } })
  await changeRate(app)
  await expect.poll(async () => (await sent(app)).includes('2,5,2')).toBe(true)
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled({ timeout: 1000 })
  await expect(page.getByText('The keyboard is restarting')).toHaveCount(0)
  // The keyboard gave no answer: nothing says that the rate was kept.
  await expect(page.getByText('Setting saved')).toHaveCount(0)
  await page.evaluate(async () => {
    const { tell } = window as unknown as { tell: (type: string) => void }
    tell('disconnect')
    await new Promise((r) => { setTimeout(r, 500) })
    tell('connect')
  })
  await page.waitForTimeout(1500)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Connect the keyboard' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
})

/** Resets from the settings. `seen` then gives every text shown since, even for a moment. */
async function reset(app: TestApp) {
  const { page } = app
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Settings')
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => seen.push(document.body.innerText)).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await page.getByRole('button', { name: 'Restore factory settings' }).click()
  await page.getByRole('button', { name: 'Erase without saving' }).click()
}
const seen = (app: TestApp, text: string) => app.page.evaluate((t) => (window as unknown as { seen: string[] }).seen.some((s) => s.includes(t)), text)
const resets = async (app: TestApp) => (await sent(app)).filter((c) => c === '2,1,0').length

for (const [name, fake] of [['is unplugged during a factory reset', { unplugged: '2,1,0' }], ['does not answer the factory reset', { silent: '2,1,0' }]] as const)
  test(`a keyboard that ${name} is not reported as reset, and the message stays`, async ({ app }) => {
    const { page } = app
    await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, ...fake })
    await reset(app)
    const message = page.getByRole('alert')
    await expect(message).toHaveText('The keyboard did not confirm the reset: it may be incomplete. Connect it again and check your profiles.', { timeout: 10_000 })
    // Longer than the short messages at the bottom of the window.
    await page.waitForTimeout(8000)
    await expect(message).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled()
    expect(await seen(app, 'Keyboard reset.')).toBe(false)
    expect(await resets(app)).toBe(1)
  })

test('after a factory reset the keyboard is read again, also when it reports no change of profile', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS, '2,3,3,0': [2, 3, 3, 0, ...Buffer.from('Mine')] } })
  await expect(app.activeProfile()).toContainText('Mine')
  await page.evaluate(() => { (window as unknown as { replies: Record<string, number[]> }).replies['2,3,3,0'] = [2, 3, 3, 0, ...new TextEncoder().encode('Profile 1')] })
  await reset(app)
  await expect(page.getByText('Keyboard reset. Calibrate its keys again.')).toBeVisible()
  await expect(app.activeProfile()).toContainText('Profile 1')
  expect(await resets(app)).toBe(1)
})

test('a profile changed with Fn is shown, also when the keyboard sends its gamepad state instead of the profile', async ({ app }) => {
  const { page } = app
  const names = Object.fromEntries(['One', 'Two'].map((name, i) => [`2,3,3,${i}`, [2, 3, 3, i, ...Buffer.from(name)]]))
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS, ...names, '2,3,0,0': [2, 3, 0, 2], '2,3,1,0': [2, 3, 1, 0] } })
  await expect(app.activeProfile()).toHaveValue('0')
  const press = (profile: number, ...report: number[]) => page.evaluate(([i, bytes]) => {
    const w = window as unknown as { replies: Record<string, number[]>; report: (...bytes: number[]) => void }
    w.replies['2,3,1,0'] = [2, 3, 1, i]
    w.report(...bytes)
  }, [profile, report] as const)
  await press(1, 16, 1, 3, 0)
  await expect(app.activeProfile()).toHaveValue('1')
  await press(0, 2, 3, 1, 0)
  await expect(app.activeProfile()).toHaveValue('0')
  // The same message without a change reads nothing again.
  const count = async () => (await sent(app)).filter((c) => c === '2,3,0').length
  await expect(app.activeProfile()).toBeEnabled()
  const before = await count()
  await press(0, 16, 1, 3, 0)
  await page.waitForTimeout(400)
  expect(await count()).toBe(before)
})

test('a change of several keys stops when Fn changes the profile, and the calibration still ends', async ({ app }) => {
  const { page } = app
  // The page is blocked long enough for the field to lose the focus, as with a real keyboard.
  await plug(app, FIRMWARE, { late: 150, replies: TWO_PROFILES })
  await expect(app.activeProfile()).toHaveValue('0')
  /** Fn is pressed while the keyboard receives this command, once. */
  const pressDuring = (command: string, profile: number) => page.evaluate(([command, profile]) => {
    const w = window as unknown as { replies: Record<string, number[]>; report: (...bytes: number[]) => void }
    Object.defineProperty(w.replies, command, { configurable: true, get() {
      delete w.replies[command]
      w.replies['2,3,1,0'] = [2, 3, 1, profile]
      w.report(2, 3, 1, profile)
    } })
  }, [command, profile] as const)
  const count = async (command: string) => (await sent(app)).filter((c) => c === command).length
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await pressDuring('4,2,3,1', 1)
  const field = page.getByRole('textbox', { name: /^Actuation/ })
  await field.fill('1.5')
  await field.press('Enter')
  await expect(page.getByText('only a part was written, in the previous profile')).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('1')
  // The value typed is gone, since the keys no longer agreed: the field has nothing to send to the profile that came.
  await expect(field).toHaveValue('2')
  await field.focus()
  await field.blur()
  // The key already sent, and nothing in the profile that came.
  expect(await count('4,2,3') + await count('4,2,0')).toBe(1)

  await app.open('Calibration')
  await pressDuring('4,3,2,3', 0)
  await page.getByRole('button', { name: 'Start calibration' }).click()
  await expect(app.activeProfile()).toHaveValue('0')
  await expect.poll(() => count('2,6,1')).toBe(1)
})

/** Both keys act at 2 mm. */
const TWO_PROFILES = { ...TWO_KEYS, '4,1,3,1': [4, 1, 3, 1, 0, 208, 7, 208, 7], '4,1,3,3': [4, 1, 3, 3, 0, 208, 7, 208, 7], '2,3,0,0': [2, 3, 0, 2], '2,3,1,0': [2, 3, 1, 0] }

test('a value being typed is not written to the profile that Fn brings', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { late: 150, replies: TWO_PROFILES })
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  const field = page.getByRole('textbox', { name: /^Actuation/ })
  await expect(field).toHaveValue('2')
  await field.fill('1.5')
  await page.evaluate(() => {
    const w = window as unknown as { replies: Record<string, number[]>; report: (...bytes: number[]) => void }
    w.replies['2,3,1,0'] = [2, 3, 1, 1]
    w.report(2, 3, 1, 1)
  })
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(page.getByText('The profile changed in the meantime')).toBeVisible()
  // The value of the keyboard comes back: the next commit must not send it either.
  await expect(field).toHaveValue('2')
  await field.focus()
  await field.blur()
  expect(await written(app)).toEqual([])
  // What the user then changes there is written.
  await field.fill('1.2')
  await field.press('Enter')
  await expect.poll(async () => (await written(app)).length).toBe(2)
})

test('a page left on the former profile by a change without a word is read again', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: TWO_PROFILES })
  await app.open('Sensitivity')
  await page.getByRole('button', { name: 'All', exact: true }).click()
  // The first write fails: the app then reads the active profile, which has changed.
  await page.evaluate(() => {
    const { replies } = window as unknown as { replies: Record<string, number[]> }
    Object.defineProperty(replies, '4,2,3,1', { configurable: true, get() {
      delete replies['4,2,3,1']
      replies['2,3,1,0'] = [2, 3, 1, 1]
      throw new Error('usb')
    } })
  })
  const field = page.getByRole('textbox', { name: /^Actuation/ })
  await field.fill('1.5')
  await field.press('Enter')
  await expect(app.activeProfile()).toHaveValue('1')
  expect(await written(app)).toEqual([])
  await field.fill('1.2')
  await field.press('Enter')
  await expect.poll(async () => (await written(app)).length).toBe(2)
})

for (const [name, fake] of [['answers', {}], ['no longer answers', { silent: '2,6,1' }]] as const)
  test(`disconnecting during the calibration ends it first, with a keyboard that ${name}`, async ({ app }) => {
    const { page } = app
    await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, ...fake })
    await app.open('Calibration')
    await page.getByRole('button', { name: 'Start calibration' }).click()
    await expect(page.getByText('deepest travel measured')).toBeVisible()
    await page.getByRole('button', { name: 'Disconnect' }).click()
    // At once: the keyboard is only left once the calibration has ended, or after one second.
    await page.getByRole('button', { name: 'Connect the keyboard' }).click({ timeout: 1000 })
    await expect(page.getByRole('navigation')).toBeVisible()
    const commands = await sent(app)
    const end = commands.lastIndexOf('2,6,1')
    expect(end).toBeGreaterThan(commands.lastIndexOf('2,6,0'))
    // Then the new connection, which the end of the previous one does not cut.
    expect(commands.lastIndexOf('2,4,1')).toBeGreaterThan(end)
    await page.waitForTimeout(1500)
    await expect(page.getByRole('navigation')).toBeVisible()
    await app.open('Sensitivity')
    await page.locator('[data-key="3-1"]').click()
    await page.getByRole('switch', { name: 'Rapid Trigger' }).click()
    await expect.poll(async () => (await sent(app)).filter((c) => c === '4,2,3').length).toBeGreaterThan(0)
  })

/** Keyboards whose calibration is not known to be closed. */
const marks = (app: TestApp) => readdir(path.join(app.data, 'calibration')).catch(() => [] as string[])
async function calibrate(app: TestApp, fake: Parameters<typeof plug>[2] = {}) {
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, ...fake })
  await app.open('Calibration')
  await app.page.getByRole('button', { name: 'Start calibration' }).click()
  await expect(app.page.getByText('deepest travel measured')).toBeVisible()
  expect(await marks(app)).toEqual(['00390025.json'])
}

for (const [name, fake, left] of [['answers', {}, 0], ['no longer answers', { silent: '2,6,1' }, 1]] as const)
  test(`quitting during the calibration ends it first, with a keyboard that ${name}`, async ({ app }) => {
    await calibrate(app, fake)
    const closed = app.electron.waitForEvent('close')
    const since = Date.now()
    await app.electron.evaluate(({ app: main }) => { main.quit() })
    await closed
    expect(Date.now() - since).toBeLessThan(4000)
    // The mark only goes away once the keyboard has answered.
    expect(await marks(app)).toHaveLength(left)
  })

test('a calibration cut short is closed at the next connection, once, and only on its keyboard', async ({ app }) => {
  const { page } = app
  await calibrate(app)
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible()
  let commands = await sent(app)
  expect(commands.filter((c) => c.startsWith('2,6'))).toEqual(['2,6,1'])
  // Before anything else is read, apart from the identity of the keyboard.
  expect(commands.indexOf('2,6,1')).toBeLessThan(commands.indexOf('2,4,1'))
  expect(await marks(app)).toEqual([])
  const said = page.getByText('A calibration was interrupted. If your keyboard no longer typed, it works again.')
  await page.waitForTimeout(3000)
  await expect(said).toBeVisible()
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(said).toBeHidden()
  await mkdir(path.join(app.data, 'calibration'), { recursive: true })
  await writeFile(path.join(app.data, 'calibration', 'deadbeef.json'), '{}')
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible()
  commands = await sent(app)
  expect(commands.filter((c) => c.startsWith('2,6'))).toEqual([])
  expect(await marks(app)).toEqual(['deadbeef.json'])
  await expect(said).toBeHidden()
})

test('a calibration cut short that the keyboard does not close is said once', async ({ app }) => {
  const { page } = app
  await calibrate(app, { silent: '2,6,1' })
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible()
  const unsure = page.getByText('Unplug it, then plug it in again.'), closed = page.getByText('it works again')
  await expect(unsure).toBeVisible()
  await expect(closed).toBeHidden()
  expect(await marks(app)).toEqual(['00390025.json'])
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  // Read again: it still does not answer, and the user already knows.
  const reads = async () => (await sent(app)).filter((c) => c === '2,4,1').length
  const before = await reads()
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await page.getByRole('button', { name: 'Connect the keyboard' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  expect(await reads()).toBeGreaterThan(before)
  await expect(unsure).toBeHidden()
})

test('closing the window next to the clock ends the calibration', async ({ app }) => {
  await calibrate(app)
  await app.page.evaluate(() => (window as unknown as { desktop: { background: { set(o: object): Promise<void> } } }).desktop.background.set({ on: true, open: 'Open', quit: 'Quit' }))
  await app.electron.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close() })
  await expect.poll(async () => (await sent(app)).at(-1)).toBe('2,6,1')
  await expect.poll(() => marks(app)).toEqual([])
})

test('a setting that cannot be read because of the cable stops the connection with a message', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS }, broken: '2,13,1' })
  await expect(page.getByRole('alert')).toHaveText('Command 2-13 could not be sent to the keyboard.')
  await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeEnabled()
  // Sent twice, then the app gives up.
  expect((await sent(app)).filter((c) => c === '2,13,1')).toHaveLength(2)
})

test('changes that are not saved are still there when the keyboard is plugged in again', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: TWO_KEYS })
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await page.locator('[data-key="3-3"]').click()
  const delay = page.getByRole('textbox', { name: 'Delay, ms' })
  await delay.fill('12')
  await delay.press('Enter')
  const tell = (type: string) => page.evaluate((type) => (window as unknown as { tell(type: string): void }).tell(type), type)
  await tell('disconnect')
  await expect(page.getByRole('button', { name: 'Connect the keyboard' })).toBeVisible()
  await tell('connect')
  await expect(delay).toHaveValue('12')
})
