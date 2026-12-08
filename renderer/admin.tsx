// Unified admin client for the /admin dashboard (Part 2).
//
// One sign-in for the whole dashboard, proxied through the worker's
// /api/admin/* routes (server/api.ts) onto the SiteBoard:
//   GET  /api/admin/status → { setupDone, authed } (pre-login probe)
//   POST /api/admin/setup  → first run: setup code + the one password
//   POST /api/admin/login  → the one password
//   POST /api/admin/logout → clears the hues_admin session cookie
//   GET  /api/admin/state  → the full dashboard state (authed only)
//   POST /api/admin/action → every board write, refreshed in place
//   GET  /api/admin/plaques.csv → the plaque CSV download (authed only)
//
// Server messages are operator prose ("That setup code isn't right.")
// and render as-is; only transport failures map to a generic line.
// Mutations never clear entered data — errors return as strings and
// the forms keep every keystroke.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, getApi, postApi } from './api-client'
import { adminScreenFor, type AdminScreen, type AdminState, type AdminStatus } from '../content/admin'

export type { AdminScreen, AdminState, AdminStatus }

export type ActResult = { ok: true; data?: Record<string, unknown> } | { ok: false; error: string }

function toError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Something went wrong — please try again.'
}

/** Pre-login probe: setup vs login vs signed in. */
export async function fetchAdminStatus(): Promise<AdminStatus> {
  return getApi<AdminStatus>('/api/admin/status')
}

/** First run: the setup code plus the one password. Throws ApiError. */
export async function setupAdminAccount(code: string, password: string): Promise<void> {
  await postApi<unknown>('/api/admin/setup', { code, password })
}

/** Sign in with the one password. Throws ApiError. */
export async function loginAdminAccount(password: string): Promise<void> {
  await postApi<unknown>('/api/admin/login', { password })
}

/** Sign out (best-effort — the screen flips either way). */
export async function logoutAdminAccount(): Promise<void> {
  try {
    await postApi<unknown>('/api/admin/logout', {})
  } catch {
    // The cookie clear is best-effort; state still flips.
  }
}

/** The full dashboard state (authed only — 401 when signed out). */
export async function fetchAdminState(): Promise<AdminState> {
  return getApi<AdminState>('/api/admin/state')
}

/** One board write; the response extras (preview links, new ids) ride along. */
export async function adminAction(body: Record<string, unknown>): Promise<ActResult> {
  try {
    const data = await postApi<Record<string, unknown>>('/api/admin/action', body)
    return { ok: true, data }
  } catch (error) {
    return { ok: false, error: toError(error) }
  }
}

interface AdminValue {
  screen: AdminScreen
  /** The probe result (null while loading or after a transport error). */
  status: AdminStatus | null
  /** The dashboard state (set once the app screen shows; kept across refreshes). */
  state: AdminState | null
  /** Last transport failure (the error screen's Retry clears it). */
  loadError: string | null
  /** Quiet notice after a write ("Gathering saved."). */
  notice: string | null
  dismissNotice: () => void
  /** Re-read probe + state (after auth, retry, or a 401 mid-session). */
  refresh: () => Promise<void>
  /** Sign in (setup or login), then land on the dashboard. Returns the error to show, if any. */
  authenticate: (mode: 'setup' | 'login', code: string, password: string) => Promise<string | null>
  /** One board write + in-place refresh. Returns the error to show, if any. */
  act: (body: Record<string, unknown>, okMsg: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AdminContext = createContext<AdminValue | null>(null)

async function readStatus(): Promise<AdminStatus> {
  const status = await fetchAdminStatus()
  if (typeof status.setupDone !== 'boolean' || typeof status.authed !== 'boolean') {
    throw new ApiError('Something went wrong — please try again.', 502)
  }
  return status
}

export function AdminProvider({ children }: { children: ReactNode }): ReactNode {
  const [status, setStatus] = useState<AdminStatus | null>(null)
  const [state, setState] = useState<AdminState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    setLoadError(null)
    let next: AdminStatus
    try {
      next = await readStatus()
    } catch (error) {
      setStatus(null)
      setLoadError(toError(error))
      return
    }
    setStatus(next)
    if (next.setupDone && next.authed) {
      try {
        setState(await fetchAdminState())
      } catch (error) {
        // A 401 here means the session died mid-flight — back to sign-in.
        if (error instanceof ApiError && error.status === 401) {
          setStatus({ setupDone: next.setupDone, authed: false })
          setState(null)
          return
        }
        setLoadError(toError(error))
      }
    } else {
      setState(null)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const dismissNotice = useCallback((): void => setNotice(null), [])

  const authenticate = useCallback(
    async (mode: 'setup' | 'login', code: string, password: string): Promise<string | null> => {
      try {
        if (mode === 'setup') await setupAdminAccount(code, password)
        else await loginAdminAccount(password)
      } catch (error) {
        return toError(error)
      }
      await refresh()
      return null
    },
    [refresh],
  )

  const act = useCallback(
    async (body: Record<string, unknown>, okMsg: string): Promise<string | null> => {
      const res = await adminAction(body)
      if (!res.ok) return res.error
      await refresh()
      setNotice(okMsg)
      return null
    },
    [refresh],
  )

  const signOut = useCallback(async (): Promise<void> => {
    await logoutAdminAccount()
    setStatus((prev) => ({ setupDone: prev?.setupDone ?? true, authed: false }))
    setState(null)
    setNotice(null)
  }, [])

  const screen = adminScreenFor(status, loadError !== null)
  const value = useMemo<AdminValue>(
    () => ({
      screen: state === null && screen === 'app' ? 'loading' : screen,
      status,
      state,
      loadError,
      notice,
      dismissNotice,
      refresh,
      authenticate,
      act,
      signOut,
    }),
    [screen, status, state, loadError, notice, dismissNotice, refresh, authenticate, act, signOut],
  )

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
}

export function useAdmin(): AdminValue {
  const value = useContext(AdminContext)
  if (value === null) throw new Error('useAdmin must be used inside AdminProvider')
  return value
}

/** The dashboard state for section pages (the shell gates on it first). */
export function useAdminState(): AdminState {
  const { state } = useAdmin()
  if (state === null) throw new Error('useAdminState rendered before the dashboard state arrived')
  return state
}
