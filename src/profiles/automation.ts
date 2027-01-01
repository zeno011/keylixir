import { AppError } from '../i18n'
import { correctionOf, parseBackup, restoreBackup, sameProfile } from '../protocol/backup'
import { PROFILES } from '../protocol/codec'
import type { Keyboard } from '../protocol/keyboard'

/**
 * Profile per game. The game being played decides of the profile; once the last one closes, the
 * default profile comes back. Another window changes nothing: each change of profile is most likely a
 * write to the permanent memory of the keyboard. The keyboard only holds four profiles, so a profile saved in the app
 * borrows the place of one of them: see borrower.ts.
 */

/** Profile of a game: one of the keyboard, or one saved in the app. */
export type Target = { slot: number } | { saved: string }
export interface Game {
  exe: string
  name: string
  target: Target | null
}
/** The saved profile of a game, then its slot of the keyboard. null when it has the other one, or none. */
export const savedOf = ({ target }: Game) => (target && 'saved' in target ? target.saved : null)
export const slotOf = ({ target }: Game) => (target && 'slot' in target ? target.slot : null)
export interface Automation {
  enabled: boolean
  /** Keyboard profile that comes back when no game is left. */
  defaultSlot: number
  games: Game[]
}
export const NO_AUTOMATION: Automation = { enabled: true, defaultSlot: 0, games: [] }

const isSlot = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < PROFILES
const isTarget = (t: unknown): t is Target => {
  const v = t as Record<string, unknown> | null
  return typeof v === 'object' && v !== null && (isSlot(v.slot) || typeof v.saved === 'string')
}

export function parseAutomation(text: string | null): Automation {
  try {
    const v = JSON.parse(text ?? 'null') as Partial<Automation> | null
    const games = (Array.isArray(v?.games) ? v.games : []).filter((g) => typeof g?.exe === 'string' && typeof g.name === 'string')
    return {
      enabled: v?.enabled !== false,
      defaultSlot: isSlot(v?.defaultSlot) ? v.defaultSlot : 0,
      games: games.map(({ exe, name, target }) => ({ exe, name, target: isTarget(target) ? target : null })),
    }
  } catch {
    return NO_AUTOMATION
  }
}

/**
 * Running games, the last one used at the end: it decides. A game counts as used when it starts, or once it has stayed in front.
 * One that starts behind the game being played waits for its turn, just before it. `before` is null for the first reading, where
 * `remembered` is the game whose profile was loaded when the app was last open.
 */
export function orderOfUse(before: string[] | null, { running, front, used }: { running: string[]; front: string; used: string }, remembered = ''): string[] {
  const last = (list: string[], exe: string) => (list.includes(exe) ? [...list.filter((x) => x !== exe), exe] : list)
  const kept = (before ?? []).filter((exe) => running.includes(exe))
  const started = last(running.filter((exe) => !kept.includes(exe)), front)
  const order = !before ? last(last(running, remembered), front)
    : kept.includes(front) ? [...kept.slice(0, -1), ...started, ...kept.slice(-1)]
    : [...kept, ...started]
  return last(order, used)
}

/** The game that decides of the profile: the last one used among those that have a profile. */
export const activeGame = (a: Automation, order: string[]): Game | null =>
  order.map((exe) => a.games.find((g) => g.exe === exe)).findLast((g) => g?.target) ?? null

/** Identifies what was loaded, so that it is neither loaded twice nor forgotten. */
export const signature = (g: Game) => JSON.stringify([g.exe, g.target])

/**
 * Copies a saved profile into the active one, and gives it the same name. Its colour correction `value` is only
 * written if `replaces` accepts it; `aside` tells that it was different and left out. What is painted changes in the four profiles,
 * unless `keepPainting`. Fails if Fn changes the profile.
 */
export async function loadSaved(kb: Keyboard, data: string, name: string, replaces: (value: string) => boolean = () => true, keepPainting = false) {
  const { check } = sameProfile(kb)
  const backup = parseBackup(data, (await kb.info()).boardId)
  const { names, current } = await kb.profiles()
  // The user agreed to replace the profile that was active then, not the one that has just taken its place.
  check()
  const value = correctionOf(backup)
  const aside = await restoreBackup(kb, backup, !replaces(value), keepPainting)
  if (names[current] !== name) await kb.renameProfile(current, name)
  return { value, aside }
}

export async function switchTo(kb: Keyboard, slot: number) {
  const { names, current } = await kb.profiles()
  if (slot >= names.length) throw new AppError((m) => m.errors.noSlot)
  if (slot !== current) await kb.setProfile(slot)
}

export interface SwitcherState {
  /** Changes with each connection. */
  kb: object
  automation: Automation
  game: Game | null
  /** Places of the keyboard are still borrowed. */
  owed: boolean
}
interface SwitcherOptions {
  /** null while there is no keyboard, or while its loans or the running games are not known yet. */
  state: () => SwitcherState | null
  /** Remembers what was loaded, across restarts of the app. */
  memory: { get(): string | null; set(v: string | null): void }
  /** Ends when the profile can be changed: no key is held. Nothing is blocked meanwhile, unlike during `load`. */
  ready: () => Promise<void>
  /** Loads the profile of a game, or the default one for null. False when it failed. */
  load: (game: Game | null) => Promise<boolean>
}

/**
 * Decides when to change profile: only when another game takes over or the last one closes, never because the user picked
 * another profile meanwhile. One change at a time; whatever happens during a change is caught up after it. What happens before it,
 * while keys are held, takes its place.
 */
export class GameSwitcher {
  private working = false
  /** Connection on which the last change failed: it is tried again on the next one. */
  private failedOn: object | null = null

  constructor(private options: SwitcherOptions) {}

  async sync() {
    if (this.working) return
    this.working = true
    const { state, memory, ready, load } = this.options
    try {
      const wantedOf = ({ automation, game }: SwitcherState) => (automation.enabled && game ? signature(game) : null)
      for (let now = state(); now; now = state()) {
        const { enabled } = now.automation
        const wanted = wantedOf(now)
        const failed = this.failedOn === now.kb
        /** What was borrowed goes back once no game is left, even if nothing else changes. Not again and again when it fails. */
        const owed = now.owed && wanted === null && !failed
        if (!enabled && !owed) {
          memory.set(null)
          if (!failed || !now.owed) this.failedOn = null
          return
        }
        const retry = this.failedOn !== null && !failed
        if (wanted === memory.get() && !retry && !owed) return
        // If it fails, so will the change, which says why.
        await ready().catch(() => {})
        const then = state()
        if (then?.kb !== now.kb || then.automation.enabled !== enabled || wantedOf(then) !== wanted) continue
        // Remembered before trying: if it fails halfway, closing the game still brings the default profile back.
        memory.set(wanted)
        this.failedOn = (await load(enabled ? now.game : null)) ? null : now.kb
      }
    } finally {
      this.working = false
    }
  }
}
