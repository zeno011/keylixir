/** Request/answer exchange, one command at a time, on the HID collection of the keyboard. */
import identities from '../../electron/identities.json'
import { AppError } from '../i18n'
import { REPORT_SIZE } from './codec'
import { attemptsOf } from './repeat'
import { wait } from '../wait'

export const FILTER = { vendorId: 0x1ca6, productId: 0x3925, usagePage: 0xffb0, usage: 1 }
/**
 * Accepted USB identities, shared with the main process. In gamepad mode the keyboard restarts
 * under another identity: these are the ones the official website recognises.
 */
export const IDENTITIES = identities.map(([vendor, product]) => [parseInt(vendor, 16), parseInt(product, 16)])
export const isIdentity = (vendor: number, product: number) => IDENTITIES.some(([v, p]) => v === vendor && p === product)
export const FILTERS = IDENTITIES.map(([vendorId, productId]) => ({ ...FILTER, vendorId, productId }))

/** The part of HIDDevice used here: the simulated keyboard implements it too. */
export interface HidPort {
  productName: string
  opened: boolean
  open(): Promise<void>
  close(): Promise<void>
  sendReport(id: number, data: BufferSource): Promise<void>
  addEventListener(type: 'inputreport', cb: (e: { data: DataView }) => void): void
  removeEventListener(type: 'inputreport', cb: (e: { data: DataView }) => void): void
}

export class TimeoutError extends AppError {
  constructor(request: Uint8Array) {
    super((m) => m.errors.timeout(`${request[0]}-${request[1]}`))
    this.name = 'TimeoutError'
  }
}

/** The connection was closed: the keyboard was unplugged, or the user left. The page already says so: no message is shown. */
export class ClosedError extends AppError {
  constructor() {
    super((m) => m.errors.unplugged)
    this.name = 'ClosedError'
  }
}
export class SendError extends AppError {
  constructor(request: Uint8Array, cause: unknown) {
    super((m) => m.errors.send(`${request[0]}-${request[1]}`))
    this.name = 'SendError'
    this.cause = cause
  }
}

/** A truncated answer: what it lacks would be read as zeros. */
export class ShortError extends AppError {
  constructor(request: Uint8Array) {
    super((m) => m.errors.short(`${request[0]}-${request[1]}`))
    this.name = 'ShortError'
  }
}

/** Rest before sending again what could not be sent, in ms. */
export const SEND_REST = 50
/** Longest wait for the report being sent before closing, in ms. It normally takes less than 1 ms. */
const SEND_LIMIT = 1000
/** The keyboard normally answers in less than 10 ms. */
const PROBE_TIMEOUT = 20
const PROBES = 50

interface Pending {
  request: Uint8Array
  /** null when no answer will come. */
  resolve: (d: Uint8Array | null) => void
}

/**
 * The answer repeats the first two bytes, and the bytes below for these commands: measured on the keyboard, firmware 0.0.2.0.
 * Matching them keeps an answer that comes after its limit from being taken for that of the next command, and spontaneous
 * profile and lighting events from being mistaken for answers to other operations.
 *
 * Only the readings: what the keyboard repeats of a write has not been measured, except for `2, 3`. For a macro that does not
 * exist, it answers 255 instead of the number, so that this answer is never accepted. `16, 1` repeats nothing more.
 *
 * An event about the very block being read cannot be told apart. The real answer then arrives as an event, and
 * the pages read the lighting again. `Keyboard.area`, used by the backups, reads until two answers are the same.
 * An active-profile event is likewise indistinguishable from `getProfile`, but carries the same information;
 * the real answer then arrives as an event.
 */
const REPEATED_BYTES: Record<string, number[]> = {
  '2,3': [2],
  '2,3,3': [2, 3],
  '2,4,1': [2],
  '2,5,0': [2],
  '2,5,1': [2],
  '2,13,1': [2],
  '2,16,1': [2],
  '3,1': [2, 3],
  '3,5': [2],
  '3,6': [2, 3],
  '4,1': [2, 3],
  '4,3': [2, 3],
  '5,1': [2, 3],
  '5,3': [2, 3],
  '6,1': [2, 3],
  '7,1': [2],
  '7,3': [2, 3],
}
const isAnswer = (d: Uint8Array, q: Uint8Array) =>
  d[0] === q[0] && d[1] === q[1] &&
  (REPEATED_BYTES[`${q[0]},${q[1]},${q[2]}`] ?? REPEATED_BYTES[`${q[0]},${q[1]}`] ?? []).every((i) => d[i] === q[i])

