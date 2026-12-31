/** The message on screen once the time of `mine` is over: a newer one, given just before, stays. */
export const erase = <T extends object>(shown: T | null, mine: T) => (shown === mine ? null : shown)
