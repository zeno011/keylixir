import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useText } from '../i18n'
import { Button, Liquid } from '../liquid'
import { erase } from './message'

interface Question {
  title: string
  body: string
  /** The usual question has one: what it does cannot be undone. The other kind has two, the first one being advised. */
  answers: [string] | [string, string]
  done: (answer: number | null) => void
}

/**
 * `done` and `hint`, about what the user has just done, go away by themselves. An `error` stays until the user closes it: gone too soon,
 * it would leave a doubt.
 */
export type Kind = 'done' | 'hint' | 'error'
export type Notify = (text: string, kind?: Kind) => void
/** A message that stays for as long as it is true, or until it is closed. `link` opens in the browser. */
export interface Lasting { text: string; error: boolean; close: () => void; link?: { text: string; to: string; followed?: () => void } }

/** Messages in the corner of the window, and the confirmation dialog. */
export function useFeedback() {
  const m = useText()
  const [toast, setToast] = useState<{ text: string; kind: Kind } | null>(null)
  const [errors, setErrors] = useState<{ id: number; text: string }[]>([])
  const count = useRef(0)
  const [question, setQuestion] = useState<Question | null>(null)
  const open = useRef<Question | null>(null)
  /** A new question takes the place of the one on screen, which then counts as given up. */
  const ask = useCallback((next: Question) => {
    open.current?.done(null)
    open.current = next
    setQuestion(next)
  }, [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast((shown) => erase(shown, toast)), toast.kind === 'hint' ? 7000 : 2500)
    return () => clearTimeout(t)
  }, [toast])
  const notify = useCallback<Notify>((text, kind = 'done') => {
    if (kind !== 'error') return setToast({ text, kind })
    // Said again, it comes back as the newest one, so that the user sees that it happened again.
    const id = ++count.current
    setErrors((all) => [...all.filter((e) => e.text !== text), { id, text }])
  }, [])
  const confirm = useCallback((title: string, body: string, action: string) =>
    new Promise<boolean>((done) => ask({ title, body, answers: [action], done: (n) => done(n !== null) })), [ask])
  const choose = useCallback((title: string, body: string, first: string, second: string) =>
    new Promise<'first' | 'second' | null>((done) => ask({ title, body, answers: [first, second], done: (n) => done(n === null ? null : n ? 'second' : 'first') })), [ask])
  const answer = (n: number | null) => {
    question?.done(n)
    open.current = null
    setQuestion(null)
  }

  const card = (key: string | number, text: string, look: string, role: 'alert' | 'status', close?: () => void, link?: Lasting['link']) => (
    <div key={key} className={`toast ${look}`}><Liquid low={0.12} poured /><span role={role}>{text}</span>{link && <a href={link.to} target="_blank" rel="noreferrer" onClick={link.followed}>{link.text}</a>}{close && <Button onClick={close}>{m.common.ok}</Button>}</div>
  )
  /** `lasting` follows a state of the app, oldest first. `gauge` shares the corner. */
  const view = (lasting: Lasting[], gauge: ReactNode) => (
    <>
      {/* From the bottom to the top: when they do not all fit, the newest is the one in sight. */}
      <div className="toasts">
        {gauge}
        {toast && card(`toast ${toast.text}`, toast.text, toast.kind, 'status')}
        {errors.toReversed().map(({ id, text }) => card(id, text, 'bad danger', 'alert', () => setErrors((all) => all.filter((e) => e.id !== id))))}
        {lasting.toReversed().map(({ text, error, close, link }) => card(text, text, error ? 'bad danger' : 'done', error ? 'alert' : 'status', close, link))}
      </div>
      {question && (
        <dialog className={question.answers[1] && 'wide'} ref={(d) => { if (d && !d.open) d.showModal() }} onCancel={() => answer(null)} aria-labelledby="dlg">
          <h2 id="dlg">{question.title}</h2>
          <p>{question.body}</p>
          <div className="actions">
            <Button autoFocus onClick={() => answer(null)}>{m.common.cancel}</Button>
            {question.answers[1] && <Button onClick={() => answer(1)}>{question.answers[1]}</Button>}
            <Button className={question.answers[1] ? 'primary' : 'primary danger'} onClick={() => answer(0)}>{question.answers[0]}</Button>
          </div>
        </dialog>
      )}
    </>
  )
  return { notify, confirm, choose, view }
}
