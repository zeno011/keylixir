const fs = require('node:fs/promises')
const path = require('node:path')
const { writeSafely } = require('./files.cjs')

/**
 * Keyboards whose calibration was opened and is not known to be closed. They type nothing until then: the mark is on the disk before
 * the calibration opens, so that a crash at any moment leaves it. See src/session/calibration.ts.
 * @param {string} dir
 */
function createCalibrations(dir) {
  /** @param {unknown} board */
  const file = (board) => {
    // It becomes a file name: anything else could point outside the folder.
    if (typeof board !== 'string' || !/^[0-9a-f]{8}$/.test(board)) throw new TypeError('Invalid keyboard')
    return path.join(dir, `${board}.json`)
  }
  return {
    /** @param {unknown} board */
    async open(board) {
      const target = file(board)
      await fs.mkdir(dir, { recursive: true })
      await writeSafely(target, { board })
    },
    /** @param {unknown} board */
    async close(board) { await fs.rm(file(board), { force: true }) },
    /** Whatever the file holds: only its presence counts. @param {unknown} board */
    async isOpen(board) {
      return fs.stat(file(board)).then(() => true, (e) => {
        if (e.code === 'ENOENT') return false
        throw e
      })
    },
  }
}

module.exports = { createCalibrations }
