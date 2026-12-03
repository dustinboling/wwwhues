import { describe, expect, it } from 'vitest'
import {
  TEAM_ALL_SEATS,
  TEAM_GROUPS,
  TEAM_LEADERSHIP,
  teamInitials,
} from '../../content/team'

// Roster integrity for /team: the canonical seats behind the page.
// Counts pin the enumerated canon — leadership (2) plus the eight
// groups (6 + 11 + 9 + 4 + 9 + 3 + 1 + 39) sums to 84 seats.

describe('team roster', () => {
  it('carries 84 seats in hierarchy order', () => {
    expect(TEAM_ALL_SEATS).toHaveLength(84)
    expect(TEAM_LEADERSHIP.seats.map((seat) => seat.name)).toEqual(['Dusty', 'Hue'])
    expect(TEAM_GROUPS.map((group) => group.id)).toEqual([
      'standards',
      'design',
      'words',
      'web-data',
      'marketing',
      'music',
      'operations',
      'animation',
    ])
    expect(TEAM_GROUPS.map((group) => group.seats.length)).toEqual([6, 11, 9, 4, 9, 3, 1, 39])
  })

  it('names every seat uniquely, with a role and a remit', () => {
    const displays = TEAM_ALL_SEATS.map((seat) => seat.name ?? seat.role)
    expect(new Set(displays).size).toBe(84)
    for (const seat of TEAM_ALL_SEATS) {
      expect(seat.role.trim().length).toBeGreaterThan(0)
      expect(seat.remit.trim().length).toBeGreaterThan(0)
      expect(seat.remit.endsWith('.')).toBe(true)
    }
  })

  it('holds four role seats with no personal name', () => {
    const roleSeats = TEAM_ALL_SEATS.filter((seat) => seat.name === null)
    expect(roleSeats.map((seat) => seat.role)).toEqual([
      'Character Design',
      'Floral Design',
      'Research',
      'Catalog & Data',
    ])
  })

  it('derives medallion initials from the display name', () => {
    expect(teamInitials('Hue')).toBe('H')
    expect(teamInitials('Athene Coldread')).toBe('AC')
    expect(teamInitials('Juno Co-Direction')).toBe('JC')
    expect(teamInitials('Ines Inbetweening')).toBe('II')
    expect(teamInitials('Research')).toBe('R')
    expect(teamInitials('Catalog & Data')).toBe('CD')
    expect(teamInitials('Character Design')).toBe('CD')
  })
})
