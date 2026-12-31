import { expect, test, type TestApp } from './app'

/** What the page holds, once everything that nothing uses any more is gone. */
async function held(app: TestApp) {
  const cdp = await app.page.context().newCDPSession(app.page)
  await cdp.send('Performance.enable')
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  await cdp.detach()
  const of = (name: string) => metrics.find((m) => m.name === name)!.value
  const contexts = await app.page.evaluate(() => (window as unknown as { contexts: WeakRef<WebGLRenderingContext>[] }).contexts.filter((r) => r.deref()?.isContextLost() === false).length)
  return { nodes: of('Nodes'), listeners: of('JSEventListeners'), contexts }
}

test('a page that goes away is released: connecting again and again holds nothing more', async ({ app }) => {
  const { page } = app
  await page.addInitScript(() => {
    const contexts: WeakRef<object>[] = []
    Object.assign(window, { contexts })
    const make = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
      const context = (make as (...a: unknown[]) => object | null).apply(this, a)
      if (context && a[0] === 'webgl') contexts.push(new WeakRef(context))
      return context
    } as typeof make
  })
  await page.reload()
  const cycle = async () => {
    await app.connect()
    await app.open('Settings')
    await app.open('Profiles')
    await expect(page.locator('main > canvas.liquid-board')).toHaveCount(1)
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    // The demo keyboard is closed, and the last movements end.
    await page.waitForTimeout(1500)
  }
  await cycle()
  const once = await held(app)
  for (let i = 0; i < 5; i++) await cycle()
  const often = await held(app)
  expect(often.contexts).toBe(once.contexts)
  expect(often.listeners).toBeLessThanOrEqual(once.listeners + 10)
  expect(often.nodes).toBeLessThanOrEqual(once.nodes + 100)
})
