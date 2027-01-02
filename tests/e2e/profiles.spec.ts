import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type TestApp } from './app'
import { TWO_KEYS, plug, sent } from './keyboard'

const section = (app: TestApp, title: string) => app.page.locator('section', { has: app.page.getByRole('heading', { name: title }) })
const accept = (app: TestApp, name: string) => app.page.getByRole('dialog').getByRole('button', { name }).click()

async function saveProfile(app: TestApp, name: string) {
  await section(app, 'In the app').getByRole('button', { name: 'Save the active profile' }).click()
  await expect(app.page.getByText('Profile saved in the app')).toBeVisible()
  const field = app.page.getByRole('textbox', { name: 'Name of saved profile “Profile 1”' })
  await field.fill(name)
  await field.press('Enter')
  await expect(app.page.getByRole('textbox', { name: `Name of saved profile “${name}”` })).toBeVisible()
}
async function addGame(app: TestApp, exe: string) {
  await app.programs(exe)
  await section(app, 'Games').getByRole('button', { name: 'Add a game' }).click()
  await app.page.getByRole('button', { name: exe }).click()
}

test('a profile saved in the app survives a restart and loads into another slot', async ({ app }) => {
  await app.connect()
  await app.open('Sensitivity')
  await app.page.locator('[data-key="3-1"]').click()
  await app.page.getByRole('switch', { name: 'Rapid Trigger' }).click()
  await expect(app.page.locator('.caption', { hasText: 'RT ' })).toHaveCount(1)
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')

  await app.restart()
  await app.connect()
  await app.activeProfile().selectOption('1')
  await app.open('Profiles')
  await section(app, 'In the app').getByRole('button', { name: 'Load' }).click()
  await accept(app, 'Replace')
  await expect(app.page.getByText('Profile loaded')).toBeVisible()
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Shooter')
  await app.open('Sensitivity')
  await expect(app.page.locator('.caption', { hasText: 'RT ' })).toHaveCount(1)
})

test('a damaged saved profile is reported, and the others stay available', async ({ app }) => {
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  const folder = path.join(await app.electron.evaluate(({ app: main }) => main.getPath('userData')), 'profiles')
  const file = path.join(folder, '00000000-0000-4000-8000-000000000000.json')
  await writeFile(file, '{ half')

  await app.restart()
  await app.connect()
  await app.open('Profiles')
  const saved = section(app, 'In the app')
  await expect(saved.getByRole('status')).toContainText('A saved profile cannot be read')
  await expect(saved.getByRole('status')).toContainText(file)
  await expect(saved.getByRole('textbox')).toHaveCount(1)
  // Damaged after the list was read: the message says so, and nothing is loaded.
  const [good] = (await readdir(folder)).filter((f) => !f.startsWith('00000000'))
  await writeFile(path.join(folder, good), '{ half')
  await saved.getByRole('button', { name: 'Load' }).click()
  await accept(app, 'Replace')
  await expect(app.page.getByText('This saved profile is damaged: it cannot be read.')).toBeVisible()
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Profile 1')
})

