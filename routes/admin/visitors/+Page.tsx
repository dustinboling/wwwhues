import { useMemo, useState } from 'react'
import type { JSX } from 'react'
import { fmtDateTime, plural } from '../../../content/admin'
import { prettyPhone } from '../../../renderer/account'
import { useAdminState } from '../../../renderer/admin'
import {
  AdCard,
  AdEmpty,
  AdPageHeader,
  AdTable,
  AdTd,
  AdTextField,
  AdTh,
} from '../catalyst'

// Visitors: the visitor accounts list the API exposes — read-only.

export default function Page(): JSX.Element {
  const { visitors } = useAdminState()
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (needle === '') return visitors
    return visitors.filter(
      (visitor) =>
        visitor.name.toLowerCase().includes(needle) ||
        visitor.email.toLowerCase().includes(needle) ||
        visitor.phone.includes(needle),
    )
  }, [visitors, query])

  return (
    <div className="space-y-6">
      <AdPageHeader
        eyebrow="Park dashboard"
        title="Visitors"
        intro="Visitor accounts on the site — who signed up, and when they were last seen."
      />
      <AdCard labelledBy="visitor-list">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="visitor-list" className="ad-title text-hues-text-strong">
            Accounts ({visitors.length} {plural(visitors.length, 'visitor')})
          </h2>
          <div className="min-w-52">
            <AdTextField
              label="Search accounts"
              placeholder="Name, email, or phone"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        <div className="mt-4">
          {visitors.length === 0 ? (
            <AdEmpty title="No visitor accounts" body="Accounts will land here as visitors sign up." />
          ) : visible.length === 0 ? (
            <AdEmpty title="No matches" body="Nobody matches that search." />
          ) : (
            <AdTable label="Visitor accounts">
              <thead>
                <tr>
                  <AdTh>Name</AdTh>
                  <AdTh>Email</AdTh>
                  <AdTh>Phone</AdTh>
                  <AdTh>Created</AdTh>
                  <AdTh>Last seen</AdTh>
                </tr>
              </thead>
              <tbody>
                {visible.map((visitor) => (
                  <tr key={visitor.id}>
                    <AdTd>
                      <span className="ad-strong text-hues-text-strong">{visitor.name}</span>
                    </AdTd>
                    <AdTd>
                      <span className="ad-break">{visitor.email}</span>
                    </AdTd>
                    <AdTd>{prettyPhone(visitor.phone)}</AdTd>
                    <AdTd>{fmtDateTime(visitor.createdAt)}</AdTd>
                    <AdTd>{fmtDateTime(visitor.lastSeenAt)}</AdTd>
                  </tr>
                ))}
              </tbody>
            </AdTable>
          )}
        </div>
      </AdCard>
    </div>
  )
}
