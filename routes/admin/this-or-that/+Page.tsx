import { useState } from 'react'
import type { JSX } from 'react'
import {
  fmtDateTime,
  plural,
  type TotLeaderboardEntry,
} from '../../../content/admin'
import { adminAction, useAdmin, useAdminState } from '../../../renderer/admin'
import {
  AdAlert,
  AdBadge,
  AdButton,
  AdCard,
  AdConfirmDialog,
  AdEmpty,
  AdPageHeader,
  AdTable,
  AdTd,
  AdTh,
  type AdBadgeTone,
} from '../catalyst'

// This or That: the game board as the API exposes it — totals and the
// voting switch, the cultivar leaderboard with pool membership, voters,
// owner previews, and the purge. No new game features: exactly the
// board's kept actions (set_paused, set_excluded, purge_activity,
// create_preview_link, clear_preview).

function confidenceTone(confidence: string): AdBadgeTone {
  if (confidence === 'High') return 'ok'
  if (confidence === 'Med') return 'info'
  return 'neutral'
}

function BoardCard() {
  const { thisorthat } = useAdminState()
  const { act } = useAdmin()
  const [error, setError] = useState<string | null>(null)
  const [confirmPurge, setConfirmPurge] = useState(false)
  const [busy, setBusy] = useState(false)

  async function togglePaused(): Promise<void> {
    const message = await act(
      { action: 'set_paused', paused: !thisorthat.votingPaused },
      thisorthat.votingPaused ? 'Voting resumed.' : 'Voting paused.',
    )
    if (message !== null) setError(message)
  }

  async function purge(): Promise<void> {
    setBusy(true)
    const message = await act({ action: 'purge_activity' }, 'Game activity purged.')
    setBusy(false)
    setConfirmPurge(false)
    if (message !== null) {
      setError(message)
    } else {
      setError(null)
    }
  }

  return (
    <AdCard labelledBy="game-board">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="game-board" className="ad-title text-hues-text-strong">
          Game board
        </h2>
        <span className="flex flex-wrap items-center gap-3">
          {thisorthat.votingPaused ? (
            <AdBadge tone="warn">Voting paused</AdBadge>
          ) : (
            <AdBadge tone="ok">Voting open</AdBadge>
          )}
          <AdButton variant="secondary" onClick={() => void togglePaused()}>
            {thisorthat.votingPaused ? 'Resume voting' : 'Pause voting'}
          </AdButton>
        </span>
      </div>
      {error !== null && (
        <div className="mt-3">
          <AdAlert message={error} />
        </div>
      )}
      <dl className="mt-4 grid gap-3 tablet:grid-cols-4">
        <div className="rounded-hues-md bg-hues-bg-recessed px-4 py-3">
          <dt className="ad-eyebrow text-hues-text-faint">Decided rounds</dt>
          <dd className="ad-title ad-tnum text-hues-text-strong">{thisorthat.totals.votes}</dd>
        </div>
        <div className="rounded-hues-md bg-hues-bg-recessed px-4 py-3">
          <dt className="ad-eyebrow text-hues-text-faint">Voters</dt>
          <dd className="ad-title ad-tnum text-hues-text-strong">{thisorthat.totals.voters}</dd>
        </div>
        <div className="rounded-hues-md bg-hues-bg-recessed px-4 py-3">
          <dt className="ad-eyebrow text-hues-text-faint">Pool</dt>
          <dd className="ad-title ad-tnum text-hues-text-strong">{thisorthat.pool}</dd>
        </div>
        <div className="rounded-hues-md bg-hues-bg-recessed px-4 py-3">
          <dt className="ad-eyebrow text-hues-text-faint">Cultivars</dt>
          <dd className="ad-title ad-tnum text-hues-text-strong">{thisorthat.leaderboard.length}</dd>
        </div>
      </dl>
      <div className="mt-4 rounded-hues-md border border-hues-state-error/40 bg-hues-state-error-tint/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="ad-strong text-hues-text-strong">Purge game activity</p>
            <p className="text-hues-body-sm text-hues-text-muted">
              Wipes every vote, round, voter, and preview link, and resets every cultivar to 1500.
            </p>
          </div>
          <AdButton variant="danger" onClick={() => setConfirmPurge(true)}>
            Purge activity
          </AdButton>
        </div>
      </div>
      <AdConfirmDialog
        open={confirmPurge}
        title="Purge all game activity?"
        body="Every vote, round, and voter goes away, and every cultivar returns to 1500. This cannot be undone."
        confirmLabel="Purge everything"
        danger
        busy={busy}
        onConfirm={() => void purge()}
        onClose={() => setConfirmPurge(false)}
      />
    </AdCard>
  )
}

