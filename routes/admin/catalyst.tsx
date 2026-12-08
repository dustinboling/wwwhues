// Catalyst-pattern primitives for the /admin dashboard (Part 2).
//
// The licensed Tailwind Plus Catalyst kit is not vendored in this repo,
// so the admin carries its own small Catalyst-equivalent kit here: the
// same ingredients (Tailwind v4 utilities, HeadlessUI behavior, Heroicons)
// in the same application-layout idiom, every value a @hues token via
// the hues utilities (admin.css). No @hues/ui visual components are used
// inside the admin — this file is the admin's whole visual language.

import { useId } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'

/* ---------------- buttons ---------------- */

export type AdButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

const AD_BUTTON_BASE =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-hues-full text-hues-body-sm ad-strong transition-colors disabled:cursor-not-allowed disabled:opacity-50'

const AD_BUTTON_VARIANT: Record<AdButtonVariant, string> = {
  primary: 'bg-hues-deep px-5 py-2 text-hues-on-deep hover:bg-hues-text',
  secondary:
    'border border-hues-line-strong bg-hues-surface px-5 py-2 text-hues-text-strong hover:bg-hues-bg-recessed',
  danger: 'bg-hues-destructive px-5 py-2 text-hues-on-brick hover:brightness-110',
  ghost: 'px-3 py-2 text-hues-link hover:text-hues-link-hover hover:underline',
}

/** Shared button classes — anchors (downloads, fallbacks) dress as buttons without click-handler nav. */
export function adButtonClass(variant: AdButtonVariant = 'primary', extra = ''): string {
  return `${AD_BUTTON_BASE} ${AD_BUTTON_VARIANT[variant]}${extra === '' ? '' : ` ${extra}`}`
}

interface AdButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AdButtonVariant
  loading?: boolean
}

export function AdButton({ variant = 'primary', loading = false, disabled, children, ...rest }: AdButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={adButtonClass(variant, typeof rest.className === 'string' ? rest.className : '')}
    >
      {loading && <AdSpinner label={null} />}
      {children}
    </button>
  )
}

/* ---------------- fields ---------------- */

interface AdFieldShellProps {
  label: string
  htmlFor: string
  required?: boolean
  hint?: string
  hintId: string
  error?: string | null
  errorId: string
  children: ReactNode
}

function hasFieldError(error: string | null | undefined): boolean {
  return error !== null && error !== undefined && error !== ''
}

/** Hint id plus, when an error shows, the error id — for the control's aria-describedby. */
function fieldDescribedBy(
  hint: string | undefined,
  hintId: string,
  error: string | null | undefined,
  errorId: string,
): string | undefined {
  const ids = [hint !== undefined ? hintId : null, hasFieldError(error) ? errorId : null].filter(
    (id): id is string => id !== null,
  )
  return ids.length === 0 ? undefined : ids.join(' ')
}

function AdFieldShell({ label, htmlFor, required = false, hint, hintId, error, errorId, children }: AdFieldShellProps) {
  return (
    <div>
      <label htmlFor={htmlFor} className="ad-label mb-1 block text-hues-text-strong">
        {label}
        {required && (
          <span aria-hidden="true" className="text-hues-state-error">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint !== undefined && (
        <p id={hintId} className="mt-1 text-hues-body-sm text-hues-text-faint">
          {hint}
        </p>
      )}
      {hasFieldError(error) && (
        <p id={errorId} role="alert" className="mt-1 text-hues-body-sm text-hues-state-error">
          {error}
        </p>
      )}
    </div>
  )
}

const AD_INPUT =
  'block w-full rounded-hues-md border border-hues-border-field bg-hues-surface px-3 py-2 text-hues-body text-hues-text placeholder:text-hues-text-faint'

interface AdTextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  fieldError?: string | null
}

