import type { Part } from '../profiles/loans'
import { useText } from '../i18n'
import { Link } from '../liquid'
import { useStore } from '../state'

const PAGE = { keys: 'map', sensitivity: 'sense', advanced: 'adv', macros: 'macro', lighting: 'light' } as const satisfies Record<Part, string>

/** A borrowed profile of the keyboard whose content is not recognised: nothing is written to it until the user has answered. */
export function LoanReminder() {
  const m = useText()
  const { loans, library, choose, confirm, notify } = useStore()
  const [question] = loans.questions
  if (!question) return null
  const { slot, name, saved, parts, lost } = question
  const own = name || m.profiles.fallback(slot + 1)
  const guest = library.profiles.find((p) => p.id === saved)?.name
  const ask = async () => {
    const answer = lost ? (await confirm(m.loans.title(own), m.loans.lost, m.loans.here)) && 'second'
      : await choose(m.loans.title(own), m.loans.body(own, guest, parts.map((p) => m.nav[PAGE[p]]).join(', ')), m.loans.original(own), m.loans.here)
    if (answer && await loans.settle(slot, answer === 'first' ? 'original' : 'here')) notify(answer === 'first' ? m.loans.back(own) : lost ? m.loans.left : m.loans.kept(m.loans.copyName(own)))
  }
  return <p className="reminder" role="status">{m.loans.waiting(own)}<Link onClick={() => void ask()}>{m.balance.choose}</Link></p>
}
