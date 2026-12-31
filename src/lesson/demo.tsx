import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { inSight, Liquid, onTick, PERIOD, useCalm } from '../liquid'
import { useText, type Messages } from '../i18n'
import { REPEATS, SAMPLE, TRAVEL, marksOf, play, playLayers, playMacro, playSense, type Above, type Kind, type Sense, type SenseView } from './lesson'
import { label } from '../protocol/keycodes'
import { Choice } from '../ui/ui'

const stepsOf = (kind: Kind, priority: number, m: Messages['adv']): string[] => {
  const { steps } = m
  switch (kind) {
    case 'socd': return [steps.one, steps.both[priority], steps.after]
    case 'dks': return [0, 3, 4, 6].map((phase, i) => steps.phase(i + 1, m.phases[phase]))
    case 'mpt': return [1, 2, 3].map(steps.depth)
    default: return steps[kind]
  }
}

/** Plays the frames again and again, and gives the one to show. Without movement, only the one at `still`. */
function useFrames<F>(frames: F[], still: (frame: F) => boolean) {
  const view = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const { on: calm } = useCalm()
  useEffect(() => {
    if (calm) return setAt(frames.findIndex(still))
    setAt(0)
    let next = 0
    const sighted = view.current ? inSight(view.current, () => {}) : undefined
    // One frame for each step of the full clock, also when it goes slower.
    const stop = onTick((ms) => {
      // Nothing to do in a closed part of the page, nor out of the screen.
      if (sighted?.seen() !== false && view.current?.checkVisibility()) setAt(Math.floor(next += ms / PERIOD) % frames.length)
    })
    return () => { stop(); sighted?.stop() }
  }, [frames, calm])
  return { view, frame: frames[at] ?? frames[0] }
}

/**
 * A key and its tube, whose liquid rises as it goes down. `zones` are the parts of the travel that do not
 * count, at its start and at its end.
 */
const Press = ({ name, depth, marks = [], zones, travel = TRAVEL }: { name: string; depth: number; marks?: number[]; zones?: [number, number]; travel?: number }) => (
  <div className="press">
    <span className="stamp white" style={{ translate: `0 ${(depth / travel) * 12}px` }}>{name}</span>
    <span className="gauge-tube" style={{ '--ticks': travel * 2 } as CSSProperties}>
      <Liquid level={depth / travel} pace={PACE} />
      {zones?.map((zone, i) => zone > 0 && <i key={i} className="zone" style={{ [i ? 'top' : 'bottom']: 0, height: `${(zone / travel) * 100}%` }} />)}
    </span>
    {marks.map((mark, i) => <span key={i} className="mark" style={{ bottom: `${(mark / travel) * 120}px` }}>{Number.isInteger(mark * 10) ? mark.toFixed(1) : mm(mark)}</span>)}
  </div>
)

/**
 * The liquid of the tubes never rests during a lesson. 60 steps per second look as fluid, and cost much less than following a
 * fast screen, up to 165 times per second.
 */
const PACE = 1000 / 60

/** Without the dust of the calculations. */
const mm = (depth: number) => String(Number(depth.toFixed(3)))

/** Full while `part` is 1; a little lower on the way there. */
const Output = ({ part, name }: { part: number; name: string }) => (
  <span className={part === 1 ? 'output on' : 'output'}><Liquid full={part === 1} level={part * 0.8} />{name}</span>
)

const Steps = ({ lines, step }: { lines: string[]; step: number }) => (
  <ol>{lines.map((text, i) => <li key={i} className={i === step ? 'now' : undefined}>{text}</li>)}</ol>
)

/**
 * Short lesson on an advanced function, which plays again and again. The liquid of a tube rises as its key goes down, and the
 * action that is sent is full. With `priority` and `depths`, it follows the settings being made.
 */
export function Demo({ kind, priority, depths }: { kind: Kind; priority?: number; depths?: number[] }) {
  const m = useText()
  const [own, setOwn] = useState(0)
  const order = priority ?? own
  const places = depths?.join(' ')
  const frames = useMemo(() => play(kind, { priority: order, depths }), [kind, order, places])
  const { view, frame: { depths: now, sent, step } } = useFrames(frames, (f) => f.sent.includes(1))
  const marks = marksOf(kind, depths)
  return (
    <div className="demo" ref={view}>
      <div className="stage" aria-hidden="true">
        <div className="tubes">
          {now.map((depth, i) => <Press key={i} name={'AB'[i]} depth={depth} marks={marks} />)}
        </div>
        <div className="outputs">
          {sent.map((part, i) => <Output key={i} part={part} name={m.adv.kinds[kind].slots[i]} />)}
        </div>
      </div>
      <div className="lesson">
        {kind === 'socd' && priority === undefined && <Choice label={m.adv.priority} value={own} onChange={setOwn} options={m.adv.priorities.map((name, value) => ({ value, name }))} />}
        <Steps lines={stepsOf(kind, order, m.adv)} step={step} />
        {kind === 'dks' && <p className="muted">{m.adv.steps.example}</p>}
      </div>
    </div>
  )
}

const FN = 61697, F1 = 58, VOLUME_DOWN = 8426
const ABOVE: { value: Above; code: number }[] = [{ value: 'own', code: VOLUME_DOWN }, { value: 'clear', code: 1 }, { value: 'none', code: 0 }]

