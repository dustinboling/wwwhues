import { useState } from 'react'
import type { FormEvent, JSX } from 'react'
import {
  buildSessions,
  buildSlotPayload,
  buildTaskPayload,
  fmtWhen,
  plural,
  type SessionView,
  type SlotDraft,
  type TaskDraft,
  type VolunteerSlot,
  type VolunteerTask,
} from '../../../content/admin'
import { useAdmin, useAdminState } from '../../../renderer/admin'
import {
  AdAlert,
  AdBadge,
  AdButton,
  AdCard,
  AdConfirmDialog,
  AdDialog,
  AdEmpty,
  AdPageHeader,
  AdSelect,
  AdTable,
  AdTabs,
  AdTd,
  AdTextArea,
  AdTextField,
  AdTh,
} from '../catalyst'

// Volunteers: times (upcoming sessions with their signups) and tasks
// (the board's catalog) — the volunteer board's admin, whole.

type VolunteerTab = 'times' | 'tasks'

const BLANK_TASK: TaskDraft = {
  title: '',
  description: '',
  duration: '',
  setting: '',
  physical: '',
  status: 'open',
}

const BLANK_SLOT: SlotDraft = { taskId: '', startsAt: '', capacity: '4' }

function taskToDraft(task: VolunteerTask): TaskDraft {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    duration: task.duration,
    setting: task.setting,
    physical: task.physical,
    status: task.status,
  }
}