test('in a browser, a damaged list of profiles is reported, with the place of its text', async ({ app }) => {
  await app.page.evaluate(() => localStorage.setItem('keylixir-library', '{ half'))
  // Without the preload script, the page behaves as in a browser.
  const [page] = await Promise.all([
    app.electron.waitForEvent('window'),
    app.electron.evaluate(({ BrowserWindow }, url) => { void new BrowserWindow({ show: false }).loadURL(url) }, app.page.url()),
  ])
  await page.getByRole('button', { name: 'Try without a keyboard' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Profiles', exact: true }).click()
  const saved = page.locator('section', { has: page.getByRole('heading', { name: 'In the app' }) })
  const notice = saved.getByRole('status')
  await expect(notice).toContainText('The list of saved profiles is damaged')
  await expect(notice.locator('small')).toHaveText(['keylixir-library'])
  await expect(saved.getByText('No saved profile yet')).toHaveCount(0)
  await saved.getByRole('button', { name: 'Save the active profile' }).click()
  await expect(saved.getByRole('textbox')).toHaveCount(1)
  await expect(notice.locator('small')).toHaveText(['keylixir-library-damaged'])
  expect(await page.evaluate(() => localStorage.getItem('keylixir-library-damaged'))).toBe('{ half')
})

/** Where the next download goes. The function returned waits for its end: Windows still touches the file after its last byte. */
async function download(app: TestApp, file: string) {
  await app.electron.evaluate(({ session }, file) => {
    session.defaultSession.once('will-download', (_, item) => {
      item.setSavePath(file)
      item.once('done', () => Object.assign(globalThis, { downloaded: true }))
    })
  }, file)
  return () => expect.poll(() => app.electron.evaluate(() => (globalThis as { downloaded?: boolean }).downloaded)).toBe(true)
}

test('a file exported by the app can be added to the library, then deleted', async ({ app }, info) => {
  await app.connect()
  await app.open('Profiles')
  const downloaded = await download(app, info.outputPath('p.keyz.json'))
  await app.page.getByRole('button', { name: 'Files of the active profile' }).click()
  await app.page.getByRole('button', { name: 'Export the active profile' }).click()
  await downloaded()
  expect(JSON.parse(await readFile(info.outputPath('p.keyz.json'), 'utf8')).profile).toBe('Profile 1')
  const library = section(app, 'In the app')
  await library.locator('input[type=file]').setInputFiles(info.outputPath('p.keyz.json'))
  await expect(library.getByText(/Saved on/)).toBeVisible()
  await library.getByRole('button', { name: /^More for “/ }).click()
  await library.getByRole('button', { name: 'Delete' }).click()
  await accept(app, 'Delete')
  await expect(library.getByText('No saved profile yet')).toBeVisible()
})

test('the rarer actions are in a menu, which the keyboard can use and which closes by itself', async ({ app }, info) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  const library = section(app, 'In the app')
  const more = library.getByRole('button', { name: 'More for “Shooter”' })
  const rename = library.getByRole('button', { name: 'Rename' })
  await expect(rename).toHaveCount(0)
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(rename).toBeVisible()
  // Right under its button, and lined up with it.
  const gap = () => library.locator('.more-list:popover-open').evaluate((list) => {
    const from = list.previousElementSibling!.getBoundingClientRect(), to = list.getBoundingClientRect()
    return [Math.round(to.top - from.bottom), Math.round(to.right - from.right)]
  })
  await expect.poll(gap).toEqual([3, 0])
  await page.keyboard.press('Escape')
  await expect(rename).toHaveCount(0)
  await expect(more).toBeFocused()
  // Renaming goes to the name, with all of it selected.
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(library.getByRole('textbox', { name: 'Name of saved profile “Shooter”' })).toBeFocused()
  await page.keyboard.type('Arena')
  await page.keyboard.press('Enter')
  await expect(library.getByRole('textbox', { name: 'Name of saved profile “Arena”' })).toBeVisible()
  // A file is still asked for once the menu is closed.
  const downloaded = await download(app, info.outputPath('arena.keyz.json'))
  await library.getByRole('button', { name: 'More for “Arena”' }).click()
  await library.getByRole('button', { name: 'Export to a file' }).click()
  await downloaded()
  await library.getByRole('button', { name: 'More for the saved profiles' }).click()
  const chooser = page.waitForEvent('filechooser')
  await library.getByText('Add a file', { exact: true }).click()
  await (await chooser).setFiles(info.outputPath('arena.keyz.json'))
  await expect(library.getByRole('textbox')).toHaveCount(2)
  await expect(library.getByText('Add a file', { exact: true })).toBeHidden()
})

test('a file of the official website is refused, and a backup is not written in a profile chosen meanwhile', async ({ app }, info) => {
  const { page } = app
  await writeFile(info.outputPath('site.json'), JSON.stringify({ data: 'U2FsdGVkX19zYWx0c2FsdA==' }))
  await plug(app, [0, 0, 2, 0], { replies: TWO_KEYS })
  await app.open('Profiles')
  const dialog = page.getByRole('dialog')
  const library = section(app, 'In the app')
  await expect(section(app, 'On the keyboard')).toContainText('Files from the official website cannot be read here')
  await library.locator('input[type=file]').setInputFiles(info.outputPath('site.json'))
  await expect(page.getByText('This file comes from the official website: load it there, then save the profile here.')).toBeVisible()
  await expect(library.getByText('No saved profile yet')).toBeVisible()
  await page.getByRole('button', { name: 'OK', exact: true }).click()

  await app.electron.evaluate(({ session }, file) => session.defaultSession.once('will-download', (_, item) => item.setSavePath(file)), info.outputPath('p.keyz.json'))
  await page.getByRole('button', { name: 'Files of the active profile' }).click()
  await page.getByRole('button', { name: 'Export the active profile' }).click()
  await expect.poll(() => readFile(info.outputPath('p.keyz.json'), 'utf8').then(() => true, () => false)).toBe(true)
  await library.getByRole('button', { name: 'Save the active profile' }).click()
  await expect(library.getByRole('textbox')).toHaveCount(1)

  const writes = async () => (await sent(app)).filter((c) => /^(3,4|[4-7],[24])/.test(c)).length
  const press = () => page.evaluate(() => (window as unknown as { report: (...b: number[]) => void }).report(2, 3, 1, 2))
  const open = [
    () => section(app, 'On the keyboard').locator('input[type=file]').setInputFiles(info.outputPath('p.keyz.json')),
    () => library.getByRole('button', { name: 'Load' }).click(),
  ]
  for (const ask of open) {
    await ask()
    await expect(dialog).toContainText('will be replaced')
    // Fn changes the profile while the question is shown.
    await press()
    await dialog.getByRole('button', { name: 'Replace' }).click()
    await expect(page.getByText('The profile changed in the meantime. Nothing was written.')).toBeVisible()
    await page.getByRole('button', { name: 'OK', exact: true }).click()
    await expect(page.getByText('The profile changed in the meantime. Nothing was written.')).toHaveCount(0)
  }
  expect(await writes()).toBe(0)
})

test('an error stays until it is closed, whatever comes after it, and is there only once', async ({ app }, info) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  const library = section(app, 'In the app')
  const errors = page.getByRole('alert')
  const add = async (name: string, content: string) => {
    await writeFile(info.outputPath(name), content)
    await library.locator('input[type=file]').setInputFiles(info.outputPath(name))
  }
  const site = JSON.stringify({ data: 'U2FsdGVkX19zYWx0c2FsdA==' })
  await add('site.json', site)
  await expect(errors).toHaveCount(1)
  await add('broken.json', 'nothing')
  await expect(errors).toHaveCount(2)
  // The same one again: it comes back as the newest, at the bottom.
  await add('again.json', site)
  await expect(errors.first()).toContainText('This file comes from the official website')
  await expect(errors).toHaveCount(2)
  const places = await errors.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().bottom))
  expect(places[0]).toBeGreaterThan(places[1])
  // A success does not take their place, and goes away alone.
  await library.getByRole('button', { name: 'Save the active profile' }).click()
  const success = page.getByRole('status').getByText('Profile saved in the app')
  await expect(success).toBeVisible()
  await expect(success).toHaveCount(0)
  // Longer than errors used to stay.
  await page.waitForTimeout(8000)
  await expect(errors).toHaveCount(2)
  // They can be closed while the page is blocked, and one at a time.
  await page.evaluate(() => { document.querySelector('main')!.inert = true })
  await page.getByRole('button', { name: 'OK', exact: true }).first().click()
  await expect(errors).toHaveCount(1)
  await expect(errors).not.toContainText('This file comes from the official website')
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(errors).toHaveCount(0)
})

