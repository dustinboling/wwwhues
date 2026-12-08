// Admin shell for /admin (Part 2): the auth gate plus the Catalyst
// sidebar application layout. One sign-in covers every section — the
// shell reads the AdminProvider screen (loading / error / setup /
// login / app) and shows a designed screen for each; signed in, the
// left sidebar carries the section nav and the section page renders
// right. iPad-first: the sidebar docks at the desktop breakpoint
// (64rem — the 1180px iPad shows it), phones get a top bar + drawer.

import { useState } from 'react'
import type { FormEvent, JSX, ReactNode } from 'react'
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import {
  ArrowsRightLeftIcon,
  ArrowRightStartOnRectangleIcon,
  Bars3Icon,
  CalendarDaysIcon,
  ExclamationTriangleIcon,
  GiftIcon,
  HandRaisedIcon,
  HomeIcon,
  KeyIcon,
  LockClosedIcon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { usePageContext } from 'vike-react/usePageContext'
import { ADMIN_SECTIONS } from '../../content/admin'
import { useAdmin } from '../../renderer/admin'
import {
  AdAlert,
  AdButton,
  AdNotice,
  AdSpinner,
  AdTextField,
} from './catalyst'

const SECTION_ICONS: Record<string, (props: { className?: string }) => JSX.Element> = {
  overview: (props) => <HomeIcon aria-hidden="true" {...props} />,
  sponsorships: (props) => <GiftIcon aria-hidden="true" {...props} />,
  gatherings: (props) => <CalendarDaysIcon aria-hidden="true" {...props} />,
  volunteers: (props) => <HandRaisedIcon aria-hidden="true" {...props} />,
  'this-or-that': (props) => <ArrowsRightLeftIcon aria-hidden="true" {...props} />,
  visitors: (props) => <UsersIcon aria-hidden="true" {...props} />,
}

function SectionIcon({ sectionKey, className }: { sectionKey: string; className?: string }) {
  const Icon = SECTION_ICONS[sectionKey] ?? SECTION_ICONS.overview
  if (Icon === undefined) return null
  return <Icon className={className} />
}

/* ---------------- auth screens ---------------- */

function BrandPanel() {
  return (
    <div className="flex flex-col justify-between gap-8 bg-hues-deep p-8 text-hues-on-deep">
      <div>
        <p className="ad-eyebrow text-hues-on-deep-soft">Hues Floral Park</p>
        <p className="ad-display mt-2">Park dashboard</p>
        <div aria-hidden="true" className="mt-4 h-0.5 w-16 bg-hues-accent" />
        <p className="mt-4 text-hues-body-sm text-hues-on-deep-soft">
          Sponsorships, gatherings, volunteers, the game, and visitor accounts — looked after from one
          place, with one sign-in.
        </p>
      </div>
      <ul className="space-y-3 text-hues-body-sm">
        <li className="flex items-center gap-3">
          <GiftIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-hues-accent" />
          <span>Sponsorships, plaques, and pavers</span>
        </li>
        <li className="flex items-center gap-3">
          <CalendarDaysIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-hues-accent" />
          <span>Gatherings, RSVPs, and volunteer times</span>
        </li>
        <li className="flex items-center gap-3">
          <UsersIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-hues-accent" />
          <span>Visitors and the This-or-That board</span>
        </li>
      </ul>
    </div>
  )
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="hues-admin">
      <div className="mx-auto grid min-h-screen w-full max-w-4xl place-items-center px-4 py-10">
        <div className="grid w-full overflow-hidden rounded-hues-xl border border-hues-line bg-hues-surface shadow-hues-dialog tablet:grid-cols-2">
          <BrandPanel />
          <div className="flex flex-col justify-center p-8">{children}</div>
        </div>
      </div>
    </div>
  )
}

