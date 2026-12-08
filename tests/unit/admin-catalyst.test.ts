import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AdSelect, AdTextArea, AdTextField } from '../../routes/admin/catalyst'

// Admin field-kit wiring + purge flow (Part 2 kickback leftovers):
// every control rendered through AdFieldShell names its hint id in
// aria-describedby, plus the error id when an error shows (error
// keeps role="alert" and aria-invalid); a successful This-or-That
// purge clears a stale error from an earlier failed attempt.
// Rendered with react-dom/server (the app suite is node-only, .ts).

function controlTag(markup: string, tag: 'input' | 'textarea' | 'select'): string {
  const match = markup.match(new RegExp(`<${tag}[^>]*>`))
  if (match === null) throw new Error(`no <${tag}> in: ${markup}`)
  return match[0]
}

function attr(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`))
  return match === null ? null : match[1]
}

interface Paragraph {
  id: string
  tag: string
  text: string
}

function paragraphs(markup: string): Paragraph[] {
  const found: Paragraph[] = []
  for (const match of markup.matchAll(/<p ([^>]*)>([^<]*)<\/p>/g)) {
    const id = match[1].match(/id="([^"]+)"/)?.[1]
    if (id !== undefined) found.push({ id, tag: match[1], text: match[2] })
  }
  return found
}

function hintPara(markup: string): Paragraph | undefined {
  return paragraphs(markup).find((para) => para.tag.includes('text-hues-text-faint'))
}

function errorPara(markup: string): Paragraph | undefined {
  return paragraphs(markup).find((para) => para.tag.includes('role="alert"'))
}

describe('AdFieldShell aria-describedby wiring', () => {
  it('names the hint id on a text field, with no error id when clean', () => {
    const markup = renderToStaticMarkup(
      createElement(AdTextField, { label: 'Price', hint: 'Dollars, blank means unset.' }),
    )
    const hint = hintPara(markup)
    expect(hint?.text).toBe('Dollars, blank means unset.')
    expect(attr(controlTag(markup, 'input'), 'aria-describedby')).toBe(hint?.id)
    expect(errorPara(markup)).toBeUndefined()
    expect(attr(controlTag(markup, 'input'), 'aria-invalid')).toBe('false')
  })

  it('names hint + error ids on a text field, keeping the alert wiring', () => {
    const markup = renderToStaticMarkup(
      createElement(AdTextField, {
        label: 'Price',
        hint: 'Dollars, blank means unset.',
        fieldError: 'Enter a number.',
      }),
    )
    const hint = hintPara(markup)
    const error = errorPara(markup)
    expect(error?.text).toBe('Enter a number.')
    expect(attr(controlTag(markup, 'input'), 'aria-describedby')).toBe(`${hint?.id} ${error?.id}`)
    expect(attr(controlTag(markup, 'input'), 'aria-invalid')).toBe('true')
  })

  it('omits aria-describedby on a text field with neither hint nor error', () => {
    const markup = renderToStaticMarkup(createElement(AdTextField, { label: 'Price' }))
    expect(attr(controlTag(markup, 'input'), 'aria-describedby')).toBeNull()
    expect(attr(controlTag(markup, 'input'), 'aria-invalid')).toBe('false')
  })

  it('wires textarea the same way', () => {
    const markup = renderToStaticMarkup(
      createElement(AdTextArea, {
        label: 'Notes',
        hint: 'Shown to the crew.',
        fieldError: 'Too long.',
      }),
    )
    const hint = hintPara(markup)
    const error = errorPara(markup)
    expect(attr(controlTag(markup, 'textarea'), 'aria-describedby')).toBe(`${hint?.id} ${error?.id}`)
    expect(attr(controlTag(markup, 'textarea'), 'aria-invalid')).toBe('true')
  })

  it('wires select hint and error ids too', () => {
    const options = [{ value: 'open', label: 'Open' }]
    const withHint = renderToStaticMarkup(
      createElement(AdSelect, { label: 'Status', hint: 'Who can see it.', options }),
    )
    expect(attr(controlTag(withHint, 'select'), 'aria-describedby')).toBe(hintPara(withHint)?.id)
    expect(attr(controlTag(withHint, 'select'), 'aria-invalid')).toBe('false')

    const withError = renderToStaticMarkup(
      createElement(AdSelect, {
        label: 'Status',
        hint: 'Who can see it.',
        fieldError: 'Pick one.',
        options,
      }),
    )
    const hint = hintPara(withError)
    const error = errorPara(withError)
    expect(attr(controlTag(withError, 'select'), 'aria-describedby')).toBe(`${hint?.id} ${error?.id}`)
    expect(attr(controlTag(withError, 'select'), 'aria-invalid')).toBe('true')
  })
})

describe('This or That purge flow', () => {
  // BoardCard is not exported and needs live admin context, so this
  // pins the behavior at the render site (routes source), like the
  // form-error role guards: dialog closes on success (PR #191), a
  // failed purge surfaces its message, and a success clears a stale
  // error left by an earlier failed attempt.
  const source = readFileSync(
    new URL('../../routes/admin/this-or-that/+Page.tsx', import.meta.url),
    'utf8',
  )

  function purgeBody(): string {
    const start = source.indexOf('async function purge(')
    expect(start, 'BoardCard.purge exists').toBeGreaterThanOrEqual(0)
    const end = source.indexOf('\n  }\n', start)
    expect(end, 'purge body ends').toBeGreaterThan(start)
    return source.slice(start, end)
  }

  it('closes the confirmation dialog once the purge settles', () => {
    expect(purgeBody()).toContain('setConfirmPurge(false)')
  })

  it('surfaces a failed purge as an error', () => {
    expect(purgeBody()).toContain('setError(message)')
  })

  it('clears a stale error when the purge succeeds', () => {
    expect(purgeBody()).toMatch(/else\s*\{\s*setError\(null\)\s*\}/)
  })
})

describe('dashboard data-access comments', () => {
  it('names the plaque CSV route alongside state and action', () => {
    const admin = readFileSync(new URL('../../content/admin.ts', import.meta.url), 'utf8')
    expect(admin).toContain('GET /api/admin/plaques.csv')
    const client = readFileSync(new URL('../../renderer/admin.tsx', import.meta.url), 'utf8')
    expect(client).toContain('/api/admin/plaques.csv')
  })
})
