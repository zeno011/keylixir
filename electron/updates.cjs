const { repository } = require('./repository.json')

const LATEST = `https://api.github.com/repos/${repository}/releases/latest`
/** Longest wait for the answer, in ms. */
const LIMIT = 10_000
const VERSION = /^v?(\d{1,5}\.\d{1,5}\.\d{1,5})$/

/** `x.y.z`, or null for anything else. @param {unknown} tag */
const parseVersion = (tag) => (typeof tag === 'string' && VERSION.exec(tag)?.[1]) || null

/** Built here: an address that came with the answer would not be opened. @param {string} version */
const releasePage = (version) => `https://github.com/${repository}/releases/tag/v${version}`

/**
 * Asks GitHub for the last version published. Throws when it cannot be known. Nothing but the version is taken from the answer.
 * @param {(url: string, options: RequestInit) => Promise<Response>} fetch @param {string} [address]
 */
async function latestVersion(fetch, address = LATEST) {
  const res = await fetch(address, {
    credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(LIMIT),
    // Otherwise Electron sends the name and the version of the app, and the language of the PC. GitHub refuses a request without the first one.
    headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en', Accept: 'application/vnd.github+json' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const release = /** @type {any} */ (await res.json())
  const version = release?.draft || release?.prerelease ? null : parseVersion(release?.tag_name)
  if (!version) throw new Error('Not a published version')
  return version
}

module.exports = { latestVersion, parseVersion, releasePage }
