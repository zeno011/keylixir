/** Width of a key for each `ratio` that the keyboard gives, then its height, in keys. */
export const WIDTH = [0, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 6.25, 1, 1.5, 1, 2, 1.75, 2]
export const heightOf = (ratio: number) => (ratio === 10 || ratio === 11 ? 2 : ratio === 15 ? 1.75 : 1)
/** Travel of a key in millimetres, when the keyboard does not give it. */
export const DEFAULT_RANGE = 3.4