/** Short lesson on the layers: the same key with and without Fn, for each thing that it can be on the Fn layer. */
export function LayerDemo() {
  const m = useText()
  const [above, setAbove] = useState<Above>('own')
  const frames = useMemo(() => playLayers(above), [above])
  const { view, frame: { depths, fn, sent, step } } = useFrames(frames, (f) => f.step === 2)
  const { steps } = m.map
  const name = label(F1)
  return (
    <div className="guide">
      <div className="demo" ref={view}>
        <div className="stage" aria-hidden="true">
          <div className="layers-view">
            <div className="tubes"><Press name={label(FN)} depth={depths[0]} /><Press name={name} depth={depths[1]} /></div>
            <div className="layers">
              {/* The layer on top answers first. A transparent key lets the one below answer. */}
              <Layer name="Fn" action={label(ABOVE.find((a) => a.value === above)!.code)} on={fn} clear={above === 'clear'} />
              <Layer name={m.map.main} action={name} on={!fn || above === 'clear'} />
            </div>
          </div>
          <div className="outputs"><Output part={sent[0]} name={name} /><Output part={sent[1]} name={label(VOLUME_DOWN)} /></div>
        </div>
        <div className="lesson">
          <p>{m.map.onFn(name)}</p>
          <Choice label={m.map.onFn(name)} value={above} onChange={setAbove} options={ABOVE.map(({ value, code }) => ({ value, name: label(code) }))} />
          <Steps lines={[steps.alone(name), steps.held, steps.both[above](name), steps.back(name)]} step={step} />
        </div>
      </div>
    </div>
  )
}

/** What each choice of the layers means. On the main layer, "transparent" is not offered. */
export function Meanings({ main }: { main?: boolean }) {
  const { meanings } = useText().map
  return (
    <ul className="rules meanings">
      {([[[0], 'none'], [[1], 'clear'], [[61697, 61698, 61699], 'fn'], [[61696], 'zero']] as const).filter(([, id]) => !main || id !== 'clear').map(([codes, id]) => (
        <li key={id}><b>{codes.map(label).join(', ')}</b><span>{meanings[id]}</span></li>
      ))}
    </ul>
  )
}

const Layer = ({ name, action, on, clear }: { name: string; action: string; on: boolean; clear?: boolean }) => (
  <span className={`output layer${on ? ' on' : ''}${clear ? ' clear' : ''}`}><Liquid full={on} level={0} /><small>{name}</small>{action}</span>
)

/** Short lesson on the sensitivity. With `perf`, it follows the settings of a key; `rapid` tells which way it acts. */
export function SenseDemo({ perf = SAMPLE, rapid, travel }: { perf?: Sense; rapid: boolean; travel: number }) {
  const m = useText()
  const [own, setOwn] = useState<SenseView | null>(null)
  // Turning Rapid Trigger on or off shows its lesson.
  useEffect(() => setOwn(null), [rapid])
  const view = own ?? (rapid ? 'rapid' : 'fixed')
  const { press, rtFirst, rtPress, rtRelease, deadTop, deadBottom } = perf
  const frames = useMemo(() => playSense(view, perf, travel), [view, travel, press, rtFirst, rtPress, rtRelease, deadTop, deadBottom])
  const { view: place, frame: { depths, sent, step, counts } } = useFrames(frames, (f) => f.sent.includes(1))
  const { steps } = m.sense
  const lines = {
    fixed: [steps.above, steps.reached(mm(press)), steps.left(mm(press))],
    rapid: [steps.first(mm(rtFirst)), steps.up(mm(rtRelease)), steps.again(mm(rtPress))],
    dead: [deadTop ? steps.top(mm(deadTop)) : steps.noTop, steps.middle, deadBottom ? steps.bottom(mm(deadBottom)) : steps.noBottom],
  }[view]
  const names = { fixed: [m.sense.sent], rapid: [m.sense.fixed, m.sense.rapid].map((name, i) => `${name} × ${counts[i]}`), dead: [m.sense.counted] }[view]
  return (
    <div className="demo" ref={place}>
      <div className="stage" aria-hidden="true">
        <div className="tubes">
          <Press name="A" depth={depths[0]} travel={travel} marks={view === 'fixed' ? [press] : view === 'rapid' ? [rtFirst] : []}
            zones={view === 'dead' ? [deadTop, deadBottom] : undefined} />
        </div>
        <div className="outputs">{sent.map((part, i) => <Output key={`${view}${i}`} part={part} name={names[i]} />)}</div>
      </div>
      <div className="lesson">
        <Choice label={m.sense.guide} value={view} onChange={setOwn} options={[{ value: 'fixed', name: m.sense.point }, { value: 'rapid', name: m.sense.rapid }, { value: 'dead', name: m.sense.dead }]} />
        <Steps lines={lines} step={step} />
        <p className="muted">{m.sense.notes[view]}</p>
      </div>
    </div>
  )
}

/** Short lesson on the ways to start a macro. `mode` is the one being set. */
export function MacroDemo({ mode }: { mode: number }) {
  const m = useText()
  const frames = useMemo(() => playMacro(mode), [mode])
  const { view, frame: { depths, sent, step, round } } = useFrames(frames, (f) => f.sent.includes(1))
  const { steps } = m.macro
  return (
    <div className="demo" ref={view}>
      <div className="stage" aria-hidden="true">
        <div className="tubes"><Press name="M" depth={depths[0]} /></div>
        <div className="outputs">{sent.map((part, i) => <Output key={i} part={part} name={'ABC'[i]} />)}</div>
        <small>{round ? steps.round(round, mode < 4 ? REPEATS : 0) : steps.idle}</small>
      </div>
      <div className="lesson">
        <Steps lines={[mode < 4 ? steps.press : steps.hold, steps.then[mode] ?? '']} step={step} />
        <p className="muted">{steps.example(mode < 4 ? REPEATS : 0)}</p>
      </div>
    </div>
  )
}