test('a game brings its profile, and the default one returns when it closes', async ({ app }) => {
  await app.connect()
  await app.open('Profiles')
  await addGame(app, 'shooter.exe')
  const row = app.page.getByRole('combobox', { name: 'Profile for shooter' })
  await row.selectOption({ label: 'Profile 3' })
  await expect(app.page.getByText('shooter: “Profile 3” loaded')).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('2')
  await app.programs()
  await expect(app.page.getByText('Game closed: back to “Profile 1”')).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('0')

  await app.page.getByRole('switch', { name: 'Switch profile with the game' }).click()
  await app.programs('shooter.exe')
  await app.page.waitForTimeout(700)
  await expect(app.activeProfile()).toHaveValue('0')
})

test('a saved profile borrows a place in the keyboard, which gets back what it held', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  const names = await app.activeProfile().locator('option').allTextContents()
  await saveProfile(app, 'Shooter')
  await addGame(app, 'shooter.exe')
  const row = page.getByRole('combobox', { name: 'Profile for shooter' })
  // The first game made the active profile the default one: the page says what that means.
  await expect(page.getByRole('combobox', { name: 'Default profile' })).toHaveValue('0')
  await expect(page.getByText('Comes back when no game is open')).toBeVisible()
  // One list, without a question about places.
  await expect(row.locator('option:enabled')).toHaveText([...names, 'Shooter'])
  await expect(page.getByRole('combobox', { name: 'Receives saved profiles' })).toHaveCount(0)
  await row.selectOption({ label: 'Shooter' })
  await expect(page.getByText('shooter: “Shooter” loaded')).toBeVisible()
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Shooter')
  // The list still names what the keyboard really holds.
  await expect(row.locator('option:enabled')).toHaveText([...names, 'Shooter'])
  await page.screenshot({ path: test.info().outputPath('borrowed.png') })
  await app.programs()
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(app.activeProfile().locator('option')).toHaveText(names)
})

