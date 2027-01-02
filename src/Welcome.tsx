import type { CSSProperties } from 'react'
import { version } from '../package.json'
import { capOf } from './board/board'
import { LANGUAGES, currentLanguage, setLanguage, useText, type Language } from './i18n'
import { Button, Select } from './liquid'
import { LAYOUT } from './protocol/mock'
import { WIDTH, heightOf } from './protocol/sizes'
import { Potion } from './ui/brand'

const COLUMNS = 19.5
const HEIGHT = 6.5
const ROWS = LAYOUT.length

/** Welcome page. While connecting, each row lights up once the keyboard has sent it. */
export function Welcome({ progress, restarting, connect }: { progress: number | null; restarting: boolean; connect: (demo: boolean) => unknown }) {
  const m = useText()
  const waiting = progress !== null || restarting
  /** Liquid in the flask and the name of the welcome page: it rises while the keyboard is being read. */
  const level = progress === null ? 0.35 : 0.15 + progress * 0.85
  const read = progress === null ? 0 : Math.round(progress * ROWS)
  return (
    <div className="welcome">
      <div className={`silhouette${progress === null ? '' : ' reading'}`} aria-hidden="true">
        {LAYOUT.flatMap((line, row) => line.map(([code, x, ratio, y]) => (
          <i key={code} className={`${capOf(code)}${ratio === 11 ? ' iso' : ''}${row < read ? ' lit' : ''}`} style={{
            left: `${(x / COLUMNS) * 100}%`, top: `${(y / HEIGHT) * 100}%`,
            width: `${(WIDTH[ratio] / COLUMNS) * 100}%`, height: `${(heightOf(ratio) / HEIGHT) * 100}%`,
            '--x': x / COLUMNS, '--y': y / HEIGHT,
          } as CSSProperties} />
        )))}
      </div>
      <Potion className="title" flask={level} name={level} heading />
      <p>{m.app.intro}</p>
      <div className="actions">
        <Button className="primary" disabled={waiting} onClick={() => connect(false)}>{m.app.connect}</Button>
        <Button disabled={waiting} onClick={() => connect(true)}>{m.app.demo}</Button>
      </div>
      {restarting && <p role="status">{m.app.restarting}</p>}
      <div className="foot">
        <Select label={m.settings.language} value={currentLanguage()} options={LANGUAGES} onChange={(v) => setLanguage(v as Language)} />
        <small className="version">{m.app.version(version)}</small>
      </div>
      <small>{m.app.independent}</small>
    </div>
  )
}
