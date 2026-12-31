/** Readings of the same colours in a row before the keyboard is asked less often, then the least time between two, in ms. */
export const CALM_AFTER = 3
export const CALM_PERIOD = 100

/**
 * Time from one reading of the colours to the next. Reading costs more than drawing: a fixed colour does not need the pace of an effect.
 * Slower than 100 ms, a key that lights up when it is pressed would be seen late.
 */
export const paceOf = (period: number, alike: number) => (alike >= CALM_AFTER ? Math.max(period, CALM_PERIOD) : period)
