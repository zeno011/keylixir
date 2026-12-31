import { ClosedError } from '../protocol/transport'
import { wait } from '../wait'

/** Time before each new attempt, in ms. The last one is used again and again. */
export const RETRY_AFTER = [2000, 5000, 10_000]
/** Time between two looks at a hidden window, in ms. */
const HIDDEN_PERIOD = 500

export interface Watch {
  /** Nobody needs the answer any more. */
  stopped(): boolean
  /** The window cannot be seen: nothing is asked meanwhile, and nothing is said. */
  hidden(): boolean
  /** A new attempt failed too. A single missing answer is not worth a word. */
  cut(): void
  back(): void
}

/**
 * Reads something that is only shown, and tries again for as long as it fails. A new attempt asks each command once: more would keep
 * the keyboard from everything else for seconds. The time between two attempts is left free. Only for readings.
 * Returns undefined once stopped or disconnected.
 */
export async function insist<T>(read: (attempts?: number) => Promise<T>, watch: Watch): Promise<T | undefined> {
  for (let failures = 0; !watch.stopped(); ) {
    try {
      const answer = await read(failures ? 1 : undefined)
      if (watch.stopped()) return
      watch.back()
      return answer
    } catch (e) {
      if (watch.stopped() || e instanceof ClosedError) return
      if (failures && !watch.hidden()) watch.cut()
      await wait(RETRY_AFTER[Math.min(failures, RETRY_AFTER.length - 1)])
      if (!failures || !watch.hidden()) failures++
      while (watch.hidden() && !watch.stopped()) await wait(HIDDEN_PERIOD)
    }
  }
}
