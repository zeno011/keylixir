import { desktop } from '../desktop'
import type { Keyboard } from '../protocol/keyboard'
import { ClosedError } from '../protocol/transport'

/**
 * While its calibration is open, the keyboard types nothing, even once the app is gone: only `2, 6, 1`, or unplugging it, ends that.
 * A mark on the disk therefore remembers it. Nothing read from the keyboard tells whether the calibration is open.
 *
 * `board` is null for the demo, which needs no mark.
 */
export async function openCalibration(kb: Keyboard, board: string | null) {
  if (board) await desktop?.calibration.open(board)
  await kb.setCalibration(true)
}

/** The mark only goes away once the keyboard has answered. */
export async function closeCalibration(kb: Keyboard, board: string | null) {
  await kb.setCalibration(false)
  // At worst, the next connection closes it once more, which changes nothing.
  if (board) await desktop?.calibration.close(board).catch(console.warn)
}

/** What became of a calibration cut short: closed, or perhaps still open because the keyboard did not answer. */
export type CutCalibration = 'closed' | 'unsure'

/** At the connection: closes what a crash left open. A failure keeps the mark, and does not prevent the connection. null when nothing was left open. */
export async function endCutCalibration(kb: Keyboard, board: string): Promise<CutCalibration | null> {
  if (!(await desktop?.calibration.isOpen(board).catch((e) => { console.warn(e); return false }))) return null
  try {
    await closeCalibration(kb, board)
    return 'closed'
  } catch (e) {
    if (e instanceof ClosedError) throw e
    console.warn(e)
    return 'unsure'
  }
}
