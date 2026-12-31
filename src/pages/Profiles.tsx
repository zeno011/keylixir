import { Games } from './Games'
import { SavedProfiles } from './SavedProfiles'
import { KeyboardProfiles } from './KeyboardProfiles'

export function ProfilesPage() {
  return (
    <div className="columns">
      <div className="stack"><KeyboardProfiles /><SavedProfiles /></div>
      <Games />
    </div>
  )
}
