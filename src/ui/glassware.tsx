import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { calm, restyled } from '../liquid'

/* Icons, and the small glasses that show a level or a colour. */

/** Icons of the menu. Each is centred in its square of 24 and goes from 2.5 to 21.5 in height, so that they line up. */
const ICONS = {
  bulb: <><path d="M9 17.5v-1.2c0-1.2-.6-2-1.5-2.9a6.4 6.4 0 1 1 9 0c-.9.9-1.5 1.7-1.5 2.9v1.2z" /><path d="M12 17.5v-5M9.8 10.5l2.2 2 2.2-2M10 21.5h4" /></>,
  molecule: <><circle cx="6" cy="5" r="2.5" /><circle cx="18" cy="5" r="2.5" /><circle cx="12" cy="11.5" r="2.5" /><circle cx="12" cy="20" r="1.5" /><path d="m7.8 6.8 2.4 2.8M16.2 6.8l-2.4 2.8M12 14v4.5" /></>,
  dropper: <><path d="m13 5 1.8-1.8a2.5 2.5 0 0 1 3.5 0l1.5 1.5a2.5 2.5 0 0 1 0 3.5L18 10M11.5 3.5l8 8" /><path d="m13 6.5-7.5 7.5v3.5H9l7.5-7.5" /><path d="M3.5 21.5h.01" /></>,
  roundFlask: <><path d="M9.5 2.5h5M10.5 2.5v6.2a6.5 6.5 0 1 0 3 0V2.5" /><path d="M5.7 15h12.6M10 18h.01M13.5 17.5h.01" /></>,
  cylinder: <><path d="M7.25 2.5h7.5l1.5 1.5M8.75 2.5v19M15.25 4v17.5M6.25 21.5h11.5M12.25 8h3M12.25 12h3M12.25 16h3" /></>,
  tubes: <><path d="M3.5 2.5h5M4.5 2.5V17a1.5 1.5 0 0 0 3 0V2.5M9.5 2.5h5M10.5 2.5V17a1.5 1.5 0 0 0 3 0V2.5M15.5 2.5h5M16.5 2.5V17a1.5 1.5 0 0 0 3 0V2.5" /><path d="M2 9.5h20M2 21.5h20" /></>,
  scales: <><path d="M12 2.5v19M7.5 21.5h9M4.5 6.5h15" /><path d="M5.5 6.5 2.5 14h6zM18.5 6.5l-3 7.5h6z" /><path d="M2.5 14a3 3 0 0 0 6 0M15.5 14a3 3 0 0 0 6 0" /></>,
  flask: <><path d="M9 2.5h6M10 2.5V9l-5.3 9.5a2 2 0 0 0 1.7 3h11.2a2 2 0 0 0 1.7-3L14 9V2.5" /><path d="M7 14.5h10" /></>,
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
