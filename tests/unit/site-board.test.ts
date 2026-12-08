import { describe, expect, it } from 'vitest'
import {
  FIXTURE_SETUP_CODE,
  adminAction,
  boardGet,
  boardPost,
  createTestBoard,
  settle,
  setupAdmin,
  type TestBoard,
} from './test-board'

// Unit coverage for the SiteBoard: admin setup/login/session, account
// conflict rules, sponsorship caps, gathering RSVP, volunteer signup,
// vote counting — every domain straight against the store.

async function enterVoter(
  board: TestBoard,
  name = 'Vi',
  phone = '(541) 555-0100',
): Promise<string> {
  const res = await boardPost(board, '/thisorthat/enter', { name, phone })
  expect(res.status).toBe(200)
  return res.data.voterSessionToken as string
}

describe('admin setup/login/session', () => {
  it('refuses setup with a wrong code or a short password', async () => {
    const board = createTestBoard()
    const wrongCode = await boardPost(board, '/admin/setup', {
      code: 'nope',
      password: 'long-enough-password',
    })
    expect(wrongCode.status).toBe(403)
    const shortPassword = await boardPost(board, '/admin/setup', {
      code: FIXTURE_SETUP_CODE,
      password: 'short',
    })
    expect(shortPassword.status).toBe(400)
  })

  it('sets up once, then logs in with the one password', async () => {
    const board = createTestBoard()
    const setup = await boardPost(board, '/admin/setup', {
      code: FIXTURE_SETUP_CODE,
      password: 'one-password-123',
    })
    expect(setup.status).toBe(200)
    expect(typeof setup.data.sessionToken).toBe('string')
    const again = await boardPost(board, '/admin/setup', {
      code: FIXTURE_SETUP_CODE,
      password: 'another-password-123',
    })
    expect(again.status).toBe(400)

    const badLogin = await boardPost(board, '/admin/login', { password: 'wrong-password-123' })
    expect(badLogin.status).toBe(403)
    const login = await boardPost(board, '/admin/login', { password: 'one-password-123' })
    expect(login.status).toBe(200)
    expect(typeof login.data.sessionToken).toBe('string')
  })

  it('reports setup/login states without leaking the state', async () => {
    const board = createTestBoard()
    expect(await boardGet(board, '/admin/verify')).toEqual({
      status: 200,
      data: { setupDone: false, authed: false },
    })
    const token = await setupAdmin(board)
    expect(await boardGet(board, '/admin/verify')).toEqual({
      status: 200,
      data: { setupDone: true, authed: false },
    })
    expect(await boardGet(board, '/admin/verify', { 'X-Session': token })).toEqual({
      status: 200,
      data: { setupDone: true, authed: true },
    })
    expect(await boardGet(board, '/admin/verify', { 'X-Session': 'bogus' })).toEqual({
      status: 200,
      data: { setupDone: true, authed: false },
    })
  })

  it('serves the unified state behind the session only', async () => {
    const board = createTestBoard()
    const token = await setupAdmin(board)
    const anon = await boardGet(board, '/admin/state')
    expect(anon.data).toEqual({ setupDone: true, authed: false })
    const authed = await boardGet(board, '/admin/state', { 'X-Session': token })
    expect(authed.status).toBe(200)
    const data = authed.data
    expect(data.authed).toBe(true)
    expect(data.overview).toMatchObject({
      visitors: 0,
      sponsorOrders: 0,
      events: 0,
      rsvps: 0,
      volunteerTasks: 4,
      volunteerSignups: 0,
      votes: 0,
      voters: 0,
    })
    expect(Object.keys(data.play as object).sort()).toEqual(
      ['events', 'itemInterest', 'items', 'paverInterest', 'paverOrders', 'paverSizes', 'rsvps', 'sponsorOrders'].sort(),
    )
    expect(Object.keys(data.volunteer as object).sort()).toEqual(['signupsBySlot', 'slots', 'tasks'])
    expect(Object.keys(data.thisorthat as object).sort()).toEqual(
      ['leaderboard', 'pool', 'previewLinks', 'previewPicks', 'totals', 'voters', 'votingPaused'].sort(),
    )
    expect(data.visitors).toEqual([])
  })

  it('resets admin credentials with the setup code, and purges pre-setup only', async () => {
    const board = createTestBoard()
    const token = await setupAdmin(board)
    const purgeAfter = await boardPost(board, '/admin/maintenance/purge', {
      code: FIXTURE_SETUP_CODE,
    })
    expect(purgeAfter.status).toBe(400)
    const badReset = await boardPost(board, '/admin/maintenance/reset-admin', { code: 'nope' })
    expect(badReset.status).toBe(403)
    const reset = await boardPost(board, '/admin/maintenance/reset-admin', {
      code: FIXTURE_SETUP_CODE,
    })
    expect(reset.status).toBe(200)
    // The old session dies with the secret it was signed with.
    expect(await boardGet(board, '/admin/verify', { 'X-Session': token })).toEqual({
      status: 200,
      data: { setupDone: false, authed: false },
    })

    // Fresh board: activity purges, seeds come back.
    const fresh = createTestBoard()
    await boardPost(fresh, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    const purge = await boardPost(fresh, '/admin/maintenance/purge', {
      code: FIXTURE_SETUP_CODE,
    })
    expect(purge.status).toBe(200)
    const state = await boardGet(fresh, '/play/public-state')
    expect((state.data.items as unknown[]).length).toBe(4)
    await setupAdmin(fresh)
    const authed = await boardGet(fresh, '/admin/state', {
      'X-Session': (await boardPost(fresh, '/admin/login', { password: 'correct-horse-123' })).data
        .sessionToken as string,
    })
    expect((authed.data.overview as { visitors: number }).visitors).toBe(0)
  })
})

describe('account conflict rules', () => {
  it('signs up, signs in with the matching pair, rejects the wrong one', async () => {
    const board = createTestBoard()
    const signup = await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    expect(signup.status).toBe(200)
    const visitor = signup.data.visitor as { id: string }
    const me = await boardGet(board, '/account/me', {
      'X-Account-Session': signup.data.sessionToken as string,
    })
    expect(me.data).toEqual({
      ok: true,
      visitor: { id: visitor.id, name: 'Ada', email: 'ada@example.com', phone: '+15415550123' },
    })
    // Same details again: the same person, signed straight in.
    const repeat = await boardPost(board, '/account/signup', {
      name: 'Ada L.',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    expect((repeat.data.visitor as { id: string }).id).toBe(visitor.id)
    // Email + mobile is the credential: either half wrong fails.
    const badPhone = await boardPost(board, '/account/signin', {
      email: 'ada@example.com',
      phone: '(541) 555-9999',
    })
    expect(badPhone.status).toBe(401)
    const signin = await boardPost(board, '/account/signin', {
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    expect(signin.status).toBe(200)
  })

  it('409s the split pair and conflicting updates', async () => {
    const board = createTestBoard()
    await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    await boardPost(board, '/account/signup', {
      name: 'Bo',
      email: 'bo@example.com',
      phone: '(541) 555-0456',
    })
    // Ada's email + Bo's number: two different accounts.
    const split = await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0456',
    })
    expect(split.status).toBe(409)

    const ada = await boardPost(board, '/account/signin', {
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    const session = ada.data.sessionToken as string
    const takeEmail = await boardPost(
      board,
      '/account/update',
      { email: 'bo@example.com' },
      { 'X-Account-Session': session },
    )
    expect(takeEmail.status).toBe(409)
    const takePhone = await boardPost(
      board,
      '/account/update',
      { phone: '(541) 555-0456' },
      { 'X-Account-Session': session },
    )
    expect(takePhone.status).toBe(409)
    const rename = await boardPost(
      board,
      '/account/update',
      { name: 'Ada Lovelace' },
      { 'X-Account-Session': session },
    )
    expect((rename.data.visitor as { name: string }).name).toBe('Ada Lovelace')
  })

  it('revokes the session on signout', async () => {
    const board = createTestBoard()
    const signup = await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    const session = signup.data.sessionToken as string
    expect((await boardGet(board, '/account/me', { 'X-Account-Session': session })).status).toBe(200)
    await boardPost(board, '/account/signout', {}, { 'X-Account-Session': session })
    expect((await boardGet(board, '/account/me', { 'X-Account-Session': session })).status).toBe(401)
  })
})

describe('sponsorships', () => {
  it('reserves the active bed and refuses coming-soon items', async () => {
    const board = createTestBoard()
    const order = await boardPost(board, '/play/sponsor', {
      itemId: 'item-dahlia-bed',
      plaqueType: 'dedication',
      plaqueText: 'For June',
      passHolder: 'June Appleseed',
      email: 'june@example.com',
    })
    expect(order.status).toBe(200)
    const dup = await boardPost(board, '/play/sponsor', {
      itemId: 'item-dahlia-bed',
      plaqueType: 'dedication',
      plaqueText: 'For June',
      passHolder: 'June Appleseed',
      email: 'june@example.com',
    })
    expect(dup.status).toBe(409)
    const soon = await boardPost(board, '/play/sponsor', {
      itemId: 'item-fruit-tree',
      plaqueType: 'dedication',
      plaqueText: 'For June',
      email: 'june@example.com',
    })
    expect(soon.status).toBe(400)
    // The bed needs its pass holder's name.
    const noPass = await boardPost(board, '/play/sponsor', {
      itemId: 'item-dahlia-bed',
      plaqueType: 'dedication',
      plaqueText: 'For July',
      email: 'july@example.com',
    })
    expect(noPass.status).toBe(400)
    await settle(board)
    expect(board.mail.length).toBe(2) // notify the park + confirm the visitor
    expect(board.mail[0]?.body).toMatchObject({ to: ['park@example.com'] })
  })

  it('enforces item caps exactly', async () => {
    const board = createTestBoard()
    const token = await setupAdmin(board)
    const created = await adminAction(board, token, {
      action: 'create_item',
      item: { name: 'One Bench', status: 'active', cap: 1 },
    })
    const itemId = (created.data.item as { id: string }).id
    const first = await boardPost(board, '/play/sponsor', {
      itemId,
      plaqueType: 'own name',
      plaqueText: 'Ada',
      email: 'ada@example.com',
    })
    expect(first.status).toBe(200)
    const second = await boardPost(board, '/play/sponsor', {
      itemId,
      plaqueType: 'own name',
      plaqueText: 'Bo',
      email: 'bo@example.com',
    })
    expect(second.status).toBe(409)
  })

  it('takes coming-soon interest once per email', async () => {
    const board = createTestBoard()
    const first = await boardPost(board, '/play/item-interest', {
      itemId: 'item-fruit-tree',
      name: 'Bo',
      email: 'bo@example.com',
    })
    expect(first.status).toBe(200)
    const dup = await boardPost(board, '/play/item-interest', {
      itemId: 'item-fruit-tree',
      name: 'Bo',
      email: 'bo@example.com',
    })
    expect(dup.status).toBe(409)
  })

  it('takes paver orders against admin-made sizes, and paver interest once', async () => {
    const board = createTestBoard()
    const token = await setupAdmin(board)
    const missing = await boardPost(board, '/play/paver-order', {
      sizeId: 'size-nope',
      choice: 'hand print',
      printName: 'June',
      contactName: 'June',
      email: 'june@example.com',
    })
    expect(missing.status).toBe(404)
    const created = await adminAction(board, token, {
      action: 'create_paver_size',
      size: { name: 'Large', priceCents: 25000 },
    })
    const sizeId = (created.data.size as { id: string }).id
    const order = await boardPost(board, '/play/paver-order', {
      sizeId,
      choice: 'hand print',
      printName: 'June',
      contactName: 'June Appleseed',
      email: 'june@example.com',
    })
    expect(order.status).toBe(200)
    const interest = await boardPost(board, '/play/paver-interest', {
      name: 'Bo',
      email: 'bo@example.com',
      interest: 'text',
    })
    expect(interest.status).toBe(200)
    const dupInterest = await boardPost(board, '/play/paver-interest', {
      name: 'Bo',
      email: 'bo@example.com',
      interest: 'text',
    })
    expect(dupInterest.status).toBe(409)
  })
})

describe('gatherings', () => {
  it('creates events and takes RSVPs to the cap, once per email', async () => {
    const board = createTestBoard()
    const token = await setupAdmin(board)
    const created = await adminAction(board, token, {
      action: 'create_event',
      event: { title: 'Bulb Day', date: '2027-04-10', cap: 2, spotsPer: 2 },
    })
    const eventId = (created.data.event as { id: string }).id
    const updated = await adminAction(board, token, {
      action: 'update_event',
      event: { id: eventId, title: 'Bulb Day!' },
    })
    expect(updated.status).toBe(200)

    const first = await boardPost(board, '/play/rsvp', {
      eventId,
      name: 'Ada',
      email: 'ada@example.com',
    })
    expect(first.status).toBe(200)
    const dup = await boardPost(board, '/play/rsvp', {
      eventId,
      name: 'Ada',
      email: 'ada@example.com',
    })
    expect(dup.status).toBe(409)
    const second = await boardPost(board, '/play/rsvp', {
      eventId,
      name: 'Bo',
      email: 'bo@example.com',
    })
    expect(second.status).toBe(200)
    const full = await boardPost(board, '/play/rsvp', {
      eventId,
      name: 'Cy',
      email: 'cy@example.com',
    })
    expect(full.status).toBe(409)

    const state = await boardGet(board, '/play/public-state')
    const events = state.data.events as Array<{ id: string; spotsLeft: number }>
    expect(events.find((e) => e.id === eventId)?.spotsLeft).toBe(0)

    const deleted = await adminAction(board, token, { action: 'delete_event', eventId })
    expect(deleted.status).toBe(200)
    const gone = await boardPost(board, '/play/rsvp', {
      eventId,
      name: 'Dee',
      email: 'dee@example.com',
    })
    expect(gone.status).toBe(404)
  })
})

describe('volunteer signup', () => {
  it('signs up to the slot cap, once per email, open tasks only', async () => {
    const board = createTestBoard()
    const first = await boardPost(board, '/volunteer/signup', {
      slotId: 'slot-tuber-1',
      name: 'Ada',
      email: 'ada@example.com',
    })
    expect(first.status).toBe(200)
    const dup = await boardPost(board, '/volunteer/signup', {
      slotId: 'slot-tuber-1',
      name: 'Ada',
      email: 'ada@example.com',
    })
    expect(dup.status).toBe(409)
    // slot-tuber-1 seats 4: fill it, then the fifth is turned away.
    for (const [name, email] of [
      ['Bo', 'bo@example.com'],
      ['Cy', 'cy@example.com'],
      ['Dee', 'dee@example.com'],
    ]) {
      expect(
        (await boardPost(board, '/volunteer/signup', { slotId: 'slot-tuber-1', name, email })).status,
      ).toBe(200)
    }
    const full = await boardPost(board, '/volunteer/signup', {
      slotId: 'slot-tuber-1',
      name: 'Eli',
      email: 'eli@example.com',
    })
    expect(full.status).toBe(409)

    const state = await boardGet(board, '/volunteer/public-state')
    expect((state.data.counts as Record<string, number>)['slot-tuber-1']).toBe(4)

    // Closing the task closes every slot under it.
    const token = await setupAdmin(board)
    await adminAction(board, token, {
      action: 'update_task',
      task: { id: 'task-tuber-dividing', status: 'closed' },
    })
    const closed = await boardPost(board, '/volunteer/signup', {
      slotId: 'slot-tuber-1',
      name: 'Fin',
      email: 'fin@example.com',
    })
    expect(closed.status).toBe(400)
  })
})

describe('this-or-that voting', () => {
  it('enters, pairs, votes, and names the personal list', async () => {
    const board = createTestBoard()
    const token = await enterVoter(board)
    const pair = await boardGet(board, '/thisorthat/next-pair', { 'X-Voter-Session': token })
    expect(pair.status).toBe(200)
    const pairToken = (pair.data as { token: string }).token
    // Blind shape: slots only, no ids, no names, no photos.
    expect(pair.data.cultivars).toEqual([{ slot: 'a' }, { slot: 'b' }])
    const vote = await boardPost(
      board,
      '/thisorthat/vote',
      { token: pairToken, winnerSlot: 'a' },
      { 'X-Voter-Session': token },
    )
    expect(vote.status).toBe(200)
    expect(vote.data.preview).toBe(false)
    expect((vote.data.next as { token: string }).token).not.toBe(pairToken)

    const mine = await boardGet(board, '/thisorthat/my-list', { 'X-Voter-Session': token })
    expect(mine.status).toBe(200)
    expect(mine.data.totalPicks).toBe(1)
    expect((mine.data.entries as Array<{ name: string }>).length).toBe(2)

    // The big board moved: one matchup with a winner and a loser.
    const admin = await setupAdmin(board)
    const state = await boardGet(board, '/admin/state', { 'X-Session': admin })
    const tot = state.data.thisorthat as {
      totals: { votes: number; voters: number }
      leaderboard: Array<{ wins: number; losses: number; matchups: number }>
    }
    expect(tot.totals).toEqual({ votes: 1, voters: 1 })
    const played = tot.leaderboard.filter((c) => c.matchups === 1)
    expect(played.length).toBe(2)
    expect(played.filter((c) => c.wins === 1).length).toBe(1)
    expect(played.filter((c) => c.losses === 1).length).toBe(1)
  })

  it('keeps preview picks off the board and resets a voter cleanly', async () => {
    const board = createTestBoard()
    const admin = await setupAdmin(board)
    const minted = await adminAction(board, admin, { action: 'create_preview_link' })
    expect(minted.status).toBe(200)
    const redeem = await boardPost(board, '/thisorthat/preview/redeem', {
      token: minted.data.previewToken as string,
    })
    expect(redeem.status).toBe(200)
    const previewToken = redeem.data.voterSessionToken as string
    const pair = await boardGet(board, '/thisorthat/next-pair', {
      'X-Voter-Session': previewToken,
    })
    const vote = await boardPost(
      board,
      '/thisorthat/vote',
      { token: (pair.data as { token: string }).token, winnerSlot: 'b' },
      { 'X-Voter-Session': previewToken },
    )
    expect(vote.data.preview).toBe(true)

    const state = await boardGet(board, '/admin/state', { 'X-Session': admin })
    const tot = state.data.thisorthat as {
      totals: { votes: number; voters: number }
      previewPicks: unknown[]
    }
    expect(tot.totals).toEqual({ votes: 0, voters: 0 })
    expect(tot.previewPicks.length).toBe(1)

    // A real voter, then start over: the board recomputes to zero.
    const real = await enterVoter(board, 'Vi', '(541) 555-0101')
    const realPair = await boardGet(board, '/thisorthat/next-pair', { 'X-Voter-Session': real })
    await boardPost(
      board,
      '/thisorthat/vote',
      { token: (realPair.data as { token: string }).token, winnerSlot: 'a' },
      { 'X-Voter-Session': real },
    )
    const reset = await boardPost(board, '/thisorthat/reset-me', {}, { 'X-Voter-Session': real })
    expect(reset.data).toEqual({ ok: true, picks: 0 })
    const after = await boardGet(board, '/admin/state', { 'X-Session': admin })
    const afterTot = after.data.thisorthat as { totals: { votes: number; voters: number } }
    expect(afterTot.totals.votes).toBe(0)
    const cleared = await adminAction(board, admin, { action: 'clear_preview' })
    expect(cleared.status).toBe(200)
  })

  it('seeds the cultivar pool with self-hosted photos', async () => {
    const board = createTestBoard()
    const admin = await setupAdmin(board)
    const state = await boardGet(board, '/admin/state', { 'X-Session': admin })
    const tot = state.data.thisorthat as {
      pool: number
      leaderboard: Array<{ photo_url: string }>
    }
    expect(tot.pool).toBeGreaterThan(100)
    for (const entry of tot.leaderboard) {
      // Pool members carry self-hosted photos; cultivars still
      // awaiting their close-up carry an empty URL and sit out.
      expect(
        entry.photo_url === '' || entry.photo_url.startsWith('https://hues.flowers/cultivar-photos/'),
      ).toBe(true)
    }
  })
})
