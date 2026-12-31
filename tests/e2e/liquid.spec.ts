import { expect, test, type TestApp } from './app'
import { shrink } from './window'

test('the flask of the logo stands up again, and quick strikes make it fall on the name and break, then all goes back', async ({ app }) => {
  const { page } = app
  // The clock of the page only moves when asked: nothing depends on the speed of the computer.
  await page.clock.install()
  await page.reload()
  await app.connect()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  const brand = page.locator('.brand')
  const lean = () => brand.evaluate((b) => parseFloat(getComputedStyle(b).getPropertyValue('--lean')))
  const strike = async () => {
    await brand.evaluate((b) => b.querySelector<HTMLElement>('.vessel')!.click())
    return lean()
  }
  const tilts: number[] = []
  for (let i = 0; i < 3; i++) {
    tilts.push(await strike())
    await page.clock.runFor(120)
  }
  expect(tilts[0]).toBeGreaterThan(0)
  expect(tilts[1]).toBeGreaterThan(tilts[0])
  expect(tilts[2]).toBeGreaterThan(tilts[1])
  await page.clock.runFor(500)
  await expect.poll(lean).toBe(0)
  // Slow strikes never add up, even more of them than the flask can take.
  for (let i = 0; i < 11; i++) {
    expect(await strike()).toBe(tilts[0])
    await page.clock.runFor(500)
    await expect.poll(lean).toBe(0)
  }
  await expect(brand).toHaveClass(/whole/)
  // Ten quick strikes at most.
  for (let i = 0; i < 10 && (await brand.getAttribute('class'))!.includes('whole'); i++) {
    await strike()
    await page.clock.runFor(50)
  }
  await expect(brand).toHaveClass(/falling/)
  await page.clock.runFor(400)
  await expect(brand).toHaveClass(/broken/)
  await page.clock.runFor(6500)
  await expect(brand).toHaveClass(/whole/)
  expect(await lean()).toBe(0)
  await expect(page.getByRole('img', { name: 'Keylixir' })).toBeVisible()
  await expect(brand.locator('canvas')).toHaveCount(0)
})

test('a menu opens against its button, up or down, and is used with the keyboard', async ({ app }) => {
  const { page } = app
  await shrink(app)
  await app.connect()
  await app.open('Settings')
  /** Tells if the open list touches its button on this side. */
  const touches = (menu: ReturnType<TestApp['activeProfile']>, side: 'above' | 'below') => menu.evaluate((select, at) => {
    const { left, width, top, bottom } = select.getBoundingClientRect()
    return !!document.elementFromPoint(left + width / 2, at === 'above' ? top - 14 : bottom + 14)?.closest('.menu')
  }, side)
  await app.activeProfile().click()
  await expect.poll(() => touches(app.activeProfile(), 'below')).toBe(true)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(app.activeProfile()).toHaveValue('1')

  const sleep = page.getByRole('combobox', { name: 'Turn the lighting off after' })
  await expect(sleep).toBeEnabled()
  const before = await sleep.inputValue()
  await sleep.click()
  await expect.poll(() => touches(sleep, 'above')).toBe(true)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(sleep).toHaveValue(before)
})

test('the waves go on while the app is in sight, also behind another window, rest when it is hidden, and the chosen effect pours into the next', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Lighting')
  // The windows of the tests take the focus from each other, and cover each other.
  const place = (focus: boolean, hidden: boolean) => page.evaluate(([focus, hidden]) => {
    document.hasFocus = () => focus
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  }, [focus, hidden])
  // At rest, the liquid of the effects and the sliders is drawn by the canvas behind the page: see board.ts.
  const waves = () => page.evaluate(() => [
    String((document.querySelector('main > canvas.liquid-board') as HTMLCanvasElement & { draws?: number }).draws),
  ])
  for (const focus of [true, false]) {
    await place(focus, false)
    const before = await waves()
    expect(before).toHaveLength(1)
    await expect.poll(async () => (await waves()).filter((wave, i) => wave === before[i]).length, `focus: ${focus}`).toBe(0)
  }
  await place(false, true)
  // A frame already asked for can still come.
  await page.waitForTimeout(100)
  const resting = await waves()
  await page.waitForTimeout(300)
  expect(await waves()).toEqual(resting)
  await place(true, false)

  const effect = page.locator('.effects button').nth(10)
  await effect.click()
  await expect(effect).toHaveAttribute('aria-pressed', 'true')
  // It ends behind the chosen effect, in another column, where the canvas takes it back from the stream.
  await expect(effect).toHaveAttribute('data-poured', '', { timeout: 6000 })
  expect(await page.locator('.effects .pool path').evaluateAll((all) => all.filter((p) => p.getAttribute('d')).length)).toBe(0)
  // Only the name under the liquid is written for it, also after a change of mind on the way.
  const lit = page.locator('.effects [data-lit]')
  await expect(lit).toHaveText([await effect.innerText()])
  await page.locator('.effects button').nth(3).click()
  await page.waitForTimeout(150)
  const last = page.locator('.effects button').nth(5)
  await last.click()
  await expect(page.locator('.effects .stream').last()).toBeHidden()
  await expect(lit).toHaveText([await last.innerText()])
})

