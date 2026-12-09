import type { PageContextClient } from 'vike/types'
import { trackPageView } from '../renderer/analytics'

// Cumulative client hook (vike-react): runs after every client render —
// the initial hydration and each client-side navigation (back/forward
// included), skipped when the navigation aborts — after the new title is
// applied, so document.title is current. Exactly one page_view per call;
// the bootstrap disables gtag's automatic view so the first load counts
// once, never twice.
export function onAfterRenderClient(pageContext: PageContextClient): void {
  trackPageView(pageContext.urlPathname, document.title)
}
