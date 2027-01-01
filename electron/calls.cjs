/** What the main process accepts from the page: who calls, and with what. Without Electron, so that it can be tested alone. */
const ORIGIN = 'app://keyz'
/** Longest texts, in characters. Those of the app are much shorter, in every language. */
const LABEL = 200
const BODY = 2000
/** The keyboard has four profiles, each with a name of 32 bytes at most. */
const NAMES = 16

/** @param {unknown} url */
const sameOrigin = (url) => typeof url === 'string' && (url === ORIGIN || url.startsWith(`${ORIGIN}/`))

/**
 * Only the main frame of our own page: a frame inside it has no reason to ask for anything. `senderFrame` is null once the frame is gone.
 * @param {{ senderFrame: { url: string, parent: unknown } | null }} event
 */
const isOurPage = ({ senderFrame }) => !!senderFrame && senderFrame.parent === null && sameOrigin(senderFrame.url)

/** Cut when it is too long, like the texts of the card. @param {unknown} value @param {number} [limit] */
function text(value, limit = LABEL) {
  if (typeof value !== 'string') throw new TypeError('Invalid text')
  return value.slice(0, limit)
}

/** Menu of the icon next to the clock. @param {any} options */
const parseMenu = (options) => ({ on: options?.on === true, open: text(options?.open), quit: text(options?.quit) })

/** @param {any} profiles */
function parseProfiles(profiles) {
  const { names, current, free } = profiles ?? {}
  if (!Array.isArray(names) || names.length > NAMES || !Number.isInteger(current)) throw new TypeError('Invalid profiles')
  return { names: names.map((name) => text(name)), current: Number(current), free: free === true }
}

/** Without its version: `parseVersion` reads it. @param {any} notice */
const parseNotice = (notice) => ({ title: text(notice?.title), body: text(notice?.body, BODY) })

/** null: nothing would be lost by quitting. @param {any} question */
const parseQuestion = (question) =>
  question === null ? null : { title: text(question?.title), body: text(question?.body, BODY), stay: text(question?.stay), leave: text(question?.leave) }

module.exports = { ORIGIN, isOurPage, parseMenu, parseNotice, parseProfiles, parseQuestion, sameOrigin }
