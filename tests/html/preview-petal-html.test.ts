import { beforeAll, describe, expect, it } from 'vitest'
import { bodyOf, headOf, oneLine, readBuiltFile } from './html-helpers'
import {
  PETAL_A_COPY,
  PETAL_A_DESCRIPTION,
  PETAL_A_TITLE,
  PETAL_B_COPY,
  PETAL_B_DESCRIPTION,
  PETAL_B_TITLE,
  PETAL_VARIANT_LABEL,
} from '../../content/petal-preview'

// Petal Unfold prototype documents (brief step 1, isolated): both routes
// prerender complete like other content routes — but unlinked, noindex,
// and out of the sitemap. Runs after build:app, in verify:app.

const ROUTES = [
  {
    dir: 'preview/petal-a',
    title: PETAL_A_TITLE,
    description: PETAL_A_DESCRIPTION,
    copy: PETAL_A_COPY,
    wash: 'a',
    other: '/preview/petal-b',
  },
  {
    dir: 'preview/petal-b',
    title: PETAL_B_TITLE,
    description: PETAL_B_DESCRIPTION,
    copy: PETAL_B_COPY,
    wash: 'b',
    other: '/preview/petal-a',
  },
] as const

const pages = new Map<string, string>()

beforeAll(() => {
  for (const route of ROUTES) {
    pages.set(route.dir, readBuiltFile(`${route.dir}/index.html`))
  }
})

function page(dir: string): string {
  const html = pages.get(dir)
  if (html === undefined) throw new Error(`page not loaded: ${dir}`)
  return html
}

for (const route of ROUTES) {
  describe(`prerendered /${route.dir} HTML — prototype contract`, () => {
    it('carries a noindex head with no canonical and no share extras', () => {
      const html = page(route.dir)
      const text = oneLine(html)
      expect(html).toContain('<html lang="en"')
      expect(text).toContain(`<title>${route.title}</title>`)
      expect(html).toContain('name="description"')
      expect(text).toContain(route.description)
      expect(html).toContain('content="noindex, nofollow"')
      expect(html).not.toContain('content="index, follow"')
      expect(html).not.toContain('rel="canonical"')
      // vike-react mirrors title/description into og:title/og:description
      // on every page (admin/offline included); the share extras stay off.
      expect(html).toContain('property="og:title"')
      expect(html).toContain('property="og:description"')
      expect(html).not.toContain('property="og:image')
      expect(html).not.toContain('property="og:url"')
      expect(html).not.toContain('property="og:type"')
      expect(html).not.toContain('property="og:site_name"')
      expect(html).not.toContain('name="twitter:')
      expect(html).toContain('name="theme-color"')
      expect(html).toContain('rel="manifest"')
    })

    it('renders one h1, the palette block, and the cross link inside the shell', () => {
      const html = page(route.dir)
      const text = oneLine(html)
      expect(html.match(/<h1/g)).toHaveLength(1)
      expect(html).toContain('data-route-title')
      expect(text).toContain(route.copy.heading)
      expect(text).toContain(route.copy.kicker)
      expect(text).toContain(route.copy.lede)
      expect(html).toContain(`data-petal-wash="${route.wash}"`)
      expect(html).toContain(`petal-prototype__swatch--${route.wash}`)
      expect(text).toContain(route.copy.swatchLabel)
      // The cross link carries the default variant (bare prerender URL).
      expect(html).toContain(`href="${route.other}?petals=3&amp;dur=full"`)
      expect(text).toContain(route.copy.otherLabel)
      // Shell chrome wraps the prototype like any route.
      expect(text).toContain('Skip to content')
      expect(html).toContain('aria-label="Hues"')
    })

    it('offers all four variant switches as plain links', () => {
      const html = page(route.dir)
      const self = `/${route.dir}`
      expect(html).toContain(`aria-label="${PETAL_VARIANT_LABEL}"`)
      for (const href of [
        `${self}?petals=3`,
        `${self}?petals=5`,
        `${self}?petals=3&amp;dur=full`,
        `${self}?petals=3&amp;dur=short`,
      ]) {
        expect(html).toContain(`href="${href}`)
      }
      for (const label of ['3 petals', '5 petals', 'Full duration', 'Short duration']) {
        expect(oneLine(html)).toContain(label)
      }
      // Defaults are current on the bare prerender URL.
      expect(html).toContain('aria-current="true"')
    })

    it('loads no hues media and no prototype styles outside its own CSS', () => {
      const html = page(route.dir)
      const body = bodyOf(html)
      // Shell chrome only: the prototype carries no media keys of its own.
      for (const match of body.matchAll(/hues\/[A-Za-z0-9/_.-]+/g)) {
        expect(match[0].startsWith('hues/shell/')).toBe(true)
      }
    })
  })
}

describe('prototype indexing exclusions', () => {
  it('keeps both prototypes out of the sitemap', () => {
    const xml = readBuiltFile('sitemap.xml')
    expect(xml).not.toContain('/preview/')
  })

  it('keeps both prototypes out of llms.txt', () => {
    const txt = readBuiltFile('llms.txt')
    expect(txt).not.toContain('/preview/')
  })

  it('gives the prototypes one-hop trailing-slash 301s like every prerender', () => {
    const redirects = readBuiltFile('_redirects')
    expect(redirects).toContain('/preview/petal-a/ /preview/petal-a 301')
    expect(redirects).toContain('/preview/petal-b/ /preview/petal-b 301')
  })
})

describe('prototype head budget', () => {
  it('preloads nothing: no fonts, no hero, no OG image', () => {
    for (const route of ROUTES) {
      const head = headOf(page(route.dir))
      expect(head.match(/<link rel="preload"[^>]*>/g) ?? []).toHaveLength(0)
    }
  })
})
