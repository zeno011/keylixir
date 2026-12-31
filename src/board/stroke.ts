import type { KeyboardEvent, PointerEvent as Press } from 'react'

interface Point { x: number; y: number }

/** For each button of the mouse that starts a stroke, its bit in `buttons`: they are not in the same order. */
const HELD: Record<number, number> = { 0: 1, 2: 2 }

/**
 * A stroke of the brush: gives the button under the pointer, then each new one it passes over until it is released. The
 * pointer jumps when it goes fast, so the way between two places is followed too. The click of a keyboard (`detail` 0) is
 * left to the buttons. With `eraser`, the right button of the mouse makes strokes too, which erase. The button that starts
 * a stroke decides for all of it: another one pressed meanwhile changes nothing. `during` is told before the first button,
 * then once the stroke has ended, however it does. It is told nothing of a stroke that reaches no button.
 */
export function stroke(e: Press<HTMLElement>, reach: (button: HTMLButtonElement, at: Point, erase: boolean) => void, eraser = false, during?: (on: boolean) => void) {
  const held = HELD[e.button], erase = e.button === 2
  // With another button already held, `buttons` has more than this one.
  if (e.buttons !== held || (erase && !eraser)) return
  const area = e.currentTarget
  const done = new Set<Element>()
  let last = { x: e.clientX, y: e.clientY }
  const visit = (at: Point) => {
    const button = document.elementFromPoint(at.x, at.y)?.closest('button')
    if (!button || button.disabled || done.has(button) || !area.contains(button)) return
    if (!done.size) during?.(true)
    done.add(button)
    reach(button, at, erase)
  }
  visit(last)
  if (!done.size) return
  // A finger or a pen would stay tied to its first button.
  if (e.target instanceof Element && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId)
  const end = new AbortController()
  const { signal } = end
  signal.addEventListener('abort', () => during?.(false))
  const { pointerId } = e
  // The menu of a browser comes at the end of the stroke, wherever the pointer is then.
  if (erase) window.addEventListener('contextmenu', (menu) => menu.preventDefault(), { once: true })
  window.addEventListener('pointermove', (move) => {
    if (move.pointerId !== pointerId) return
    if (!(move.buttons & held)) return end.abort()
    const steps = Math.ceil(Math.hypot(move.clientX - last.x, move.clientY - last.y) / 8)
    const from = last
    last = { x: move.clientX, y: move.clientY }
    for (let i = 1; i <= steps; i++) visit({ x: from.x + ((last.x - from.x) * i) / steps, y: from.y + ((last.y - from.y) * i) / steps })
  }, { signal })
  window.addEventListener('pointerup', (up) => { if (up.pointerId === pointerId && !(up.buttons & held)) end.abort() }, { signal })
  window.addEventListener('pointercancel', (gone) => { if (gone.pointerId === pointerId) end.abort() }, { signal })
  window.addEventListener('blur', () => end.abort(), { signal })
}

/** The eraser without a mouse, for the button that has the focus. */
export const erases = (e: KeyboardEvent) => (e.key === 'Delete' || e.key === 'Backspace') && !e.repeat
