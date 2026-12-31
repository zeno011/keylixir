import { Keyboard } from './keyboard'
import { MockKeyboard } from './mock'
import { Transport } from './transport'

/** Commands that write to the profile. */
export const isWrite = (d: Uint8Array) => (d[0] === 3 && d[1] === 4) || ([4, 5, 6, 7].includes(d[0]) && [2, 4].includes(d[1]))
export const bytes = (d: Uint8Array, n: number) => Array.from(d.slice(0, n))
/** The simulated keyboard, with its connection open. */
export async function demo() {
  const port = new MockKeyboard()
  const transport = new Transport(port, 50)
  await transport.open()
  return { port, transport, kb: new Keyboard(transport) }
}