function TaskDialog({ draft, onClose }: { draft: TaskDraft; onClose: () => void }) {
  const { act } = useAdmin()
  const [form, setForm] = useState<TaskDraft>(draft)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = draft.id !== undefined
  const set = (patch: Partial<TaskDraft>) => setForm((prev) => ({ ...prev, ...patch }))

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (form.title.trim() === '') {
      setError('A task needs a title.')
      return
    }
    setBusy(true)
    const message = await act(
      editing
        ? { action: 'update_task', task: buildTaskPayload(form) }
        : { action: 'create_task', task: buildTaskPayload(form) },
      editing ? 'Task saved.' : 'Task created.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title={editing ? 'Edit task' : 'New task'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdTextField
          label="Title"
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          required
        />
        <AdTextArea
          label="Description"
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
        <div className="grid gap-4 tablet:grid-cols-3">
          <AdTextField
            label="Duration"
            hint="e.g. 2 hours"
            value={form.duration}
            onChange={(event) => set({ duration: event.target.value })}
          />
          <AdTextField
            label="Setting"
            hint="e.g. The dahlia beds"
            value={form.setting}
            onChange={(event) => set({ setting: event.target.value })}
          />
          <AdTextField
            label="Physical"
            hint="e.g. Light lifting"
            value={form.physical}
            onChange={(event) => set({ physical: event.target.value })}
          />
        </div>
        <AdSelect
          label="Status"
          value={form.status}
          onChange={(event) => set({ status: event.target.value })}
          options={[
            { value: 'open', label: 'Open for signups' },
            { value: 'closed', label: 'Closed' },
            { value: 'done', label: 'Done' },
          ]}
        />
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            {editing ? 'Save task' : 'Create task'}
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function SlotDialog({ tasks, presetTaskId, onClose }: { tasks: Array<VolunteerTask>; presetTaskId: string; onClose: () => void }) {
  const { act } = useAdmin()
  const [form, setForm] = useState<SlotDraft>({ ...BLANK_SLOT, taskId: presetTaskId })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<SlotDraft>) => setForm((prev) => ({ ...prev, ...patch }))

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    const payload = buildSlotPayload(form)
    if (payload === null) {
      setError('A time needs a task plus a date and start time.')
      return
    }
    setBusy(true)
    const message = await act({ action: 'create_slot', slot: payload }, 'Time added.')
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title="New time" description="Park time — dates and times are Oregon wall-clock.">
      <form onSubmit={onSubmit} className="space-y-4">
        <AdSelect
          label="Task"
          value={form.taskId}
          onChange={(event) => set({ taskId: event.target.value })}
          options={[
            { value: '', label: 'Choose a task…' },
            ...tasks.map((task) => ({ value: task.id, label: task.title })),
          ]}
        />
        <div className="grid gap-4 tablet:grid-cols-2">
          <AdTextField
            label="Date and start time"
            type="datetime-local"
            value={form.startsAt}
            onChange={(event) => set({ startsAt: event.target.value })}
            required
          />
          <AdTextField
            label="Capacity"
            inputMode="numeric"
            value={form.capacity}
            onChange={(event) => set({ capacity: event.target.value })}
          />
        </div>
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            Add time
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function SessionCard({ session, onDeleteSlot, onDeleteSignup }: { session: SessionView; onDeleteSlot: (slot: VolunteerSlot) => void; onDeleteSignup: (slotId: string, signupId: string, name: string) => void }) {
  return (
    <div className="rounded-hues-md border border-hues-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="ad-strong text-hues-text-strong">{session.task.title}</p>
          <p className="text-hues-body-sm text-hues-text-muted">{fmtWhen(session.slot.startsAt)} (Pacific)</p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {session.isPast ? (
            <AdBadge tone="neutral">Past</AdBadge>
          ) : session.isFull ? (
            <AdBadge tone="warn">Full</AdBadge>
          ) : (
            <AdBadge tone="ok">
              {session.spotsLeft} {plural(session.spotsLeft, 'spot')} left
            </AdBadge>
          )}
          {session.isThisWeek && <AdBadge tone="info">This week</AdBadge>}
          <button
            type="button"
            onClick={() => onDeleteSlot(session.slot)}
            className="cursor-pointer text-hues-body-sm text-hues-state-error hover:underline"
          >
            Delete time
          </button>
        </span>
      </div>
      {session.signups.length === 0 ? (
        <p className="mt-3 text-hues-body-sm text-hues-text-faint">
          Nobody signed up yet — {session.slot.capacity} {plural(session.slot.capacity, 'place', 'places')}.
        </p>
      ) : (
        <div className="mt-3">
          <AdTable label={`Signups for ${session.task.title} on ${fmtWhen(session.slot.startsAt)}`}>
            <thead>
              <tr>
                <AdTh>Name</AdTh>
                <AdTh>Contact</AdTh>
                <AdTh>Note</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {session.signups.map((signup) => (
                <tr key={signup.id}>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{signup.name}</span>
                  </AdTd>
                  <AdTd>
                    <span className="ad-break">{signup.email}</span>
                    {signup.phone !== '' && <span className="block text-hues-text-muted">{signup.phone}</span>}
                  </AdTd>
                  <AdTd>{signup.note === '' ? '—' : signup.note}</AdTd>
                  <AdTd>
                    <button
                      type="button"
                      onClick={() => onDeleteSignup(session.slot.id, signup.id, signup.name)}
                      className="cursor-pointer text-hues-state-error hover:underline"
                    >
                      Remove
                    </button>
                  </AdTd>
                </tr>
              ))}
            </tbody>
          </AdTable>
        </div>
      )}
    </div>
  )
}

function TimesTab() {
  const { volunteer } = useAdminState()
  const { act } = useAdmin()
  const [slotOpen, setSlotOpen] = useState(false)
  const [deletingSlot, setDeletingSlot] = useState<VolunteerSlot | null>(null)
  const [deletingSignup, setDeletingSignup] = useState<{ slotId: string; signupId: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sessions = buildSessions(volunteer)
  const upcoming = sessions.filter((session) => !session.isPast)
  const past = sessions.filter((session) => session.isPast)

  async function deleteSlot(): Promise<void> {
    if (deletingSlot === null) return
    setBusy(true)
    const message = await act({ action: 'delete_slot', slotId: deletingSlot.id }, 'Time deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeletingSlot(null)
  }

  async function deleteSignup(): Promise<void> {
    if (deletingSignup === null) return
    setBusy(true)
    const message = await act(
      { action: 'delete_signup', slotId: deletingSignup.slotId, signupId: deletingSignup.signupId },
      'Signup removed.',
    )
    setBusy(false)
    if (message !== null) setError(message)
    setDeletingSignup(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AdButton onClick={() => setSlotOpen(true)}>New time</AdButton>
      </div>
      {error !== null && <AdAlert message={error} />}
      {upcoming.length === 0 && past.length === 0 ? (
        <AdEmpty title="No times" body="Add the first volunteer time." />
      ) : (
        <>
          <div className="space-y-3">
            {upcoming.map((session) => (
              <SessionCard
                key={session.slot.id}
                session={session}
                onDeleteSlot={setDeletingSlot}
                onDeleteSignup={(slotId, signupId, name) => setDeletingSignup({ slotId, signupId, name })}
              />
            ))}
          </div>
          {past.length > 0 && (
            <div className="space-y-3">
              <h2 className="ad-title text-hues-text-strong">
                Past ({past.length} {plural(past.length, 'time')})
              </h2>
              {past.map((session) => (
                <SessionCard
                  key={session.slot.id}
                  session={session}
                  onDeleteSlot={setDeletingSlot}
                  onDeleteSignup={(slotId, signupId, name) => setDeletingSignup({ slotId, signupId, name })}
                />
              ))}
            </div>
          )}
        </>
      )}
      {slotOpen && <SlotDialog tasks={volunteer.tasks} presetTaskId="" onClose={() => setSlotOpen(false)} />}
      <AdConfirmDialog
        open={deletingSlot !== null}
        title="Delete this time?"
        body="The time and its signups go away. This cannot be undone."
        confirmLabel="Delete time"
        danger
        busy={busy}
        onConfirm={() => void deleteSlot()}
        onClose={() => setDeletingSlot(null)}
      />
      <AdConfirmDialog
        open={deletingSignup !== null}
        title="Remove this signup?"
        body={`${deletingSignup?.name ?? ''} leaves this time. This cannot be undone.`}
        confirmLabel="Remove signup"
        danger
        busy={busy}
        onConfirm={() => void deleteSignup()}
        onClose={() => setDeletingSignup(null)}
      />
    </div>
  )
}

function TasksTab() {
  const { volunteer } = useAdminState()
  const { act } = useAdmin()
  const [draft, setDraft] = useState<TaskDraft | null>(null)
  const [deleting, setDeleting] = useState<VolunteerTask | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onDelete(): Promise<void> {
    if (deleting === null) return
    setBusy(true)
    const message = await act({ action: 'delete_task', taskId: deleting.id }, 'Task deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AdButton onClick={() => setDraft({ ...BLANK_TASK })}>New task</AdButton>
      </div>
      {error !== null && <AdAlert message={error} />}
      {volunteer.tasks.length === 0 ? (
        <AdEmpty title="No tasks" body="Create the first volunteer task." />
      ) : (
        <AdTable label="Volunteer tasks">
          <thead>
            <tr>
              <AdTh>Task</AdTh>
              <AdTh>Details</AdTh>
              <AdTh>Status</AdTh>
              <AdTh>
                <span className="sr-only">Actions</span>
              </AdTh>
            </tr>
          </thead>
          <tbody>
            {volunteer.tasks.map((task) => (
              <tr key={task.id}>
                <AdTd>
                  <span className="ad-strong text-hues-text-strong">{task.title}</span>
                  {task.description !== '' && (
                    <span className="block text-hues-text-muted">{task.description}</span>
                  )}
                </AdTd>
                <AdTd>
                  {[task.duration, task.setting, task.physical].filter((part) => part !== '').join(' · ') || '—'}
                </AdTd>
                <AdTd>
                  <AdBadge tone={task.status === 'open' ? 'ok' : 'neutral'}>
                    {task.status === 'open' ? 'Open' : task.status}
                  </AdBadge>
                </AdTd>
                <AdTd>
                  <span className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setDraft(taskToDraft(task))}
                      className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(task)}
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
      {draft !== null && <TaskDialog draft={draft} onClose={() => setDraft(null)} />}
      <AdConfirmDialog
        open={deleting !== null}
        title="Delete this task?"
        body={`“${deleting?.title ?? ''}” goes away along with its times and signups. This cannot be undone.`}
        confirmLabel="Delete task"
        danger
        busy={busy}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}

export default function Page(): JSX.Element {
  const [tab, setTab] = useState<VolunteerTab>('times')
  const { volunteer } = useAdminState()
  const signupCount = Object.values(volunteer.signupsBySlot).reduce((sum, list) => sum + list.length, 0)

  return (
    <div className="space-y-6">
      <AdPageHeader
        eyebrow="Park dashboard"
        title="Volunteers"
        intro="What's coming up, who's signed up, and the tasks themselves — all in one place."
      />
      <AdTabs
        label="Volunteer lists"
        active={tab}
        onChange={(key) => setTab(key as VolunteerTab)}
        tabs={[
          { key: 'times', label: `Times (${volunteer.slots.length})` },
          { key: 'tasks', label: `Tasks (${volunteer.tasks.length})` },
        ]}
      />
      <AdCard>
        <div role="tabpanel">
          <p className="mb-4 text-hues-body-sm text-hues-text-muted">
            {signupCount} {plural(signupCount, 'signup')} across {volunteer.slots.length}{' '}
            {plural(volunteer.slots.length, 'time')}.
          </p>
          {tab === 'times' ? <TimesTab /> : <TasksTab />}
        </div>
      </AdCard>
    </div>
  )
}
