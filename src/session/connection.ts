import { AppError } from '../i18n'
import { FILTER, FILTERS, Transport, isIdentity, type HidPort } from '../protocol/transport'
import { wait } from '../wait'

/** Time left for the keyboard to restart and accept a new connection. */
export const RESTART_LIMIT = 15000
export const isOurs = (d: HIDDevice) =>
  isIdentity(d.vendorId, d.productId) &&
  d.collections.some((c) => c.usagePage === FILTER.usagePage && c.usage === FILTER.usage)

export async function findKeyboard(): Promise<HIDDevice> {
  if (!navigator.hid) throw new AppError((m) => m.errors.hidUnavailable)
  const known = (await navigator.hid.getDevices()).find(isOurs)
  const found = known ?? (await navigator.hid.requestDevice({ filters: FILTERS })).find(isOurs)
  if (!found) throw new AppError((m) => m.errors.notFound)
  return found
}

/** Just after being plugged in, the keyboard may refuse to open: keep trying for a few seconds. */
export async function openReturning(): Promise<{ port: HidPort; transport: Transport }> {
  for (const end = performance.now() + RESTART_LIMIT; ; await wait(250)) {
    const port = (await navigator.hid.getDevices()).find(isOurs)
    try {
      if (!port) throw new AppError((m) => m.errors.notFoundReplug)
      const transport = new Transport(port)
      await transport.open()
      return { port, transport }
    } catch (e) {
      if (performance.now() > end) throw e
    }
  }
}