export function AdTextField({ label, hint, fieldError, id, required, ...rest }: AdTextFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = useId()
  const errorId = useId()
  return (
    <AdFieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      hint={hint}
      hintId={hintId}
      error={fieldError}
      errorId={errorId}
    >
      <input
        {...rest}
        id={fieldId}
        required={required}
        aria-invalid={hasFieldError(fieldError)}
        aria-describedby={fieldDescribedBy(hint, hintId, fieldError, errorId)}
        className={AD_INPUT}
      />
    </AdFieldShell>
  )
}

interface AdTextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  fieldError?: string | null
}

export function AdTextArea({ label, hint, fieldError, id, required, rows = 3, ...rest }: AdTextAreaProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = useId()
  const errorId = useId()
  return (
    <AdFieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      hint={hint}
      hintId={hintId}
      error={fieldError}
      errorId={errorId}
    >
      <textarea
        {...rest}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={hasFieldError(fieldError)}
        aria-describedby={fieldDescribedBy(hint, hintId, fieldError, errorId)}
        className={AD_INPUT}
      />
    </AdFieldShell>
  )
}

interface AdSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  hint?: string
  fieldError?: string | null
  options: Array<{ value: string; label: string }>
}

export function AdSelect({ label, hint, fieldError, options, id, required, ...rest }: AdSelectProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = useId()
  const errorId = useId()
  return (
    <AdFieldShell
      label={label}
      htmlFor={fieldId}
      required={required}
      hint={hint}
      hintId={hintId}
      error={fieldError}
      errorId={errorId}
    >
      <select
        {...rest}
        id={fieldId}
        required={required}
        aria-invalid={hasFieldError(fieldError)}
        aria-describedby={fieldDescribedBy(hint, hintId, fieldError, errorId)}
        className={AD_INPUT}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </AdFieldShell>
  )
}

interface AdCheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
}

export function AdCheckbox({ label, hint, id, ...rest }: AdCheckboxProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <div className="flex items-start gap-2">
      <input
        {...rest}
        id={fieldId}
        type="checkbox"
        className="mt-1 h-4 w-4 shrink-0 accent-hues-accent-leaf"
      />
      <div>
        <label htmlFor={fieldId} className="ad-label text-hues-text-strong">
          {label}
        </label>
        {hint !== undefined && <p className="text-hues-body-sm text-hues-text-faint">{hint}</p>}
      </div>
    </div>
  )
}

/* ---------------- feedback ---------------- */

export function AdAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-hues-md bg-hues-state-error-tint px-4 py-3 text-hues-body-sm text-hues-state-error">
      {message}
    </div>
  )
}

export function AdNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-4 rounded-hues-md bg-hues-state-success-tint px-4 py-3 text-hues-body-sm text-hues-state-success"
    >
      <span>{message}</span>
      <button type="button" onClick={onDismiss} className="cursor-pointer underline">
        Dismiss
      </button>
    </div>
  )
}

export function AdSpinner({ label }: { label: string | null }) {
  return (
    <span className="inline-flex items-center gap-2" role={label === null ? undefined : 'status'}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 animate-spin">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <path d="M14.5 8a6.5 6.5 0 0 0-6.5-6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {label !== null && <span>{label}</span>}
    </span>
  )
}

/* ---------------- cards, badges, stats ---------------- */

export function AdCard({ children, labelledBy }: { children: ReactNode; labelledBy?: string }) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="rounded-hues-lg border border-hues-line bg-hues-surface p-5 shadow-hues-card tablet:p-6"
    >
      {children}
    </section>
  )
}

export type AdBadgeTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral'

const AD_BADGE_TONE: Record<AdBadgeTone, string> = {
  ok: 'bg-hues-state-success-tint text-hues-state-success',
  warn: 'bg-hues-state-warning-tint text-hues-state-warning',
  danger: 'bg-hues-state-error-tint text-hues-state-error',
  info: 'bg-hues-state-info-tint text-hues-state-info',
  neutral: 'bg-hues-bg-recessed text-hues-text-muted',
}

