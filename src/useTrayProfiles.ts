import { useEffect, useRef } from 'react'
import { tellFailure } from './card'
import { desktop } from './desktop'
import type { Store } from './state'

/** The profiles of the keyboard in the menu of the icon next to the clock. `free`: nothing is being read or changed. */
export function useTrayProfiles(store: Pick<Store, 'profiles' | 'change'> | null, free: boolean) {
  const { names, current } = store?.profiles ?? { names: [], current: 0 }
  const shown = JSON.stringify({ names, current, free })
  useEffect(() => { void desktop?.background.setProfiles(JSON.parse(shown)) }, [shown])

  const latest = useRef(async (_slot: number) => {})
  latest.current = async (slot) => {
    // Each change is most likely a write to the permanent memory of the keyboard: none for nothing, and none waiting behind another one.
    if (!store || !free || slot === current || !(slot in names)) return
    // No question about what is not saved, as with Fn: it waits for its profile, and the window may be hidden.
    await store.change((kb) => kb.setProfile(slot), '', () => tellFailure(names[slot]))
  }
  useEffect(() => desktop?.background.onProfile((slot) => void latest.current(slot)), [])
}
