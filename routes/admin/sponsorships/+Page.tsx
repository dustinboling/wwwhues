import { useState } from 'react'
import type { FormEvent, JSX } from 'react'
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import {
  PRODUCTION_LABEL,
  PRODUCTION_STAGES,
  buildItemPayload,
  buildPaverOrderPayload,
  buildPaverSizePayload,
  buildSponsorOrderPayload,
  centsToDollars,
  fmtDateTime,
  itemStatusLabel,
  paverInterestLabel,
  plural,
  type ItemDraft,
  type PaverOrder,
  type PlayItem,
  type SizeDraft,
  type SponsorOrder,
} from '../../../content/admin'
import { formatPrice } from '../../../content/play'
import { useAdmin, useAdminState } from '../../../renderer/admin'
import {
  AdAlert,
  AdBadge,
  AdButton,
  adButtonClass,
  AdCard,
  AdCheckbox,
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
  type AdBadgeTone,
} from '../catalyst'

// Sponsorships: the catalog (items), reservations (sponsor orders +
// the plaques CSV), coming-soon interests, and pavers (sizes, orders,
// production, interests) — the Play board's sponsor half, whole.

type SponsorTab = 'items' | 'orders' | 'interests' | 'pavers'

const BLANK_ITEM: ItemDraft = {
  name: '',
  description: '',
  price: '',
  cap: '',
  includesPass: false,
  status: 'coming_soon',
  sort: '99',
}

const BLANK_SIZE: SizeDraft = { name: '', dimensions: '', price: '', fits: '', sort: '99' }

function itemToDraft(item: PlayItem): ItemDraft {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: centsToDollars(item.priceCents),
    cap: item.cap === null ? '' : String(item.cap),
    includesPass: item.includesPass,
    status: item.status,
    sort: String(item.sort),
  }
}