export function AdBadge({ tone, children }: { tone: AdBadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-hues-full px-2 py-0.5 text-hues-body-sm ad-strong ${AD_BADGE_TONE[tone]}`}
    >
      {children}
    </span>
  )
}

export function AdEmpty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-hues-md bg-hues-bg-recessed px-5 py-8 text-center">
      <p className="ad-title text-hues-text-strong">{title}</p>
      <p className="mt-1 text-hues-body-sm text-hues-text-muted">{body}</p>
      {action !== undefined && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

/* ---------------- tables ---------------- */

export function AdTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-hues-md border border-hues-line">
      <table className="w-full border-collapse text-left text-hues-body-sm">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  )
}

export function AdTh({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={`ad-label border-b border-hues-line bg-hues-bg-recessed px-3 py-2 text-hues-text-muted ${numeric ? 'text-right' : 'text-left'}`}
    >
      {children}
    </th>
  )
}

export function AdTd({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return (
    <td
      className={`border-b border-hues-line px-3 py-2 align-top text-hues-text last:border-b-0 ${numeric ? 'text-right ad-tnum' : ''}`}
    >
      {children}
    </td>
  )
}

/* ---------------- dialogs ---------------- */

interface AdDialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
}

export function AdDialog({ open, onClose, title, description, children }: AdDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  return (
    <Dialog open={open} onClose={onClose} aria-labelledby={titleId} aria-describedby={description === undefined ? undefined : descriptionId} className="relative z-50">
      <DialogBackdrop
        transition
        className="ad-overlay fixed inset-0 bg-hues-deep/60 transition duration-200 data-[closed]:opacity-0"
      />
      <div className="fixed inset-0 flex items-end justify-center p-4 tablet:items-center">
        <DialogPanel
          transition
          className="ad-panel w-full max-w-lg rounded-hues-xl bg-hues-surface p-6 shadow-hues-dialog transition duration-200 data-[closed]:translate-y-2 data-[closed]:opacity-0"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogTitle id={titleId} className="ad-title text-hues-text-strong">
                {title}
              </DialogTitle>
              {description !== undefined && (
                <Description id={descriptionId} className="mt-1 text-hues-body-sm text-hues-text-muted">
                  {description}
                </Description>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="cursor-pointer rounded-hues-full p-1 text-hues-text-muted hover:bg-hues-bg-recessed hover:text-hues-text-strong"
            >
              <XMarkIcon aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-4">{children}</div>
        </DialogPanel>
      </div>
    </Dialog>
  )
}

interface AdConfirmDialogProps {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onClose: () => void
}

export function AdConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger = false,
  busy = false,
  error = null,
  onConfirm,
  onClose,
}: AdConfirmDialogProps) {
  return (
    <AdDialog open={open} onClose={onClose} title={title}>
      <p className="text-hues-body-sm text-hues-text">{body}</p>
      {error !== null && error !== '' && (
        <div className="mt-3">
          <AdAlert message={error} />
        </div>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <AdButton variant="secondary" onClick={onClose}>
          Keep it
        </AdButton>
        <AdButton variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>
          {confirmLabel}
        </AdButton>
      </div>
    </AdDialog>
  )
}

/* ---------------- sub-tabs ---------------- */

export interface AdTab {
  key: string
  label: string
}

export function AdTabs({ tabs, active, onChange, label }: { tabs: Array<AdTab>; active: string; onChange: (key: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const selected = tab.key === active
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.key)}
            className={`cursor-pointer rounded-hues-full px-4 py-1.5 text-hues-body-sm ad-strong transition-colors ${
              selected
                ? 'bg-hues-deep text-hues-on-deep'
                : 'bg-hues-bg-recessed text-hues-text-muted hover:text-hues-text-strong'
            }`}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- page header ---------------- */

export function AdPageHeader({ eyebrow, title, intro, actions }: { eyebrow: string; title: string; intro: string; actions?: ReactNode }) {
  const titleId = useId()
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="ad-eyebrow text-hues-text-faint">{eyebrow}</p>
        <h1 id={titleId} className="ad-h1 mt-1 text-hues-text-strong">
          {title}
        </h1>
        <p className="mt-1 text-hues-body text-hues-text-muted">{intro}</p>
      </div>
      {actions !== undefined && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  )
}
