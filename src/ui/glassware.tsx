import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { calm, restyled } from '../liquid'

/* Icons, and the small glasses that show a level or a colour. */

/**
 * Icons of the menu: the workshop of an alchemist. Each is centred in its square of 24 and goes from 2.5 to 21.5 in height, so that they
 * line up. What is `wet` has the colours of the liquid, and `ink` is drawn on it.
 */
const ICONS = {
  sun: <><g className="wet"><circle cx="12" cy="12" r="4.8" /></g><path d="M12 12h.01M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5.6q1.8-.5 2.2 1.5M19 5.6q-1.8-.5-2.2 1.5M5 18.4q1.8.5 2.2-1.5M19 18.4q-1.8.5-2.2-1.5" /></>,
  circle: <><g className="wet"><circle cx="12" cy="12" r="2.9" /></g><circle cx="12" cy="12" r="9.5" /><path d="M12 2.5 20.2 16.8H3.8z" /></>,
  drop: <><g className="wet"><path d="M12 2.5c2.6 3.3 4 5.4 4 7.6a4 4 0 0 1-8 0c0-2.2 1.4-4.3 4-7.6z" /></g><path d="M7.3 17.2q4.7 2 9.4 0M3.5 18.4q8.5 6.2 17 0" /></>,
  stone: <><g className="wet"><path d="M12 2.5 18.5 7.5 17 18l-5 3.5L7 18 5.5 7.5z" /></g><path d="M5.5 7.5 12 10.2l6.5-2.7M12 10.2v11.3" /></>,
  scales: <><g className="wet"><path d="M2.5 14h6a3 3 0 0 1-6 0zM15.5 14h6a3 3 0 0 1-6 0z" /></g><path d="M12 2.5v19M7.5 21.5h9M4.5 6.5h15M5.5 6.5 2.8 14M5.5 6.5 8.2 14M18.5 6.5 15.8 14M18.5 6.5l2.7 7.5" /></>,
  scroll: <><g className="wet"><path d="M6.5 5A2.5 2.5 0 0 1 9 2.5h10A2.5 2.5 0 0 0 16.5 5v13.5h-10z" /></g><path d="M16.5 7h5V5A2.5 2.5 0 0 0 19 2.5M2.5 18.5h11.3v.5a2.5 2.5 0 0 0 2.5 2.5H5A2.5 2.5 0 0 1 2.5 19zM16.3 21.5q2.2-.5 .2-3" /><path className="ink" d="M9.5 8h4M9.5 11.3h4M9.5 14.6h2.2" /></>,
  potion: <><g className="wet"><path d="M5.8 14.08q3.1-1.6 6.2 0t6.2 0a6.3 6.3 0 1 1-12.4 0z" /></g><path d="M8.8 6.3h6.4M10.2 6.5v2.66a6.3 6.3 0 1 0 3.6 0V6.5M10.5 2.5h3l-.3 3.6h-2.4z" /></>,
  mortar: <><g className="wet"><path d="M3.8 11h16.4c0 4.2-2 6.8-4.8 7.8H8.6C5.8 17.8 3.8 15.2 3.8 11z" /></g><path d="M8 21.5h8M12 18.8v2.7M12.3 10.8l4.8-7.5a1.5 1.5 0 0 1 2.6 1.6L16 10.8" /></>,
}
export type IconName = keyof typeof ICONS
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
)

/** Drop between two thin lines: sets the pages about the keyboard apart from the others in the menu. */
export const Divider = () => (
  <svg className="divider" viewBox="0 0 8 34" aria-hidden="true">
    <path className="line" d="M4 1v9M4 24v9" />
    <path className="drop" d="M4 12.4c1.7 2.1 2.8 3.6 2.8 5.2a2.8 2.8 0 0 1-5.6 0c0-1.6 1.1-3.1 2.8-5.2z" />
  </svg>
)

/**
 * Outline of the round flask of the logo, in a drawing of 48 x 52. The vials have the same. Not a conical one: the logo of the
 * brand of the keyboard has one, and the app must not pass for an official one.
 */
export const FLASK = 'M16 9h16M18.6 9v6.9A17 17 0 1 0 29.4 15.9V9'
/** Its cork, which the vials do not have. */
export const CORK = 'M19.8 1.5h8.4l-.9 5.5h-6.6z'

