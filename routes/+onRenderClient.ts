import { onRenderClient as vikeReactOnRenderClient } from 'vike-react/__internal/integration/onRenderClient'
import type { PageContextClient } from 'vike/types'
import {
  createPetalCoordinator,
  pathnameOf,
  shouldPetalTransition,
} from '../renderer/petal-transition'
import '../renderer/petal-transition.css'

// Client render wrapper: the Petal Unfold prototype transition engages
// ONLY between /preview/petal-a and /preview/petal-b. Every other
// navigation — including hydration, same-page variant switches, and
// error renders — delegates straight to vike-react, exactly as today.
//
// Latest navigation wins: cancel() runs before EVERY render, so an
// in-flight prototype transition tears down the moment any newer
// navigation commits (even a non-prototype one), and can never strand
// an overlay over the wrong page.

const petals = createPetalCoordinator()
let previousPathname: string | null = null
let listenersInstalled = false

export async function onRenderClient(pageContext: PageContextClient): Promise<void> {
  const toPathname = pathnameOf(pageContext.urlPathname ?? '')
  const fromPathname = previousPathname
  previousPathname = toPathname

  if (typeof window !== 'undefined' && !listenersInstalled) {
    listenersInstalled = true
    petals.installGlobalListeners(window)
  }

  const env = { document, window }
  // Any in-flight prototype choreography belongs to the previous
  // navigation: tear it down before this render commits.
  petals.cancel(env)

  if (pageContext.isHydration || fromPathname === null) {
    await vikeReactOnRenderClient(pageContext)
    return
  }
  if (!shouldPetalTransition(fromPathname, toPathname)) {
    await vikeReactOnRenderClient(pageContext)
    return
  }

  const search = pageContext.urlParsed?.search ?? null
  await petals.run(env, {
    toSearch: search,
    origin: petals.consumeOrigin({ w: window.innerWidth, h: window.innerHeight }),
    viewport: { w: window.innerWidth, h: window.innerHeight },
    historyTraversal: petals.consumeHistoryTraversal(),
    render: () => vikeReactOnRenderClient(pageContext),
  })
}
