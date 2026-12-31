const fs = require('node:fs')
const path = require('node:path')

/** What the user reads when the app cannot start. The page is not there to translate it. */
const TEXTS = {
  fr: { title: 'Keylixir n’a pas pu démarrer', body: 'Installez de nouveau Keylixir. Vos profils enregistrés sont conservés, et rien n’a été écrit dans le clavier.', details: 'Détails de l’erreur :' },
  en: { title: 'Keylixir could not start', body: 'Install Keylixir again. Your saved profiles are kept, and nothing was written to the keyboard.', details: 'Details of the error:' },
}

/**
 * Says why the app does not start, keeps the details in a file, then quits. Only the first failure counts: the others follow from it.
 * @param {{ folder: () => string, language: () => string, show: (title: string, body: string) => void, quit: () => void }} options
 */
function createFailure({ folder, language, show, quit }) {
  let told = false
  /** @param {unknown} error */
  return (error) => {
    if (told) return
    told = true
    const text = language().toLowerCase().startsWith('fr') ? TEXTS.fr : TEXTS.en
    const reason = error instanceof Error ? error.message : String(error)
    let place = reason
    try {
      const file = path.join(folder(), 'startup-error.log')
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, `${new Date().toISOString()}\n${error instanceof Error ? error.stack : reason}\n`)
      place = `${reason}\n${file}`
    } catch (e) {
      console.warn(e)
    }
    console.error(error)
    show(text.title, `${text.body}\n\n${text.details}\n${place}`)
    quit()
  }
}

module.exports = { createFailure }