test('a name found on the keyboard and in the app says which one is meant', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await section(app, 'In the app').getByRole('button', { name: 'Save the active profile' }).click()
  await addGame(app, 'shooter.exe')
  await expect(page.getByRole('combobox', { name: 'Profile for shooter' }).locator('option', { hasText: 'Profile 1' })).toHaveText(['Profile 1', 'Profile 1 (saved)'])
})

test('a setting changed during a game is there the next time, and not in the default profile', async ({ app }) => {
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await addGame(app, 'shooter.exe')
  await app.page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Shooter' })
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(app.activeProfile()).toBeEnabled()
  await setRed(app, '77')
  await app.programs()
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(app.activeProfile()).toBeEnabled()
  await expectRed(app, '50')
  await app.programs('shooter.exe')
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(app.activeProfile()).toBeEnabled()
  await expectRed(app, '77')
})

test('deleting the saved profile of a running game gives its place back first', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  const names = await app.activeProfile().locator('option').allTextContents()
  await saveProfile(app, 'Shooter')
  await addGame(app, 'shooter.exe')
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Shooter' })
  await expect(app.activeProfile()).toHaveValue('1')
  await expect(app.activeProfile()).toBeEnabled()
  await section(app, 'In the app').getByRole('button', { name: /^More for “/ }).click()
  await section(app, 'In the app').getByRole('button', { name: 'Delete' }).click()
  await accept(app, 'Delete')
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(app.activeProfile().locator('option')).toHaveText(names)
  await expect(page.getByRole('textbox', { name: 'Name of saved profile “Shooter”' })).toHaveCount(0)
})

