import { useText } from '../i18n'
import { Link } from '../liquid'
import { correctionOf, differsInCorrection, parseBackup, sameProfile, type Backup } from '../protocol/backup'
import { useStore } from '../state'

/** Asks which colour correction to keep when the one of `backup` is not the one of the active profile. null: the user gives up. */
export function useBalanceChoice() {
  const m = useText()
  const { kb, read, choose } = useStore()
  return async (backup: Backup): Promise<'keyboard' | 'profile' | null> => {
    let differs = false
    if (!(await read(() => kb.exclusive(async () => { differs = await differsInCorrection(kb, backup) })))) return null
    if (!differs) return 'profile'
    const answer = await choose(m.balance.title, m.balance.body(backup.profile), m.balance.keep, m.balance.replace)
    return answer && (answer === 'first' ? 'keyboard' : 'profile')
  }
}

/** The question left by a game that loaded a saved profile: it waits here until the user has time for it. */
export function BalanceReminder() {
  const m = useText()
  const { kb, info, profiles, loans, library, balance, read, choose, change, notify, refreshLighting } = useStore()
  const saved = library.profiles.find((p) => balance.waiting.includes(p.id))
  if (!saved) return null
  const ask = () => read(async () => {
    const backup = parseBackup(await library.read(saved.id), info.boardId)
    const { check, write } = sameProfile(kb, (x) => x.errors.editMoved)
    const answer = await choose(m.balance.title, m.balance.later(saved.name), m.balance.keep, m.balance.replace)
    if (!answer) return
    const use = answer === 'first' ? 'keyboard' : 'profile'
    const here = loans.lent.some((l) => l.slot === profiles.current && l.saved === saved.id)
    // Only the correction: the rest may have been changed since the game started.
    if (use === 'profile' && here) {
      const ok = await change(() => {
        check()
        return write(async () => { for (const a of backup.areas) await kb.setCorrection(a.area.index, a.correction) })
      })
      if (!ok) return
      refreshLighting()
    }
    balance.answer(saved.id, { value: correctionOf(backup), use })
    notify(use === 'keyboard' ? m.balance.kept : here ? m.balance.applied : m.balance.next)
  })
  return <p className="reminder" role="status">{m.balance.waiting(saved.name)}<Link onClick={() => void ask()}>{m.balance.choose}</Link></p>
}
