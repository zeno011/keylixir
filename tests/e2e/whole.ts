import path from 'node:path'
import { build } from 'vite'
import type { TestApp } from './app'

let script: Promise<string> | undefined
/** The simulated keyboard of the app, as a script for the page. */
const simulated = () => script ??= (async () => {
  const built = await build({
    configFile: false, logLevel: 'silent',
    build: { write: false, minify: false, lib: { entry: path.join(import.meta.dirname, '..', '..', 'src', 'protocol', 'mock.ts'), formats: ['iife'], name: 'simulated', fileName: 'simulated' } },
  })
  const [{ output }] = built as { output: { code: string }[] }[]
  return output[0].code
})()

/**
 * Puts a whole simulated keyboard in place of the real ones: unlike the demo, the app takes it for a real one and keeps its loans on
 * the disk. What it holds stays when the page is loaded again, as in a keyboard whose app was cut short.
 */
export async function plugWhole(app: TestApp, firmware: number[]) {
  const code = await simulated()
  await app.page.addInitScript(`${code}
    ;(() => {
      if (location.protocol !== 'app:') return
      const port = new (simulated.MockKeyboard ?? simulated)()
      const kept = JSON.parse(localStorage.getItem('test-keyboard') ?? '{"store":[],"profile":0}')
      port.store = new Map(kept.store)
      port.profile = kept.profile
      const send = port.sendReport.bind(port)
      port.sendReport = async (...a) => {
        await send(...a)
        const q = new Uint8Array(a[1])
        const writes = (q[0] === 3 && q[1] === 4) || (q[0] >= 4 && q[0] <= 7 && [2, 4].includes(q[1])) || (q[0] === 2 && [2, 4].includes(q[2]))
        if (writes) localStorage.setItem('test-keyboard', JSON.stringify({ store: [...port.store], profile: port.profile }))
      }
      window.keyboard = port
      const emit = port.emit.bind(port)
      port.emit = (...b) => emit(...(b[0] === 1 ? [1, 2, 1, 0, 0, 0x39, 0, 0x25, ${firmware.join()}] : b))
      Object.assign(port, { vendorId: 0x1ca6, productId: 0x3925, collections: [{ usagePage: 0xffb0, usage: 1 }] })
      const list = async () => [port]
      Object.defineProperty(navigator, 'hid', { value: Object.assign(new EventTarget(), { getDevices: list, requestDevice: list }) })
      localStorage.setItem('keyz-auto-connect', '1')
    })()`)
  await app.page.reload()
}
