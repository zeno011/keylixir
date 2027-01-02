import { loadSaved, savedOf } from '../profiles/automation'
import type { SavedProfile } from '../desktop'
import { download, serialize } from '../profiles/files'
import { currentLanguage, useText } from '../i18n'
import { isWholeList } from '../profiles/library'
import { Button, Empty } from '../liquid'
import { createBackup, parseBackup, sameProfile } from '../protocol/backup'
import { useStore } from '../state'
import { useColourChoice } from './balance'
import { FileButton, More, NameField } from '../ui/ui'
import { parseCollection } from '../profiles/collection'
import { useCollection } from './collection'
import { useSaveAll } from './saveAll'

/** Profiles kept in the app, as many as the user wants. */
export function SavedProfiles() {
  const m = useText()
  const { kb, info, profiles, library, automation, setAutomation, balance, loans, run, read, change, confirm, notify } = useStore()
  const chooseColours = useColourChoice()
  const saveAll = useSaveAll()
  const { exportAll, add } = useCollection()
  const current = profiles.names[profiles.current]
  const board = info.boardId
  const users = (p: SavedProfile) => automation.games.filter((g) => savedOf(g) === p.id)
  const copy = async () => serialize(await createBackup(kb, current))

  const lists = library.unreadable.filter(isWholeList)
  const single = library.unreadable.filter((where) => !isWholeList(where))

  const store = () => run(async () => library.save({ name: current, board, data: await copy() }), m.profiles.stored, m.profiles.reading)
  const addFile = (file: File) =>
    read(async () => {
      const text = await file.text()
      const collection = parseCollection(text, board)
      if (collection) return add(collection)
      const backup = parseBackup(text, board)
      await run(async () => library.save({ name: backup.profile, board, data: serialize(backup) }), m.profiles.stored)
    })
  const load = async (p: SavedProfile) => {
    const { check } = sameProfile(kb)
    if (!(await confirm(m.profiles.replaceTitle, m.profiles.replaceBody(current, p.name), m.profiles.replaceAction))) return
    await read(async () => {
      const data = await library.read(p.id)
      const keep = await chooseColours({ ...parseBackup(data, board), profile: p.name })
      if (keep && await change(() => loans.replace(async () => { check(); await loadSaved(kb, data, p.name, () => !keep.keepCorrection, keep.keepPainting) }), m.profiles.writing)) notify(m.profiles.loaded)
    })
  }
  const update = async (p: SavedProfile) => {
    if (!(await confirm(m.profiles.updateTitle(p.name), m.profiles.updateBody(current), m.profiles.replaceAction))) return
    if (await run(async () => library.save({ id: p.id, board, data: await copy() }), m.profiles.stored, m.profiles.reading)) balance.forget(p.id)
  }
  const remove = async (p: SavedProfile) => {
    const used = users(p)
    if (!(await confirm(m.profiles.deleteTitle(p.name), used.length ? m.profiles.deleteUsed : m.profiles.deleteBody, m.common.delete))) return
    // A game may be using it: the keyboard first gets back what it held.
    if (!(await loans.release(p.id)) || !(await read(() => library.remove(p.id)))) return
    balance.forget(p.id)
    if (used.length) setAutomation({ ...automation, games: automation.games.map((g) => (used.includes(g) ? { ...g, target: null } : g)) })
    notify(m.profiles.deleted)
  }

  const storeAll = <Button onClick={() => void saveAll()}>{m.profiles.storeAll}</Button>

  return (
    <section>
      <h2>{m.profiles.library}</h2>
      <p className="muted">{m.profiles.libraryHint}</p>
      {library.profiles.length > 0 ? (
        <ul className="rows">
          {library.profiles.map((p) => (
            <li key={p.id} className="saved">
              <NameField label={m.profiles.savedName(p.name)} value={p.name} onSave={(next) => read(() => library.rename(p.id, next))} />
              <Button onClick={() => load(p)}>{m.profiles.load}</Button>
              <More name={m.profiles.moreOf(p.name)}>
                <Button onClick={(e) => e.currentTarget.closest('li')?.querySelector<HTMLInputElement>('.name input')?.select()}>{m.common.rename}</Button>
                <Button onClick={() => update(p)}>{m.profiles.update}</Button>
                <Button onClick={() => read(async () => download(p.name, await library.read(p.id)))}>{m.profiles.exportFile}</Button>
                <Button className="danger" onClick={() => remove(p)}>{m.common.delete}</Button>
              </More>
              <div className="details">
                <small>{[
                  // The file may not say it, or no longer.
                  !Number.isNaN(Date.parse(p.savedAt)) && m.profiles.savedOn(new Date(p.savedAt).toLocaleDateString(currentLanguage(), { dateStyle: 'medium' })),
                  users(p).length > 0 && m.profiles.usedBy(users(p).map((g) => g.name).join(', ')),
                ].filter(Boolean).join('. ')}</small>
              </div>
            </li>
          ))}
        </ul>
      ) : lists.length === 0 && <Empty>{m.profiles.libraryEmpty}</Empty>}
      {[{ places: lists, message: m.profiles.listUnreadable }, { places: single, message: m.profiles.unreadable(single.length) }].map(({ places, message }) => places.length > 0 && (
        <div key={message} className="unreadable" role="status">
          <p className="error">{message}</p>
          {places.map((where) => <small key={where}>{where}</small>)}
        </div>
      ))}
      <div className="actions">
        <Button className="primary" onClick={store}>{m.profiles.store}</Button>
        {/* The first thing to do with a new keyboard: in sight until something is saved. */}
        {!library.profiles.length && storeAll}
        <More name={m.profiles.moreSaved} hint={m.profiles.exportAllHint}>
          {library.profiles.length > 0 && storeAll}
          <FileButton name={m.profiles.addFile} onFile={addFile} />
          {library.profiles.length > 0 && <Button onClick={() => void exportAll()}>{m.profiles.exportAll}</Button>}
        </More>
      </div>
    </section>
  )
}
