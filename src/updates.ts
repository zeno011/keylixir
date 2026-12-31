import { repository } from '../electron/repository.json'

/** What is known of the versions published, without the page nor the network. */

export const RELEASES = `https://github.com/${repository}/releases`
export const releasePage = (version: string) => `${RELEASES}/tag/v${version}`

const DAY = 24 * 3600_000

export interface Known {
  /** Time of the last answer, in ms. A question without an answer does not count: the next one must not wait for tomorrow. */
  checked: number
  /** Last version published, or ''. */
  latest: string
  /** Last version that the user was told of, or ''. */
  told: string
}

/** Compared number by number: 0.12.10 comes after 0.12.9. The last one published may be older than this one. */
export function isNewer(version: string, than: string) {
  const a = version.split('.').map(Number), b = than.split('.').map(Number)
  const i = a.findIndex((n, i) => n !== b[i])
  return i >= 0 && a[i] > b[i]
}

/** Also when the clock of the PC has gone back. */
export const isDue = ({ checked }: Known, now: number) => now - checked >= DAY || checked > now

export function parseKnown(text: string | null): Known {
  try {
    const k = JSON.parse(text ?? '') as Partial<Known> | null
    const version = (v: unknown) => (typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v) ? v : '')
    return { checked: Number.isFinite(k?.checked) ? k!.checked! : 0, latest: version(k?.latest), told: version(k?.told) }
  } catch {
    return { checked: 0, latest: '', told: '' }
  }
}
