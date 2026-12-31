import { expect, test, type TestApp } from './app'
import { plug, TWO_KEYS } from './keyboard'

const FIRMWARE = [0, 0, 2, 0]
/** One zone of 6 × 21 LEDs, lit: a reading of its colours takes 9 commands. */
const LIT = { '2,8,0,0': [2, 8, 0, 1, 0, 20, 6, 21], '5,1,0,0': [5, 1, 0, 0, 1, 0, 100, 50] }

test('the colours are read less often once they no longer change, and at full pace again at the first change', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS, ...LIT, '5,3,0,0': [5, 3, 0, 0, 10, 20, 30, 0] } })
  await app.open('Key map')
  /** Readings per second over 1.5 s. */
  const pace = () => page.evaluate(async () => {
    const { sent } = window as unknown as { sent: string[] }
    const count = () => sent.filter((c) => c === '5,3,0').length / 9
    const from = count(), at = performance.now()
    await new Promise((r) => setTimeout(r, 1500))
    return (count() - from) / (performance.now() - at) * 1000
  })
  await expect(page.locator('.board')).toBeVisible()
  await expect.poll(pace).toBeLessThan(12)
  expect(await pace()).toBeGreaterThan(6)
  await page.evaluate(() => {
    const { replies } = window as unknown as { replies: Record<string, number[]> }
    let blue = 0
    const change = () => { replies['5,3,0,0'] = [5, 3, 0, 0, ++blue % 250, 20, 30, 0]; setTimeout(change, 10) }
    change()
  })
  await expect.poll(pace).toBeGreaterThan(20)
})

test('a setting changed in the app brings the full pace back at once', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: { ...TWO_KEYS, ...LIT, '5,3,0,0': [5, 3, 0, 0, 10, 20, 30, 0] } })
  const effects = page.locator('.effects button')
  await expect(effects.nth(2)).toBeVisible()
  await page.evaluate(() => {
    const { sent } = window as unknown as { sent: string[] }
    const starts: number[] = []
    let last = 0
    // The commands of one reading follow each other at once: a silence before one of them means a new reading.
    sent.push = (...commands) => {
      const now = performance.now()
      if (commands[0] === '5,3,0') {
        if (now - last > 10) starts.push(now)
        last = now
      }
      return Array.prototype.push.apply(sent, commands)
    }
    Object.assign(window, { starts })
  })
  /** Shortest time that three readings in a row took, over 600 ms: about 200 ms once calm, 67 ms at full pace. */
  const shortest = (click?: number) => page.evaluate(async (click) => {
    const { starts } = window as unknown as { starts: number[] }
    starts.length = 0
    if (click !== undefined) document.querySelectorAll<HTMLElement>('.effects button')[click].click()
    await new Promise((r) => setTimeout(r, 600))
    return Math.min(...starts.slice(2).map((at, i) => at - starts[i]))
  }, click)
  await expect.poll(() => shortest()).toBeGreaterThan(150)
  // The colours stay the same: only the setting can bring the pace back. Another effect each time, or nothing would change.
  let effect = 1
  await expect.poll(() => shortest(effect = 3 - effect)).toBeLessThan(90)
})

const INTERRUPTED = 'The live preview is interrupted'
const BLUE = { ...TWO_KEYS, ...LIT, '5,3,0,0': [5, 3, 0, 0, 10, 20, 230, 0] }
type Fake = { sent: string[]; hush: Set<string> }
/** The keyboard stops answering this command, or answers it again. */
const cut = (app: TestApp, command: string, on: boolean) => app.page.evaluate(([c, on]) => {
  const { hush } = window as unknown as Fake
  if (on) hush.add(c)
  else hush.delete(c)
}, [command, on] as const)
/** The first page has read its settings. The keys are drawn before: a cut made then would also be an error of that reading. */
const settled = (app: TestApp) => expect(app.page.locator('.effects button').first()).toBeVisible()
const asked = (app: TestApp, command: string) => app.page.evaluate((c) => (window as unknown as Fake).sent.filter((x) => x === c).length, command)

for (const live of [true, false])
  test(`after a short silence, the preview comes back on the same page without a word (${live ? 'live' : 'still'})`, async ({ app }) => {
    const { page } = app
    if (!live) {
      await page.evaluate(() => localStorage.setItem('keylixir-live-colours', '0'))
      await page.reload()
    }
    await plug(app, FIRMWARE, { replies: BLUE })
    await settled(app)
    await cut(app, '5,3,0', true)
    await app.open('Key map')
    await page.waitForTimeout(3500)
    expect(await page.getByRole('alert').count()).toBe(0)
    await cut(app, '5,3,0', false)
    const before = await asked(app, '5,3,0')
    // A whole reading takes 9 commands.
    await expect.poll(() => asked(app, '5,3,0'), { timeout: 10_000 }).toBeGreaterThan(before + 20)
    expect(await page.getByRole('alert').count()).toBe(0)
  })

for (const [name, command] of [['the colours', '5,3,0'], ['the list of lights', '2,8,0']] as const)
  test(`a long silence about ${name} is said once, and no longer once the colours are back on the same page`, async ({ app }) => {
    const { page } = app
    await plug(app, FIRMWARE, { replies: BLUE })
    await settled(app)
    await cut(app, command, true)
    await app.open('Key map')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText(INTERRUPTED, { timeout: 15_000 })
    await expect(alert).toHaveCount(1)
    await cut(app, command, false)
    await expect(alert).toHaveCount(0, { timeout: 15_000 })
    const before = await asked(app, '5,3,0')
    await expect.poll(() => asked(app, '5,3,0'), { timeout: 10_000 }).toBeGreaterThan(before + 20)
  })

test('closed by the user, the message of the interrupted preview stays closed, and nothing is asked from a page without colours', async ({ app }) => {
  const { page } = app
  await plug(app, FIRMWARE, { replies: BLUE })
  await settled(app)
  await cut(app, '5,3,0', true)
  await app.open('Key map')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText(INTERRUPTED, { timeout: 15_000 })
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await expect(alert).toHaveCount(0)
  // The next attempt fails too, 5 seconds later.
  const before = await asked(app, '5,3,0')
  await expect.poll(() => asked(app, '5,3,0'), { timeout: 10_000 }).toBeGreaterThan(before)
  await page.waitForTimeout(1500)
  await expect(alert).toHaveCount(0)
  await app.open('Settings')
  await page.waitForTimeout(1500)
  const left = await asked(app, '5,3,0')
  await page.waitForTimeout(6000)
  expect(await asked(app, '5,3,0')).toBe(left)
})