/** Glassware filled with an animated liquid. `level` goes from 0 to 1. */
function Glass({ className, box, outline, top, bottom, level, children }: {
  className: string; box: string; outline: string; top: number; bottom: number; level: number; children?: ReactNode
}) {
  const id = useId()
  const y = bottom - (bottom - top) * Math.min(1, Math.max(0, level))
  return (
    <svg className={`glass ${className}`} viewBox={box} aria-hidden="true">
      <clipPath id={id}><path d={outline} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <g className="upright"><g className="level" style={{ '--y': `${y}px` } as CSSProperties}>
          <path className="liquid" d="M-48 2q6-4 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0v90H-48z" />
        </g></g>
        {children}
      </g>
      <path className="outline" d={outline} />
    </svg>
  )
}

/** Each profile has its own colour, like four reagents. */
const HUES = [195, 265, 150, 38]
const DYE_TIME = 2200

/** Colours of the liquid of the bar. A new profile dyes it for a moment. To be placed in the navigation. */
export function PageDye({ profile }: { profile: number }) {
  const view = useRef<SVGSVGElement>(null)
  const shown = useRef(profile)
  useEffect(() => {
    if (shown.current === profile) return
    shown.current = profile
    if (calm()) return
    const hue = HUES[profile % HUES.length]
    const dyed = { '--wave-a': `hsl(${hue} 90% 80%)`, '--wave-b': `hsl(${hue} 80% 74%)` }
    const nav = view.current?.parentElement
    nav?.animate([{}, { ...dyed, offset: 0.12 }, { ...dyed, offset: 0.6 }, {}], DYE_TIME)
    // The liquid of the bar can be drawn by the canvas, which must follow the colours.
    if (nav) restyled(nav)
  }, [profile])
  return <svg ref={view} className="dyes" width="0" height="0" aria-hidden="true">
    <linearGradient id="dye-page"><stop stopColor="var(--wave-a)" /><stop offset="1" stopColor="var(--wave-b)" /></linearGradient>
    <linearGradient id="dye-icon" gradientUnits="userSpaceOnUse" x1="3" y1="4" x2="21" y2="20"><stop stopColor="var(--wave-a)" /><stop offset="1" stopColor="var(--wave-b)" /></linearGradient>
  </svg>
}

/** Small test tube of the macros. It bubbles while one is being recorded. */
export const Tube = ({ level, bubbling = false }: { level: number; bubbling?: boolean }) => (
  <Glass className="tube" box="0 0 12 26" outline="M1 1.5h10M2.5 1.5V21a3.5 3.5 0 0 0 7 0V1.5" top={5} bottom={25} level={level}>
    {bubbling && [[4.6, 1, 0], [7.4, 1.2, 0.5], [6, 0.8, 0.9]].map(([x, r, delay]) => <circle key={x} className="bubble" cx={x} cy="24" r={r} style={{ animationDelay: `${delay}s` }} />)}
  </Glass>
)

/** Brush dipped in the colour it paints with. */
export const Brush = ({ color }: { color: string }) => (
  <svg className="brush" viewBox="0 0 24 24" aria-hidden="true">
    <path className="outline" fill="none" d="M10.6 11.6 18.4 3.4a2 2 0 0 1 2.9 2.9L13.1 14.1" />
    <path className="outline" d="M9.6 12.1c-2.9-.4-4.9 1.4-5.2 4-.2 1.9-.9 3.2-2.2 4.1 4 1.8 9.3 1.1 10.3-3.4.4-2-.6-4.1-2.9-4.7z" fill={color} />
  </svg>
)

/** Vial of dye: shows the colour being edited. */
export const Dye = ({ color }: { color: string }) => (
  <span className="dye" style={{ '--dye': color } as CSSProperties}>
    <Glass className="vial" box="0 0 48 52" outline={FLASK} top={14} bottom={49} level={0.75} />
  </span>
)

/** Vial of a profile, full when it is the active one. */
export const Reagent = ({ index, full }: { index: number; full: boolean }) => (
  <span className={full ? 'reagent full' : 'reagent'} style={{ '--hue': HUES[index % HUES.length] } as CSSProperties}>
    <Glass className="vial" box="0 0 48 52" outline={FLASK} top={14} bottom={49} level={full ? 0.7 : 0.3} />
  </span>
)
