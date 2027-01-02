import { expect, test } from './app'
import { overflow, shrink } from './window'

const PAGES = {
  Lighting: 'Effect colour', 'Key map': 'Select a key to change it.', Sensitivity: 'Show on the keyboard', Advanced: 'Select two keys.',
  Calibration: 'Start calibration', Macros: 'Macro 1', Profiles: 'On the keyboard', Settings: 'Polling rate',
}

test('every page opens, without overflowing at the smallest size', async ({ app }) => {
  await shrink(app)
  await app.connect()
  for (const [name, content] of Object.entries(PAGES)) {
    await app.open(name)
    await expect(app.page.getByText(content).first()).toBeVisible()
    expect(await overflow(app), `width of ${name}`).toBeLessThanOrEqual(0)
  }
})

test('the window is moved by the strip at its top, which holds the buttons of Windows, and nothing goes under it', async ({ app }) => {
  const { page } = app
  const strip = () => page.evaluate(() => {
    const overlay = (navigator as unknown as { windowControlsOverlay: { visible: boolean } }).windowControlsOverlay
    const box = document.querySelector('.strip')!
    const next = document.querySelector('.welcome, .shell')!.getBoundingClientRect()
    return {
      buttons: overlay.visible, drag: getComputedStyle(box).getPropertyValue('-webkit-app-region'), height: box.getBoundingClientRect().height,
      gap: next.top - box.getBoundingClientRect().bottom, below: Math.round(next.bottom - innerHeight),
    }
  })
  const whole = { buttons: true, drag: 'drag', height: 32, gap: 0, below: 0 }
  await shrink(app)
  await expect(page.locator('.welcome')).toBeVisible()
  await expect.poll(strip).toEqual(whole)
  await app.connect()
  await expect.poll(strip).toEqual(whole)
})

for (const [language, settings, said] of [
  ['en-US', 'Settings', 'Independent project, not affiliated with, approved or supported by The G-Lab.'],
  ['fr', 'Réglages', 'Projet indépendant, ni affilié à The G-Lab, ni approuvé ou soutenu par la marque.'],
]) {
  test.describe(language, () => {
    test.use({ language })
    test('the welcome page and the settings say that the app is independent', async ({ app }) => {
      await shrink(app)
      await expect(app.page.getByText(said)).toBeInViewport({ ratio: 1 })
      await app.connect()
      await app.open(settings)
      await expect(app.page.getByText(said)).toBeVisible()
    })
  })
}

test('the colours light every page without covering the text, and stay still without the live preview', async ({ app }) => {
  const { page } = app
  const lit = () => page.locator('.key[data-led]').count()
  const preview = page.getByRole('switch', { name: /^Live preview/ })
  await app.connect()
  for (const name of ['Key map', 'Sensitivity', 'Advanced', 'Calibration']) {
    await app.open(name)
    await expect.poll(lit, name).toBeGreaterThan(90)
    // White, grey and blue, whatever the light.
    const faces = await page.locator('.key .face').evaluateAll((all) => new Set(all.map((c) => getComputedStyle(c).backgroundColor)).size)
    expect(faces, `key faces on ${name}`).toBe(3)
  }
  const reminder = () => app.page.getByRole('button', { name: 'Turn on the live preview in Settings' })
  await expect(reminder()).toHaveCount(0)
  await app.open('Settings')
  await preview.uncheck()
  await app.restart()
  await app.connect()
  const colours = () => app.page.locator('.key').evaluateAll((all) => all.map((k) => (k as HTMLElement).dataset.led ?? '').join())
  for (const name of ['Lighting', 'Key map']) {
    await app.open(name)
    await expect.poll(() => app.page.locator('.key[data-led]').count(), name).toBeGreaterThan(90)
    // The effect moves on in the keyboard, not on screen once the few readings are done.
    await expect.poll(async () => { const before = await colours(); await app.page.waitForTimeout(500); return before === await colours() }, name).toBe(true)
    const before = await colours()
    await app.page.waitForTimeout(1200)
    expect(await colours(), name).toBe(before)
  }
  // A change of effect is shown: this one only lights painted keys.
  await app.open('Lighting')
  await app.page.getByRole('button', { name: 'Painted keys' }).click()
  await expect.poll(() => app.page.locator('.key[data-led]').count()).toBe(0)
  await app.page.locator('.effects').getByRole('button', { name: 'Rainbow', exact: true }).click()
  await expect.poll(() => app.page.locator('.key[data-led]').count()).toBeGreaterThan(90)
  await reminder().click()
  await app.page.getByRole('switch', { name: /^Live preview/ }).check()
  await app.open('Key map')
  await expect(reminder()).toHaveCount(0)
  const moving = await colours()
  await expect.poll(colours).not.toBe(moving)
})