export class Transport {
  private tail: Promise<unknown> = Promise.resolve()
  private pending: Pending | null = null
  private closed = false
  /** The report being sent: never fails. */
  private sending: Promise<unknown> = Promise.resolve()
  /** Reports the keyboard sends on its own (profile changed with Fn, etc.). */
  onEvent: (d: Uint8Array) => void = () => {}

  constructor(private port: HidPort, private timeout = 1000, private attempts = 3) {}

  async open() {
    this.closed = false
    if (!this.port.opened) await this.port.open()
    // Closed while it was opening.
    if (this.closed) {
      await this.port.close()
      throw new ClosedError()
    }
    this.port.addEventListener('inputreport', this.receive)
  }

  /** What is under way or waiting fails at once with a `ClosedError`. */
  async close() {
    this.closed = true
    this.pending?.resolve(null)
    this.port.removeEventListener('inputreport', this.receive)
    // Closing the port while a report is being sent freezes the whole page (seen with Electron 45 on Windows).
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([this.sending, new Promise((r) => { timer = setTimeout(r, SEND_LIMIT) })])
    clearTimeout(timer)
    if (this.port.opened) await this.port.close()
  }

  private receive = (e: { data: DataView }) => {
    const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength).slice()
    const p = this.pending
    if (p && isAnswer(d, p.request)) {
      this.pending = null
      p.resolve(d)
    } else this.onEvent(d)
  }

  /**
   * Calls are queued: the keyboard handles one command at a time. `attempts` is the most that is allowed: see repeat.ts. `guard` runs just before each sending, once the wait is over,
   * and refuses it by throwing: nothing is then sent.
   */
  request(data: Uint8Array, attempts = this.attempts, guard?: () => void, timeout = this.timeout): Promise<Uint8Array> {
    return this.queue(() => this.exchange(data, attempts, timeout, guard))
  }

  /**
   * For a command after which the keyboard ignores everything for a short moment. The queue only moves on
   * once `probe`, a harmless reading repeated quickly, gets an answer: otherwise the next command would
   * be lost and would cost a whole timeout.
   */
  requestThenProbe(data: Uint8Array, probe: Uint8Array): Promise<Uint8Array> {
    return this.queue(async () => {
      const reply = await this.exchange(data, this.attempts)
      await this.listen(probe)
      return reply
    })
  }

  /** Waits until the keyboard answers again. */
  probe(probe: Uint8Array): Promise<void> {
    return this.queue(() => this.listen(probe))
  }

  /** Never fails: if the keyboard stays silent, the next command will tell. */
  private async listen(probe: Uint8Array) {
    await this.exchange(probe, PROBES, PROBE_TIMEOUT).catch(() => {})
  }

  private queue<T>(action: () => Promise<T>): Promise<T> {
    const run = this.tail.then(action)
    this.tail = run.catch(() => {})
    return run
  }

  private async exchange(data: Uint8Array, most: number, timeout = this.timeout, guard?: () => void): Promise<Uint8Array> {
    const attempts = attemptsOf(data, most)
    let failure: AppError = new TimeoutError(data)
    for (let i = 0; i < attempts; i++) {
      if (this.closed) throw new ClosedError()
      guard?.()
      let timer: ReturnType<typeof setTimeout> | undefined
      const reply = new Promise<Uint8Array | null>((resolve) => {
        this.pending = { request: data, resolve }
        timer = setTimeout(() => resolve(null), timeout)
      })
      try {
        const sent = this.port.sendReport(0, data as BufferSource)
        this.sending = sent.catch(() => {})
        await sent
        const d = await reply
        if (d && d.length >= REPORT_SIZE) return d
        failure = d ? new ShortError(data) : new TimeoutError(data)
      } catch (e) {
        failure = new SendError(data, e)
        if (i + 1 < attempts && !this.closed) await wait(Math.min(SEND_REST, timeout))
      } finally {
        clearTimeout(timer)
        this.pending = null
      }
    }
    throw this.closed ? new ClosedError() : failure
  }
}
