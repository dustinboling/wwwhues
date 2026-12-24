import { describe, expect, it } from 'vitest'
import { isDuskHour, resolveDusk } from '../../renderer/dusk'
import { motesEnabled } from '../../renderer/motes'

// Dusk mode + golden motes (Dustin, 2026-12-23): the hour window and
// the deterministic override rules. The override/webdriver rules are
// what keep the visual gate's baselines independent of the clock.
describe('isDuskHour', () => {
  it('is dusk from 5 PM through 6:59 AM', () => {
    expect(isDuskHour(17)).toBe(true)
    expect(isDuskHour(23)).toBe(true)
    expect(isDuskHour(0)).toBe(true)
    expect(isDuskHour(6)).toBe(true)
  })

  it('is daylight from 7 AM through 4:59 PM', () => {
    expect(isDuskHour(7)).toBe(false)
    expect(isDuskHour(12)).toBe(false)
    expect(isDuskHour(16)).toBe(false)
  })
})

describe('resolveDusk', () => {
  const evening = new Date(2026, 11, 23, 19, 30)
  const midday = new Date(2026, 11, 23, 12, 0)

  it('follows the local hour for visitors', () => {
    expect(resolveDusk({ search: '', webdriver: false, now: evening })).toBe(true)
    expect(resolveDusk({ search: '', webdriver: false, now: midday })).toBe(false)
  })

  it('an explicit preview wins over the clock and automation', () => {
    expect(resolveDusk({ search: '?dusk=1', webdriver: true, now: midday })).toBe(true)
    expect(resolveDusk({ search: '?dusk=0', webdriver: false, now: evening })).toBe(false)
  })

  it('automated browsers see daylight without an explicit preview', () => {
    expect(resolveDusk({ search: '', webdriver: true, now: evening })).toBe(false)
  })
})

describe('motesEnabled', () => {
  it('is on for visitors and off for automated browsers', () => {
    expect(motesEnabled('', false)).toBe(true)
    expect(motesEnabled('', true)).toBe(false)
  })

  it('an explicit preview wins both ways', () => {
    expect(motesEnabled('?motes=1', true)).toBe(true)
    expect(motesEnabled('?motes=0', false)).toBe(false)
  })
})
