import { createContext, useContext } from 'react'
import type { Notify } from './ui/feedback'
import type { Automation, Game } from './profiles/automation'
import type { Seen } from './desktop'
import type { useDrafts } from './drafts'
import type { History } from './history'
import type { LightHistory } from './lightHistory'
import type { Library } from './profiles/library'
import type { PreviewCuts } from './board/previewCuts'
import type { DeviceInfo } from './protocol/codec'
import type { Key, Keyboard } from './protocol/keyboard'
import type { useAutomation } from './profiles/useAutomation'
import type { useBackground } from './useBackground'
import type { useUpdates } from './useUpdates'

export type Settings = Awaited<ReturnType<Keyboard['settings']>>
export type Profiles = Awaited<ReturnType<Keyboard['profiles']>>
/** What was read from the connected keyboard. */
export interface Session {
  kb: Keyboard
  info: DeviceInfo
  settings: Settings
  profiles: Profiles
  keys: Key[]
  demo: boolean
  /** `Keyboard.generation` of the profile that these values come from: the page may only write to that one. */
  generation: number
}
export interface Store extends Session {
  patch(p: Partial<Session>): void
  patchKeys(ids: string[], change: (k: Key) => Partial<Key>): void
  /** This key with all that was written so far. To be read inside `run`: the one on screen may be older than a write that has just ended. */
  latestKey(k: Key): Key
  /** Writes to the active profile. Shows the error and returns false when it fails. Never nest two calls. */
  run(action: () => Promise<unknown>, success?: string, doing?: string): Promise<boolean>
  /** Same as `run` for what only reads: it does not wait for the writes. */
  read(action: () => Promise<unknown>): Promise<boolean>
  /** Changes or replaces the active profile, then reads everything again. `doing` is shown meanwhile. `failed`: not called when the keyboard is gone. */
  change(action?: (kb: Keyboard) => Promise<unknown>, doing?: string, failed?: () => void): Promise<boolean>
  /** Leaves this keyboard, and says why on the welcome page. */
  giveUp(kb: Keyboard, why: string): void
  /** Changes the polling rate. Returns false when the keyboard restarts: the app then reconnects by itself. */
  applyRate(rate: number): Promise<boolean>
  confirm(title: string, body: string, action: string): Promise<boolean>
  /** Changes that are only saved with a button, and are not yet. See `useDraft`. */
  drafts: ReturnType<typeof useDrafts>
  /** Asks before losing those of the page. True when there is nothing to lose. `profile`: the one shown, if not the active one. */
  mayLeave(profile?: number): Promise<boolean>
  /** A question with two answers; null when the user gives up. */
  choose(title: string, body: string, first: string, second: string): Promise<'first' | 'second' | null>
  notify: Notify
  /** Goes up when the keyboard reports a lighting change. */
  lightingVersion: number
  /** To be called when the lighting was written from outside its page. */
  refreshLighting(): void
  /** Told when the colours of the keyboard can no longer be read, and when they can again. */
  preview: PreviewCuts
  /** The colours of the keyboard are followed on screen. */
  live: boolean
  setLive(on: boolean): void
  library: Library
  automation: Automation
  setAutomation(a: Automation): void
  /** Watched programs that are running. */
  running: string[]
  /** What Windows no longer gives: the list of programs, or the window in front. */
  lost: Seen['lost']
  /** The game whose profile is loaded. */
  game: Game | null
  balance: ReturnType<typeof useAutomation>['balance']
  /** Profiles of the keyboard lent to the saved profiles of the games. */
  loans: ReturnType<typeof useAutomation>['loans']
  background: ReturnType<typeof useBackground>
  /** New versions of the app. */
  updates: ReturnType<typeof useUpdates>
  /** What can be undone on the keys of the profile shown. */
  history: History
  /** The same for its lighting. */
  lightHistory: LightHistory
}
export const StoreContext = createContext<Store | null>(null)
export function useStore() {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore outside a connection')
  return s
}
