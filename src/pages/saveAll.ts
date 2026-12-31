import { errorText, useText } from '../i18n'
import { serialize } from '../profiles/files'
import { findSaved, readAll, type Copy } from '../profiles/saveAll'
import { useStore } from '../state'

/** Saves every profile of the keyboard in the app, and says what was done. True once all of them are there. */
export function useSaveAll() {
  const m = useText()
  const { info, library, loans, change, read, notify } = useStore()
  return async () => {
    let copies: Copy[] = []
    if (!(await change(async (kb) => { copies = await readAll(kb, loans.heldOf) }, m.profiles.readingAll))) return false
    let added = 0, known = 0
    const done = await read(async () => {
      for (const copy of copies) {
        if ('problem' in copy) continue
        if (await findSaved(library, copy.name, copy.backup)) known++
        else {
          await library.save({ name: copy.name, board: info.boardId, data: serialize(copy.backup) })
          added++
        }
      }
    })
    if (added || (done && known)) notify(m.profiles.savedAll(added, known))
    for (const copy of copies) if ('problem' in copy) notify(m.profiles.notSaved(copy.name, errorText(copy.problem)), 'error')
    return done && copies.length > 0 && copies.every((copy) => 'backup' in copy)
  }
}
