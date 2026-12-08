/* eslint-disable hues/no-raw-hex, hues/no-raw-px -- email artifact: the Print Edition
   confirmation palette and inline pixel layout are fixed HTML, byte-identical
   to the live boards; email clients cannot use token variables. */
// Notification + confirmation mail for the unified SiteBoard.
//
// Same Print Edition voice the play and volunteer boards sent: a plain
// scannable notification to the park, and a designed confirmation to
// the visitor who submitted the form. Sending is fire-and-forget — a
// missing key or a provider error is logged, never a failed submit.

export const NOTIFY_FROM = 'Hues Floral Park <hello@hues.flowers>'
export const REPLY_TO = 'hello@hues.flowers'
export const ADMIN_URL = 'https://hues.flowers/admin'
export const GATHER_IMG = 'https://hues.flowers/email/email-header-gather.jpg'
export const GIVE_IMG = 'https://hues.flowers/email/email-header-give.jpg'
export const VOLUNTEER_IMG = 'https://hues.flowers/email/email-header-volunteer.jpg'
export const TRIO_ALT_GATHER =
  'A painting of Dusty, Hue the white rabbit, and Cocoa the brown rabbit at a picnic table under string lights at dusk, with a jar of dahlias on the table'
export const TRIO_ALT_GIVE =
  'A painting of Dusty, Hue the white rabbit, and Cocoa the brown rabbit standing beside a small blank wooden plaque at the end of a dahlia bed'
export const TRIO_ALT_VOLUNTEER =
  'A painting of Dusty, Hue the white rabbit, and Cocoa the brown rabbit waving beside a freshly planted flower bed with tools and a bucket of dahlias'

export function formatCents(cents: unknown): string {
  if (typeof cents !== 'number') return ''
  return `$${(cents / 100).toFixed(2)}`
}

export function formatSlotTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export interface ConfirmationParts {
  image: string
  imageAlt: string
  heading: string
  intro: string[]
  details: Array<[string, string]>
  closing: string[]
}

export function confirmationText(p: ConfirmationParts): string {
  const lines: string[] = [p.heading, '']
  lines.push(...p.intro)
  if (p.details.length) {
    lines.push('')
    for (const [k, v] of p.details) lines.push(`${k}: ${v}`)
  }
  lines.push('', ...p.closing, '', 'Hues Floral Park, A little world apart.')
  return lines.join('\n')
}

export function confirmationHtml(p: ConfirmationParts): string {
  const serif = "Georgia, 'Times New Roman', serif"
  const para = (t: string) =>
    `<tr><td style="padding:12px 36px 0 36px;font-family:${serif};font-size:16px;line-height:1.65;color:#2E4438;">${esc(t)}</td></tr>`
  const detailRows = p.details
    .map(
      ([k, v]) =>
        `<tr><td style="padding:5px 0;font-family:${serif};font-size:15px;color:#55644F;white-space:nowrap;vertical-align:top;">${esc(k)}</td><td style="padding:5px 0 5px 16px;font-family:${serif};font-size:15px;color:#23362B;">${esc(v)}</td></tr>`,
    )
    .join('')
  return [
    '<!DOCTYPE html>',
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(p.heading)}</title></head>`,
    '<body style="margin:0;padding:0;background-color:#EFE7CE;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFE7CE;"><tr><td align="center" style="padding:24px 12px;">',
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background-color:#F7F1DE;border:1px solid #B08D37;">',
    `<tr><td style="padding:0;"><img src="${p.image}" width="600" alt="${esc(p.imageAlt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>`,
    `<tr><td style="padding:26px 36px 4px 36px;font-family:${serif};font-size:26px;line-height:1.3;color:#23362B;">${esc(p.heading)}</td></tr>`,
    '<tr><td style="padding:10px 36px 2px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:2px dashed #B08D37;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>',
    ...p.intro.map(para),
    ...(p.details.length
      ? [
          '<tr><td style="padding:18px 36px 4px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFFDF4;border:1px solid #B08D37;"><tr><td style="padding:14px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">',
          detailRows,
          '</table></td></tr></table></td></tr>',
        ]
      : []),
    ...p.closing.map(para),
    `<tr><td style="padding:22px 36px 6px 36px;font-family:${serif};font-size:17px;font-style:italic;color:#23362B;">Hues Floral Park, A little world apart.</td></tr>`,
    `<tr><td style="padding:0 36px 28px 36px;font-family:${serif};font-size:13px;line-height:1.5;color:#55644F;">Hues Floral Park · 93485 River Road, Junction City, Oregon · hues.flowers</td></tr>`,
    '</table></td></tr></table></body></html>',
  ].join('')
}

export interface MailArgs {
  to: string
  subject: string
  text: string
  html?: string
  replyTo?: string
}

/**
 * One Resend send. Never throws and never fails the visitor's
 * submission: a missing API key or a provider error just gets logged.
 */
export async function sendResendMail(
  apiKey: string | undefined,
  args: MailArgs,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!apiKey) {
    console.log(`mail skipped (not configured): ${args.subject}`)
    return
  }
  try {
    const payload: Record<string, unknown> = {
      from: NOTIFY_FROM,
      to: [args.to],
      subject: args.subject,
      text: args.text,
    }
    if (args.html) payload.html = args.html
    if (args.replyTo) payload.reply_to = args.replyTo
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      console.error(`mail failed: ${args.subject}: Resend ${res.status}: ${await res.text()}`)
      return
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string }
    console.log(`mail sent: ${args.subject} -> ${args.to}${data.id ? ` (id ${data.id})` : ''}`)
  } catch (err) {
    console.error(`mail failed: ${args.subject}:`, err)
  }
}
