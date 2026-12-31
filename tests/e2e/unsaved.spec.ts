import { expect, test } from './app'

test('changes that are not saved are only lost after a question', async ({ app }) => {
  const { page } = app
  const dialog = page.getByRole('dialog')
  const answer = (name: string) => dialog.getByRole('button', { name }).click()
  await app.connect()
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await page.locator('[data-key="3-3"]').click()
  const delay = page.getByRole('textbox', { name: 'Delay, ms' })
  // Nothing changed yet: nothing is asked.
  const other = page.getByRole('button', { name: /RS$/ })
  await other.click()
  await expect(other).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog).toHaveCount(0)
  await delay.fill('12')
  await delay.press('Enter')
  const leave = [
    () => page.getByRole('button', { name: /SOCD$/ }).click(),
    () => page.locator('[data-key="3-5"]').click(),
    () => app.open('Lighting'),
    () => app.activeProfile().selectOption('2'),
    () => page.getByRole('button', { name: 'Disconnect' }).click(),
  ]
  for (const go of leave) {
    await go()
    await expect(dialog).toContainText(/not saved/i)
    await answer('Cancel')
    await expect(delay).toHaveValue('12')
  }
  await expect(app.activeProfile()).toHaveValue('0')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.board .caption', { hasText: 'RS' })).toHaveCount(2)
  await app.open('Macros')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Add a key' }).click()
  await app.open('Lighting')
  await answer('Discard')
  await expect(page.getByText('Effect colour')).toBeVisible()
  // The question does not come back once the changes are gone.
  await app.open('Settings')
  await expect(dialog).toHaveCount(0)
})

test('changes that are not saved wait for their profile when another one takes its place', async ({ app }) => {
  const { page } = app
  const kept = page.locator('.reminder', { hasText: 'kept until you come back' })
  await app.connect()
  const names = await app.activeProfile().locator('option').allTextContents()
  // A game takes the second profile, then gives the first one back.
  const program = 'shooter.exe'
  await page.evaluate((exe) => localStorage.setItem('keylixir-automation-demo', JSON.stringify({ enabled: true, defaultSlot: 0, games: [{ exe, name: 'Game', target: { slot: 1 } }] })), program)
  await page.reload()
  await app.connect()
  await app.open('Advanced')
  await page.locator('[data-key="3-1"]').click()
  await page.locator('[data-key="3-3"]').click()
  const delay = page.getByRole('textbox', { name: 'Delay, ms' })
  await delay.fill('12')
  await delay.press('Enter')
  await app.programs(program)
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(kept).toContainText(`Advanced (${names[0]})`)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(delay).toHaveCount(0)
  // Another draft, on the other page of the second profile. The first one stays.
  await app.open('Macros')
  await page.getByRole('button', { name: /^Macro 2/ }).click()
  await page.getByRole('button', { name: 'Add a key' }).click()
  await app.programs()
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(kept).toContainText(`Macros (${names[1]})`)
  await expect(page.locator('.actions-list li')).toHaveCount(0)
  await app.open('Advanced')
  await expect(delay).toHaveValue('12')
  await expect(page.locator('[data-key="3-3"]')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.board .caption', { hasText: 'SOCD' })).toHaveCount(2)
  await expect(kept).not.toContainText('Advanced')
  await app.open('Macros')
  await app.activeProfile().selectOption('1')
  await expect(page.locator('.actions-list li')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Macro 2/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(kept).toHaveCount(0)
})

test('quitting asks before losing what is not saved, hiding the window does not', async ({ app }, info) => {
  const { page, electron } = app
  const dialog = page.getByRole('dialog')
  const close = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  const visible = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
  // The Windows dialog is only for a page that does not answer. Shown here, it would wait on the screen for a click.
  await electron.evaluate(({ dialog }) => { dialog.showMessageBox = async () => { throw new Error('not expected') } })
  await app.connect()
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  await close()
  await expect(dialog).toContainText('Quit and lose the changes?')
  await expect(dialog).toContainText(/Not saved yet: Macros \(.+\)\./)
  await page.screenshot({ path: info.outputPath('quit.png') })
  // The cross again: still a single question, and one answer is enough.
  await close()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.actions-list li')).toHaveCount(2)
  // It takes the place of another question, which is then given up.
  await app.open('Lighting')
  await expect(dialog).toContainText('Discard the changes?')
  await close()
  await expect(dialog).toContainText('Quit and lose the changes?')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('.actions-list li')).toHaveCount(2)
  // With the icon next to the clock, closing only hides: nothing is lost.
  const background = (on: boolean) => page.evaluate((on) => (window as unknown as { desktop: { background: { set(o: object): Promise<void> } } }).desktop.background.set({ on, open: 'Open', quit: 'Quit' }), on)
  await background(true)
  await close()
  await expect.poll(visible).toBe(false)
  await expect(dialog).toHaveCount(0)
  // Quitting from the icon asks, with the window back on screen. After a refusal, closing hides again.
  await electron.evaluate(({ app: main }) => main.quit())
  await expect(dialog).toContainText('Quit and lose the changes?')
  expect(await visible()).toBe(true)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await close()
  await expect.poll(visible).toBe(false)
  await background(false)
  await close()
  const closed = electron.waitForEvent('close')
  // The window may be gone before the click is reported.
  await dialog.getByRole('button', { name: 'Quit' }).click().catch(() => {})
  await closed
})

test('the app can be closed even when its page no longer answers', async ({ app }) => {
  const { page, electron } = app
  await electron.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async (...a: unknown[]) => {
      console.log('asked by Windows:', (a[1] as { message: string }).message)
      return { response: 0, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  })
  const asked = electron.waitForEvent('console', (m) => m.text().includes('asked by Windows: Quit and lose the changes?'))
  await app.connect()
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  await expect(page.locator('.actions-list li')).toHaveCount(2)
  const closed = electron.waitForEvent('close')
  // Never ends: the page is frozen.
  void page.evaluate(() => { for (;;); }).catch(() => {})
  await electron.evaluate(({ BrowserWindow }) => new Promise<void>((done) => { setTimeout(() => { BrowserWindow.getAllWindows()[0].close(); done() }, 300) }))
  await asked
  await closed
})

test('quitting asks nothing once everything is saved', async ({ app }) => {
  const { page, electron } = app
  await app.connect()
  await app.open('Macros')
  await page.getByRole('button', { name: 'Add a key' }).click()
  await page.getByRole('button', { name: 'Save to the keyboard' }).click()
  await expect(page.getByRole('button', { name: 'Save to the keyboard' })).toBeDisabled()
  const closed = electron.waitForEvent('close')
  await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await closed
})
