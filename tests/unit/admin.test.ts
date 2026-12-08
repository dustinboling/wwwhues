import { describe, expect, it } from 'vitest'
import {
  ADMIN_SECTIONS,
  PRODUCTION_LABEL,
  PRODUCTION_STAGES,
  adminScreenFor,
  adminSectionBlurb,
  adminSectionTitle,
  buildEventPayload,
  buildItemPayload,
  buildPaverOrderPayload,
  buildPaverSizePayload,
  buildSessions,
  buildSlotPayload,
  buildSponsorOrderPayload,
  buildTaskPayload,
  centsToDollars,
  dateTimeToISO,
  dollarsToCents,
  eventWhenLabel,
  fmtDateTime,
  fmtDay,
  fmtDayShort,
  fmtTime,
  fmtWhen,
  isoToDateTimeLocal,
  itemStatusLabel,
  localToISO,
  paverInterestLabel,
  plural,
  rsvpLabel,
  type AdminPlayEvent,
  type AdminVolunteerState,
  type PlayRsvp,
} from '../../content/admin'

// Central admin dashboard helpers (Part 2): section map, screen gate,
// money, the Oregon wall clock, session views, and form drafts →
// action bodies. Pure mapping — the board clamps ranges itself, so
// builders only coerce types.

describe('ADMIN_SECTIONS', () => {
  it('lists the six sections in sidebar order under /admin', () => {
    expect(ADMIN_SECTIONS.map((section) => section.key)).toEqual([
      'overview',
      'sponsorships',
      'gatherings',
      'volunteers',
      'this-or-that',
      'visitors',
    ])
    expect(ADMIN_SECTIONS[0]?.path).toBe('/admin')
    for (const section of ADMIN_SECTIONS.slice(1)) {
      expect(section.path.startsWith('/admin/')).toBe(true)
    }
    const keys = ADMIN_SECTIONS.map((section) => section.key)
    expect(new Set(keys).size).toBe(keys.length)
    const paths = ADMIN_SECTIONS.map((section) => section.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('resolves titles and blurbs per section, and throws on unknown keys', () => {
    expect(adminSectionTitle('overview')).toBe('Park dashboard — Hues Floral Park')
    expect(adminSectionTitle('gatherings')).toBe('Gatherings & RSVPs — Park dashboard')
    expect(adminSectionBlurb('visitors')).toBe('Visitor accounts on the site.')
    expect(() => adminSectionTitle('nope')).toThrow('admin section missing: nope')
    expect(() => adminSectionBlurb('nope')).toThrow('admin section missing: nope')
  })
})

describe('adminScreenFor', () => {
  it('gates loading → error → setup → login → app', () => {
    expect(adminScreenFor(null, false)).toBe('loading')
    expect(adminScreenFor(null, true)).toBe('error')
    expect(adminScreenFor({ setupDone: true, authed: true }, true)).toBe('error')
    expect(adminScreenFor({ setupDone: false, authed: false }, false)).toBe('setup')
    expect(adminScreenFor({ setupDone: true, authed: false }, false)).toBe('login')
    expect(adminScreenFor({ setupDone: true, authed: true }, false)).toBe('app')
  })
})

describe('plural', () => {
  it('picks the singular only for one', () => {
    expect(plural(1, 'spot')).toBe('spot')
    expect(plural(0, 'spot')).toBe('spots')
    expect(plural(2, 'spot')).toBe('spots')
    expect(plural(2, 'RSVP')).toBe('RSVPs')
    expect(plural(1, 'interest', 'interests')).toBe('interest')
    expect(plural(3, 'interest', 'interests')).toBe('interests')
  })
})

describe('production stages', () => {
  it('labels every stage in run order', () => {
    expect([...PRODUCTION_STAGES]).toEqual(['ordered', 'print_done', 'cast', 'cured', 'installed'])
    for (const stage of PRODUCTION_STAGES) {
      expect(PRODUCTION_LABEL[stage]).toBeDefined()
      expect(PRODUCTION_LABEL[stage]).not.toBe('')
    }
  })
})

describe('money', () => {
  it('round-trips dollars and cents', () => {
    expect(centsToDollars(1250)).toBe('12.5')
    expect(centsToDollars(1200)).toBe('12')
    expect(centsToDollars(0)).toBe('0')
    expect(centsToDollars(null)).toBe('')
    expect(centsToDollars(undefined)).toBe('')
    expect(dollarsToCents('12.50')).toBe(1250)
    expect(dollarsToCents('12')).toBe(1200)
    expect(dollarsToCents('0')).toBe(0)
    expect(dollarsToCents('')).toBeNull()
    expect(dollarsToCents('   ')).toBeNull()
    expect(dollarsToCents('not money')).toBeNull()
  })
})

describe('Oregon wall clock', () => {
  it('converts local wall time to UTC across the DST line', () => {
    // January: PST (UTC-8). July: PDT (UTC-7).
    expect(localToISO('2026-01-15T09:30')).toBe('2026-01-15T17:30:00.000Z')
    expect(localToISO('2026-07-15T09:30')).toBe('2026-07-15T16:30:00.000Z')
    expect(dateTimeToISO('2026-11-07', '09:30')).toBe('2026-11-07T17:30:00.000Z')
  })

  it('round-trips an instant through datetime-local', () => {
    expect(isoToDateTimeLocal('2026-11-07T17:30:00.000Z')).toBe('2026-11-07T09:30')
    // Midnight crossing: 23:30 the park's evening before, in UTC the next day.
    expect(isoToDateTimeLocal('2026-01-15T07:30:00.000Z')).toBe('2026-01-14T23:30')
    expect(localToISO(isoToDateTimeLocal('2026-07-15T16:30:00.000Z'))).toBe('2026-07-15T16:30:00.000Z')
  })

  it('formats the operator labels in park time', () => {
    const iso = '2026-11-07T17:30:00.000Z'
    expect(fmtDay(iso)).toBe('Saturday, November 7')
    expect(fmtDayShort(iso)).toBe('Sat, Nov 7')
    expect(fmtTime(iso)).toBe('9:30 AM')
    expect(fmtWhen(iso)).toBe('Saturday, November 7 · 9:30 AM')
    expect(fmtDateTime(iso)).toBe('Nov 7, 2026, 9:30 AM')
  })
})

describe('buildSessions', () => {
  function state(): AdminVolunteerState {
    return {
      tasks: [
        {
          id: 'task-1',
          title: 'Bulb planting',
          description: '',
          duration: '',
          setting: '',
          physical: '',
          status: 'open',
          createdAt: '2026-10-26T00:00:00.000Z',
        },
      ],
      slots: [
        { id: 'slot-past', taskId: 'task-1', startsAt: '2026-11-01T17:00:00.000Z', capacity: 4 },
        { id: 'slot-week', taskId: 'task-1', startsAt: '2026-11-10T17:00:00.000Z', capacity: 2 },
        { id: 'slot-later', taskId: 'task-1', startsAt: '2026-12-01T17:00:00.000Z', capacity: 6 },
        { id: 'slot-orphan', taskId: 'task-gone', startsAt: '2026-11-11T17:00:00.000Z', capacity: 6 },
      ],
      signupsBySlot: {
        'slot-week': [
          { id: 's-1', name: 'Ada', email: '', phone: '', note: '', createdAt: '2026-11-02T00:00:00.000Z' },
          { id: 's-2', name: 'Bo', email: '', phone: '', note: '', createdAt: '2026-11-03T00:00:00.000Z' },
        ],
      },
    }
  }

  const NOW = new Date('2026-11-08T12:00:00.000Z').getTime()

  it('joins slots to tasks, drops orphans, and sorts by start', () => {
    const sessions = buildSessions(state(), NOW)
    expect(sessions.map((session) => session.slot.id)).toEqual(['slot-past', 'slot-week', 'slot-later'])
    expect(sessions[1]?.task.title).toBe('Bulb planting')
  })

  it('counts seats and flags full, past, and this-week sessions', () => {
    const sessions = buildSessions(state(), NOW)
    const past = sessions[0]
    const week = sessions[1]
    const later = sessions[2]
    expect(past?.isPast).toBe(true)
    expect(past?.isThisWeek).toBe(false)
    expect(past?.taken).toBe(0)
    expect(past?.spotsLeft).toBe(4)
    expect(week?.isPast).toBe(false)
    expect(week?.isThisWeek).toBe(true)
    expect(week?.taken).toBe(2)
    expect(week?.spotsLeft).toBe(0)
    expect(week?.isFull).toBe(true)
    expect(later?.isPast).toBe(false)
    expect(later?.isThisWeek).toBe(false)
    expect(later?.isFull).toBe(false)
  })
})

describe('draft payloads', () => {
  it('builds the event object: dollars to cents, blanks defaulted', () => {
    expect(
      buildEventPayload({
        title: '  Bed Build Day ',
        date: '2026-12-05',
        startTime: '9:30 AM',
        endTime: '',
        project: 'A new bed.',
        cap: '10',
        price: '15',
        bring: ' Gloves ',
        confirmText: '',
        spotsPer: '2',
        status: '',
      }),
    ).toEqual({
      title: 'Bed Build Day',
      date: '2026-12-05',
      startTime: '9:30 AM',
      endTime: '',
      project: 'A new bed.',
      cap: 10,
      priceCents: 1500,
      bring: 'Gloves',
      confirmText: '',
      spotsPer: 2,
      status: 'open',
    })
    // Invalid numbers fall back; the id rides along on edit.
    expect(
      buildEventPayload({
        id: 'event-1',
        title: 'T',
        date: '',
        startTime: '',
        endTime: '',
        project: '',
        cap: 'many',
        price: 'free',
        bring: '',
        confirmText: '',
        spotsPer: '',
        status: 'closed',
      }),
    ).toMatchObject({ id: 'event-1', cap: 12, priceCents: 0, spotsPer: 1, status: 'closed' })
  })

  it('builds the item object: blank price/cap stay null (unset)', () => {
    expect(
      buildItemPayload({
        name: ' Dahlia bed ',
        description: 'Dedicate a bed.',
        price: '',
        cap: '',
        includesPass: true,
        status: 'active',
        sort: '3',
      }),
    ).toEqual({
      name: 'Dahlia bed',
      description: 'Dedicate a bed.',
      priceCents: null,
      cap: null,
      includesPass: true,
      status: 'active',
      sort: 3,
    })
    expect(
      buildItemPayload({
        id: 'item-1',
        name: 'N',
        description: '',
        price: '25.50',
        cap: '0',
        includesPass: false,
        status: 'hidden',
        sort: 'several',
      }),
    ).toMatchObject({ id: 'item-1', priceCents: 2550, cap: 1, sort: 99 })
  })

  it('builds paver-size and task objects', () => {
    expect(
      buildPaverSizePayload({ name: ' 4x8 ', dimensions: '4 by 8', price: '100', fits: '3 lines', sort: '' }),
    ).toEqual({ name: '4x8', dimensions: '4 by 8', priceCents: 10000, fits: '3 lines', sort: 99 })
    expect(
      buildTaskPayload({
        title: ' Bulbs ',
        description: '',
        duration: '2 hours',
        setting: 'Beds',
        physical: 'Light',
        status: '',
      }),
    ).toEqual({
      title: 'Bulbs',
      description: '',
      duration: '2 hours',
      setting: 'Beds',
      physical: 'Light',
      status: 'open',
    })
  })

  it('builds the slot object in Oregon wall time, null when undated', () => {
    expect(buildSlotPayload({ taskId: '', startsAt: '2026-11-07T09:30', capacity: '4' })).toBeNull()
    expect(buildSlotPayload({ taskId: 'task-1', startsAt: '', capacity: '4' })).toBeNull()
    expect(buildSlotPayload({ taskId: 'task-1', startsAt: '2026-11-07T09:30', capacity: '' })).toEqual({
      taskId: 'task-1',
      startsAt: '2026-11-07T17:30:00.000Z',
      capacity: 4,
    })
  })

  it('builds the order patches: paid plus the operator fields', () => {
    expect(buildSponsorOrderPayload({ id: 'o-1', paid: true, assigned: ' Bed 3 ' })).toEqual({
      id: 'o-1',
      paid: true,
      assigned: 'Bed 3',
    })
    expect(
      buildPaverOrderPayload({ id: 'p-1', paid: false, productionStatus: 'cast', location: ' Kiln ' }),
    ).toEqual({ id: 'p-1', paid: false, productionStatus: 'cast', location: 'Kiln' })
  })
})

describe('operator labels', () => {
  function playEvent(overrides: Partial<AdminPlayEvent> = {}): AdminPlayEvent {
    return {
      id: 'event-1',
      title: 'Bed Build Day',
      date: '2026-12-05',
      startTime: '9:30 AM',
      endTime: '12:30 PM',
      project: '',
      cap: 10,
      priceCents: 0,
      bring: '',
      confirmText: '',
      spotsPer: 1,
      status: 'open',
      createdAt: '2026-10-26T00:00:00.000Z',
      ...overrides,
    }
  }

  function rsvp(overrides: Partial<PlayRsvp> = {}): PlayRsvp {
    return {
      id: 'rsvp-1',
      eventId: 'event-1',
      name: 'Jamie',
      email: '',
      phone: '',
      spots: 1,
      confirmed: false,
      attended: false,
      createdAt: '2026-11-02T00:00:00.000Z',
      ...overrides,
    }
  }

  it('labels gathering times, item states, RSVPs, and paver interests', () => {
    expect(eventWhenLabel(playEvent())).toBe('2026-12-05 · 9:30 AM · 12:30 PM')
    expect(eventWhenLabel(playEvent({ date: '', startTime: '', endTime: '' }))).toBe('Date to be set')
    expect(itemStatusLabel('active')).toBe('Open')
    expect(itemStatusLabel('coming_soon')).toBe('Coming soon')
    expect(itemStatusLabel('hidden')).toBe('Hidden')
    expect(itemStatusLabel('retired')).toBe('retired')
    expect(rsvpLabel(rsvp())).toBe('Jamie')
    expect(rsvpLabel(rsvp({ name: 'Jamie', spots: 2 }))).toBe('Jamie (2 spots)')
    expect(paverInterestLabel('hand print')).toBe('hand print')
    expect(paverInterestLabel('  ')).toBe('—')
  })
})
