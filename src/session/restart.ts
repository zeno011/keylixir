import { RESTART_LIMIT } from './connection'
import { wait } from '../wait'
import { ClosedError } from '../protocol/transport'

/** Without having left in this time after its answer, in ms, the keyboard does not restart. */
export const STAY = 4000

/**
 * The restart that the keyboard makes when its polling rate changes: it leaves, then comes back as if it was just plugged in. Everything
 * about it is here, so that it is forgotten together. `show` tells the page whether to say that the keyboard is restarting.
 */
export class Restart {
  /** Ends the wait of `ask`. Not null from the writing until a connection begins, or until the keyboard is no longer awaited. */
  private end: ((failure?: ClosedError) => void) | null = null
  /** Rate that was written, to check that the keyboard kept it. */
  private rate: number | null = null
  private limit: ReturnType<typeof setTimeout> | undefined

  constructor(private show: (restarting: boolean) => void) {}

  get awaited() { return this.end !== null }

  /** Writes a rate. True if the keyboard stayed, false if it left: the connection that follows its return then goes on. */
  async ask(rate: number, write: () => Promise<unknown>) {
    const left = new Promise<boolean>((resolve, reject) => { this.end = (e) => { if (e) reject(e); else resolve(false) } })
    this.show(true)
    this.rate = rate
    let failure: unknown
    // The keyboard may restart before answering: only its disappearance counts.
    const written = write().catch((e) => { failure = e })
    const stayed = await Promise.race([left, written.then(() => wait(STAY)).then(() => true)])
    if (!stayed) return false
    this.giveUp()
    if (failure) throw failure
    return true
  }

  /** The keyboard has disappeared. False if no restart was asked. `missing` is called if it does not come back in time. */
  left(missing: () => void) {
    if (!this.end) return false
    this.end()
    this.limit = setTimeout(() => { this.giveUp(); missing() }, RESTART_LIMIT)
    return true
  }

  /** A connection begins: nothing is awaited any more. The rate is only to be checked if it is the `return` of the keyboard. */
  connecting(returning: boolean) {
    this.end = null
    clearTimeout(this.limit)
    if (!returning) this.rate = null
  }

  /** The connection is over. Another restart may already have been asked. */
  connected() { if (!this.end) this.show(false) }

  /** False if the keyboard has another rate than the one that was asked. Said once. A rate that it did not give, null, is unknown: the page says so. */
  kept(rate: number | null) {
    const asked = this.rate
    this.rate = null
    return asked === null || rate === null || asked === rate
  }

  /** The user leaves, or the keyboard is not back, or cannot be read. An `ask` that still waits fails with a `ClosedError`. */
  giveUp() {
    this.end?.(new ClosedError())
    this.end = this.rate = null
    clearTimeout(this.limit)
    this.show(false)
  }
}
