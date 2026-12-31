import { expect, it } from 'vitest'
import { paceOf } from './pace'

it('reads less often after three readings alike, and never more often than asked', () => {
  expect([0, 1, 2, 3, 50].map((alike) => paceOf(33, alike))).toEqual([33, 33, 33, 100, 100])
  expect([2, 3].map((alike) => paceOf(250, alike))).toEqual([250, 250])
})
