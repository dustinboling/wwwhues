import type { JSX } from 'react'

// Round medallion badges for the More sheet rows — a 1:1 port of the
// production artwork (src/components/MenuBadge.tsx in huesflowers-live):
// an enamel disc, a gold ring, a cream line glyph. Path data is copied
// verbatim, never redrawn. Only the six sheet kinds ship here; the
// arcade/thisorthat kinds stay with production's account page. Fills and
// geometry live in renderer/app.css (.hues-menu-badge), so this file
// carries no raw values.
export type MenuBadgeKind = 'account' | 'dahlias' | 'gather' | 'story' | 'volunteer' | 'give'

function Glyph({ kind }: { kind: MenuBadgeKind }): JSX.Element {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  switch (kind) {
    case 'account':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          <path d="M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
          <path d="M5.5 19.25c.9-3.1 3.4-4.75 6.5-4.75s5.6 1.65 6.5 4.75" />
        </svg>
      )
    case 'dahlias':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <ellipse key={a} cx="12" cy="8" rx="1.8" ry="2.9" transform={`rotate(${a} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'gather':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          <rect x="5" y="6" width="14" height="13" rx="2" />
          <path d="M5 10.25h14" />
          <path d="M9 4v3M15 4v3" />
          <circle cx="12" cy="14.75" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'story':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          <path d="M12 6.75C10.1 5.2 7.6 4.7 5 5v11.75c2.6-.3 5.1.2 7 1.75 1.9-1.55 4.4-2.05 7-1.75V5c-2.6-.3-5.1.2-7 1.75Z" />
          <path d="M12 6.75v11.75" />
        </svg>
      )
    case 'volunteer':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          <path d="M12 20.5v-7.25" />
          <path d="M12 13.25c-3.1 0-5.25-2.1-5.25-5.25 3.15 0 5.25 2.15 5.25 5.25Z" />
          <path d="M12 11.25c0-3.15 2.1-5.25 5.25-5.25 0 3.15-2.15 5.25-5.25 5.25Z" />
        </svg>
      )
    case 'give':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hues-menu-badge__glyph" {...common}>
          <rect x="5.5" y="12" width="13" height="8" />
          <rect x="4.5" y="8.5" width="15" height="3.5" />
          <path d="M12 8.5V20" />
          <circle cx="9.4" cy="6.4" r="1.7" />
          <circle cx="14.6" cy="6.4" r="1.7" />
        </svg>
      )
  }
}

export function MenuBadge({ kind }: { kind: MenuBadgeKind }): JSX.Element {
  return (
    <span aria-hidden="true" className={`hues-menu-badge hues-menu-badge--${kind}`}>
      <Glyph kind={kind} />
    </span>
  )
}