function LoadingScreen() {
  return (
    <AuthShell>
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <AdSpinner label="Getting the dashboard ready…" />
        <p className="text-hues-body-sm text-hues-text-muted">One moment while the board answers.</p>
      </div>
    </AuthShell>
  )
}

function ErrorScreen() {
  const { loadError, refresh } = useAdmin()
  const [busy, setBusy] = useState(false)
  return (
    <AuthShell>
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="rounded-hues-full bg-hues-state-error-tint p-3 text-hues-state-error">
          <ExclamationTriangleIcon aria-hidden="true" className="h-6 w-6" />
        </span>
        <h1 className="ad-h2 text-hues-text-strong">The board didn’t answer</h1>
        <p className="text-hues-body-sm text-hues-text-muted">
          {loadError ?? 'Something went wrong — please try again.'}
        </p>
        <AdButton
          loading={busy}
          onClick={() => {
            setBusy(true)
            void refresh().finally(() => setBusy(false))
          }}
        >
          Try again
        </AdButton>
      </div>
    </AuthShell>
  )
}

function AuthFormShell({
  icon,
  heading,
  intro,
  children,
}: {
  icon: ReactNode
  heading: string
  intro: string
  children: ReactNode
}) {
  return (
    <div>
      <span className="inline-flex rounded-hues-full bg-hues-surface-warm p-3 text-hues-accent-ink">
        {icon}
      </span>
      <h1 className="ad-h2 mt-3 text-hues-text-strong">{heading}</h1>
      <p className="mt-1 text-hues-body-sm text-hues-text-muted">{intro}</p>
      <div className="mt-5">{children}</div>
    </div>
  )
}

function LoginScreen() {
  const { authenticate } = useAdmin()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const message = await authenticate('login', '', password)
    setBusy(false)
    if (message !== null) setError(message)
  }

  return (
    <AuthShell>
      <AuthFormShell
        icon={<LockClosedIcon aria-hidden="true" className="h-6 w-6" />}
        heading="Welcome back"
        intro="One sign-in for the entire dashboard — enter the admin password to carry on."
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <AdTextField
            label="Admin password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error !== null && <AdAlert message={error} />}
          <AdButton type="submit" loading={busy} className="w-full">
            Sign in
          </AdButton>
        </form>
      </AuthFormShell>
    </AuthShell>
  )
}

function SetupScreen() {
  const { authenticate } = useAdmin()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (code.trim() === '') {
      setError('Enter the setup code Hue gave you.')
      return
    }
    if (password.length < 8) {
      setError('Passwords need at least 8 characters.')
      return
    }
    if (confirm !== password) {
      setError('The two passwords don’t match.')
      return
    }
    setBusy(true)
    setError(null)
    const message = await authenticate('setup', code.trim(), password)
    setBusy(false)
    if (message !== null) setError(message)
  }

  return (
    <AuthShell>
      <AuthFormShell
        icon={<KeyIcon aria-hidden="true" className="h-6 w-6" />}
        heading="First-run setup"
        intro="Enter the one-time setup code, then choose the one admin password for the whole dashboard. The code only works once."
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <AdTextField
            label="Setup code"
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
          />
          <AdTextField
            label="New password (8+ characters)"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <AdTextField
            label="Password again"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            required
          />
          {error !== null && <AdAlert message={error} />}
          <AdButton type="submit" loading={busy} className="w-full">
            Set password
          </AdButton>
        </form>
      </AuthFormShell>
    </AuthShell>
  )
}

