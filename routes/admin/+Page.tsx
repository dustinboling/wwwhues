import { useState } from 'react'
import type { FormEvent, JSX, ReactNode } from 'react'
import {
  ArrowsRightLeftIcon,
  ArrowTopRightOnSquareIcon,
  CalendarDaysIcon,
  GiftIcon,
  HandRaisedIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'
import {
  ADMIN_EYEBROW,
  ADMIN_INTRO,
  plural,
} from '../../../content/admin'
import { useAdmin, useAdminState } from '../../../renderer/admin'
import {
  AdAlert,
  AdBadge,
  AdButton,
  AdCard,
  AdConfirmDialog,
  AdPageHeader,
  AdTextField,
} from '../catalyst'

// Dashboard home: live counts from every board, each linking into its
// section, plus dashboard access (sign out + the setup-code reset).

function StatCard({
  href,
  label,
  value,
  detail,
  icon,
  badge,
}: {
  href: string
  label: string
  value: string
  detail: string
  icon: ReactNode
  badge?: ReactNode
}) {
  return (
    <a
      href={href}
      aria-label={`${label}: ${value}. ${detail}`}
      className="group block rounded-hues-lg border border-hues-line bg-hues-surface p-5 shadow-hues-card transition-colors hover:border-hues-line-strong"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-hues-text-muted">
          {icon}
          <span className="ad-eyebrow">{label}</span>
        </span>
        <ArrowTopRightOnSquareIcon
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-hues-text-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </div>
      <p className="ad-display ad-tnum mt-2 text-hues-text-strong">{value}</p>
      <p className="mt-1 text-hues-body-sm text-hues-text-muted">{detail}</p>
      {badge !== undefined && <div className="mt-2">{badge}</div>}
    </a>
  )
}

function ResetAccess() {
  const { act, refresh } = useAdmin()
  const [code, setCode] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (code.trim() === '') {
      setError('Enter the setup code to reset dashboard access.')
      return
    }
    setError(null)
    setConfirming(true)
  }

  async function onConfirm(): Promise<void> {
    setBusy(true)
    const message = await act({ action: 'reset_admin', code: code.trim() }, 'Dashboard access was reset.')
    setBusy(false)
    if (message !== null) {
      setError(message)
      setConfirming(false)
      return
    }
    setCode('')
    setConfirming(false)
    // The session died with the old secret — re-probe so the shell
    // lands on first-run setup.
    await refresh()
  }

  return (
    <div className="rounded-hues-md border border-hues-state-error/40 bg-hues-state-error-tint/40 p-4">
      <p className="ad-title text-hues-text-strong">Reset dashboard access</p>
      <p className="mt-1 text-hues-body-sm text-hues-text-muted">
        Clears the admin password and every session, so the next visit starts first-run setup again.
        Only for lockouts — everyone signs out.
      </p>
      <form onSubmit={onSubmit} className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1">
          <AdTextField
            label="Setup code"
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </div>
        <AdButton type="submit" variant="danger">
          Reset access
        </AdButton>
      </form>
      {error !== null && (
        <div className="mt-3">
          <AdAlert message={error} />
        </div>
      )}
      <AdConfirmDialog
        open={confirming}
        title="Reset dashboard access?"
        body="The admin password stops working and every signed-in session ends. The next visit will ask for the setup code and a new password."
        confirmLabel="Reset access"
        danger
        busy={busy}
        onConfirm={() => void onConfirm()}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}

export default function Page(): JSX.Element {
  const state = useAdminState()
  const { signOut } = useAdmin()
  const [signingOut, setSigningOut] = useState(false)
  const { overview, play, thisorthat } = state

  return (
    <div className="space-y-6">
      <AdPageHeader eyebrow={ADMIN_EYEBROW} title="Overview" intro={ADMIN_INTRO} />

      <div className="grid gap-4 tablet:grid-cols-2 wide:grid-cols-3">
        <StatCard
          href="/admin/sponsorships"
          label="Sponsorships"
          value={String(play.items.length)}
          detail={`${overview.sponsorOrders} ${plural(overview.sponsorOrders, 'order')} · ${overview.itemInterests} ${plural(overview.itemInterests, 'interest', 'interests')} · ${overview.paverOrders} paver ${plural(overview.paverOrders, 'order')}`}
          icon={<GiftIcon aria-hidden="true" className="h-4 w-4" />}
        />
        <StatCard
          href="/admin/gatherings"
          label="Gatherings"
          value={String(overview.events)}
          detail={`${overview.rsvps} ${plural(overview.rsvps, 'RSVP')} on the lists`}
          icon={<CalendarDaysIcon aria-hidden="true" className="h-4 w-4" />}
        />
        <StatCard
          href="/admin/volunteers"
          label="Volunteers"
          value={String(overview.volunteerSignups)}
          detail={`${plural(overview.volunteerSignups, 'signup')} across ${overview.volunteerTasks} ${plural(overview.volunteerTasks, 'task')}`}
          icon={<HandRaisedIcon aria-hidden="true" className="h-4 w-4" />}
        />
        <StatCard
          href="/admin/this-or-that"
          label="This or That"
          value={String(thisorthat.totals.votes)}
          detail={`${thisorthat.totals.voters} ${plural(thisorthat.totals.voters, 'voter')} · pool of ${thisorthat.pool}`}
          icon={<ArrowsRightLeftIcon aria-hidden="true" className="h-4 w-4" />}
          badge={
            thisorthat.votingPaused ? (
              <AdBadge tone="warn">Voting paused</AdBadge>
            ) : (
              <AdBadge tone="ok">Voting open</AdBadge>
            )
          }
        />
        <StatCard
          href="/admin/visitors"
          label="Visitors"
          value={String(overview.visitors)}
          detail={`${plural(overview.visitors, 'account')} on the site`}
          icon={<UsersIcon aria-hidden="true" className="h-4 w-4" />}
        />
      </div>

      <AdCard labelledBy="dashboard-access">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="dashboard-access" className="ad-title text-hues-text-strong">
              Dashboard access
            </h2>
            <p className="mt-1 text-hues-body-sm text-hues-text-muted">
              Signed in with the one admin password. Signing out ends this session only.
            </p>
          </div>
          <AdButton
            variant="secondary"
            loading={signingOut}
            onClick={() => {
              setSigningOut(true)
              void signOut().finally(() => setSigningOut(false))
            }}
          >
            Sign out
          </AdButton>
        </div>
        <div className="mt-4">
          <ResetAccess />
        </div>
      </AdCard>
    </div>
  )
}
