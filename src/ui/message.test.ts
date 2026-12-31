import { expect, test } from 'vitest'
import { erase } from './message'

test('a message whose time is over goes away', () => {
  const mine = { text: 'Saved' }
  expect(erase(mine, mine)).toBeNull()
  expect(erase(null, mine)).toBeNull()
})

test('a message given just before the end of the previous one stays, even with the same words', () => {
  const mine = { text: 'Saved' }
  for (const newer of [{ text: 'Loaded' }, { text: 'Saved' }]) expect(erase(newer, mine)).toBe(newer)
})
