import { useMemo } from 'react'
import { errorText } from '../i18n'
import { sameProfile } from '../protocol/backup'
import { ClosedError } from '../protocol/transport'
import type { Session } from '../state'
import type { Notify } from '../ui/feedback'
import type { useSession } from './useSession'

type Connection = ReturnType<typeof useSession>

/** What the pages read and write through: each error is said, and nothing is written to another profile than the one shown. */
export function useWrites({ session, setSession, patchKeys, latestKey, setActivity, applyRate, change, catchUp }: Connection, notify: Notify, touched: () => void, replaced: () => void) {
  return useMemo(() => {
    if (!session) return null
    const { kb } = session
    const attempt = async (action: () => Promise<unknown>, success?: string) => {
      try {
        await action()
        if (success) notify(success)
        return true
      } catch (e) {
        if (!(e instanceof ClosedError)) notify(errorText(e), 'error')
        return false
      }
    }
    const patch = (p: Partial<Session>) => setSession((s) => s && { ...s, ...p })
    return {
      ...session, patch, patchKeys, latestKey,
      read: (action: () => Promise<unknown>) => attempt(action),
      run: (action: () => Promise<unknown>, success?: string, doing = '') => {
        // What the page shows belongs to its profile: if another one takes its place, before or meanwhile, nothing more may be written.
        // Not the profile active now: when it changes, the page is blocked, and the field in use then commits what was being typed.
        const { check, write } = sameProfile(kb, (x) => x.errors.editMoved, session.generation)
        const done = attempt(() => kb.exclusive(async () => {
          check()
          if (doing) setActivity(doing)
          try {
            await write(action)
          } finally {
            if (doing) setActivity('')
          }
        }), success)
        void done.then((ok) => {
          touched()
          if (!ok) void catchUp(kb)
        })
        return done
      },
      change: async (...what: Parameters<typeof change>) => {
        // Without an action, it only reads again.
        if (what[0]) replaced()
        const ok = await change(...what)
        touched()
        return ok
      },
      applyRate: (rate: number) => applyRate(kb, rate, session.demo),
    }
  }, [session, setSession, patchKeys, latestKey, setActivity, applyRate, notify, change, catchUp, touched, replaced])
}
