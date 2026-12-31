/**
 * Colour correction of the saved profiles that a game loads. It makes white look white on one keyboard, so a saved profile may
 * hold an older or a foreign one. Nobody can be asked during a game: the profile is loaded without it, and the question waits.
 */

export interface Answer {
  /** Correction of the saved profile the question is about: another one is a new question. See `correctionOf`. */
  value: string
  /** null while the question waits for the user. */
  use: 'keyboard' | 'profile' | null
}
/** By identifier of the saved profile. */
export type Answers = Record<string, Answer>

export function parseAnswers(text: string | null): Answers {
  try {
    const v: unknown = JSON.parse(text ?? '{}')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v as Record<string, Partial<Answer> | null>).flatMap(([id, a]) =>
      typeof a?.value === 'string' && (a.use === null || a.use === 'keyboard' || a.use === 'profile') ? [[id, { value: a.value, use: a.use }]] : []))
  } catch {
    return {}
  }
}

/** The profile may bring its own correction only if the user said so about this one. */
export const mayReplace = (answers: Answers, id: string, value: string) => answers[id]?.value === value && answers[id].use === 'profile'

/** After a game has loaded a saved profile. `aside`: it holds another correction, which was not written. */
export function afterLoading(answers: Answers, id: string, value: string, aside: boolean): Answers {
  const known = answers[id]
  if (aside) return known?.value === value ? answers : { ...answers, [id]: { value, use: null } }
  // Nothing left to choose: both are the same now.
  return known?.use === null ? without(answers, id) : answers
}

export const without = (answers: Answers, id: string): Answers => Object.fromEntries(Object.entries(answers).filter(([other]) => other !== id))
