import { GA_MEASUREMENT_ID } from '@hues/ui'

// Google Analytics 4 page-view tracking for the hues.flowers SPA
// (Dustin 2026-12-09). The tag loads from the shared document head
// (routes/+Head.tsx: gtag.js async + the same-origin bootstrap, which
// disables gtag's automatic page_view); the client hook
// (routes/+onAfterRenderClient.ts) calls trackPageView after every render —
// the initial hydration and each client-side navigation alike — so every
// view carries the current path and title and the first load counts once.

type GtagFn = (...args: unknown[]) => void

interface GtagWindow {
  dataLayer?: unknown[]
  gtag?: GtagFn
}

function gtagFn(): GtagFn | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as GtagWindow
  if (typeof w.gtag !== 'function') {
    // The head bootstrap normally defines this before the client bundle
    // runs; the shim keeps call order safe (queue until gtag.js arrives)
    // when it hasn't — e.g. the bootstrap blocked — instead of throwing.
    w.dataLayer = w.dataLayer ?? []
    const queue: unknown[] = w.dataLayer
    w.gtag = (...args: unknown[]) => {
      queue.push(args)
    }
  }
  return w.gtag
}

/** Send exactly one page_view for the rendered path and title. */
export function trackPageView(pagePath: string, pageTitle: string): void {
  const tag = gtagFn()
  if (tag === null) return
  tag('event', 'page_view', {
    page_path: pagePath,
    page_title: pageTitle,
    send_to: GA_MEASUREMENT_ID,
  })
}
