import type { Locator } from '@playwright/test'
import { expect, test, type TestApp } from './app'
import { plug, sent, TWO_KEYS, writes } from './keyboard'

const paintButton = (app: TestApp) => app.page.getByRole('button', { name: 'Paint', exact: true })
/** Chooses the colour of the brush, and turns the painting on. */
async function brush(app: TestApp, colour: string) {
  await app.page.getByLabel('Brush colour').fill(colour)
  if (await paintButton(app).getAttribute('aria-pressed') === 'false') await paintButton(app).click()
  await expect(paintButton(app)).toHaveAttribute('aria-pressed', 'true')
}
/** Slides from one element to another with a button of the mouse. */
async function slide(from: Locator, to: Locator, button: 'left' | 'right' = 'left') {
  await from.hover()
  await from.page().mouse.down({ button })
  await to.hover()
  await from.page().mouse.up({ button })
}
/** Writes of colours received by the keyboard. */
const paints = async (app: TestApp) => (await sent(app)).filter((c) => c.startsWith('5,4,')).length
const strip = (app: TestApp) => app.page.getByRole('group', { name: 'Left side' }).locator('.side-view').evaluate((e) => e.style.getPropertyValue('--strip'))

test('the colour correction stops where the keyboard would lose the colour', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Lighting')
  await page.getByText('Colour correction').click()
  const red = page.getByRole('textbox', { name: 'Red, 0–100' })
  await expect(red).toHaveValue('50')
  await red.fill('101')
  await red.press('Enter')
  await expect(red).toHaveValue('100')
  // Read again from the keyboard.
  await app.open('Settings')
  await app.open('Lighting')
  await page.getByText('Colour correction').click()
  await expect(red).toHaveValue('100')
})

test('a painted key fills with the brush, then empties, and a selected key stays full', async ({ app }) => {
  const { page } = app
  await app.connect()
  const face = page.locator('[data-key="3-1"] .face')
  const surface = face.locator('.crest')
  await brush(app, '#ff8800')
  // With the keyboard, so that no pointer keeps some liquid in the key.
  await page.locator('[data-key="3-1"]').press('Enter')
  await expect(face).toHaveAttribute('data-soaked')
  await expect(surface).toHaveAttribute('d', /^M/)
  await expect(face.locator('.liquid-view')).toHaveCSS('fill', 'rgb(255, 136, 0)')
  await expect(face).not.toHaveAttribute('data-soaked')
  await expect(surface).toHaveAttribute('d', '')
  await app.open('Sensitivity')
  await page.locator('[data-key="3-1"]').press('Enter')
  const key = page.locator('[data-key="3-1"]')
  await expect(key).toHaveAttribute('data-wet', '')
  // From the top of the key to the surface of its liquid.
  const top = () => key.evaluate((e) => {
    const line = [...e.parentElement!.querySelectorAll('.fused .crest')].find((path) => path.getAttribute('d'))
    return line ? line.getBoundingClientRect().top - e.getBoundingClientRect().top : 99
  })
  await expect.poll(top).toBeLessThan(9)
  await page.locator('[data-key="3-1"]').press('Enter')
  await expect(key).not.toHaveAttribute('data-wet')
  await expect(surface).toHaveAttribute('d', '')
})

test('holding the button paints every key on the way, and the keyboard keeps them', async ({ app }) => {
  const { page } = app
  await app.connect()
  await brush(app, '#ff8800')
  const centre = async (id: string) => {
    const b = (await page.locator(`[data-key="${id}"]`).boundingBox())!
    return [b.x + b.width / 2, b.y + b.height / 2] as const
  }
  const painted = page.locator('[data-key^="3-"][data-led="#ff8800"]')
  await page.mouse.move(...(await centre('3-1')))
  await page.mouse.down()
  // In one jump, like a fast hand.
  await page.mouse.move(...(await centre('3-8')))
  await page.mouse.up()
  await expect(painted).toHaveCount(8)
  await page.mouse.move(...(await centre('3-10')))
  await expect(painted).toHaveCount(8)
  // Read again from the keyboard.
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await page.getByRole('button', { name: 'Keys', exact: true }).click()
  await expect(painted).toHaveCount(8)
})