test('the liquid of a chosen button stays in front of its grey shape during a click', async ({ app }) => {
  const { page } = app
  await app.connect()
  for (const group of ['.effects', '.choice']) {
    const chosen = page.locator(`${group} > [data-lit]`).first()
    await chosen.hover()
    await page.mouse.down()
    // Any of these would hold the grey shape in front of the liquid.
    await page.waitForTimeout(100)
    expect(await chosen.evaluate((e) => { const s = getComputedStyle(e); return [s.scale, s.transform, s.opacity, s.zIndex, s.isolation] }), group).toEqual(['none', 'none', '1', 'auto', 'auto'])
    await page.screenshot({ path: test.info().outputPath(`press${group}.png`) })
    await page.mouse.up()
  }
})

test('the liquid runs from one lighting zone to the other', async ({ app }) => {
  const { page } = app
  await app.connect()
  const stream = page.locator('.toolbar > .choice:first-child .moving .stream').first()
  for (const [zone, sign] of [['Decor', 'Left side'], ['Keys', 'Painted keys']]) {
    await page.getByRole('button', { name: zone, exact: true }).click()
    await expect(page.getByText(sign, { exact: true })).toBeVisible()
    // The new zone is on screen, and the stream is still on its way.
    await expect.poll(() => stream.evaluate((e) => getComputedStyle(e.closest('.moving')!).display !== 'none' && !!e.getAttribute('d')), { intervals: [20] }).toBe(true)
    await page.screenshot({ path: test.info().outputPath(`stream-${zone}.png`), clip: { x: 0, y: 70, width: 500, height: 70 } })
    await expect(page.getByRole('button', { name: zone, exact: true })).toHaveAttribute('data-lit', '')
  }
})

test('the liquid of a menu runs to the choice under the pointer, and goes back to the chosen one', async ({ app }) => {
  const { page } = app
  await app.connect()
  const menu = app.activeProfile()
  const lit = () => menu.locator('option').evaluateAll((all) => all.flatMap((o, i) => (o.hasAttribute('data-lit') ? [i] : [])))
  await menu.click()
  await expect.poll(lit).toEqual([0])
  await menu.locator('option').nth(2).hover()
  await expect.poll(() => menu.locator('.moving .stream').first().evaluate((e) => getComputedStyle(e.closest('.moving')!).display !== 'none' && (e.getAttribute('d') ?? '').length > 0), { intervals: [20] }).toBe(true)
  await page.screenshot({ path: test.info().outputPath('menu-stream.png') })
  await expect.poll(lit).toEqual([2])
  await page.screenshot({ path: test.info().outputPath('menu-after.png') })
  // Several choices in a row: the liquid ends under the last one.
  for (const i of [3, 1, 0, 1]) await menu.locator('option').nth(i).hover()
  await expect.poll(lit).toEqual([1])
  await page.keyboard.press('Escape')
  await expect(menu).toHaveValue('0')
  await menu.click()
  await expect.poll(lit).toEqual([0])
})

