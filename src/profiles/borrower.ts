import { savedOf, slotOf, switchTo, type Game } from './automation'
import type { LibraryStorage, SavedProfile } from '../desktop'
import { AppError } from '../i18n'
import { serialize } from './files'
import {
  NOBODY, afterCopy, atConnection, changedParts, chooseSlot, differences, isFactoryName, nameInSlot, readLoan, wasReset,
  type Loan, type LoanStorage, type Part, type StoredLoan,
} from './loans'
import { checkFits, correctionOf, createBackup, parseBackup, restoreBackup, type Backup } from '../protocol/backup'
import type { Keyboard } from '../protocol/keyboard'

/** For the simulated keyboard, which forgets everything too. */
export function memoryLoans(): LoanStorage {
  const all = new Map<number, StoredLoan>()
  return {
    list: async () => [...all.values()],
    open: async ({ slot, name, data }) => { all.set(slot, { slot, original: { name, data }, state: null }) },
    setState: async ({ slot, state, saved, placed }) => { all.set(slot, { ...all.get(slot)!, state: { state, saved, placed } }) },
    close: async (_, slot) => { all.delete(slot) },
  }
}

/** What the games need of the keyboard at a given moment. */
export interface Playing {
  defaultSlot: number
  games: Game[]
  running: Game[]
}
/** A borrowed slot whose content is not recognised: only the user can tell. `lost`: what it held before is lost. */
export interface Question {
  slot: number
  /** Name of the slot before the loan. */
  name: string
  saved: string | null
  parts: Part[]
  lost: boolean
}
export interface View {
  loans: { slot: number; name: string; saved: string }[]
  questions: Question[]
}
export const NO_LOANS: View = { loans: [], questions: [] }

/**
 * Lends the slots of one keyboard to the saved profiles of the games, and gives them back. One for each connection. Everything but
 * `view` must run inside `kb.exclusive`, one call at a time.
 */
export class Borrower {
  private loans = new Map<number, Loan>()
  private asked = new Map<number, { loan: Loan; question: Question }>()
  private lastUse = new Map<number, number>()
  private uses = 0
  /** Profiles copied into the keyboard so far: a change without a copy goes unnoticed. */
  copies = 0
  view = NO_LOANS

  constructor(
    private kb: Keyboard,
    private board: string,
    private storage: LoanStorage,
    private library: Pick<LibraryStorage, 'list' | 'damaged' | 'read' | 'save'>,
    private onView: (view: View) => void = () => {},
    /** The user changed the colour correction of a saved profile, during its game: there is nothing left to ask about it. */
    private onCorrection: (id: string, value: string) => void = () => {},
  ) {}

  private show() {
    this.view = {
      loans: [...this.loans.values()].flatMap(({ slot, name, state }) => (state ? [{ slot, name, saved: state.saved }] : [])),
      questions: [...this.asked.values()].map(({ question }) => question),
    }
    this.onView(this.view)
  }

  /** Whether slots were still lent when the last connection ended: `check` must then run before anything else. */
  pending = async () => (await this.storage.list(this.board)).length > 0

  /** Looks at the slots that were still lent. `running` tells whether a game that is open uses this saved profile. */
  async check(running: (saved: string) => boolean) {
    const { names, current } = await this.kb.profiles()
    try {
      for (const stored of await this.storage.list(this.board)) {
        const loan = readLoan(stored, this.board)
        const { slot } = loan
        if (!loan.original || slot >= names.length) {
          this.ask(loan, [])
          continue
        }
        await switchTo(this.kb, slot)
        const now = await createBackup(this.kb, names[slot])
        const what = atConnection(loan, now, loan.state !== null && running(loan.state.saved))
        if (what === 'ask') {
          this.ask(loan, changedParts(loan, loan.original, now))
          continue
        }
        this.loans.set(slot, loan)
        if (what === 'carry on') await this.setState(loan, 'placed')
        else await this.giveBack(slot)
      }
    } catch (e) {
      await switchTo(this.kb, current).catch(() => {})
      throw e
    } finally {
      this.show()
    }
    await switchTo(this.kb, current)
  }
  private ask(loan: Loan, parts: Part[]) {
    const { slot, name, state, original } = loan
    this.asked.set(slot, { loan, question: { slot, name, saved: state?.saved ?? null, parts, lost: !original } })
  }

