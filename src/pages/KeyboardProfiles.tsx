import { Fragment, useEffect, useRef, useState } from 'react'
import { Reagent } from '../ui/glassware'
import { download, serialize } from '../profiles/files'
import { nameInSlot } from '../profiles/loans'
import { useText } from '../i18n'
import { Button, Pour, Sign } from '../liquid'
import { createBackup, parseBackup, restoreBackup, sameProfile } from '../protocol/backup'
import { useStore } from '../state'
import { useColourChoice } from './balance'
import { FileButton, More, NameField } from '../ui/ui'

/** The profiles stored in the keyboard itself. */
export function KeyboardProfiles() {
  const m = useText()
  const { kb, info, profiles, patch, library, loans, run, read, change, confirm, notify } = useStore()
  const current = profiles.names[profiles.current]
  const chooseColours = useColourChoice()
  /** Profile being renamed. Its field lies over its row. */
  const [renaming, setRenaming] = useState<number | null>(null)
  const editor = useRef<HTMLDivElement>(null)
  useEffect(() => editor.current?.querySelector('input')?.select(), [renaming])
  /** Closes the field, and gives the focus back to the pen. */
  const close = () => {
    editor.current?.previousElementSibling?.querySelector('button')?.focus()
    setRenaming(null)
  }

  const exportFile = () => run(async () => download(current, serialize(await createBackup(kb, current))), undefined, m.profiles.reading)
  const importFile = (file: File) => read(async () => {
    const backup = parseBackup(await file.text(), info.boardId)
    const { check } = sameProfile(kb)
    if (!(await confirm(m.profiles.replaceTitle, m.profiles.replaceBody(current, backup.profile), m.profiles.replaceAction))) return
    const keep = await chooseColours(backup)
    if (keep && await change(() => loans.replace(async () => { check(); await restoreBackup(kb, backup, keep.keepCorrection, keep.keepPainting) }), m.profiles.writing)) notify(m.profiles.loaded)
  })
  const rename = (i: number, name: string) =>
    run(async () => {
      // The name of a borrowed profile goes away with it: the saved one is what the user means.
      const lent = loans.lent.find((l) => l.slot === i)
      const follows = lent && library.profiles.some((p) => p.id === lent.saved)
      if (follows) await library.rename(lent.saved, name)
      const here = follows ? nameInSlot(i, name) : name
      await kb.renameProfile(i, here)
      patch({ profiles: { ...profiles, names: profiles.names.map((n, j) => (j === i ? here : n)) } })
    }, m.profiles.renamed)

  return (
    <section>
      <div className="heading">
        <h2>{m.profiles.keyboard}</h2>
        <More name={m.profiles.moreActive} hint={m.profiles.importHint}>
          <Button onClick={exportFile}>{m.profiles.exportActive}</Button>
          <FileButton name={m.profiles.importFile} onFile={importFile} />
        </More>
      </div>
      <p className="muted">{m.profiles.keyboardHint}</p>
      <div className="list profiles" role="group" aria-label={m.profiles.keyboard}>
        <Pour index={profiles.current} />
        {profiles.names.map((name, i) => (
          <Fragment key={i}>
            <button type="button" aria-pressed={i === profiles.current} style={{ gridRow: i + 1 }} onClick={() => { if (i !== profiles.current) void change(() => kb.setProfile(i)) }}>
              <Reagent index={i} full={i === profiles.current} /><span>{name}</span>{i === profiles.current && <small>{m.profiles.active}</small>}
            </button>
            <span className="pen" style={{ gridRow: i + 1 }}>
              <Button aria-label={m.profiles.rename(name)} title={m.profiles.rename(name)} onClick={() => setRenaming(i)}><Sign name="pen" /></Button>
            </span>
            {renaming === i && (
              <div ref={editor} className="renaming" style={{ gridRow: i + 1 }}>
                <Reagent index={i} full={i === profiles.current} />
                <NameField label={m.profiles.name(i + 1)} value={name} onSave={(next) => { close(); void rename(i, next) }} onEscape={close} onLeave={() => setRenaming(null)} />
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </section>
  )
}