function LeaderboardCard() {
  const { thisorthat } = useAdminState()
  const { act } = useAdmin()
  const [error, setError] = useState<string | null>(null)

  async function toggleExcluded(entry: TotLeaderboardEntry): Promise<void> {
    const message = await act(
      { action: 'set_excluded', cultivarId: entry.id, excluded: !entry.excluded },
      entry.excluded ? `${entry.name} is back in the pool.` : `${entry.name} is out of the pool.`,
    )
    if (message !== null) setError(message)
  }

  return (
    <AdCard labelledBy="leaderboard">
      <h2 id="leaderboard" className="ad-title text-hues-text-strong">
        Leaderboard ({thisorthat.leaderboard.length} {plural(thisorthat.leaderboard.length, 'cultivar')})
      </h2>
      <div className="mt-4 space-y-4">
        {error !== null && <AdAlert message={error} />}
        {thisorthat.leaderboard.length === 0 ? (
          <AdEmpty title="No cultivars" body="The game catalog is empty." />
        ) : (
          <AdTable label="Cultivar leaderboard">
            <thead>
              <tr>
                <AdTh numeric>#</AdTh>
                <AdTh>Cultivar</AdTh>
                <AdTh numeric>Elo</AdTh>
                <AdTh numeric>W–L</AdTh>
                <AdTh numeric>Rounds</AdTh>
                <AdTh>Confidence</AdTh>
                <AdTh>Pool</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {thisorthat.leaderboard.map((entry) => (
                <tr key={entry.id}>
                  <AdTd numeric>{entry.rank}</AdTd>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{entry.name}</span>
                    <span className="block text-hues-text-muted">
                      {[entry.form, entry.color].filter((part) => part !== '').join(' · ') || '—'}
                    </span>
                  </AdTd>
                  <AdTd numeric>{entry.elo}</AdTd>
                  <AdTd numeric>
                    {entry.wins}–{entry.losses} ({entry.winPct}%)
                  </AdTd>
                  <AdTd numeric>{entry.matchups}</AdTd>
                  <AdTd>
                    <AdBadge tone={confidenceTone(entry.confidence)}>{entry.confidence}</AdBadge>
                  </AdTd>
                  <AdTd>
                    {entry.excluded ? (
                      <AdBadge tone="neutral">Excluded</AdBadge>
                    ) : entry.inPool ? (
                      <AdBadge tone="ok">In pool</AdBadge>
                    ) : (
                      <AdBadge tone="warn">Out{entry.available ? '' : ' · unavailable'}</AdBadge>
                    )}
                  </AdTd>
                  <AdTd>
                    <button
                      type="button"
                      onClick={() => void toggleExcluded(entry)}
                      className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                    >
                      {entry.excluded ? 'Include' : 'Exclude'}
                    </button>
                  </AdTd>
                </tr>
              ))}
            </tbody>
          </AdTable>
        )}
      </div>
    </AdCard>
  )
}

function VotersCard() {
  const { thisorthat } = useAdminState()

  return (
    <AdCard labelledBy="voters">
      <h2 id="voters" className="ad-title text-hues-text-strong">
        Voters ({thisorthat.voters.length} {plural(thisorthat.voters.length, 'voter')})
      </h2>
      <div className="mt-4">
        {thisorthat.voters.length === 0 ? (
          <AdEmpty title="No voters" body="Nobody has entered the game yet." />
        ) : (
          <AdTable label="Game voters">
            <thead>
              <tr>
                <AdTh>Name</AdTh>
                <AdTh numeric>Picks</AdTh>
                <AdTh>Joined</AdTh>
                <AdTh>Last active</AdTh>
              </tr>
            </thead>
            <tbody>
              {thisorthat.voters.map((voter) => (
                <tr key={voter.id}>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{voter.name}</span>
                    {voter.optedOut && <AdBadge tone="neutral"> Opted out</AdBadge>}
                  </AdTd>
                  <AdTd numeric>{voter.votesCast}</AdTd>
                  <AdTd>{fmtDateTime(voter.joined)}</AdTd>
                  <AdTd>{fmtDateTime(voter.lastActive)}</AdTd>
                </tr>
              ))}
            </tbody>
          </AdTable>
        )}
      </div>
    </AdCard>
  )
}

