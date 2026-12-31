/**
 * Takes the pictures of the documentation, on the simulated keyboard and with an empty data folder.
 *
 *   npm run screenshots                  docs/images, in English
 *   npm run screenshots -- folder fr     another folder, another language
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron } from '@playwright/test'

const root = path.join(import.meta.dirname, '..')
const [out = path.join(root, 'docs', 'images'), language = 'en'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const data = mkdtempSync(path.join(tmpdir(), 'keylixir-shots-'))
const programs = path.join(data, 'programs.txt')
writeFileSync(programs, '')
const size = process.env.SIZE?.split('x').map(Number)

const electron = await _electron.launch({
  args: [`--user-data-dir=${data}`, `--lang=${language}`, root],
  env: { ...process.env, KEYLIXIR_TEST_PROGRAMS: programs, KEYLIXIR_TEST_UPDATES: 'http://127.0.0.1:9/' },
})
try {
  const page = await electron.firstWindow()
  if (size) await electron.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size)
  const shot = async (name) => {
    // The liquid of the bar takes about two seconds to reach the page and to settle.
    await page.waitForTimeout(2500)
    await page.screenshot({ path: path.join(out, `${name}.png`) })
  }
  const nav = (i) => page.locator('nav button').nth(i).click()
  await page.locator('.welcome .actions button').first().waitFor()
  await page.locator('.welcome .actions button').nth(1).click()
  await page.locator('nav').waitFor()
  await page.locator('.effects').waitFor()
  await shot('lighting')

  // A few saved profiles and games, so that the Profiles page shows what it is for.
  await page.evaluate(async () => {
    const board = 'deadbeef'
    const ids = {}
    for (const name of ['Counter-Strike 2', 'osu!']) ids[name] = (await window.desktop.library.save({ name, board, data: '{}' })).id
    localStorage.setItem('keylixir-automation-demo', JSON.stringify({
      enabled: true, defaultSlot: 0,
      games: [
        { exe: 'cs2.exe', name: 'Counter-Strike 2', target: { saved: ids['Counter-Strike 2'] } },
        { exe: 'osu!.exe', name: 'osu!', target: { saved: ids['osu!'] } },
        { exe: 'rocketleague.exe', name: 'Rocket League', target: { slot: 1 } },
      ],
    }))
  })
  await page.reload()
  await page.locator('.welcome .actions button').nth(1).click()
  await page.locator('nav').waitFor()
  writeFileSync(programs, 'rocketleague.exe')
  await page.locator('.active-profile select').waitFor()
  await page.waitForFunction(() => document.querySelector('.active-profile select')?.value === '1')
  await nav(6)
  await page.locator('.toast').waitFor({ state: 'detached' })
  await shot('profiles')
  for (const [i, name] of [[1, 'key-map'], [2, 'sensitivity'], [3, 'advanced'], [5, 'macros'], [7, 'settings']]) {
    await nav(i)
    // The selection is kept from one page to the next.
    if (i === 1) await page.locator('[data-key="3-1"]').click()
    await shot(name)
  }
} finally {
  await electron.close()
  rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