function ItemDialog({ draft, onClose }: { draft: ItemDraft; onClose: () => void }) {
  const { act } = useAdmin()
  const [form, setForm] = useState<ItemDraft>(draft)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = draft.id !== undefined
  const set = (patch: Partial<ItemDraft>) => setForm((prev) => ({ ...prev, ...patch }))

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (form.name.trim() === '') {
      setError('An item needs a name.')
      return
    }
    setBusy(true)
    const message = await act(
      editing
        ? { action: 'update_item', item: buildItemPayload(form) }
        : { action: 'create_item', item: buildItemPayload(form) },
      editing ? 'Item saved.' : 'Item created.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title={editing ? 'Edit item' : 'New item'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdTextField
          label="Name"
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
          required
        />
        <AdTextArea
          label="Description"
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
        <div className="grid gap-4 tablet:grid-cols-2">
          <AdTextField
            label="Price"
            inputMode="decimal"
            hint="Dollars — blank means no price shown."
            value={form.price}
            onChange={(event) => set({ price: event.target.value })}
          />
          <AdTextField
            label="Cap"
            inputMode="numeric"
            hint="Blank means uncapped."
            value={form.cap}
            onChange={(event) => set({ cap: event.target.value })}
          />
        </div>
        <div className="grid gap-4 tablet:grid-cols-2">
          <AdSelect
            label="Status"
            value={form.status}
            onChange={(event) => set({ status: event.target.value as ItemDraft['status'] })}
            options={[
              { value: 'active', label: 'Open' },
              { value: 'coming_soon', label: 'Coming soon' },
              { value: 'hidden', label: 'Hidden' },
            ]}
          />
          <AdTextField
            label="Sort order"
            inputMode="numeric"
            value={form.sort}
            onChange={(event) => set({ sort: event.target.value })}
          />
        </div>
        <AdCheckbox
          label="Includes a season pass"
          hint="Reservations ask for the pass holder's name."
          checked={form.includesPass}
          onChange={(event) => set({ includesPass: event.target.checked })}
        />
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            {editing ? 'Save item' : 'Create item'}
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function itemTone(status: string): AdBadgeTone {
  if (status === 'active') return 'ok'
  if (status === 'coming_soon') return 'info'
  return 'neutral'
}

function ItemsTab() {
  const { play } = useAdminState()
  const { act } = useAdmin()
  const [draft, setDraft] = useState<ItemDraft | null>(null)
  const [deleting, setDeleting] = useState<PlayItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onDelete(): Promise<void> {
    if (deleting === null) return
    setBusy(true)
    const message = await act({ action: 'delete_item', itemId: deleting.id }, 'Item deleted.')
    setBusy(false)
    if (message !== null) {
      setError(message)
      setDeleting(null)
      return
    }
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AdButton onClick={() => setDraft({ ...BLANK_ITEM })}>New item</AdButton>
      </div>
      {error !== null && <AdAlert message={error} />}
      {play.items.length === 0 ? (
        <AdEmpty title="No sponsorship items" body="Create the first thing visitors can sponsor." />
      ) : (
        <AdTable label="Sponsorship items">
          <thead>
            <tr>
              <AdTh>Item</AdTh>
              <AdTh numeric>Price</AdTh>
              <AdTh>Cap</AdTh>
              <AdTh>Status</AdTh>
              <AdTh>Pass</AdTh>
              <AdTh>
                <span className="sr-only">Actions</span>
              </AdTh>
            </tr>
          </thead>
          <tbody>
            {play.items.map((item) => (
              <tr key={item.id}>
                <AdTd>
                  <span className="ad-strong text-hues-text-strong">{item.name}</span>
                  {item.description !== '' && (
                    <span className="block text-hues-text-muted">{item.description}</span>
                  )}
                </AdTd>
                <AdTd numeric>{item.priceCents === null ? '—' : formatPrice(item.priceCents)}</AdTd>
                <AdTd numeric>{item.cap === null ? 'Uncapped' : item.cap}</AdTd>
                <AdTd>
                  <AdBadge tone={itemTone(item.status)}>{itemStatusLabel(item.status)}</AdBadge>
                </AdTd>
                <AdTd>{item.includesPass ? 'Yes' : 'No'}</AdTd>
                <AdTd>
                  <span className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setDraft(itemToDraft(item))}
                      className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(item)}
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
      {draft !== null && <ItemDialog draft={draft} onClose={() => setDraft(null)} />}
      <AdConfirmDialog
        open={deleting !== null}
        title="Delete this item?"
        body={`“${deleting?.name ?? ''}” goes away along with its orders and interests. This cannot be undone.`}
        confirmLabel="Delete item"
        danger
        busy={busy}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}

function OrderDialog({ order, onClose }: { order: SponsorOrder; onClose: () => void }) {
  const { act } = useAdmin()
  const [paid, setPaid] = useState(order.paid)
  const [assigned, setAssigned] = useState(order.assigned)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const message = await act(
      { action: 'update_sponsor_order', order: buildSponsorOrderPayload({ id: order.id, paid, assigned }) },
      'Reservation saved.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title="Edit reservation" description={order.plaqueText}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdCheckbox
          label="Paid"
          hint="Reservations start unpaid — Dusty arranges payment."
          checked={paid}
          onChange={(event) => setPaid(event.target.checked)}
        />
        <AdTextField
          label="Assigned"
          hint="Which bed, bench, or place this plaque belongs to."
          value={assigned}
          onChange={(event) => setAssigned(event.target.value)}
        />
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            Save reservation
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function OrdersTab() {
  const { play } = useAdminState()
  const { act } = useAdmin()
  const [editing, setEditing] = useState<SponsorOrder | null>(null)
  const [deleting, setDeleting] = useState<SponsorOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const itemName = new Map(play.items.map((item) => [item.id, item.name]))

  async function onDelete(): Promise<void> {
    if (deleting === null) return
    setBusy(true)
    const message = await act({ action: 'delete_sponsor_order', orderId: deleting.id }, 'Reservation deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-hues-body-sm text-hues-text-muted">
          Reservations, not payments — nothing has been charged until Dusty arranges it.
        </p>
        <a href="/api/admin/plaques.csv" className={adButtonClass('secondary')}>
          <ArrowDownTrayIcon aria-hidden="true" className="h-4 w-4" />
          Plaques CSV
        </a>
      </div>
      {error !== null && <AdAlert message={error} />}
      {play.sponsorOrders.length === 0 ? (
        <AdEmpty title="No reservations" body="Sponsorship reservations will land here." />
      ) : (
        <AdTable label="Sponsorship reservations">
          <thead>
            <tr>
              <AdTh>Item</AdTh>
              <AdTh>Plaque</AdTh>
              <AdTh>From</AdTh>
              <AdTh>Paid</AdTh>
              <AdTh>Assigned</AdTh>
              <AdTh>
                <span className="sr-only">Actions</span>
              </AdTh>
            </tr>
          </thead>
          <tbody>
            {play.sponsorOrders.map((order) => (
              <tr key={order.id}>
                <AdTd>{itemName.get(order.itemId) ?? order.itemId}</AdTd>
                <AdTd>
                  <span className="ad-strong text-hues-text-strong">{order.plaqueText}</span>
                  <span className="block text-hues-text-muted">{order.plaqueType}</span>
                  {order.passHolder !== '' && (
                    <span className="block text-hues-text-muted">Pass: {order.passHolder}</span>
                  )}
                </AdTd>
                <AdTd>
                  <span className="ad-break">{order.email}</span>
                  {order.phone !== '' && <span className="block text-hues-text-muted">{order.phone}</span>}
                </AdTd>
                <AdTd>
                  <AdBadge tone={order.paid ? 'ok' : 'warn'}>{order.paid ? 'Paid' : 'Unpaid'}</AdBadge>
                </AdTd>
                <AdTd>{order.assigned === '' ? '—' : order.assigned}</AdTd>
                <AdTd>
                  <span className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setEditing(order)}
                      className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(order)}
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
      {editing !== null && <OrderDialog order={editing} onClose={() => setEditing(null)} />}
      <AdConfirmDialog
        open={deleting !== null}
        title="Delete this reservation?"
        body="The reservation goes away. This cannot be undone."
        confirmLabel="Delete reservation"
        danger
        busy={busy}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}

function InterestsTab() {
  const { play } = useAdminState()
  const { act } = useAdmin()
  const [error, setError] = useState<string | null>(null)
  const itemName = new Map(play.items.map((item) => [item.id, item.name]))

  async function remove(id: string): Promise<void> {
    const message = await act({ action: 'delete_item_interest', interestId: id }, 'Interest removed.')
    if (message !== null) setError(message)
  }

  return (
    <div className="space-y-4">
      {error !== null && <AdAlert message={error} />}
      {play.itemInterest.length === 0 ? (
        <AdEmpty title="No interests" body="Coming-soon signup lists will land here." />
      ) : (
        <AdTable label="Sponsorship interests">
          <thead>
            <tr>
              <AdTh>Item</AdTh>
              <AdTh>Name</AdTh>
              <AdTh>Email</AdTh>
              <AdTh>Since</AdTh>
              <AdTh>
                <span className="sr-only">Actions</span>
              </AdTh>
            </tr>
          </thead>
          <tbody>
            {play.itemInterest.map((interest) => (
              <tr key={interest.id}>
                <AdTd>{itemName.get(interest.itemId) ?? interest.itemId}</AdTd>
                <AdTd>{interest.name}</AdTd>
                <AdTd>
                  <span className="ad-break">{interest.email}</span>
                </AdTd>
                <AdTd>{fmtDateTime(interest.createdAt)}</AdTd>
                <AdTd>
                  <button
                    type="button"
                    onClick={() => void remove(interest.id)}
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
  )
}

function SizeDialog({ draft, onClose }: { draft: SizeDraft; onClose: () => void }) {
  const { act } = useAdmin()
  const [form, setForm] = useState<SizeDraft>(draft)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = draft.id !== undefined
  const set = (patch: Partial<SizeDraft>) => setForm((prev) => ({ ...prev, ...patch }))

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (form.name.trim() === '') {
      setError('A size needs a name.')
      return
    }
    setBusy(true)
    const message = await act(
      editing
        ? { action: 'update_paver_size', size: buildPaverSizePayload(form) }
        : { action: 'create_paver_size', size: buildPaverSizePayload(form) },
      editing ? 'Size saved.' : 'Size created.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title={editing ? 'Edit paver size' : 'New paver size'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdTextField
          label="Name"
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
          required
        />
        <div className="grid gap-4 tablet:grid-cols-2">
          <AdTextField
            label="Dimensions"
            hint="e.g. 12 × 12 in."
            value={form.dimensions}
            onChange={(event) => set({ dimensions: event.target.value })}
          />
          <AdTextField
            label="Price"
            inputMode="decimal"
            hint="Dollars."
            value={form.price}
            onChange={(event) => set({ price: event.target.value })}
          />
        </div>
        <div className="grid gap-4 tablet:grid-cols-2">
          <AdTextField
            label="Fits"
            hint="What goes on it — hand print, foot print, text."
            value={form.fits}
            onChange={(event) => set({ fits: event.target.value })}
          />
          <AdTextField
            label="Sort order"
            inputMode="numeric"
            value={form.sort}
            onChange={(event) => set({ sort: event.target.value })}
          />
        </div>
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            {editing ? 'Save size' : 'Create size'}
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function PaverOrderDialog({ order, onClose }: { order: PaverOrder; onClose: () => void }) {
  const { act } = useAdmin()
  const [paid, setPaid] = useState(order.paid)
  const [productionStatus, setProductionStatus] = useState(order.productionStatus)
  const [location, setLocation] = useState(order.location)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const message = await act(
      {
        action: 'update_paver_order',
        order: buildPaverOrderPayload({ id: order.id, paid, productionStatus, location }),
      },
      'Paver order saved.',
    )
    setBusy(false)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <AdDialog open onClose={onClose} title="Edit paver order" description={order.printName}>
      <form onSubmit={onSubmit} className="space-y-4">
        <AdCheckbox label="Paid" checked={paid} onChange={(event) => setPaid(event.target.checked)} />
        <AdSelect
          label="Production"
          value={productionStatus}
          onChange={(event) => setProductionStatus(event.target.value)}
          options={PRODUCTION_STAGES.map((stage) => ({
            value: stage,
            label: PRODUCTION_LABEL[stage] ?? stage,
          }))}
        />
        <AdTextField
          label="Location"
          hint="Where the paver sits in the path."
          value={location}
          onChange={(event) => setLocation(event.target.value)}
        />
        {error !== null && <AdAlert message={error} />}
        <div className="flex justify-end gap-3">
          <AdButton variant="secondary" type="button" onClick={onClose}>
            Cancel
          </AdButton>
          <AdButton type="submit" loading={busy}>
            Save order
          </AdButton>
        </div>
      </form>
    </AdDialog>
  )
}

function PaversTab() {
  const { play } = useAdminState()
  const { act } = useAdmin()
  const [sizeDraft, setSizeDraft] = useState<SizeDraft | null>(null)
  const [deletingSize, setDeletingSize] = useState<string | null>(null)
  const [editingOrder, setEditingOrder] = useState<PaverOrder | null>(null)
  const [deletingOrder, setDeletingOrder] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sizeName = new Map(play.paverSizes.map((size) => [size.id, size.name]))

  async function deleteSize(): Promise<void> {
    if (deletingSize === null) return
    setBusy(true)
    const message = await act({ action: 'delete_paver_size', sizeId: deletingSize }, 'Size deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeletingSize(null)
  }

  async function deleteOrder(): Promise<void> {
    if (deletingOrder === null) return
    setBusy(true)
    const message = await act({ action: 'delete_paver_order', orderId: deletingOrder }, 'Order deleted.')
    setBusy(false)
    if (message !== null) setError(message)
    setDeletingOrder(null)
  }

  async function removeInterest(id: string): Promise<void> {
    const message = await act({ action: 'delete_paver_interest', interestId: id }, 'Interest removed.')
    if (message !== null) setError(message)
  }

  return (
    <div className="space-y-6">
      {error !== null && <AdAlert message={error} />}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="ad-title text-hues-text-strong">Sizes</h2>
          <AdButton onClick={() => setSizeDraft({ ...BLANK_SIZE })}>New size</AdButton>
        </div>
        {play.paverSizes.length === 0 ? (
          <AdEmpty title="No paver sizes" body="Add the sizes visitors can order." />
        ) : (
          <AdTable label="Paver sizes">
            <thead>
              <tr>
                <AdTh>Size</AdTh>
                <AdTh numeric>Price</AdTh>
                <AdTh>Fits</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {play.paverSizes.map((size) => (
                <tr key={size.id}>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{size.name}</span>
                    {size.dimensions !== '' && (
                      <span className="block text-hues-text-muted">{size.dimensions}</span>
                    )}
                  </AdTd>
                  <AdTd numeric>{formatPrice(size.priceCents)}</AdTd>
                  <AdTd>{size.fits === '' ? '—' : size.fits}</AdTd>
                  <AdTd>
                    <span className="flex gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSizeDraft({
                            id: size.id,
                            name: size.name,
                            dimensions: size.dimensions,
                            price: centsToDollars(size.priceCents),
                            fits: size.fits,
                            sort: String(size.sort),
                          })
                        }
                        className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSize(size.id)}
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

      <div className="space-y-3">
        <h2 className="ad-title text-hues-text-strong">
          Orders ({play.paverOrders.length} {plural(play.paverOrders.length, 'order')})
        </h2>
        {play.paverOrders.length === 0 ? (
          <AdEmpty title="No paver orders" body="Paver reservations will land here." />
        ) : (
          <AdTable label="Paver orders">
            <thead>
              <tr>
                <AdTh>Size</AdTh>
                <AdTh>Paver</AdTh>
                <AdTh>Contact</AdTh>
                <AdTh>Production</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {play.paverOrders.map((order) => (
                <tr key={order.id}>
                  <AdTd>{sizeName.get(order.sizeId) ?? order.sizeId}</AdTd>
                  <AdTd>
                    <span className="ad-strong text-hues-text-strong">{order.printName}</span>
                    <span className="block text-hues-text-muted">{order.choice}</span>
                    {order.printDate !== '' && (
                      <span className="block text-hues-text-muted">{order.printDate}</span>
                    )}
                  </AdTd>
                  <AdTd>
                    <span>{order.contactName}</span>
                    <span className="ad-break block text-hues-text-muted">{order.email}</span>
                  </AdTd>
                  <AdTd>
                    <AdBadge tone={order.paid ? 'ok' : 'warn'}>{order.paid ? 'Paid' : 'Unpaid'}</AdBadge>{' '}
                    <span className="text-hues-text-muted">
                      {PRODUCTION_LABEL[order.productionStatus] ?? order.productionStatus}
                    </span>
                    {order.location !== '' && (
                      <span className="block text-hues-text-muted">{order.location}</span>
                    )}
                  </AdTd>
                  <AdTd>
                    <span className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setEditingOrder(order)}
                        className="cursor-pointer text-hues-link hover:text-hues-link-hover hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingOrder(order.id)}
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

      <div className="space-y-3">
        <h2 className="ad-title text-hues-text-strong">
          Interests ({play.paverInterest.length} {plural(play.paverInterest.length, 'signup')})
        </h2>
        {play.paverInterest.length === 0 ? (
          <AdEmpty title="No paver interests" body="Paver interest signups will land here." />
        ) : (
          <AdTable label="Paver interests">
            <thead>
              <tr>
                <AdTh>Name</AdTh>
                <AdTh>Email</AdTh>
                <AdTh>Interested in</AdTh>
                <AdTh>
                  <span className="sr-only">Actions</span>
                </AdTh>
              </tr>
            </thead>
            <tbody>
              {play.paverInterest.map((interest) => (
                <tr key={interest.id}>
                  <AdTd>{interest.name}</AdTd>
                  <AdTd>
                    <span className="ad-break">{interest.email}</span>
                  </AdTd>
                  <AdTd>{paverInterestLabel(interest.interest)}</AdTd>
                  <AdTd>
                    <button
                      type="button"
                      onClick={() => void removeInterest(interest.id)}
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

      {sizeDraft !== null && <SizeDialog draft={sizeDraft} onClose={() => setSizeDraft(null)} />}
      {editingOrder !== null && <PaverOrderDialog order={editingOrder} onClose={() => setEditingOrder(null)} />}
      <AdConfirmDialog
        open={deletingSize !== null}
        title="Delete this size?"
        body="The size goes away. Orders already placed keep their size reference. This cannot be undone."
        confirmLabel="Delete size"
        danger
        busy={busy}
        onConfirm={() => void deleteSize()}
        onClose={() => setDeletingSize(null)}
      />
      <AdConfirmDialog
        open={deletingOrder !== null}
        title="Delete this paver order?"
        body="The order goes away. This cannot be undone."
        confirmLabel="Delete order"
        danger
        busy={busy}
        onConfirm={() => void deleteOrder()}
        onClose={() => setDeletingOrder(null)}
      />
    </div>
  )
}

export default function Page(): JSX.Element {
  const [tab, setTab] = useState<SponsorTab>('items')
  const { play } = useAdminState()

  return (
    <div className="space-y-6">
      <AdPageHeader
        eyebrow="Park dashboard"
        title="Sponsorships"
        intro="Items, their reservations and plaques, coming-soon interests, and pavers."
      />
      <AdTabs
        label="Sponsorship lists"
        active={tab}
        onChange={(key) => setTab(key as SponsorTab)}
        tabs={[
          { key: 'items', label: `Items (${play.items.length})` },
          { key: 'orders', label: `Reservations (${play.sponsorOrders.length})` },
          { key: 'interests', label: `Interests (${play.itemInterest.length})` },
          { key: 'pavers', label: 'Pavers' },
        ]}
      />
      <AdCard>
        <div role="tabpanel">
          {tab === 'items' && <ItemsTab />}
          {tab === 'orders' && <OrdersTab />}
          {tab === 'interests' && <InterestsTab />}
          {tab === 'pavers' && <PaversTab />}
        </div>
      </AdCard>
    </div>
  )
}