test('the selected keys that touch share one liquid, and keep their names above it', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const key = (id: string) => page.locator(`[data-key="${id}"]`)
  /** Tells if the shape of the liquid covers the middle of the space between two keys. */
  const joined = (one: string, other: string) => page.evaluate(([a, b]) => {
    const shape = document.querySelector<SVGPathElement>('.fused clipPath path')!
    const [p, q] = [a, b].map((id) => document.querySelector(`[data-key="${id}"]`)!.getBoundingClientRect())
    const board = document.querySelector('.board')!.getBoundingClientRect()
    const unit = Number(shape.getAttribute('transform')!.match(/[\d.]+/)![0])
    return shape.isPointInFill(new DOMPoint(((p.right + q.left) / 2 - board.left) / unit, ((p.top + p.bottom) / 2 - board.top) / unit))
  }, [one, other])
  // Q, S and D, then G, which is alone.
  for (const id of ['3-1', '3-2', '3-3', '3-5']) await key(id).click()
  await expect(page.locator('[data-wet]')).toHaveCount(4)
  expect(await joined('3-1', '3-2')).toBe(true)
  expect(await joined('3-2', '3-3')).toBe(true)
  expect(await joined('3-3', '3-4')).toBe(false)
  // Under the pointer too, nothing holds the name below the liquid.
  for (const part of ['.cap', '.face']) {
    expect(await key('3-5').locator(part).evaluate((e) => { const s = getComputedStyle(e); return [s.transform, s.isolation, s.zIndex, s.clipPath] }), part).toEqual(['none', 'auto', 'auto', 'none'])
  }
  await key('3-2').click()
  await expect(key('3-2')).not.toHaveAttribute('data-wet')
  expect(await joined('3-1', '3-2')).toBe(false)
})

test('a key that empties below a selected one goes down like the others', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  const choose = (name: string) => page.locator('.toolbar').getByRole('button', { name, exact: true }).click()
  // The frames are played by hand, to stop while the keys empty.
  await page.evaluate(() => {
    let time = performance.now(), id = 1e6
    const frames = new Map<number, FrameRequestCallback>()
    performance.now = () => time
    window.requestAnimationFrame = (draw) => { frames.set(++id, draw); return id }
    window.cancelAnimationFrame = (at) => { frames.delete(at) }
    Object.assign(window, { play: (count: number) => {
      while (count--) {
        time += 16
        const due = [...frames.values()]
        frames.clear()
        for (const draw of due) draw(time)
      }
    } })
  })
  const play = (count: number) => page.evaluate((n) => (window as unknown as { play: (n: number) => void }).play(n), count)
  /** Height of the liquid in each key named, as a part of the key. */
  const heights = (...ids: string[]) => page.evaluate((names) => names.map((name) => {
    const button = document.querySelector(`[data-key="${name}"]`)!.getBoundingClientRect()
    const body = [...document.querySelectorAll('.fused .sheet > g')].find((g) => g.getAttribute('fill')!.endsWith(`-${name})`))!.children[1]
    return (button.bottom - body.getBoundingClientRect().top) / button.height
  }), ids)
  await choose('All')
  await play(300)
  await choose('ZQSD')
  await play(14)
  // S stays full. X, below it, F, beside D, and N, far from them, empty together.
  const [s, x, f, n] = await heights('3-2', '4-3', '3-4', '4-7')
  expect(s).toBeGreaterThan(0.85)
  for (const height of [x, f, n]) {
    expect(height).toBeGreaterThan(0.1)
    expect(height).toBeLessThan(0.5)
  }
})

test('one canvas behind the page draws the panels and what moves at rest, across the whole width, and the drawings come back without it', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1900, 900))
  await app.open('Settings')
  const state = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('main > canvas.liquid-board'), main = document.querySelector('main')!
    return {
      canvas: canvas ? canvas.clientWidth - main.clientWidth : null,
      shaded: document.querySelectorAll('main [data-shaded]').length,
      poured: document.querySelectorAll('main [data-poured]').length,
      panel: getComputedStyle(document.querySelector('main section')!).backgroundColor,
      pools: [...document.querySelectorAll('main .pour .pool path')].filter((p) => p.getAttribute('d')).length,
    }
  })
  await expect.poll(state).toMatchObject({ canvas: 0, panel: 'rgba(0, 0, 0, 0)', pools: 0 })
  const drawn = await state()
  expect(drawn.shaded).toBeGreaterThan(10)
  expect(drawn.poured).toBeGreaterThan(2)
  // The graphics driver can take the canvas away: everything is drawn by the page again.
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>('main > canvas.liquid-board')!.getContext('webgl')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect.poll(state).toMatchObject({ canvas: null, shaded: 0, poured: 0, panel: 'rgb(29, 32, 37)' })
  expect((await state()).pools).toBeGreaterThan(2)
  await page.getByRole('button', { name: 'Abyss', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Abyss', exact: true })).toHaveAttribute('data-lit', '', { timeout: 6000 })
})