  /**
   * Activates the profile of a game, copied first if it is not in the keyboard. `replaces` tells whether a saved profile may bring its
   * colour correction. Returns what there is to say of it: `aside` when it was different and left out.
   */
  async play(game: Game, playing: Playing, replaces: (id: string, value: string) => boolean) {
    const { current } = await this.kb.profiles()
    const needed = new Set(playing.running.map(savedOf))
    // Only the slot in use: the other loans that have ended wait, rather than disturb this game.
    const here = this.loans.get(current)?.state?.saved
    if (here !== undefined && here !== savedOf(game) && !needed.has(here)) await this.giveBack(current)
    const slot = slotOf(game), id = savedOf(game)
    if (slot !== null) await this.goTo(slot)
    return id === null ? null : this.place(id, playing, replaces)
  }

  /** What a slot that is lent held before. null when only the user can tell, undefined when it is not lent. */
  heldOf(slot: number) {
    const asked = this.asked.get(slot)
    if (asked) return { name: asked.question.name, original: null }
    const loan = this.loans.get(slot)
    return loan && { name: loan.name, original: loan.original }
  }

  /** No game is left: every slot is given back, and the default profile activated, even if one of them could not be. */
  async rest(defaultSlot: number) {
    const { current } = await this.kb.profiles()
    let failure: unknown
    for (const slot of [...this.loans.keys()].sort((a, b) => Number(b === current) - Number(a === current)))
      await this.giveBack(slot).catch((e) => { failure ??= e })
    await switchTo(this.kb, defaultSlot)
    if (failure) throw failure
  }

  /** Gives back the slot that holds this saved profile, if there is one. */
  async release(saved: string) {
    for (const [slot, { state }] of this.loans) if (state?.saved === saved) await this.giveBack(slot)
  }

  /** Saves what the user changed in the profile of a game, if the active slot holds one. */
  async keep() {
    const { current, names } = await this.kb.profiles()
    const loan = this.loans.get(current)
    if (loan?.state?.state !== 'placed') return
    const now = await createBackup(this.kb, names[current])
    // After a reset, the question waits for the end of the game.
    if (!wasReset(loan, names[current], now)) await this.record(loan, now)
  }

  /**
   * Another profile takes the place of the active one, by the choice of the user. The saved profile of the game keeps what it had, and
   * no longer follows this slot, which is still given back.
   */
  async replace(action: () => Promise<unknown>) {
    await this.keep()
    const { current, names } = await this.kb.profiles()
    const loan = this.loans.get(current)
    // First: a mix of the two profiles, if this is cut short, must not be saved as a change either.
    if (loan) await this.setState(loan, 'placed', NOBODY)
    await action()
    if (loan) await this.setState(loan, 'placed', NOBODY, await createBackup(this.kb, names[current]))
  }

  /** The keyboard was reset: what the slots held before must not come back. */
  async forget() {
    for (const slot of [...this.loans.keys(), ...this.asked.keys()]) await this.storage.close(this.board, slot)
    this.loans.clear()
    this.asked.clear()
    this.show()
  }

  /** The answer to a question: put back what the slot held before, or keep what it holds now. The first one is then saved in the app. */
  async settle(slot: number, answer: 'original' | 'here', copyName: (name: string) => string) {
    const loan = this.asked.get(slot)?.loan
    if (!loan) return
    if (answer === 'original') {
      if (!loan.original) throw new AppError((m) => m.errors.loanLost)
      const { current } = await this.kb.profiles()
      await this.putBack(loan, loan.original, await this.enter(slot))
      await switchTo(this.kb, current)
    } else {
      if (loan.original) await this.library.save({ name: copyName(loan.name), board: this.board, data: serialize(loan.original) })
      await this.storage.close(this.board, slot)
    }
    this.asked.delete(slot)
    this.show()
  }

