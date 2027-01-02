import { readFile, writeFile } from 'node:fs/promises'
import { expect, test, type TestApp } from './app'

const section = (app: TestApp, title: string) => app.page.locator('section', { has: app.page.getByRole('heading', { name: title }) })
const library = (app: TestApp) => section(app, 'In the app')
const names = (app: TestApp) => library(app).getByRole('textbox')
const answer = (app: TestApp, name: string) => app.page.getByRole('dialog').getByRole('button', { name, exact: true }).click()
const add = (app: TestApp, file: string) => library(app).locator('input[type=file]').setInputFiles(file)
const clear = async (app: TestApp) => {
  for (let left = await names(app).count(); left; left--) {
    await library(app).getByRole('button', { name: /^More for “/ }).first().click()
    await library(app).getByRole('button', { name: 'Delete' }).click()
    await answer(app, 'Delete')
    await expect(names(app)).toHaveCount(left - 1)
  }
}

test('everything is exported to one file, and added again without replacing anything', async ({ app }, info) => {
  const { page } = app
  const file = info.outputPath('all.keyz.json')
  await app.connect()
  await app.open('Profiles')
  const more = library(app).getByRole('button', { name: 'More for the saved profiles' })
  await more.click()
  await expect(library(app).getByText('Add a file', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export everything' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save all the profiles' }).click()
  await expect(names(app)).toHaveCount(4)
  await app.programs('shooter.exe')
  await page.getByRole('button', { name: 'Add a game' }).click()
  await page.getByRole('button', { name: 'shooter.exe' }).click()
  const profile = page.getByRole('combobox', { name: 'Profile for shooter' })
  await app.programs()
  await profile.selectOption({ label: 'Profile 3 (saved)' })

  await app.electron.evaluate(({ session }, path) => session.defaultSession.once('will-download', (_, item) => item.setSavePath(path)), file)
  await more.click()
  await page.getByRole('button', { name: 'Export everything' }).click()
  await expect.poll(() => readFile(file, 'utf8').then((text) => JSON.parse(text).profiles.length, () => 0)).toBe(4)

  // All there already: nothing is asked, nothing is added.
  await add(app, file)
  await expect(page.getByText('4 already saved')).toBeVisible()
  await expect(names(app)).toHaveCount(4)

  // As on another PC.
  await page.getByRole('button', { name: /^Remove shooter/ }).click()
  await clear(app)
  await add(app, file)
  await expect(page.getByRole('dialog')).toContainText('shooter (Profile 3)')
  await answer(app, 'Cancel')
  await expect(names(app)).toHaveCount(0)
  await add(app, file)
  await answer(app, 'Add the games')
  await expect(page.getByText('4 profiles saved in the app, 1 game added')).toBeVisible()
  await expect(names(app)).toHaveCount(4)
  await expect(profile.locator('option:checked')).toContainText('Profile 3')
  expect(await profile.inputValue()).toMatch(/^saved:/)
})

test('a file with one damaged profile adds nothing', async ({ app }, info) => {
  const { page } = app
  const file = info.outputPath('bad.keyz.json')
  await writeFile(file, JSON.stringify({ format: 'keylixir-collection', version: 1, profiles: [{ id: 'a', name: 'Shooter', board: 'deadbeef', savedAt: '', data: '{ half' }], games: [] }))
  await app.connect()
  await app.open('Profiles')
  await add(app, file)
  await expect(page.getByText('Nothing was added because of “Shooter”.')).toBeVisible()
  await expect(names(app)).toHaveCount(0)
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  // The other button only takes one profile.
  await section(app, 'On the keyboard').locator('input[type=file]').setInputFiles(file)
  await expect(page.getByText('This file holds several profiles: open it with “Add a file”.')).toBeVisible()
})