test('the decor is painted on both sides, or on one only', async ({ app }) => {
  const { page } = app
  await app.connect()
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await page.getByRole('button', { name: 'Painted LEDs' }).click()
  await brush(app, '#ff8800')
  // Colours of a side, from the front to the back. Only painted LEDs are lit by this effect.
  const lit = async (side: string) => {
    const strip = await page.getByRole('group', { name: side }).locator('.side-view').evaluate((e) => e.style.getPropertyValue('--strip'))
    return strip.match(/(#\w{6}|var\(--unlit\))/g)!.flatMap((c, i) => (c.startsWith('#') ? [i + 1] : []))
  }
  await expect.poll(() => lit('Left side')).toEqual([])
  await page.getByRole('button', { name: 'LED 3', exact: true }).click()
  await expect.poll(() => lit('Left side')).toEqual([3])
  await expect.poll(() => lit('Right side')).toEqual([3])
  // The LED under the pointer is marked on the line of light, and the one facing it as long as both are painted.
  await expect(page.locator('.side-mark')).toHaveCount(2)
  await page.getByRole('switch', { name: 'Paint both sides' }).click()
  await page.getByRole('group', { name: 'Left side' }).getByRole('button').first().hover()
  await expect(page.locator('.side-mark')).toHaveCount(1)
  await page.getByRole('button', { name: 'LED 30', exact: true }).click()
  await expect.poll(() => lit('Right side')).toEqual([1, 3])
  expect(await lit('Left side')).toEqual([3])
  // Read again from the keyboard.
  await page.getByRole('button', { name: 'Keys', exact: true }).click()
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await expect.poll(() => lit('Right side')).toEqual([1, 3])
  // The first LED of the strip is at the front of the keyboard, at the right end of its left side.
  const x = async (n: number) => (await page.getByRole('button', { name: `LED ${n}`, exact: true }).boundingBox())!.x
  expect(await x(15)).toBeLessThan(await x(1))
  expect(await x(30)).toBeLessThan(await x(16))
})

test('the first colour of an effect is a rainbow, which cannot be edited', async ({ app }) => {
  const { page } = app
  await app.connect()
  const rainbow = page.locator('.palette').getByRole('button', { name: 'Rainbow', exact: true })
  const edit = page.locator('.palette input[type=color]')
  await expect(rainbow).toHaveAttribute('aria-pressed', 'true')
  await expect(edit).toHaveCount(0)
  await page.getByRole('button', { name: /^Colour 2,/ }).click()
  await expect(edit).toHaveCount(1)
  await rainbow.click()
  await expect(edit).toHaveCount(0)
})

test('a dim light lets the bottom of the keyboard be seen', async ({ app }) => {
  const { page } = app
  await app.connect()
  await page.getByRole('button', { name: 'Static', exact: true }).click()
  const brightness = page.getByRole('textbox', { name: /^Brightness/ })
  /** For each key, the opacity of its light in the picture, and the one that its colour asks for. Both are written at the same time. */
  const lights = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.glow')!
    const all = canvas.getBoundingClientRect()
    const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    const keys = [...document.querySelectorAll<HTMLElement>('.key[data-led]:not(.iso)')].map((k) => {
      const r = k.getBoundingClientRect()
      const x = Math.floor(((r.x + r.width / 2 - all.x) / all.width) * canvas.width)
      const y = Math.floor(((r.y + r.height / 2 - all.y) / all.height) * canvas.height)
      return { drawn: data[(y * width + x) * 4 + 3], asked: Math.max(...[1, 3, 5].map((i) => parseInt(k.dataset.led!.slice(i, i + 2), 16))) }
    })
    return { keys, most: Math.max(...data.filter((_, i) => i % 4 === 3)) }
  })
  for (const [level, from, to] of [[5, 1, 20], [40, 60, 110], [100, 200, 255]]) {
    await brightness.fill(String(level))
    await brightness.press('Enter')
    await expect.poll(async () => { const { most } = await lights(); return most >= from && most <= to }, `${level} %`).toBe(true)
    const { keys, most } = await lights()
    expect(keys.length).toBeGreaterThan(90)
    for (const k of keys) expect(Math.abs(k.drawn - k.asked)).toBeLessThanOrEqual(2)
    // Where the lights of two keys overlap, they do not add up.
    expect(most).toBeLessThanOrEqual(Math.max(...keys.map((k) => k.asked)) + 2)
  }
})

