import type { LoanStorage } from './profiles/loans'

/** What the desktop app offers besides the page itself. See electron/preload.cjs. */
export interface SavedProfile {
  id: string
  name: string
  board: string
  /** ISO 8601. Empty when the file does not say it. */
  savedAt: string
}
export interface LibraryStorage {
  /** Without the profiles that cannot be read. */
  list(): Promise<SavedProfile[]>
  /** Where the profiles that cannot be read are. */
  damaged(): Promise<string[]>
  /** Content of the profile, as in an exported file. */
  read(id: string): Promise<string>
  /** Without `id`, creates a new profile. An existing one keeps the name it has at that moment, unless another one is given. */
  save(profile: { board: string; data: string } & ({ id: string; name?: string } | { id?: undefined; name: string })): Promise<SavedProfile>
  rename(id: string, name: string): Promise<void>
  remove(id: string): Promise<void>
}
export interface Program {
  /** File name in lower case, such as "cs2.exe". */
  exe: string
  name: string
}
/** What Windows says of the watched programs. */
export interface Seen {
  /** null when it is not known. */
  running: string[] | null
  /** The one in front at this moment, or ''. */
  front: string
  /** The one that has stayed in front long enough to count, or ''. */
  used: string
  /** What can no longer be read: the list of programs, or the window in front. */
  lost: 'programs' | 'window' | null
}
export interface Desktop {
  library: LibraryStorage
  loans: LoanStorage
  /** Keyboards whose calibration was opened and is not known to be closed, by board. */
  calibration: {
    /** To be awaited before the calibration opens. The app then also waits for the page before it quits, as with `setBorrowed`. */
    open(board: string): Promise<void>
    close(board: string): Promise<void>
    isOpen(board: string): Promise<boolean>
  }
  trouble: {
    /** The app stopped last time before the user could answer an error message. Stays true until `told`. */
    interrupted(): Promise<boolean>
    told(): Promise<void>
  }
  updates: {
    /** Last version published, as `x.y.z`. Asks GitHub. null when it could not be known. */
    latest(): Promise<string | null>
  }
  games: {
    watch(programs: string[]): Promise<void>
    /** Called after each `watch`, then whenever a watched program starts, stops, or has stayed in front for half a second. */
    onSeen(listener: (seen: Seen) => void): () => void
    programs(): Promise<Program[]>
    browse(): Promise<Program | null>
  }
  background: {
    set(options: { on: boolean; open: string; quit: string }): Promise<void>
    /** Shown in the menu of the icon. `free`: a change can be asked now. Without names, there is no keyboard. */
    setProfiles(profiles: { names: string[]; current: number; free: boolean }): Promise<void>
    /** A profile was chosen in this menu, which may be older than what the page knows. */
    onProfile(listener: (slot: number) => void): () => void
    /** A Windows notification, only if the window is minimised or hidden. Its click opens the window, or the page of `version` in the browser. */
    tell(text: { title: string; body: string; version?: string }): Promise<void>
    /** A card in the corner of the screen, on the same condition. It replaces the one before. The one of `held` stays until `hideCard`. The colours are `#rrggbb`. */
    showCard(card: { kind: 'profile' | 'failed' | 'held'; title: string; detail: string; calm: boolean; colours: Record<string, string> }): Promise<void>
    hideCard(): Promise<void>
    /** Changes would be lost by quitting: the page is then asked first. The texts are for the Windows dialog, shown if the page does not answer. null when nothing would be lost. */
    setUnsaved(question: { title: string; body: string; stay: string; leave: string } | null): Promise<void>
    /** The user wants to quit while changes are not saved. To be answered at once with `asked`, then with `quit` if the user agrees. */
    onQuitting(listener: () => void): () => void
    asked(): Promise<void>
    /** Places of the keyboard are borrowed: the page is asked to give them back before the app quits. */
    setBorrowed(on: boolean): Promise<void>
    /** The app is quitting. To be answered with `returned`: it waits a few seconds at most. */
    onReturning(listener: () => void): () => void
    returned(): Promise<void>
    /** The window was closed, and the app stays next to the clock. */
    onHidden(listener: () => void): () => void
    quit(): Promise<void>
    /** null when the app cannot start with Windows. */
    autostart(): Promise<boolean | null>
    setAutostart(on: boolean): Promise<void>
  }
}

/** Absent when the page is opened in a browser, with `npm run dev`. */
export const desktop = (globalThis as { desktop?: Desktop }).desktop
