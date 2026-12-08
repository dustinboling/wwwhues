import { useState } from 'react'
import type { FormEvent, JSX } from 'react'
import {
  buildEventPayload,
  centsToDollars,
  eventWhenLabel,
  plural,
  rsvpLabel,
  type AdminPlayEvent,
  type EventDraft,
  type PlayRsvp,
} from '../../../content/admin'
import { formatPrice } from '../../../content/play'
import { useAdmin, useAdminState } from '../../../renderer/admin'
import {
  AdAlert,
  AdBadge,
  AdButton,
  AdCard,
  AdCheckbox,
  AdConfirmDialog,
  AdDialog,
  AdEmpty,
  AdPageHeader,
  AdSelect,
  AdTable,
  AdTd,
  AdTextArea,
  AdTextField,
  AdTh,
} from '../catalyst'

// Gatherings & RSVPs: create/edit/delete project days, see who is
// coming, mark attendance — the Play board's gatherings half, whole.

const BLANK_EVENT: EventDraft = {
  title: '',
  date: '',
  startTime: '',
  endTime: '',
  project: '',
  cap: '12',
  price: '0',
  bring: '',
  confirmText: '',
  spotsPer: '1',
  status: 'open',
}

function eventToDraft(event: AdminPlayEvent): EventDraft {
  return {
    id: event.id,
    title: event.title,
    date: event.date,
    startTime: event.startTime,
    endTime: event.endTime,
    project: event.project,
    cap: String(event.cap),
    price: centsToDollars(event.priceCents),
    bring: event.bring,
    confirmText: event.confirmText,
    spotsPer: String(event.spotsPer),
    status: event.status,
  }
}

