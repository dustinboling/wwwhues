// Shared auth + validation helpers for the unified SiteBoard.
//
// The four retired backend workers each carried a copy of these; the
// single database carries one. Semantics are unchanged from the live
// boards (same hashes, same token shapes, same normalizers), so every
// public contract the SPA serves stays byte-identical.

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

export function randomHex(bytes: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex) as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    key,
    256,
  )
  return toHex(bits)
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return toHex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)))
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

/** One admin session for the whole dashboard: 30 days, HMAC-signed. */
export const ADMIN_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export async function createAdminToken(secret: string): Promise<string> {
  const exp = Date.now() + ADMIN_SESSION_TTL_MS
  const sig = await hmacHex(secret, `admin:${exp}`)
  return `${exp}.${sig}`
}

export async function verifyAdminToken(
  secret: string | null,
  token: string | null,
): Promise<boolean> {
  if (!secret || !token) return false
  const [expStr, sig] = token.split('.')
  const exp = Number(expStr)
  if (!exp || Number.isNaN(exp) || exp < Date.now() || !sig) return false
  return timingSafeEqual(await hmacHex(secret, `admin:${exp}`), sig)
}

/*
  Voter session token: voterId.exp.sig. Normal sessions sign
  `voter:<id>:<exp>` (30-day TTL); preview sessions sign
  `voter-preview:<id>:<exp>` (24-hour TTL) so a verified token also
  tells us whether it is a preview session — the string shape is the
  same, only the signed message differs.
*/
export const VOTER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000
export const PREVIEW_LINK_TTL_MS = 48 * 60 * 60 * 1000
export const PREVIEW_PHONE = '+10000000001'

export async function createVoterToken(
  secret: string,
  voterId: string,
  preview = false,
): Promise<string> {
  const exp = Date.now() + (preview ? PREVIEW_TTL_MS : VOTER_SESSION_TTL_MS)
  const sig = await hmacHex(secret, `${preview ? 'voter-preview' : 'voter'}:${voterId}:${exp}`)
  return `${voterId}.${exp}.${sig}`
}

export async function verifyVoterToken(
  secret: string | null,
  token: string | null,
): Promise<{ id: string; preview: boolean } | null> {
  if (!secret || !token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [voterId, expStr, sig] = parts
  const exp = Number(expStr)
  if (!exp || Number.isNaN(exp) || exp < Date.now() || !sig || !voterId) return null
  for (const preview of [false, true]) {
    const expected = await hmacHex(
      secret,
      `${preview ? 'voter-preview' : 'voter'}:${voterId}:${exp}`,
    )
    if (timingSafeEqual(expected, sig)) return { id: voterId, preview }
  }
  return null
}

/** Visitor account sessions: opaque tokens, 90 days, revocable. */
export const VISITOR_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`
}

/** Trimmed string or '' (form-field reader used by every write path). */
export function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A phone is a phone: the same US normalizer every board used. */
export function normalizeUSPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  let ten = ''
  if (digits.length === 10) ten = digits
  else if (digits.length === 11 && digits.startsWith('1')) ten = digits.slice(1)
  else return null
  if (!/^[2-9]\d{9}$/.test(ten)) return null
  return `+1${ten}`
}

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  if (email.length > 254) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return email
}