test('the profile follows the game being played, and another window changes nothing', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await page.getByRole('button', { name: 'Save the active profile' }).click()
  const field = page.getByRole('textbox', { name: 'Name of saved profile “Profile 1”' })
  await field.fill('Racing')
  await field.press('Enter')
  for (const name of ['one', 'two']) await addGame(app, `${name}.exe`)
  await app.programs()
  await page.getByRole('combobox', { name: 'Profile for one' }).selectOption({ label: 'Shooter' })
  await page.getByRole('combobox', { name: 'Profile for two' }).selectOption({ label: 'Racing' })
  const active = app.activeProfile().locator('option:checked')
  await app.programs('>one.exe')
  await expect(active).toHaveText('Shooter')
  // Starts behind the game being played.
  await app.programs('>one.exe', 'two.exe')
  await page.waitForTimeout(1800)
  await expect(active).toHaveText('Shooter')
  await app.programs('one.exe', '>two.exe')
  await expect(active).toHaveText('Racing')
  await expect(page.getByText('two: “Racing” loaded')).toBeVisible()
  await expect(page.getByText('one: “Shooter” loaded')).toHaveCount(0, { timeout: 15_000 })
  // Back to a game already in place: without a word.
  await app.programs('>one.exe', 'two.exe')
  await expect(active).toHaveText('Shooter')
  await expect(app.activeProfile()).toBeEnabled()
  await expect(page.getByText('one: “Shooter” loaded')).toHaveCount(0)
  // The desktop, then a passage through the other game.
  await app.programs('one.exe', 'two.exe')
  await page.waitForTimeout(1800)
  await app.programs('one.exe', '>two.exe')
  await page.waitForTimeout(250)
  await app.programs('one.exe', 'two.exe')
  await page.waitForTimeout(1500)
  await expect(active).toHaveText('Shooter')
  // A profile chosen by hand stays when the same game comes back in front.
  await app.activeProfile().selectOption('0')
  await expect(app.activeProfile()).toBeEnabled()
  await app.programs('>one.exe', 'two.exe')
  await page.waitForTimeout(1800)
  await expect(app.activeProfile()).toHaveValue('0')
  // The last one used takes over, then the default profile.
  await app.programs('two.exe')
  await expect(active).toHaveText('Racing')
  await app.programs()
  await expect(active).toHaveText('Profile 1')
  await expect(app.activeProfile().locator('option')).toHaveText(['Profile 1', 'Profile 2', 'Profile 3', 'Profile 4'])
})

test('a list of programs that can no longer be read is said and recorded, then forgotten once it is back', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await addGame(app, 'shooter.exe')
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Profile 3' })
  await expect(app.activeProfile()).toHaveValue('2')
  await rm(path.join(app.data, 'programs.txt'))
  const line = section(app, 'Games').getByText('The open programs can no longer be read')
  await expect(line).toBeVisible()
  // Also in the corner, on every page, for as long as it is true.
  const flash = page.getByRole('alert')
  await expect(flash).toContainText('The open programs can no longer be read')
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(flash).toHaveCount(0)
  await expect(line).toBeVisible()
  // Nothing says that the game has closed.
  await expect(app.activeProfile()).toHaveValue('2')
  expect((await readFile(path.join(app.data, 'error.log'), 'utf8')).match(/ENOENT/g)?.length).toBeGreaterThan(0)
  // Then only the window in front.
  await app.programs('shooter.exe', '>')
  await expect(section(app, 'Games').getByText('The window in front can no longer be read')).toBeVisible()
  await expect(flash).toContainText('The window in front can no longer be read')
  await expect(line).toHaveCount(0)
  await expect(app.activeProfile()).toHaveValue('2')
  await app.programs()
  await expect(section(app, 'Games').getByText('can no longer be read')).toHaveCount(0)
  await expect(flash).toHaveCount(0)
  await expect(app.activeProfile()).toHaveValue('0')
})

test('loading a profile with other painted keys asks first, since it changes the four profiles', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await app.open('Lighting')
  await page.getByRole('button', { name: 'Paint', exact: true }).click()
  await expect(page.getByText('The four profiles share what is painted.')).toBeVisible()
  await page.locator('[data-key="3-1"]').click()
  await app.open('Profiles')
  const load = async () => {
    await section(app, 'In the app').getByRole('button', { name: 'Load' }).click()
    await accept(app, 'Replace')
  }
  await load()
  await expect(page.getByRole('dialog')).toContainText('The keyboard only has one painting for its four profiles')
  await page.waitForTimeout(500)
  await page.screenshot({ path: test.info().outputPath('painting.png') })
  await accept(app, 'Keep those of the keyboard')
  await expect(page.getByText('Profile loaded')).toBeVisible()
  await expect(page.getByText('Profile loaded')).toHaveCount(0)
  // Still painted: the question comes back.
  await load()
  await accept(app, 'Use those of the profile')
  await expect(page.getByText('Profile loaded')).toBeVisible()
  await expect(page.getByText('Profile loaded')).toHaveCount(0)
  await load()
  await expect(page.getByText('Profile loaded')).toBeVisible()
})