function EventDialog({ draft, onClose }: { draft: EventDraft; onClose: () => void }) {
  const { act } = useAdmin()
  const [form, setForm] = useState<EventDraft>(draft)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = draft.id !== undefined
  const set = (patch: Partial<EventDraft>) => setForm((prev) => ({ ...prev, ...patch }))

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (form.title.trim() === '' || form.date.trim() === '') {
      setError('A gathering needs a title and a date.')
      return
    }
    setBusy(true)
    const message = await act(
      editing
        ? { action: 'update_event', event: buildEventPayload(form) }
        : { action: 'create_event', event: buildEventPayload(form) },
      editing ? 'Gathering saved.' : 'Gathering created.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title={editing ? 'Edit gathering' : 'New gathering'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdTextField
          label="Title"
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          required
        />
        <div className="grid gap-4 tablet:grid-cols-3">
          <AdTextField
            label="Date"
            type="date"
            value={form.date}
            onChange={(event) => set({ date: event.target.value })}
            required
          />
          <AdTextField
            label="Starts"
            hint="e.g. 9:30 AM"
            value={form.startTime}
            onChange={(event) => set({ startTime: event.target.value })}
          />
          <AdTextField
            label="Ends"
            hint="e.g. 12:30 PM"
            value={form.endTime}
            onChange={(event) => set({ endTime: event.target.value })}
          />
        </div>
        <AdTextField
          label="Project"
          hint="The one project the day is for."
          value={form.project}
          onChange={(event) => set({ project: event.target.value })}
        />
        <div className="grid gap-4 tablet:grid-cols-3">
          <AdTextField
            label="Cap"
            inputMode="numeric"
            value={form.cap}
            onChange={(event) => set({ cap: event.target.value })}
          />
          <AdTextField
            label="Price"
            inputMode="decimal"
            hint="Dollars — 0 is free."
            value={form.price}
            onChange={(event) => set({ price: event.target.value })}
          />
          <AdTextField
            label="Spots per RSVP"
            inputMode="numeric"
            value={form.spotsPer}
            onChange={(event) => set({ spotsPer: event.target.value })}
          />
        </div>
        <AdTextArea
          label="What to bring"
          value={form.bring}
          onChange={(event) => set({ bring: event.target.value })}
        />
        <AdTextArea
          label="Confirmation text"
          hint="When set, RSVPs must tick it to join."
          value={form.confirmText}
          onChange={(event) => set({ confirmText: event.target.value })}
        />
        <AdSelect
          label="Status"
          value={form.status}
          onChange={(event) => set({ status: event.target.value })}
          options={[
            { value: 'open', label: 'Open for RSVPs' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            {editing ? 'Save gathering' : 'Create gathering'}
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function GatheringsCard({
  onNew,
  onEdit,
  onDelete,
}: {
  onNew: () => void
  onEdit: (event: AdminPlayEvent) => void
  onDelete: (event: AdminPlayEvent) => void
}) {
  const { play } = useAdminState()

  return (
    <AdCard labelledBy="gatherings-list">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="gatherings-list" className="ad-title text-hues-text-strong">
          Gatherings ({play.events.length} {plural(play.events.length, 'gathering')})
        </h2>
        <AdButton onClick={onNew}>New gathering</AdButton>
      </div>
      <div className="mt-4">
        {play.events.length === 0 ? (
          <AdEmpty title="No gatherings" body="Create the first project day." />
        ) : (
          <AdTable label="Gatherings">
            <thead>
              <tr>
                <AdTh>Gathering</AdTh>
                <AdTh>When</AdTh>
                <AdTh numeric>Cap</AdTh>
                <AdTh>Status</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {play.events.map((event) => (
                <tr key={event.id}>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{event.title}</span>
                    {event.project !== '' && (
                      <span className="block text-hues-text-muted">{event.project}</span>
                    )}
                    <span className="block text-hues-text-muted">
                      {event.priceCents === 0 ? 'Free' : formatPrice(event.priceCents)}
                    </span>
                  </AdTd>
                  <AdTd>{eventWhenLabel(event)}</AdTd>
                  <AdTd numeric>{event.cap}</AdTd>
                  <AdTd>
                    <AdBadge tone={event.status === 'open' ? 'ok' : 'neutral'}>
                      {event.status === 'open' ? 'Open' : event.status}
                    </AdBadge>
                  </AdTd>
                  <AdTd>
                    <span className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => onEdit(event)}
                        className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(event)}
                        className="cursor-pointer text-hues-state-error hover:underline"
                      >
                        Delete
                      </button>
                    </span>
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

function RsvpsCard() {
  const { play } = useAdminState()
  const { act } = useAdmin()
  const [filter, setFilter] = useState<string>('all')
  const [deleting, setDeleting] = useState<PlayRsvp | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const eventTitle = new Map(play.events.map((event) => [event.id, event.title]))
  const visible = filter === 'all' ? play.rsvps : play.rsvps.filter((rsvp) => rsvp.eventId === filter)
  const spots = visible.reduce((sum, rsvp) => sum + rsvp.spots, 0)

  async function toggleAttended(rsvp: PlayRsvp): Promise<void> {
    const message = await act(
      { action: 'set_rsvp_attended', rsvpId: rsvp.id, attended: !rsvp.attended },
      rsvp.attended ? 'Marked not attended.' : 'Marked attended.',
    )
    if (message !== null) setError(message)
  }

  async function onDelete(): Promise<void> {
    if (deleting === null) return
    setBusy(true)
    const message = await act({ action: 'delete_rsvp', rsvpId: deleting.id }, 'RSVP removed.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeleting(null)
  }

  return (
    <AdCard labelledBy="rsvp-list">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="rsvp-list" className="ad-title text-hues-text-strong">
          RSVPs ({visible.length} {plural(visible.length, 'RSVP')} · {spots} {plural(spots, 'spot')})
        </h2>
        <div className="min-w-52">
          <AdSelect
            label="Gathering"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            options={[
              { value: 'all', label: 'All gatherings' },
              ...play.events.map((event) => ({ value: event.id, label: event.title })),
            ]}
          />
        </div>
      </div>
      <div className="mt-4 space-y-4">
        {error !== null && <AdAlert message={error} />}
        {visible.length === 0 ? (
          <AdEmpty title="No RSVPs" body="Nobody on this list yet." />
        ) : (
          <AdTable label="RSVPs">
            <thead>
              <tr>
                <AdTh>Who</AdTh>
                <AdTh>Gathering</AdTh>
                <AdTh>Contact</AdTh>
                <AdTh>Attended</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {visible.map((rsvp) => (
                <tr key={rsvp.id}>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{rsvpLabel(rsvp)}</span>
                    {rsvp.confirmed && (
                      <span className="block text-hues-text-muted">Confirmed the note</span>
                    )}
                  </AdTd>
                  <AdTd>{eventTitle.get(rsvp.eventId) ?? '—'}</AdTd>
                  <AdTd>
                    <span className="ad-break">{rsvp.email}</span>
                    {rsvp.phone !== '' && <span className="block text-hues-text-muted">{rsvp.phone}</span>}
                  </AdTd>
                  <AdTd>
                    <AdCheckbox
                      label={rsvp.attended ? 'Attended' : 'Mark attended'}
                      checked={rsvp.attended}
                      onChange={() => void toggleAttended(rsvp)}
                    />
                  </AdTd>
                  <AdTd>
                    <button
                      type="button"
                      onClick={() => setDeleting(rsvp)}
                      className="cursor-pointer text-hues-state-error hover:underline"
                    >
                      Remove
                    </button>
                  </AdTd>
                </tr>
              ))}
            </tbody>
          </AdTable>
        )}
      </div>
      <AdConfirmDialog
        open={deleting !== null}
        title="Remove this RSVP?"
        body={`${deleting?.name ?? ''} leaves the list. This cannot be undone.`}
        confirmLabel="Remove RSVP"
        danger
        busy={busy}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleting(null)}
      />
    </AdCard>
  )
}

export default function Page(): JSX.Element {
  const { act } = useAdmin()
  const [draft, setDraft] = useState<EventDraft | null>(null)
  const [deleting, setDeleting] = useState<AdminPlayEvent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function onEdit(event: AdminPlayEvent): void {
    setDraft(eventToDraft(event))
  }

  async function onDelete(): Promise<void> {
    if (deleting === null) return
    setBusy(true)
    const message = await act({ action: 'delete_event', eventId: deleting.id }, 'Gathering deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeleting(null)
  }

  return (
    <div className="space-y-6">
      <AdPageHeader
        eyebrow="Park dashboard"
        title="Gatherings & RSVPs"
        intro="Project days and who is coming — create gatherings, see RSVPs, mark attendance."
      />
      {error !== null && <AdAlert message={error} />}
      <GatheringsCard onNew={() => setDraft({ ...BLANK_EVENT })} onEdit={onEdit} onDelete={setDeleting} />
      <RsvpsCard />
      {draft !== null && <EventDialog draft={draft} onClose={() => setDraft(null)} />}
      <AdConfirmDialog
        open={deleting !== null}
        title="Delete this gathering?"
        body={`“${deleting?.title ?? ''}” and its RSVPs go away. This cannot be undone.`}
        confirmLabel="Delete gathering"
        danger
        busy={busy}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
