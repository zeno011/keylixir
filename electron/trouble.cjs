const fs = require('node:fs')
const path = require('node:path')

const TEXTS = {
  fr: {
    unexpected: 'Keylixir a rencontré une erreur', goesOn: 'L’application continue de fonctionner. Si quelque chose ne répond plus, quittez-la, puis ouvrez-la de nouveau.',
    gone: 'La page de Keylixir s’est arrêtée', lost: 'Rechargez-la pour continuer. Ce qui n’était pas enregistré est perdu. Vos profils enregistrés sont conservés.',
    reload: 'Recharger', quit: 'Quitter', details: 'Détails de l’erreur :',
  },
  en: {
    unexpected: 'Keylixir ran into an error', goesOn: 'The app goes on. If something no longer answers, quit it, then open it again.',
    gone: 'The page of Keylixir has stopped', lost: 'Reload it to go on. What was not saved is lost. Your saved profiles are kept.',
    reload: 'Reload', quit: 'Quit', details: 'Details of the error:',
  },
}
/** Above this size, in bytes, the log starts again: an error may come back for as long as the app runs. */
const MAX_LOG = 100_000
/**
 * An answer only counts once the app has outlived it by this time, in ms. The Task Manager first asks the windows to close,
 * which answers the message without the user, then ends the app about a second later.
 */
const SETTLED = 5000

/**
 * What to do with errors once the app has started. Those of the start are in startup.cjs.
 * @param {{ folder: () => string, language: () => string, show: (options: Electron.MessageBoxOptions) => Promise<{ response: number }> }} options
 */
function createTrouble({ folder, language, show }) {
  let told = false
  let asking = false
  /** Messages on the screen, or answered too recently to count. */
  let open = 0
  /** A message of the previous run got no answer, and the user has not been told yet. Read once, before this run writes the file. @type {boolean | undefined} */
  let former
  const mark = () => path.join(folder(), 'unanswered')
  const interrupted = () => (former ??= fs.existsSync(mark()))
  const clean = () => {
    if (open || interrupted()) return
    try { fs.rmSync(mark(), { force: true }) } catch (e) { record(e) }
  }
  /** Shows a message. If the app stops before the answer, a file lets the next start say so. @param {Electron.MessageBoxOptions} options */
  async function ask(options) {
    interrupted()
    open++
    try { fs.writeFileSync(mark(), '') } catch (e) { record(e) }
    try {
      return await show(options)
    } finally {
      setTimeout(() => { open--; clean() }, SETTLED).unref()
    }
  }
  const texts = () => (language().toLowerCase().startsWith('fr') ? TEXTS.fr : TEXTS.en)

  /** Keeps the error in a file, and returns what to show of it. @param {unknown} error */
  function record(error) {
    console.error(error)
    const reason = error instanceof Error ? error.message : String(error)
    try {
      const file = path.join(folder(), 'error.log')
      const text = `${new Date().toISOString()}\n${error instanceof Error ? error.stack : reason}\n\n`
      const full = (fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG
      if (full) fs.writeFileSync(file, text)
      else fs.appendFileSync(file, text)
      return `${reason}\n${file}`
    } catch (e) {
      console.warn(e)
      return reason
    }
  }

  return {
    record,
    /** The previous run stopped before the user could answer a message. */
    interrupted,
    /** The user has been told. */
    told() { former = false; clean() },
    /** The app quits as it should, with or without a message on the screen. */
    quit() {
      // Nothing was written by this run: the file, if any, belongs to the previous one, or to the app already open.
      if (!open) return
      open = 0
      clean()
    },
    /** Said once: the next errors often follow from the first, and they are all in the log. @param {unknown} error */
    unexpected(error) {
      const place = record(error)
      if (told) return
      told = true
      const t = texts()
      ask({ type: 'error', title: 'Keylixir', message: t.unexpected, detail: `${t.goesOn}\n\n${t.details}\n${place}` }).catch(record)
    },
    /** The window is empty: only the user can say what to do. A reload by itself could go round in circles. @param {unknown} error @returns {Promise<'reload' | 'quit' | null>} null when already asked */
    async pageGone(error) {
      const place = record(error)
      if (asking) return null
      asking = true
      try {
        const t = texts()
        const { response } = await ask({ type: 'error', title: 'Keylixir', message: t.gone, detail: `${t.lost}\n\n${t.details}\n${place}`, buttons: [t.reload, t.quit], defaultId: 0, cancelId: 0, noLink: true })
        return response === 1 ? 'quit' : 'reload'
      } finally {
        asking = false
      }
    },
  }
}

module.exports = { MAX_LOG, SETTLED, createTrouble }
