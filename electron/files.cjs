const fs = require('node:fs/promises')

/** Written next to the file and flushed, then put in its place: a power cut leaves the old content or the new one. @param {string} target @param {unknown} content */
async function writeSafely(target, content) {
  const file = await fs.open(`${target}.tmp`, 'w')
  try {
    await file.writeFile(JSON.stringify(content))
    await file.sync()
  } finally {
    await file.close()
  }
  await fs.rename(`${target}.tmp`, target)
}

/** Gives a function that runs one operation at a time, each one whole: two of them could otherwise read the same content, then both write. */
function createTurns() {
  /** @type {Promise<unknown>} */
  let last = Promise.resolve()
  /** @template T @param {() => Promise<T>} action @returns {Promise<T>} */
  return (action) => {
    const mine = last.then(action)
    last = mine.catch(() => {})
    return mine
  }
}

module.exports = { createTurns, writeSafely }
