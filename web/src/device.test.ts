import { describe, expect, it } from 'vitest'
import { visibleTop } from './device'

describe('visibleTop: where the visible part of the page starts', () => {
  it('ignores iOS bouncing the page while the keyboard is closed', () => {
    expect(visibleTop(91, 714, 714)).toBe(0) // measured on iPhone: finger up at the end of the page
    expect(visibleTop(-60, 714, 714)).toBe(0)
  })
  it('follows the page above the on-screen keyboard, but not past its end', () => {
    expect(visibleTop(268, 438, 714)).toBe(268)
    expect(visibleTop(361, 438, 714)).toBe(276)
  })
  it('stays put while the page is taller than expected', () => {
    expect(visibleTop(12, 720, 714)).toBe(0)
  })
})
