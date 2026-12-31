import { useState } from 'react'
import { useStore } from '../state'
import { Advanced } from './Advanced'
import { Calibration } from './Calibration'
import { Keymap } from './Keymap'
import { Lighting } from './Lighting'
import { Sensitivity } from './Sensitivity'

export type Tab = 'light' | 'map' | 'sense' | 'adv' | 'calibrate'
export interface Selection {
  selected: string[]
  setSelected: (ids: string[]) => void
}

/** Everything set on the keyboard shown on screen. The selection is kept from one page to the next. */
export function Keys({ tab, openAdvanced }: { tab: Tab; openAdvanced: () => void }) {
  const profile = useStore().profiles.current
  const [selected, setSelected] = useState<string[]>([])
  const [previous, setPrevious] = useState(tab)
  if (tab !== previous) {
    setPrevious(tab)
    // Only the sensitivity can be set on several keys at once.
    if (tab !== 'sense') setSelected(previous === 'sense' ? selected.slice(-1) : selected.slice(0, 1))
  }
  switch (tab) {
    case 'light': return <Lighting />
    case 'map': return <Keymap selected={selected} setSelected={setSelected} openAdvanced={openAdvanced} />
    case 'sense': return <Sensitivity selected={selected} setSelected={setSelected} />
    case 'adv': return <Advanced key={profile} selected={selected} setSelected={setSelected} />
    case 'calibrate': return <Calibration key={profile} />
  }
}