/** One zone, the keys, with the real number of cells. */
const ONE_ZONE = { ...TWO_KEYS, '2,8,0,0': [2, 8, 0, 1, 0, 21, 6, 21] }

test('what is painted while the keyboard writes goes together in the next write', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { slow: 150, replies: ONE_ZONE })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Lighting')
  await brush(app, '#ff8800')
  const key = (id: string) => page.locator(`[data-key="${id}"]`)
  // The first one is being written, for more than a second, when the others come.
  for (const id of ['3-1', '3-3', '3-1', '3-3']) await key(id).click()
  for (const id of ['3-1', '3-3']) await expect(key(id)).toHaveAttribute('data-led', '#ff8800')
  /** Painted cells of each write of the whole zone. */
  const painted = async () => {
    const zones: number[][] = []
    for (const [, , , part, ...data] of await writes(app)) {
      if (part === 0) zones.push([])
      for (let i = 0; i * 4 + 3 < data.length; i++) if (data[i * 4 + 3]) zones.at(-1)!.push(part * 15 + i)
    }
    return zones
  }
  await expect.poll(painted, { timeout: 10_000 }).toEqual([[64], [64, 66]])
  // Nothing more comes after them.
  await page.waitForTimeout(500)
  expect(await painted()).toEqual([[64], [64, 66]])
})

test('colours that could not be written give way to those of the keyboard', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { silent: '5,4,0', replies: ONE_ZONE })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Lighting')
  await brush(app, '#ff8800')
  const key = page.locator('[data-key="3-1"]')
  await key.click()
  await expect(key).toHaveAttribute('data-led', '#ff8800')
  await expect(key).not.toHaveAttribute('data-led', '#ff8800', { timeout: 10_000 })
  await expect(page.getByRole('button', { name: 'OK', exact: true })).toBeVisible()
  // The next stroke is written as usual.
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await page.evaluate(() => (window as unknown as { hush: Set<string> }).hush.clear())
  const before = (await sent(app)).filter((c) => c === '5,4,0').length
  await key.click()
  await expect.poll(async () => (await sent(app)).filter((c) => c === '5,4,0').length).toBe(before + 9)
  await expect(key).toHaveAttribute('data-led', '#ff8800')
})

test('nothing is painted nor erased until the painting is on', async ({ app }) => {
  const { page } = app
  await plug(app, [0, 0, 2, 0], { replies: ONE_ZONE })
  await expect(page.getByRole('navigation')).toBeVisible()
  await app.open('Lighting')
  const key = (id: string) => page.locator(`[data-key="${id}"]`)
  const tryKeys = async () => {
    await key('3-1').click()
    await key('3-1').click({ button: 'right' })
    await slide(key('3-1'), key('3-3'))
    await slide(key('3-1'), key('3-3'), 'right')
    for (const k of ['Enter', 'Delete']) await key('3-1').press(k)
    await page.waitForTimeout(300)
  }
  await expect(paintButton(app)).toHaveAttribute('aria-pressed', 'false')
  // Choosing the colour does not turn it on.
  await page.getByLabel('Brush colour').fill('#ff8800')
  await expect(paintButton(app)).toHaveAttribute('aria-pressed', 'false')
  await tryKeys()
  expect(await paints(app)).toBe(0)
  await brush(app, '#ff8800')
  await key('3-1').click()
  await expect.poll(() => paints(app)).toBeGreaterThan(0)
  await paintButton(app).click()
  await page.waitForTimeout(300)
  const before = await paints(app)
  await tryKeys()
  expect(await paints(app)).toBe(before)
})