/* ---------------- sidebar ---------------- */

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { urlPathname } = usePageContext()
  const { signOut } = useAdmin()
  const [signingOut, setSigningOut] = useState(false)

  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pb-5 pt-6">
        <p className="ad-eyebrow text-hues-on-deep-soft">Hues Floral Park</p>
        <p className="ad-display mt-1 text-hues-on-deep">Dashboard</p>
      </div>
      <nav aria-label="Dashboard sections" className="flex-1 space-y-1 overflow-y-auto px-3">
        {ADMIN_SECTIONS.map((section) => {
          const current = urlPathname === section.path
          return (
            <a
              key={section.key}
              href={section.path}
              aria-current={current ? 'page' : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-hues-md px-3 py-2 text-hues-body-sm transition-colors ${
                current
                  ? 'ad-strong bg-hues-accent text-hues-deep'
                  : 'text-hues-on-deep-soft hover:bg-hues-on-deep/10 hover:text-hues-on-deep'
              }`}
            >
              <SectionIcon sectionKey={section.key} className="h-5 w-5 shrink-0" />
              <span>{section.label}</span>
            </a>
          )
        })}
      </nav>
      <div className="border-t border-hues-on-deep/15 p-3">
        <button
          type="button"
          disabled={signingOut}
          onClick={() => {
            setSigningOut(true)
            void signOut().finally(() => setSigningOut(false))
          }}
          className="flex w-full cursor-pointer items-center gap-3 rounded-hues-md px-3 py-2 text-hues-body-sm text-hues-on-deep-soft transition-colors hover:bg-hues-on-deep/10 hover:text-hues-on-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ArrowRightStartOnRectangleIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  )
}

/* ---------------- dashboard layout ---------------- */

function DashboardShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { notice, dismissNotice } = useAdmin()

  return (
    <div className="hues-admin">
      {/* Phone top bar (below the desktop breakpoint the sidebar becomes a drawer). */}
      <div className="sticky top-0 z-40 border-b border-hues-line bg-hues-surface desktop:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open dashboard navigation"
            className="cursor-pointer rounded-hues-md p-1 text-hues-text-strong hover:bg-hues-bg-recessed"
          >
            <Bars3Icon aria-hidden="true" className="h-6 w-6" />
          </button>
          <div className="min-w-0">
            <p className="ad-eyebrow text-hues-text-faint">Hues Floral Park</p>
            <p className="ad-title truncate text-hues-text-strong">Park dashboard</p>
          </div>
        </div>
      </div>

      <Dialog open={drawerOpen} onClose={() => setDrawerOpen(false)} className="relative z-50 desktop:hidden">
        <DialogBackdrop
          transition
          className="ad-overlay fixed inset-0 bg-hues-deep/60 transition duration-200 data-[closed]:opacity-0"
        />
        <div className="fixed inset-0 flex">
          <DialogPanel
            transition
            className="ad-drawer relative flex h-full w-72 flex-col bg-hues-deep text-hues-on-deep shadow-hues-dialog transition duration-200 data-[closed]:-translate-x-full"
          >
            <DialogTitle className="sr-only">Dashboard navigation</DialogTitle>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close dashboard navigation"
              className="absolute right-3 top-3 cursor-pointer rounded-hues-full p-1 text-hues-on-deep-soft hover:bg-hues-on-deep/10 hover:text-hues-on-deep"
            >
              <XMarkIcon aria-hidden="true" className="h-5 w-5" />
            </button>
            <SidebarBody onNavigate={() => setDrawerOpen(false)} />
          </DialogPanel>
        </div>
      </Dialog>

      <div className="desktop:flex desktop:items-start">
        <aside className="hidden desktop:sticky desktop:top-0 desktop:block desktop:h-screen desktop:w-72 desktop:shrink-0 desktop:bg-hues-deep desktop:text-hues-on-deep">
          <SidebarBody />
        </aside>
        <div className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 tablet:px-8 tablet:py-8">
            {notice !== null && <AdNotice message={notice} onDismiss={dismissNotice} />}
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------------- gate ---------------- */

export function AdminApp({ children }: { children: ReactNode }) {
  const { screen } = useAdmin()
  if (screen === 'loading') return <LoadingScreen />
  if (screen === 'error') return <ErrorScreen />
  if (screen === 'setup') return <SetupScreen />
  if (screen === 'login') return <LoginScreen />
  return <DashboardShell>{children}</DashboardShell>
}
