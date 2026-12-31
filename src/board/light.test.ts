import { describe, expect, it } from 'vitest'
import { lightOf } from './light'

describe('light of an LED', () => {
  it('is opaque at full strength, whatever the colour', () => {
    expect(lightOf('#ff8800')).toBe('rgb(255 136 0 / 1)')
    expect(lightOf('#ffffff')).toBe('rgb(255 255 255 / 1)')
  })
  it('becomes transparent as it fades, and keeps its colour', () => {
    expect(lightOf('#0d0403')).toBe('rgb(255 78 59 / 0.051)')
    expect(lightOf('#800000')).toBe('rgb(255 0 0 / 0.502)')
  })
  it('is nothing for an LED that is off', () => expect(lightOf('#000000')).toBe('transparent'))
})