/** Puts the red of the colour correction of the active profile at this value. */
async function setRed(app: TestApp, value: string) {
  await app.open('Lighting')
  await app.page.getByText('Colour correction', { exact: true }).click()
  const red = app.page.getByRole('textbox', { name: 'Red, 0–100' })
  await red.fill(value)
  await red.press('Enter')
  await app.open('Profiles')
}
async function expectRed(app: TestApp, value: string) {
  await app.open('Lighting')
  await app.page.getByText('Colour correction', { exact: true }).click()
  await expect(app.page.getByRole('textbox', { name: 'Red, 0–100' })).toHaveValue(value)
  await app.open('Profiles')
}

test('loading a profile asks which colour correction to keep, only when they differ', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await setRed(app, '90')
  const load = async () => {
    await section(app, 'In the app').getByRole('button', { name: 'Load' }).click()
    await accept(app, 'Replace')
  }
  await load()
  await expect(page.getByRole('dialog')).toContainText('“Shooter” has another colour correction')
  const tops = await page.getByRole('dialog').getByRole('button').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)))
  expect(new Set(tops).size, 'the answers share one line').toBe(1)
  await page.waitForTimeout(500)
  await page.screenshot({ path: test.info().outputPath('question.png') })
  await accept(app, 'Cancel')
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Profile 1')
  await load()
  await accept(app, 'Keep the one of the keyboard')
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Shooter')
  await expectRed(app, '90')
  await load()
  await accept(app, 'Use the one of the profile')
  await expect(page.getByText('Profile loaded')).toBeVisible()
  await expectRed(app, '50')
  await expect(page.getByText('Profile loaded')).toHaveCount(0)
  // The same now: nothing to choose.
  await load()
  await expect(page.getByText('Profile loaded')).toBeVisible()
})

test('a game loads its profile at once, and the question about the colour correction waits', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await app.activeProfile().selectOption('1')
  await expect(app.activeProfile()).toBeEnabled()
  await setRed(app, '90')
  await app.activeProfile().selectOption('0')
  await expect(app.activeProfile()).toBeEnabled()
  await addGame(app, 'shooter.exe')
  await app.programs()
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Shooter' })
  await app.programs('shooter.exe')
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Shooter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const reminder = page.getByText('“Shooter” has another colour correction: the one of the keyboard was kept.')
  await expect(reminder).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: test.info().outputPath('reminder.png') })
  await expectRed(app, '90')

  // Still there after the game.
  await app.programs()
  await expect(app.activeProfile()).toHaveValue('0')
  await expect(reminder).toBeVisible()
  await page.getByRole('button', { name: 'Choose', exact: true }).click()
  await accept(app, 'Keep the one of the keyboard')
  await expect(reminder).toHaveCount(0)
  await app.programs('shooter.exe')
  await expect(app.activeProfile().locator('option:checked')).toHaveText('Shooter')
  await expect(app.activeProfile()).toBeEnabled()
  await expect(reminder).toHaveCount(0)
  await expectRed(app, '90')
})

test('the colour correction of a profile loaded by a game can be applied during the game', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Shooter')
  await app.activeProfile().selectOption('1')
  await expect(app.activeProfile()).toBeEnabled()
  await setRed(app, '90')
  await app.activeProfile().selectOption('0')
  await addGame(app, 'shooter.exe')
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Shooter' })
  await app.open('Lighting')
  await page.getByText('Colour correction', { exact: true }).click()
  const red = page.getByRole('textbox', { name: 'Red, 0–100' })
  await expect(red).toHaveValue('90')
  await page.getByRole('button', { name: 'Choose', exact: true }).click()
  await accept(app, 'Use the one of the profile')
  await expect(page.getByText('Colour correction of the profile applied')).toBeVisible()
  await expect(red).toHaveValue('50')
  await expect(page.getByRole('button', { name: 'Choose', exact: true })).toHaveCount(0)
})

