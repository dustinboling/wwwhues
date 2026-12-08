import type { JSX, ReactNode } from 'react'
import { AdminProvider } from '../../renderer/admin'
import { AdminApp } from './AdminApp'
import './admin.css'

// Admin layout: wraps /admin and every section beneath it in the one
// admin session (AdminProvider) and the Catalyst shell (AdminApp: auth
// gate + sidebar layout). Client-routed — the provider and shell stay
// mounted while sections swap. The Tailwind entry (admin.css) loads
// with this layout only, never on visitor routes.
export default function Layout({ children }: { children: ReactNode }): JSX.Element {
  return (
    <AdminProvider>
      <AdminApp>{children}</AdminApp>
    </AdminProvider>
  )
}
