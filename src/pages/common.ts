import type { Performance } from '../protocol/codec'

/** Value of a setting on several keys: the same one, or the two ends of what they hold. */
export type Common = { same: number } | { from: number; to: number }

export function common(perfs: Performance[], field: keyof Performance): Common {
  const values = perfs.map((p) => p[field])
  const from = Math.min(...values), to = Math.max(...values)
  return from === to ? { same: from } : { from, to }
}

/** Whether `change` brings something new to these settings: a key that already has it is not written again. */
export const changes = (perf: Performance, change: Partial<Performance>) =>
  (Object.keys(change) as (keyof Performance)[]).some((field) => perf[field] !== change[field])