  /**
   * Activates a slot to write in it. To be given to `restoreBackup`: Fn may change the profile before the first write, while something is
   * saved on the disk, and the new one would pass for the one chosen here.
   */
  private async enter(slot: number) {
    await switchTo(this.kb, slot)
    return this.kb.generation
  }

  /** A profile of the keyboard, used as it is. */
  private async goTo(slot: number) {
    if (this.loans.has(slot)) await this.giveBack(slot)
    else await switchTo(this.kb, slot)
    this.used(slot)
  }
  private used(slot: number) { this.lastUse.set(slot, ++this.uses) }

  private async place(id: string, playing: Playing, replaces: (id: string, value: string) => boolean): Promise<{ id: string; value: string; aside: boolean }> {
    const { defaultSlot, games, running } = playing
    const entry = (await this.library.list()).find((p) => p.id === id)
    if (!entry) throw new AppError((m) => m.errors.libraryMissing)
    const read = async () => ({ ...parseBackup(await this.library.read(id), this.board), profile: entry.name })
    let wanted = await read()
    const { system } = await this.kb.settings()
    if (!wanted.codes[system]) throw new AppError((m) => m.errors.backupOtherSystem(system === 'MAC' ? 'Mac' : 'Windows'))
    // Before a slot is chosen: nothing is borrowed for a profile that will be refused.
    checkFits(await this.kb.layout(), wanted)
    const { names } = await this.kb.profiles()
    const lent = [...this.loans.values()].flatMap(({ slot, state }) => (state ? [{ slot, saved: state.saved }] : []))
    const slots = (list: Game[]) => list.map(slotOf).filter((slot) => slot !== null)
    const open = new Set(running.map(savedOf))
    const slot = chooseSlot({
      count: names.length, defaultSlot, lent, blocked: [...this.asked.keys()], used: slots(games),
      running: [...slots(running), ...lent.filter((l) => open.has(l.saved)).map((l) => l.slot)],
      lastUse: names.map((_, i) => this.lastUse.get(i) ?? 0),
    }, id)
    if (slot === null) throw new AppError((m) => m.errors.noFreeSlot)
    const generation = await this.enter(slot)

    let loan = this.loans.get(slot)
    // What the app holds about this slot is not true any more: it is given back first, then a place is chosen again. The name is looked at
    // before the rest, which takes a second to read.
    if (loan && isFactoryName(names[slot], slot) && wasReset(loan, names[slot], await createBackup(this.kb, names[slot]))) {
      await this.giveBack(slot)
      return this.place(id, playing, replaces)
    }
    // Another profile leaves this slot. For the same one, what the app holds now is the reference: the user may have replaced it.
    if (loan?.state?.state === 'placed' && loan.state.saved !== id) await this.record(loan, await createBackup(this.kb, names[slot]))
    if (!loan) {
      const original = await createBackup(this.kb, names[slot])
      await this.storage.open({ board: this.board, slot, name: names[slot], data: serialize(original) })
      loan = { slot, name: names[slot], original, state: null }
      this.loans.set(slot, loan)
    }
    const { original } = loan
    if (!original) throw new AppError((m) => m.errors.loanLost)
    const plan = () => {
      const value = correctionOf(wanted)
      const placed = afterCopy(original, wanted, !replaces(id, value))
      return { placed, result: { id, value, aside: correctionOf(placed) !== value } }
    }
    let { placed, result } = plan()
    this.used(slot)
    if (loan.state?.saved === id && loan.state.state === 'placed') {
      const { placed: before } = loan.state
      if (!differences(before, placed).length) return result
      // Only the answer about the colour correction is new: what was changed with Fn is saved first. If the saved profile itself was
      // replaced, that was the choice of the user, and what the slot holds must not undo it.
      const areas = placed.areas.map((a) => ({ ...a, correction: before.areas.find((x) => x.area.index === a.area.index)?.correction ?? a.correction }))
      if (!differences(before, { ...placed, areas }).length) {
        await this.record(loan, await createBackup(this.kb, names[slot]))
        wanted = await read()
        ;({ placed, result } = plan())
      }
    }
    await this.setState(loan, 'copying', id, placed)
    this.copies++
    await restoreBackup(this.kb, placed, false, true, generation)
    const name = nameInSlot(slot, entry.name)
    if (names[slot] !== name) await this.kb.renameProfile(slot, name)
    await this.setState(loan, 'placed')
    return result
  }

