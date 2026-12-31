const fs = require('node:fs/promises')
const path = require('node:path')
const { createTurns, writeSafely } = require('./files.cjs')

/**
 * Slots of the keyboard borrowed for a game, and what they held before. See src/profiles/loans.ts for the decisions.
 *
 * Two files for each slot, so that a damaged one never takes the other with it. The original is written once, before the first write
 * to the keyboard, and never modified. Only the state is rewritten.
 *
 * @typedef {'copying' | 'placed' | 'returning'} State
 * @typedef {{ name: string, data: string }} Original
 * @typedef {{ state: State, saved: string, placed: string }} Progress
 */

const MAX_SIZE = 5_000_000
const STATES = ['copying', 'placed', 'returning']
const FILE = /^([0-9a-f]{8})-(\d{1,2})\.(?:original|state)\.json$/
const isText = (/** @type {unknown} */ v) => typeof v === 'string' && v.length <= MAX_SIZE

/** null when it is missing. Any other failure is thrown: a file held by another program is not lost. @param {string} file */
const readText = (file) => fs.readFile(file, 'utf8').catch((e) => {
  if (e.code === 'ENOENT') return null
  throw e
})
/** @param {string | null} text @returns {any} */
const parse = (text) => {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}

/** @param {string} dir */
function createLoans(dir) {
  /** Both become a file name: anything else could point outside the folder. @param {unknown} board @param {unknown} slot */
  const files = (board, slot) => {
    if (typeof board !== 'string' || !/^[0-9a-f]{8}$/.test(board) || !Number.isInteger(slot) || Number(slot) < 0 || Number(slot) > 15) throw new TypeError('Invalid loan')
    const base = path.join(dir, `${board}-${slot}`)
    return { original: `${base}.original.json`, state: `${base}.state.json` }
  }
  /** @param {string} board @param {number} slot */
  const load = async (board, slot) => {
    const at = files(board, slot)
    const [original, state] = (await Promise.all([readText(at.original), readText(at.state)])).map(parse)
    return {
      slot,
      /** null when it is missing or damaged. @type {Original | null} */
      original: original?.board === board && original.slot === slot && isText(original.name) && isText(original.data) ? { name: original.name, data: original.data } : null,
      /** null when it is missing or damaged. @type {Progress | null} */
      state: STATES.includes(state?.state) && isText(state.saved) && isText(state.placed) ? { state: state.state, saved: state.saved, placed: state.placed } : null,
    }
  }
  const inTurn = createTurns()
  /** @param {string} file */
  const exists = (file) => fs.stat(file).then(() => true, (e) => {
    if (e.code === 'ENOENT') return false
    throw e
  })

  return {
    /** Every slot of this keyboard with a file, also when it is damaged. @param {unknown} board */
    list: (board) => inTurn(async () => {
      const names = await fs.readdir(dir).catch((e) => {
        if (e.code === 'ENOENT') return []
        throw e
      })
      const slots = new Set(names.map((name) => FILE.exec(name)).filter((m) => m?.[1] === board).map((m) => Number(m?.[2])))
      return Promise.all([...slots].sort((a, b) => a - b).map((slot) => load(String(board), slot)))
    }),
    /** Keeps what the slot holds. To be awaited before the first write to the keyboard. @param {{ board?: unknown, slot?: unknown, name?: unknown, data?: unknown }} loan */
    open: ({ board, slot, name, data } = {}) => inTurn(async () => {
      const at = files(board, slot)
      if (!isText(name) || !isText(data)) throw new TypeError('Invalid loan')
      if (await exists(at.original) || await exists(at.state)) throw new Error('Already borrowed')
      await fs.mkdir(dir, { recursive: true })
      await writeSafely(at.original, { board, slot, name, data })
    }),
    /** @param {{ board?: unknown, slot?: unknown, state?: unknown, saved?: unknown, placed?: unknown }} loan */
    setState: ({ board, slot, state, saved, placed } = {}) => inTurn(async () => {
      const at = files(board, slot)
      if (!STATES.includes(String(state)) || !isText(saved) || !isText(placed)) throw new TypeError('Invalid loan')
      if (!(await load(String(board), Number(slot))).original) throw new Error('No original')
      await writeSafely(at.state, { state, saved, placed })
    }),
    /** Only once the original is back, or when the user decided. The state goes first: an original alone can still be recognised. @param {unknown} board @param {unknown} slot */
    close: (board, slot) => inTurn(async () => {
      const at = files(board, slot)
      await fs.rm(at.state, { force: true })
      await fs.rm(at.original, { force: true })
    }),
  }
}

module.exports = { createLoans }