test('the left button paints and the right one erases, by clicks and by sliding', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Settings')
  await page.getByRole('switch', { name: /^Live preview/ }).click()
  await app.open('Lighting')
  await brush(app, '#ff8800')
  const key = (n: number) => page.locator(`[data-key="3-${n}"]`)
  const painted = page.locator('[data-key^="3-"][data-led="#ff8800"]')
  await key(1).click()
  await expect(painted).toHaveCount(1)
  await key(1).click({ button: 'right' })
  await expect(painted).toHaveCount(0)
  // Back to the colour of the effect, read again.
  await expect(key(1)).toHaveAttribute('data-led', /^#/)
  await slide(key(1), key(8))
  await expect(painted).toHaveCount(8)
  await slide(key(3), key(6), 'right')
  await expect(painted).toHaveCount(4)
  // Without a mouse.
  await key(1).press('Delete')
  await key(2).press('Backspace')
  await expect(painted).toHaveCount(2)
  await key(1).press('Enter')
  await expect(painted).toHaveCount(3)
  // Read again from the keyboard.
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await page.getByRole('button', { name: 'Keys', exact: true }).click()
  await expect(painted).toHaveCount(3)
})

test('the button that starts a stroke decides for all of it', async ({ app }) => {
  const { page } = app
  await app.connect()
  await brush(app, '#ff8800')
  const key = (n: number) => page.locator(`[data-key="3-${n}"]`)
  const painted = page.locator('[data-key^="3-"][data-led="#ff8800"]')
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    for (const type of ['pointerdown', 'pointerup'] as const) window.addEventListener(type, (e) => seen.push(`${type} ${e.button}/${e.buttons}`), true)
  })
  await key(1).hover()
  await page.mouse.down()
  await key(3).hover()
  await page.mouse.down({ button: 'right' })
  await key(5).hover()
  await page.mouse.up({ button: 'right' })
  await key(7).hover()
  await page.mouse.up()
  await key(8).hover()
  await expect(painted).toHaveCount(7)
  // A second button makes no event of its own: only the first press and the last release do.
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['pointerdown 0/1', 'pointerup 0/0'])
})

test('the LEDs of the decor are erased with the right button and with Delete', async ({ app }) => {
  const { page } = app
  await app.connect()
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await page.getByRole('button', { name: 'Painted LEDs' }).click()
  const led = (n: number) => page.getByRole('button', { name: `LED ${n}`, exact: true })
  const lit = async () => (await strip(app)).split('#ff8800').length - 1
  await led(3).click()
  await led(3).press('Enter')
  await page.waitForTimeout(300)
  expect(await lit()).toBe(0)
  await brush(app, '#ff8800')
  await slide(led(3), led(8))
  await expect.poll(lit).toBe(6)
  await slide(led(5), led(6), 'right')
  await expect.poll(lit).toBe(4)
  await led(3).press('Delete')
  await expect.poll(lit).toBe(3)
})

test('a change of profile turns the painting off, on the keys and on the decor', async ({ app }) => {
  const { page } = app
  await app.connect()
  await brush(app, '#ff8800')
  // Another zone is still the same profile.
  await page.getByRole('button', { name: 'Decor', exact: true }).click()
  await expect(page.locator('.side-leds').first()).toBeVisible()
  await expect(paintButton(app)).toHaveAttribute('aria-pressed', 'true')
  await app.activeProfile().selectOption({ index: 1 })
  await expect(paintButton(app)).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'LED 3', exact: true }).click()
  await page.waitForTimeout(300)
  expect(await strip(app)).not.toContain('#ff8800')
  await brush(app, '#ff8801')
  await page.getByRole('button', { name: 'LED 3', exact: true }).click()
  await expect.poll(() => strip(app)).toContain('#ff8801')
})
