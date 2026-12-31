import type { TestApp } from './app'

export interface Fake {
  /** Text of `keyz-rates`, left by a version that kept a rate for each profile. */
  rates?: string
  /** First three bytes of a command that never gets an answer. Taken out of `window.hush`, it is answered again. */
  silent?: string
  /** Time it takes to answer when a key is written, in ms: its code, its performance or its colour. */
  slow?: number
  /** Time it takes to answer a reading that comes with each reading of the whole keyboard, in ms. The others are answered at once. */
  late?: number
  /** First three bytes of a command that cannot be sent. */
  broken?: string
  /** First three bytes of a command during which the keyboard is unplugged: it gets no answer. */
  unplugged?: string
  /** Answers by the first four bytes of the command. The others repeat the command. */
  replies?: Record<string, number[]>
  /**
   * Like the real keyboard, leaves the USB bus when its rate is written, without answering. It comes back after `after` ms, or never,
   * under the identity `productId`, with the new rate only if it `keeps` it.
   */
  restart?: { after: number | null; productId?: number; keeps?: boolean }
}

const row = (q: number, d: number) => [0, 0, q & 255, q >> 8, 0, 0, d & 255, d >> 8]
const shape = (x: number) => (12 << 11) | (x * 4 << 4) | 1
/** Two keys on the fourth row, in columns 1 and 3: Q and D on this AZERTY keyboard. */
export const TWO_KEYS: Record<string, number[]> = {
  '3,5,3,0': [3, 5, 3, ...row(shape(1), shape(2))],
  '3,1,0,3': [3, 1, 0, 3, ...row(4, 7)],
  '3,6,0,3': [3, 6, 0, 3, ...row(4, 7)],
}

/** Puts a keyboard of this firmware in place of the real ones. Every command received is kept, see `sent`, and what is written to the keys, see `writes`. */
export async function plug(app: TestApp, firmware: number[], { rates, silent, slow = 0, late = 0, broken, unplugged, replies = {}, restart }: Fake = {}) {
  await app.page.addInitScript(({ version, rates, silent, slow, late, broken, unplugged, replies, restart }) => {
    const sent: string[] = []
    const writes: number[][] = []
    const hush = new Set(silent ? [silent] : [])
    let rate = 0
    const make = (productId: number) => {
      const device = Object.assign(new EventTarget(), {
        vendorId: 0x1ca6, productId, productName: 'Fake', opened: false,
        collections: [{ usagePage: 0xffb0, usage: 1 }],
        async open() { device.opened = true },
        async close() { device.opened = false },
        async sendReport(_: number, data: Uint8Array) {
          const q = Array.from(data)
          const command = q.slice(0, 3).join()
          sent.push(command)
          if (command === broken) throw new Error('usb')
          if (restart && command === '2,5,2') {
            if (restart.keeps !== false) rate = q[3]
            setTimeout(leave, 20)
            return
          }
          if (command === unplugged) {
            setTimeout(leave, 20)
            return
          }
          if (hush.has(command)) return
          // An advanced function that is written is then read back.
          if (q[0] === 6 && q[1] === 2) replies[`6,1,${q[2]},${q[3]}`] = [6, 1, ...q.slice(2)]
          const reply = new Uint8Array(64)
          const known = replies[q.slice(0, 4).join()]
          reply.set(known ?? (q[0] === 1 ? [1, 2, 1, 0, 0, 0x39, 0, 0x25, ...version] : command === '2,5,0' ? [2, 5, 0, 4, 0, 1, 2, 3] : command === '2,5,1' ? [2, 5, 1, rate] : q))
          const answer = () => device.dispatchEvent(Object.assign(new Event('inputreport'), { data: new DataView(reply.buffer) }))
          const written = (q[0] === 4 && q[1] === 2) || (q[0] === 3 && q[1] === 4) || (q[0] === 5 && q[1] === 4)
          if (written) writes.push(q)
          if (written && slow) setTimeout(answer, slow)
          else if (late && command === '2,4,1') setTimeout(answer, late)
          else queueMicrotask(answer)
        },
      })
      return device
    }
    let device = make(0x3925)
    let present = true
    const list = async () => (present ? [device] : [])
    const hid = Object.assign(new EventTarget(), { getDevices: list, requestDevice: list })
    Object.defineProperty(navigator, 'hid', { value: hid })
    const tell = (type: string) => hid.dispatchEvent(Object.assign(new Event(type), { device }))
    const leave = () => {
      present = false
      tell('disconnect')
      if (!restart || restart.after === null) return
      setTimeout(() => {
        device = make(restart.productId ?? 0x3925)
        present = true
        tell('connect')
      }, restart.after)
    }
    /** A report that the keyboard sends by itself. */
    const report = (...bytes: number[]) => {
      const data = new Uint8Array(64)
      data.set(bytes)
      device.dispatchEvent(Object.assign(new Event('inputreport'), { data: new DataView(data.buffer) }))
    }
    Object.assign(window, { sent, writes, tell, replies, report, hush })
    if (rates) localStorage.setItem('keyz-rates', rates)
    localStorage.setItem('keyz-auto-connect', '1')
  }, { version: firmware, rates, silent, slow, late, broken, unplugged, replies, restart })
  await app.page.reload()
}
export const sent = (app: TestApp) => app.page.evaluate(() => (window as unknown as { sent: string[] }).sent)
export const writes = (app: TestApp) => app.page.evaluate(() => (window as unknown as { writes: number[][] }).writes)
