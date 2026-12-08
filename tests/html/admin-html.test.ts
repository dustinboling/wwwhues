import { describe, expect, it } from 'vitest'
import { ADMIN_DESCRIPTION, ADMIN_SECTIONS } from '../../content/admin'
import { bodyOf, decode, headOf, readBuiltFile, readSourceFile } from './html-helpers'

// Admin shell deployed-shape pins (Part 2, task §6): the dashboard
// serves prerendered boot shells at /admin and its five section
// routes — noindex, no visitor chrome, absent from the sitemaps —
// and the shell source routes /admin to the chrome-bare admin frame.
// Runs after build:app. The runtime half (the live shell carries no
// visitor chrome either) is the admin visual spec + smoke test.

/** dist path for an admin route's prerendered shell. */
function builtFile(path: string): string {
  return path === '/admin' ? 'admin/index.html' : `${path.slice(1)}/index.html`
}

const VISITOR_CHROME = [
  'hues-site-header',
  'hues-topbar',
  'hues-tabbar',
  'hues-site-footer--phone',
  'hues-site-footer--desktop',
  'hues-player',
  'hues-sheet-root',
]

describe('admin boot shells', () => {
  it('prerenders /admin and every section route', () => {
    expect(ADMIN_SECTIONS).toHaveLength(6)
    for (const section of ADMIN_SECTIONS) {
      const html = readBuiltFile(builtFile(section.path))
      // Boot shell: an empty root plus the client entry (ssr:false —
      // the dashboard itself renders client-side from session data).
      expect(bodyOf(html)).toContain('<div id="root"></div>')
      expect(html).toContain('entry-client-routing')
      // The right page boots: vike pageId matches the route dir.
      const pageId = section.path === '/admin' ? '/routes/admin' : `/routes${section.path}`
      expect(html).toContain(`"pageId":"${pageId.replace(/\//g, '\\/')}"`)
      // The admin Tailwind entry loads with the layout.
      expect(html).toMatch(/routes_admin_admin-[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.css/)
    }
  })

  it('titles and describes each shell from the section map', () => {
    for (const section of ADMIN_SECTIONS) {
      const html = decode(readBuiltFile(builtFile(section.path)))
      expect(headOf(html)).toContain(`<title>${section.title}</title>`)
      // Overview describes the whole dashboard; sections describe themselves.
      const description = section.key === 'overview' ? ADMIN_DESCRIPTION : section.blurb
      expect(headOf(html)).toContain(`name="description" content="${description}"`)
    }
  })

  it('noindexes every shell with no canonical', () => {
    for (const section of ADMIN_SECTIONS) {
      const head = headOf(readBuiltFile(builtFile(section.path)))
      expect(head).toContain('<meta name="robots" content="noindex, nofollow"')
      expect(head).not.toContain('rel="canonical"')
    }
  })

  it('carries no visitor chrome in the shell bytes', () => {
    for (const section of ADMIN_SECTIONS) {
      const html = readBuiltFile(builtFile(section.path))
      for (const marker of VISITOR_CHROME) {
        expect(html, `${section.path} shell leaks ${marker}`).not.toContain(marker)
      }
    }
  })
})

describe('admin shell source mapping', () => {
  it('routes /admin and its sections to the chrome-bare admin frame', () => {
    // Mechanical guard on the render site (renderer/shell.tsx): the
    // dashboard carries its own Catalyst chrome, so the shell renders
    // no site header, tab bar, footer, player, or notices — just the
    // admin tree under the announcer.
    const shell = readSourceFile('renderer/shell.tsx')
    const at = shell.indexOf("urlPathname === '/admin' || urlPathname.startsWith('/admin/')")
    expect(at, 'missing /admin branch in renderer/shell.tsx').toBeGreaterThanOrEqual(0)
    // The branch body: the next ~20 lines render the admin frame.
    const block = shell.slice(at, at + 600)
    expect(block).toContain('hues-shell--chrome-bare')
    expect(block).toContain('<RouteAnnouncer />')
    expect(block).not.toContain('hues-topbar')
    expect(block).not.toContain('hues-tabbar')
  })
})

describe('admin absent from indexes', () => {
  it('lists no admin route in either sitemap', () => {
    const sitemap = readBuiltFile('sitemap.xml')
    const images = readBuiltFile('sitemap-images.xml')
    for (const section of ADMIN_SECTIONS) {
      expect(sitemap).not.toContain(`hues.flowers${section.path}`)
      expect(images).not.toContain(`hues.flowers${section.path}`)
    }
    expect(sitemap).not.toContain('/admin')
    expect(images).not.toContain('/admin')
  })

  it('lists no admin route in llms.txt', () => {
    expect(readBuiltFile('llms.txt')).not.toContain('/admin')
  })

  it('disallows the dashboard in robots.txt (pinned with the groups)', () => {
    // The full robots contract lives in nonhtml.test.ts; this keeps the
    // admin disallow beside the rest of the admin surface.
    expect(readBuiltFile('robots.txt')).toContain('Disallow: /admin')
  })
})