test('a second canvas draws the bar and its logo at rest, gives the logo back to the page under the pointer, and everything comes back without it', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Settings')
  const state = () => page.evaluate(() => ({
    canvas: !!document.querySelector('.bar > canvas.liquid-board'),
    logo: document.querySelector('.potion')!.hasAttribute('data-pictured'),
    flask: getComputedStyle(document.querySelector('.potion .flask')!).opacity,
    marked: document.querySelectorAll('.bar :is([data-shaded], [data-drawn], [data-poured])').length,
    pools: [...document.querySelectorAll('nav .pool path')].filter((p) => p.getAttribute('d')).length,
  }))
  await expect.poll(state).toMatchObject({ canvas: true, logo: true, flask: '0', marked: 3, pools: 0 })
  await expect(page.getByRole('img', { name: 'Keylixir' })).toBeVisible()
  // Under the pointer the flask turns: the page draws it, and the canvas takes it back once it is still.
  await page.locator('.potion .vessel').hover({ force: true })
  expect(await state()).toMatchObject({ logo: false, flask: '1' })
  await page.mouse.move(640, 500)
  await expect.poll(state).toMatchObject({ logo: true })
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>('.bar > canvas.liquid-board')!.getContext('webgl')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect.poll(state).toMatchObject({ canvas: false, logo: false, flask: '1', marked: 0 })
  expect((await state()).pools).toBeGreaterThan(2)
  // The logo stays with the page.
  await page.waitForTimeout(300)
  expect((await state()).logo).toBe(false)
})

test('a page is as tall as what it shows, also after a longer one', async ({ app }) => {
  const { page } = app
  await app.connect()
  /** Height left below the page that can be scrolled to, and height of the canvas out of the page. */
  const extra = () => page.evaluate(() => {
    const shell = document.querySelector('.shell')!, main = document.querySelector('main')!.getBoundingClientRect()
    const canvas = document.querySelector('main > canvas')!.getBoundingClientRect()
    return [Math.round(shell.scrollHeight - Math.max(shell.clientHeight, main.bottom + shell.scrollTop)), Math.max(0, Math.round(canvas.bottom - main.bottom))]
  })
  for (const long of ['Lighting', 'Settings']) {
    for (const short of ['Calibration', 'Macros', 'Profiles']) {
      await app.open(long)
      await page.locator('.shell').evaluate((e) => e.scrollTo(0, e.scrollHeight))
      await app.open(short)
      await expect.poll(extra, `${long} then ${short}`).toEqual([0, 0])
    }
  }
})

test('nothing of a closed fold is drawn, and all of it once open', async ({ app }) => {
  const { page } = app
  await app.connect()
  await app.open('Sensitivity')
  /** Tells whether the canvas draws something in the middle of the first choice of the lesson. */
  const drawn = () => page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('main > canvas')!
    const r = document.querySelector('details .choice button')!.getBoundingClientRect(), c = canvas.getBoundingClientRect()
    // Read in the frame that draws it: the canvas is empty again afterwards.
    const gl = canvas.getContext('webgl')!, pixel = new Uint8Array(4)
    const draws = gl.clear.bind(gl)
    return new Promise<boolean>((done) => {
      gl.clear = (mask) => {
        draws(mask)
        gl.clear = draws
        queueMicrotask(() => {
          const k = canvas.width / c.width
          gl.readPixels(Math.round((r.left + r.width / 2 - c.left) * k), Math.round((c.bottom - r.top - r.height / 2) * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          // Below the page, there is no canvas at all.
          done(r.top + r.height / 2 < c.bottom && pixel[3] > 0 && pixel[2] > 120)
        })
      }
    })
  })
  await expect.poll(drawn).toBe(false)
  await page.getByText('How it works').click()
  await expect.poll(drawn).toBe(true)
  await page.getByText('How it works').click()
  await expect.poll(drawn).toBe(false)
})