function PreviewCard() {
  const { thisorthat } = useAdminState()
  const { act, refresh } = useAdmin()
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  async function mint(): Promise<void> {
    setBusy(true)
    setError(null)
    setCopied(false)
    const res = await adminAction({ action: 'create_preview_link' })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    const url = res.data?.previewUrl
    const expiresAt = res.data?.expiresAt
    if (typeof url !== 'string' || typeof expiresAt !== 'number') {
      setError('The board answered without a link — please try again.')
      return
    }
    setLink({ url, expiresAt })
    await refresh()
  }

  async function copy(): Promise<void> {
    if (link === null) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      setError('Copy failed — select the link above.')
    }
  }

  async function clear(): Promise<void> {
    setBusy(true)
    const message = await act({ action: 'clear_preview' }, 'Preview data cleared.')
    setBusy(false)
    setConfirmClear(false)
    if (message !== null) setError(message)
    else setLink(null)
  }

  return (
    <AdCard labelledBy="previews">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="previews" className="ad-title text-hues-text-strong">
          Owner previews
        </h2>
        <span className="flex flex-wrap gap-3">
          <AdButton variant="secondary" onClick={() => setConfirmClear(true)}>
            Clear preview data
          </AdButton>
          <AdButton loading={busy} onClick={() => void mint()}>
            New preview link
          </AdButton>
        </span>
      </div>
      <div className="mt-4 space-y-4">
        {error !== null && <AdAlert message={error} />}
        {link !== null && (
          <div role="status" className="rounded-hues-md bg-hues-state-success-tint px-4 py-3">
            <p className="ad-strong text-hues-state-success">Preview link ready — it shows once.</p>
            <p className="ad-break mt-1 text-hues-body-sm text-hues-text">{link.url}</p>
            <p className="mt-1 text-hues-body-sm text-hues-text-muted">
              Expires {fmtDateTime(new Date(link.expiresAt).toISOString())}.
            </p>
            <div className="mt-2">
              <AdButton variant="secondary" onClick={() => void copy()}>
                {copied ? 'Copied' : 'Copy link'}
              </AdButton>
            </div>
          </div>
        )}
        <div>
          <h3 className="ad-strong text-hues-text-strong">Recent links</h3>
          {thisorthat.previewLinks.length === 0 ? (
            <p className="mt-1 text-hues-body-sm text-hues-text-muted">No preview links yet.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-hues-body-sm text-hues-text-muted">
              {thisorthat.previewLinks.map((entry, index) => (
                <li key={`${entry.createdAt}-${index}`}>
                  Minted {fmtDateTime(entry.createdAt)} · expires{' '}
                  {fmtDateTime(new Date(entry.expiresAt).toISOString())} ·{' '}
                  {entry.usedAt === null ? 'unused' : `used ${fmtDateTime(entry.usedAt)}`}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="ad-strong text-hues-text-strong">Recent preview picks</h3>
          {thisorthat.previewPicks.length === 0 ? (
            <p className="mt-1 text-hues-body-sm text-hues-text-muted">No preview picks logged.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-hues-body-sm text-hues-text-muted">
              {thisorthat.previewPicks.map((pick, index) => (
                <li key={`${pick.at}-${index}`}>
                  {pick.winner} over {pick.loser} · {fmtDateTime(pick.at)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <AdConfirmDialog
        open={confirmClear}
        title="Clear preview data?"
        body="Preview votes, the preview voter, and every preview link go away. Real votes are untouched."
        confirmLabel="Clear previews"
        danger
        busy={busy}
        onConfirm={() => void clear()}
        onClose={() => setConfirmClear(false)}
      />
    </AdCard>
  )
}

export default function Page(): JSX.Element {
  return (
    <div className="space-y-6">
      <AdPageHeader
        eyebrow="Park dashboard"
        title="This or That"
        intro="The game board, voters, and owner previews — everything the API exposes for the game."
      />
      <BoardCard />
      <LeaderboardCard />
      <VotersCard />
      <PreviewCard />
    </div>
  )
}
