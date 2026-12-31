import { useState } from 'react'

/** What the readings of the colours say of themselves. `reader` is one of them: several can be cut at once, for a single message. */
export interface PreviewCuts {
  cut(reader: object): void
  back(reader: object): void
  /** This reading ends, with its page for example. */
  left(reader: object): void
}

/** Whether to say that the preview is interrupted: only while it is, and until the user closes the message. */
export function usePreviewCuts() {
  const [shown, setShown] = useState(false)
  const [{ cuts, close }] = useState(() => {
    const readers = new Set<object>()
    // Kept from one page to the next: closed, the message only comes back with another interruption.
    let closed = false
    const update = () => setShown(readers.size > 0 && !closed)
    const cuts: PreviewCuts = {
      cut(reader) { readers.add(reader); update() },
      back(reader) {
        readers.delete(reader)
        if (!readers.size) closed = false
        update()
      },
      left(reader) { readers.delete(reader); update() },
    }
    return { cuts, close: () => { closed = true; update() } }
  })
  return { cuts, shown, close }
}
