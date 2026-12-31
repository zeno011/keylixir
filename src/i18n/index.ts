import { useSyncExternalStore } from 'react'
import { en } from './en'
import { fr } from './fr'

/**
 * Every text shown to the user lives in a catalog. English is the reference: the other catalogs
 * have its type, so a missing text does not compile.
 */
export type Messages = typeof en
const CATALOGS = { en, fr } satisfies Record<string, Messages>
export type Language = keyof typeof CATALOGS
/** Each language is listed under its own name. */
export const LANGUAGES: { value: Language; name: string }[] = [{ value: 'en', name: 'English' }, { value: 'fr', name: 'Français' }]

const KEY = 'keylixir-language'
const inBrowser = typeof document !== 'undefined'

export function pickLanguage(saved: string | null, system: readonly string[]): Language {
  const known = (code: string): code is Language => Object.hasOwn(CATALOGS, code)
  if (saved && known(saved)) return saved
  for (const tag of system) {
    const code = tag.split('-')[0].toLowerCase()
    if (known(code)) return code
  }
  return 'en'
}

let language: Language = inBrowser ? pickLanguage(localStorage.getItem(KEY), navigator.languages) : 'en'
if (inBrowser) document.documentElement.lang = language
const listeners = new Set<() => void>()

export const currentLanguage = () => language
/** Current catalog, for code outside React. Components use `useText` so that they follow a change. */
export const text = (): Messages => CATALOGS[language]
export function setLanguage(next: Language) {
  language = next
  if (inBrowser) {
    localStorage.setItem(KEY, next)
    document.documentElement.lang = next
  }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
export const useText = (): Messages => CATALOGS[useSyncExternalStore(subscribe, currentLanguage)]

/** Error meant for the user, translated when it is shown. Its `message` is in English, for the logs. */
export class AppError extends Error {
  constructor(readonly translate: (m: Messages) => string) {
    super(translate(en))
    this.name = 'AppError'
  }
}
/** The app is too old for this keyboard, perhaps. */
export class UntestedError extends AppError {}
export const errorText = (e: unknown) => (e instanceof AppError ? e.translate(text()) : e instanceof Error ? e.message : String(e))
