import type { Backup } from '../protocol/backup'

/** Offers a profile as a file, named after it. */
export function download(name: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'profile'}.keyz.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const serialize = (b: Backup) => JSON.stringify(b)