test('closing the window keeps the app running only when asked', async ({ app }) => {
  await app.connect()
  await app.open('Profiles')
  await addGame(app, 'shooter.exe')
  await app.page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Profile 2' })
  await expect(app.activeProfile()).toHaveValue('1')
  await app.page.getByRole('switch', { name: 'Keep running when the window is closed' }).click()
  // Not the card of the profile, which is a window too.
  const visible = () => app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))?.isVisible())
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await expect.poll(visible).toBe(false)
  // Still at work while hidden.
  await app.programs()
  await expect(app.activeProfile()).toHaveValue('0')
  await app.electron.evaluate(({ app: main }) => { main.emit('second-instance') })
  await expect.poll(visible).toBe(true)
})

test('the colours keep following the keyboard during a game, even behind another window', async ({ app }) => {
  const { page } = app
  const colours = () => page.locator('.key').evaluateAll((caps) => caps.map((c) => (c as HTMLElement).dataset.led).filter(Boolean))
  await app.connect()
  await app.open('Profiles')
  await addGame(app, 'shooter.exe')
  await page.getByRole('combobox', { name: 'Profile for shooter' }).selectOption({ label: 'Profile 3' })
  await expect(app.activeProfile()).toHaveValue('2')
  await app.open('Lighting')
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')) })
  // The game takes the focus.
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].blur())
  await page.evaluate(() => { window.dispatchEvent(new Event('blur')) })
  for (const name of ['Lighting', 'Key map']) {
    await app.open(name)
    await expect.poll(async () => (await colours()).length, name).toBeGreaterThan(90)
    for (let i = 0; i < 3; i++) {
      const before = await colours()
      await expect.poll(colours, `${name} follows the keyboard`).not.toEqual(before)
    }
  }
})

test('a click on a profile of the keyboard uses it, and its pen only renames it', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Profiles')
  const row = (name: string) => page.locator('.profiles').getByRole('button', { name: new RegExp(`^${name}`) })
  await row('Profile 3').click()
  await expect(app.activeProfile()).toHaveValue('2')
  await expect(row('Profile 3')).toHaveAttribute('aria-pressed', 'true')
  await expect(row('Profile 3')).toHaveAttribute('data-lit', '')
  const field = page.getByRole('textbox', { name: 'Name of profile 2' })
  const pen = page.getByRole('button', { name: 'Rename “Profile 2”' })
  await pen.click()
  await expect(field).toBeFocused()
  await page.screenshot({ path: test.info().outputPath('renaming.png') })
  await field.press('Escape')
  await expect(field).toBeHidden()
  await expect(pen).toBeFocused()
  await pen.click()
  await field.fill('Work')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(row('Work')).toBeVisible()
  await expect(field).toBeHidden()
  await expect(app.activeProfile()).toHaveValue('2')
  await row('Work').hover()
  await page.waitForTimeout(800)
  await page.screenshot({ path: test.info().outputPath('renamed.png') })
})

test('a saved profile whose file has no date shows none', async ({ app }) => {
  await app.connect()
  await app.open('Profiles')
  await saveProfile(app, 'Undated')
  const details = () => section(app, 'In the app').locator('.saved .details small')
  await expect(details()).toContainText('Saved on')
  const folder = path.join(app.data, 'profiles'), [file] = (await readdir(folder)).map((f) => path.join(folder, f))
  const saved = JSON.parse(await readFile(file, 'utf8')) as { savedAt?: string }
  delete saved.savedAt
  await writeFile(file, JSON.stringify(saved))
  await app.restart()
  await app.connect()
  await app.open('Profiles')
  await expect(app.page.getByRole('textbox', { name: 'Name of saved profile “Undated”' })).toBeVisible()
  await expect(details()).toBeEmpty()
})
