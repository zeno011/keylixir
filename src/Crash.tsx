import { Component, type ReactNode } from 'react'
import { errorText, text } from './i18n'

/** Shown instead of an empty window when the page itself fails. Without the liquid, which may be what failed. */
export class Crash extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError = (error: unknown) => ({ error: error ?? new Error() })
  render() {
    if (this.state.error === null) return this.props.children
    const m = text().app
    return (
      <div className="crash" role="alert">
        <h1>{m.crash}</h1>
        <p>{m.crashHint}</p>
        <small>{errorText(this.state.error)}</small>
        <button type="button" onClick={() => location.reload()}>{m.reload}</button>
      </div>
    )
  }
}