test('the icons of the menu line up', async ({ app }) => {
  await app.connect()
  const icons = await app.page.locator('nav button .icon').evaluateAll((all) => all.map((icon) => {
    const { x, y, width, height } = (icon as SVGSVGElement).getBBox()
    return { page: icon.parentElement!.textContent, middle: x + width / 2, top: y, bottom: y + height }
  }))
  expect(icons).toHaveLength(8)
  for (const { page, middle, top, bottom } of icons) {
    expect(Math.abs(middle - 12), `middle of ${page}`).toBeLessThan(0.1)
    expect(Math.abs(top - 2.5), `top of ${page}`).toBeLessThan(0.1)
    expect(Math.abs(bottom - 21.5), `bottom of ${page}`).toBeLessThan(0.1)
  }
})

test('a colour theme applies at once, is kept, and the first one leaves nothing behind', async ({ app }) => {
  const colours = () => app.page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    return [getComputedStyle(document.body).backgroundColor, ...['--liquid-a', '--wave-b', '--shade'].map((name) => style.getPropertyValue(name))].join()
  })
  const theme = (name: string) => app.page.getByRole('group', { name: 'Colour theme' }).getByRole('button', { name })
  await app.connect()
  await app.open('Settings')
  const first = await colours()
  const seen = new Set([first])
  for (const name of ['Abyss', 'Absinthe', 'Rose', 'Mercury', 'Lagoon', 'Aurora', 'Citrus', 'Nectar', 'Grenadine', 'Amethyst', 'Amber']) {
    await theme(name).click()
    await expect(theme(name)).toHaveAttribute('aria-pressed', 'true')
    seen.add(await colours())
  }
  expect(seen.size).toBe(12)
  const amber = await colours()
  await app.restart()
  await expect.poll(colours).toBe(amber)
  await app.connect()
  await app.open('Settings')
  await expect(theme('Amber')).toHaveAttribute('aria-pressed', 'true')
  await theme('Elixir').click()
  expect(await colours()).toBe(first)
  expect(await app.page.evaluate(() => document.documentElement.getAttribute('style') ?? '')).toBe('')
})

test('the animations stop from the settings or when the system asks, at once, and the choice is kept', async ({ app }) => {
  const reduce = () => app.page.getByRole('switch', { name: 'Reduce animations' })
  // At rest, the liquid of the bar is drawn by its canvas (see board.ts), and while it pours by its own drawing.
  const wave = () => app.page.evaluate(() => [
    (document.querySelector('.bar > canvas.liquid-board') as HTMLCanvasElement & { draws?: number } | null)?.draws,
    ...[...document.querySelectorAll('nav .pool .crest')].map((e) => e.getAttribute('d')),
  ].join())
  const moves = async () => { const before = await wave(); await app.page.waitForTimeout(400); return before !== await wave() }
  await app.connect()
  await app.open('Settings')
  await expect.poll(moves).toBe(true)
  await reduce().check()
  await expect.poll(moves).toBe(false)
  expect(await app.page.evaluate(() => document.getAnimations().length)).toBe(0)
  await app.restart()
  await app.connect()
  await app.open('Settings')
  await expect(reduce()).toBeChecked()
  await expect.poll(moves).toBe(false)
  // The choice of another page has its liquid at once, without pouring.
  await app.open('Macros')
  await expect(app.page.locator('nav [aria-current]')).toHaveAttribute('data-poured', '')
  await app.open('Settings')
  await reduce().uncheck()
  await expect.poll(moves).toBe(true)
  await app.page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(reduce()).toBeDisabled()
  await expect(reduce()).toBeChecked()
  await expect.poll(moves).toBe(false)
  await app.page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(reduce()).not.toBeChecked()
  await expect.poll(moves).toBe(true)
})

test('the language changes at once and is remembered', async ({ app }) => {
  await app.connect()
  await app.open('Settings')
  await app.page.getByRole('button', { name: 'Français' }).click()
  await expect(app.page.getByRole('heading', { name: 'Réinitialisation' })).toBeVisible()
  await expect(app.page.locator('html')).toHaveAttribute('lang', 'fr')
  await app.restart()
  await expect(app.page.getByRole('button', { name: 'Connecter le clavier' })).toBeVisible()
})

test.describe('on a French computer', () => {
  test.use({ language: 'fr' })
  test('the app starts in French, and its bar fits in a small window', async ({ app }) => {
    await shrink(app)
    await app.connect()
    for (const width of [1040, 1100, 1140, 1200, 1240]) {
      await shrink(app, width)
      await expect.poll(() => app.page.evaluate(() => window.innerWidth), `window of ${width}`).toBe(width)
      expect(await overflow(app), `window of ${width}`).toBeLessThanOrEqual(0)
    }
    await app.open('Affectation')
    await expect(app.page.getByText('Sélectionnez une touche à modifier.')).toBeVisible()
  })
})
