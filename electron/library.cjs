const { randomUUID } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const { createTurns, writeSafely } = require('./files.cjs')

/**
 * Profiles saved in the app: one JSON file each, so that a damaged file never takes the others with it.
 * The content (`data`) is the same text as an exported file; the window checks it before any use.
 *
 * `savedAt` is empty when the file does not say it.
 *
 * @typedef {{ id: string, name: string, board: string, savedAt: string }} Entry
 */

/** The window recognises this text: see `friendly` in src/profiles/library.ts. */
const DAMAGED = 'Damaged profile'
const MAX_SIZE = 5_000_000
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** @param {string} dir */
function createLibrary(dir) {
  /** The id becomes a file name: anything else could point outside the folder. @param {unknown} id */
  const file = (id) => {
    if (typeof id !== 'string' || !ID.test(id)) throw new TypeError('Invalid profile id')
    return path.join(dir, `${id}.json`)
  }
  /** @param {unknown} value */
  const name = (value) => {
    if (typeof value !== 'string' || !value.trim()) throw new TypeError('Invalid profile name')
    return value.trim().slice(0, 60)
  }
  /** @param {unknown} id @returns {Promise<Entry & { data: string }>} */
  const load = async (id) => {
    const text = await fs.readFile(file(id), 'utf8')
    let saved
    try {
      saved = JSON.parse(text)
    } catch {
      throw new TypeError(DAMAGED)
    }
    if (typeof saved?.name !== 'string' || typeof saved.board !== 'string' || typeof saved.data !== 'string') throw new TypeError(DAMAGED)
    return { id: /** @type {string} */ (id), name: saved.name, board: saved.board, savedAt: typeof saved.savedAt === 'string' ? saved.savedAt : '', data: saved.data }
  }
  /** @param {Entry & { data: string }} entry */
  const store = async ({ id, ...content }) => {
    await fs.mkdir(dir, { recursive: true })
    await writeSafely(file(id), content)
  }
  /** @param {Entry & { data?: string }} entry @returns {Entry} */
  const summary = ({ id, name, board, savedAt }) => ({ id, name, board, savedAt })

  const ids = async () => {
    const files = await fs.readdir(dir).catch((e) => {
      if (e.code === 'ENOENT') return []
      throw e
    })
    return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => ID.test(id))
  }

  const inTurn = createTurns()

  return {
    /** Without the files that cannot be read: `damaged` names them. @returns {Promise<Entry[]>} */
    list: () => inTurn(async () => {
      const found = await Promise.all((await ids()).map((id) => load(id).then(summary, () => null)))
      return found.filter((e) => e !== null).sort((a, b) => a.name.localeCompare(b.name))
    }),
    /** Paths of the files that cannot be read. They stay where they are. @returns {Promise<string[]>} */
    damaged: () => inTurn(async () => {
      const found = await Promise.all((await ids()).map((id) => load(id).then(() => null, () => file(id))))
      return found.filter((f) => f !== null)
    }),
    /** @param {unknown} id */
    read: (id) => inTurn(async () => (await load(id)).data),
    /** Creates a profile, or replaces the content of an existing one, which keeps its name if none is given. @param {{ id?: unknown, name?: unknown, board?: unknown, data?: unknown }} input */
    save: (input) => inTurn(async () => {
      const { id = randomUUID(), board, data } = input ?? {}
      if (typeof board !== 'string' || typeof data !== 'string' || data.length > MAX_SIZE) throw new TypeError('Invalid profile')
      const entry = { id: /** @type {string} */ (id), name: input.name === undefined && input.id !== undefined ? (await load(id)).name : name(input.name), board, savedAt: new Date().toISOString(), data }
      await store(entry)
      return summary(entry)
    }),
    /** Its reading belongs to the same turn: a content saved in between would be lost. @param {unknown} id @param {unknown} next */
    rename: (id, next) => inTurn(async () => { await store({ ...(await load(id)), name: name(next) }) }),
    /** @param {unknown} id */
    remove: (id) => inTurn(async () => { await fs.rm(file(id), { force: true }) }),
  }
}

module.exports = { createLibrary }