  /** On disk first: what follows is then understood, whenever it is cut short. */
  private async setState(loan: Loan, state: NonNullable<Loan['state']>['state'], saved = loan.state?.saved ?? '', placed = loan.state?.placed) {
    if (!placed) return
    await this.storage.setState({ board: this.board, slot: loan.slot, state, saved, placed: serialize(placed) })
    loan.state = { state, saved, placed }
    this.show()
  }

  /** `now`: what the slot holds. What changed since the copy goes to the saved profile, unless the user has deleted it. */
  private async record(loan: Loan, now: Backup) {
    const { state } = loan
    if (!state || !differences(now, state.placed).length) return
    const entry = (await this.library.list()).find((p) => p.id === state.saved)
    if (entry) await this.recordIn(entry, state.placed, now).catch(async (e) => {
      // Deleted meanwhile: the same as if it had not been in the list. Any other failure stops here, and is tried again later. A file
      // that cannot be read, held by another program for example, is not in the list either, but it is not gone.
      if ((await this.library.list()).some((p) => p.id === entry.id) || (await this.library.damaged()).some((where) => where.includes(entry.id))) throw e
    })
    await this.setState(loan, state.state, state.saved, now)
  }

  private async recordIn(entry: SavedProfile, before: Backup, now: Backup) {
    const stored = parseBackup(await this.library.read(entry.id), this.board)
    let left = false
    const areas = now.areas.map((a) => {
      const [mine, placed] = [stored, before].map((b) => b.areas.find((x) => x.area.index === a.area.index))
      // Left out at the copy, and still untouched: the slot holds the one of the keyboard, not its own.
      const [own, copied, held] = [mine, placed, a].map((x) => x && correctionOf({ areas: [x] }))
      // What is painted in the keyboard is not a change of this profile.
      const kept = { ...a, colors: mine?.colors ?? a.colors }
      if (!mine || own === copied || held !== copied) return kept
      left = true
      return { ...kept, correction: mine.correction }
    })
    // Without its name: the user may have changed it since the list was read.
    await this.library.save({ id: entry.id, board: this.board, data: serialize({ ...now, profile: entry.name, codes: { ...stored.codes, ...now.codes }, areas }) })
    const value = correctionOf({ areas })
    if (!left && value !== correctionOf(stored)) this.onCorrection(entry.id, value)
  }

  /** Leaves the slot active, with what it held before the loan. */
  private async giveBack(slot: number) {
    const loan = this.loans.get(slot)
    if (!loan?.original) return
    const generation = await this.enter(slot)
    const now = await createBackup(this.kb, loan.name)
    if (loan.state?.state === 'placed' && !wasReset(loan, (await this.kb.profiles()).names[slot], now)) await this.record(loan, now)
    // Neither a copy that was cut short nor a reset is a change made by the user: only what is recognised is written over.
    else if (atConnection(loan, now, false) === 'ask') {
      this.loans.delete(slot)
      this.ask(loan, changedParts(loan, loan.original, now))
      return this.show()
    }
    await this.putBack(loan, loan.original, generation)
    this.loans.delete(slot)
    // Free again, as if never used: a game started again finds the same place.
    this.lastUse.delete(slot)
    this.show()
  }
  /** Into the active slot. The original is only forgotten once it was read again there. */
  private async putBack(loan: Loan, original: Backup, generation: number) {
    const { slot, name } = loan
    await this.setState(loan, 'returning')
    await restoreBackup(this.kb, original, false, true, generation)
    if ((await this.kb.profiles()).names[slot] !== name) await this.kb.renameProfile(slot, name)
    if (differences(await createBackup(this.kb, name), original).length) throw new AppError((m) => m.errors.loanNotBack(name))
    await this.storage.close(this.board, slot)
  }
}
