// Petal Unfold prototype coordinator (brief step 1, isolated): animates
// navigations BETWEEN /preview/petal-a and /preview/petal-b only. Every
// other navigation delegates to vike-react's renderer untouched (the
// scope predicate below is the whole gate; +onRenderClient.ts calls it).
//
// Choreography (all ms):
//   full  — total 700: mask reveal 0-650, heading settle 260-600 (from
//           8px below, ease-out, no bounce), wash 0-500 (peak 9%, gone
//           well before 750), curl 0-650.
//   short — total 300: mask reveal 0-280, heading settle 70-270, wash
//           0-240, curl 0-280.
//   no View Transition API — 180 crossfade (90 out, 90 in).
//   prefers-reduced-motion — immediate commit, no motion at all.
//
// Mechanics: the render runs inside document.startViewTransition, with
// `view-transition-name` applied (via the stylesheet, gated on the
// html.petal-transition class) to the route main (petal-route) and the
// prototype h1 (petal-heading) only — header, tab bar, footer, and
// mini-player carry no names, so the shell never transitions. The
// incoming mask is a single composite clip-path: path() blob keyframes
// baked per navigation (origin-dependent) with identical command
// topology in from/to frames. The curl illusion lives on the outgoing
// snapshot (::view-transition-old perspective tilt + shadow) plus one
// decorative gradient overlay; the wash is one decorative overlay.
// Decorative layers are aria-hidden and pointer-events:none. Live DOM
// is never distorted: WAAPI touches opacity only, on overlays (and on
// the main in the crossfade fallback).
//
// Latest navigation wins: a generation counter invalidates in-flight
// transitions; cancel() tears down every petal node, animation, class,
// and variable idempotently, and runs at the start of every render
// (including non-prototype ones), on completion, on abort, and on
// render error (render errors still propagate to Vike after cleanup).

export const PETAL_PREVIEW_A = '/preview/petal-a'

export const PETAL_PREVIEW_B = '/preview/petal-b'

export type PetalDuration = 'full' | 'short'

export interface PetalVariant {
  petals: 3 | 5
  dur: PetalDuration
}

export const PETAL_DEFAULT_VARIANT: PetalVariant = { petals: 3, dur: 'full' }

/** Choreography budgets in ms (see the header table). */
export const PETAL_TIMINGS = {
  full: { total: 700, reveal: 650, headingDelay: 260, heading: 340, wash: 500, curl: 650 },
  short: { total: 300, reveal: 280, headingDelay: 70, heading: 200, wash: 240, curl: 280 },
  crossfade: { out: 90, in: 90, total: 180 },
} as const

/** Wash peak opacity: 9% sits inside the brief's 5-12% band. */
export const PETAL_WASH_PEAK = 0.09

/** Freshness windows: pointer origins linger 8s, popstate 1.5s. */
export const PETAL_POINTER_FRESH_MS = 8000

export const PETAL_POP_FRESH_MS = 1500

export interface PetalPoint {
  x: number
  y: number
}

export interface PetalViewport {
  w: number
  h: number
}

/** Pathname of a URL string: drops query and hash, tolerates absolute URLs. */
export function pathnameOf(url: string): string {
  const bare = url.split(/[?#]/, 1)[0] ?? ''
  const scheme = bare.indexOf('://')
  if (scheme === -1) return bare === '' ? '/' : bare
  const slash = bare.indexOf('/', scheme + 3)
  return slash === -1 ? '/' : bare.slice(slash)
}

/** True for exactly the two prototype routes (pathname, no query). */
export function isPetalPreviewPath(pathname: string): boolean {
  return pathname === PETAL_PREVIEW_A || pathname === PETAL_PREVIEW_B
}

/**
 * The scope gate: the coordinator engages only for navigations between
 * the two prototype routes (either direction, never same-page — variant
 * switches on one page stay instant, like every other app navigation).
 */
export function shouldPetalTransition(fromPathname: string, toPathname: string): boolean {
  return (
    fromPathname !== toPathname &&
    isPetalPreviewPath(fromPathname) &&
    isPetalPreviewPath(toPathname)
  )
}

/** Variant from the destination search (string or vike's search record). */
export function parsePetalVariant(
  search: string | Record<string, string> | null | undefined,
): PetalVariant {
  let petals: string | undefined
  let dur: string | undefined
  if (typeof search === 'string') {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
    petals = params.get('petals') ?? undefined
    dur = params.get('dur') ?? undefined
  } else if (search !== null && search !== undefined) {
    petals = search['petals']
    dur = search['dur']
  }
  return {
    petals: petals === '5' ? 5 : 3,
    dur: dur === 'short' ? 'short' : 'full',
  }
}

/** Lower-center default origin (78% down the viewport). */
export function defaultPetalOrigin(viewport: PetalViewport): PetalPoint {
  return { x: viewport.w / 2, y: viewport.h * 0.78 }
}

/** Clamp an origin into the viewport; non-finite input falls to default. */
export function clampPetalOrigin(point: PetalPoint, viewport: PetalViewport): PetalPoint {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return defaultPetalOrigin(viewport)
  return {
    x: Math.min(Math.max(point.x, 0), viewport.w),
    y: Math.min(Math.max(point.y, 0), viewport.h),
  }
}

/** Back/history traversal plays the reveal mirrored; taps play forward. */
export function decidePetalDirection(historyTraversal: boolean): 'forward' | 'reverse' {
  return historyTraversal ? 'reverse' : 'forward'
}

export type PetalMode = 'transition' | 'crossfade' | 'immediate'

/** Reduced motion wins over everything; no API means crossfade. */
export function decidePetalMode(options: {
  reducedMotion: boolean
  viewTransitions: boolean
}): PetalMode {
  if (options.reducedMotion) return 'immediate'
  if (!options.viewTransitions) return 'crossfade'
  return 'transition'
}

interface PetalLobe {
  /** Tip angle in degrees, 0 = east, -90 = north. */
  angle: number
  /** Tip radius as a fraction of the mask radius. */
  size: number
}

// Asymmetric botanical lobes: uneven angles, uneven sizes, one dominant
// lobe — organic, never radial wedges or a literal flower.
const PETAL_LOBES_3: readonly PetalLobe[] = [
  { angle: -90, size: 1 },
  { angle: 38, size: 0.64 },
  { angle: 141, size: 0.82 },
]

const PETAL_LOBES_5: readonly PetalLobe[] = [
  { angle: -90, size: 1 },
  { angle: -9, size: 0.66 },
  { angle: 59, size: 0.88 },
  { angle: 131, size: 0.58 },
  { angle: 187, size: 0.8 },
]

/** Valley radius as a fraction of the mask radius. */
const PETAL_VALLEY = 0.6

/** The to-frame untwists 9 degrees from the from-frame: an unfurl. */
const PETAL_UNFURL_DEGREES = 9

function petalLobes(petals: 3 | 5): readonly PetalLobe[] {
  return petals === 5 ? PETAL_LOBES_5 : PETAL_LOBES_3
}

function petalFmt(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return `${rounded === 0 ? 0 : rounded}`
}

/**
 * One mask frame: a closed blob through 2 cubic segments per lobe
 * (valley -> tip -> valley), so from/to frames share exact command
 * topology (M + 2n C + Z) and clip-path: path() interpolates.
 */
export function buildPetalMaskPath(
  cx: number,
  cy: number,
  radius: number,
  petals: 3 | 5,
  options: { unfurl?: number; mirror?: boolean } = {},
): string {
  const lobes = petalLobes(petals)
  const step = 360 / lobes.length
  const twist = options.unfurl ?? 0
  const at = (angleDeg: number, r: number): PetalPoint => {
    const mirrorAngle = options.mirror === true ? 180 - angleDeg : angleDeg
    const rad = ((mirrorAngle + twist) * Math.PI) / 180
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
  }
  const parts: string[] = []
  lobes.forEach((lobe, index) => {
    const tip = at(lobe.angle, radius * lobe.size)
    const valley0 = at(lobe.angle - step / 2, radius * PETAL_VALLEY)
    const valley1 = at(lobe.angle + step / 2, radius * PETAL_VALLEY)
    if (index === 0) parts.push(`M ${petalFmt(valley0.x)} ${petalFmt(valley0.y)}`)
    // Leading edge bows out, trailing edge cuts back in: the two edges
    // of a lobe never match, which keeps the blob botanical rather
    // than floral-symmetric.
    const dx = tip.x - valley0.x
    const dy = tip.y - valley0.y
    const ex = valley1.x - tip.x
    const ey = valley1.y - tip.y
    parts.push(
      `C ${petalFmt(valley0.x + dx * 0.38 - dy * 0.22)} ${petalFmt(valley0.y + dy * 0.38 + dx * 0.22)}` +
        ` ${petalFmt(tip.x - dx * 0.3 + dy * 0.1)} ${petalFmt(tip.y - dy * 0.3 - dx * 0.1)}` +
        ` ${petalFmt(tip.x)} ${petalFmt(tip.y)}`,
      `C ${petalFmt(tip.x + ex * 0.3 - ey * 0.1)} ${petalFmt(tip.y + ey * 0.3 + ex * 0.1)}` +
        ` ${petalFmt(valley1.x - ex * 0.34 + ey * 0.06)} ${petalFmt(valley1.y - ey * 0.34 - ex * 0.06)}` +
        ` ${petalFmt(valley1.x)} ${petalFmt(valley1.y)}`,
    )
  })
  parts.push('Z')
  return parts.join(' ')
}

/**
 * Cover radius for the to-frame: the farthest content corner from the
 * (content-local) origin, margined so even the valleys clear the box.
 */
export function petalCoverRadius(origin: PetalPoint, width: number, height: number): number {
  const corners: PetalPoint[] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: 0, y: height },
    { x: width, y: height },
  ]
  const farthest = Math.max(
    ...corners.map((corner) => Math.hypot(corner.x - origin.x, corner.y - origin.y)),
  )
  return Math.max(farthest / PETAL_VALLEY, 1) * 1.08
}

/** From-frame nub radius: the unfold starts as a small blob at origin. */
export const PETAL_NUB_RADIUS = 26

export interface PetalRevealFrames {
  from: string
  to: string
}

/** Matched from/to mask frames for one navigation. */
export function buildPetalRevealFrames(options: {
  origin: PetalPoint
  coverRadius: number
  petals: 3 | 5
  reverse: boolean
}): PetalRevealFrames {
  const { origin, coverRadius, petals, reverse } = options
  return {
    from: buildPetalMaskPath(origin.x, origin.y, PETAL_NUB_RADIUS, petals, {
      mirror: reverse,
    }),
    to: buildPetalMaskPath(origin.x, origin.y, coverRadius, petals, {
      unfurl: PETAL_UNFURL_DEGREES,
      mirror: reverse,
    }),
  }
}

/** Keyframes name bound by the stylesheet's ::view-transition-new rule. */
export const PETAL_REVEAL_KEYFRAMES = 'petal-reveal-live'

/** The injected <style>: one @keyframes block, single composite mask. */
export function buildPetalKeyframesCss(frames: PetalRevealFrames): string {
  return (
    `@keyframes ${PETAL_REVEAL_KEYFRAMES} {\n` +
    `  from { clip-path: path("${frames.from}"); }\n` +
    `  to { clip-path: path("${frames.to}"); }\n` +
    `}\n`
  )
}

/** Marker for every node the coordinator owns (style + overlays). */
export const PETAL_LIVE_ATTR = 'data-petal-live'

export interface PetalRunRequest {
  /** Destination search: '?petals=5&dur=short' or vike's search record. */
  toSearch: string | Record<string, string> | null | undefined
  /** Tapped point in viewport px, or null for the lower-center default. */
  origin: PetalPoint | null
  viewport: PetalViewport
  /** True when the navigation came from history traversal (Back). */
  historyTraversal: boolean
  /** The vike-react render for the incoming page. */
  render: () => Promise<unknown>
}

export interface PetalRunEnv {
  document: Document
  window: Window
}

interface PetalTransitionLike {
  readonly updateCallbackDone: Promise<void>
  readonly ready: Promise<void>
  readonly finished: Promise<void>
}

interface PetalTransitionCapable {
  startViewTransition?: (update: () => void | Promise<void>) => PetalTransitionLike
}

export interface PetalCoordinator {
  notePointer: (x: number, y: number) => void
  noteHistoryTraversal: () => void
  consumeOrigin: (viewport: PetalViewport) => PetalPoint
  consumeHistoryTraversal: () => boolean
  installGlobalListeners: (win: Window) => void
  cancel: (env: PetalRunEnv) => void
  run: (env: PetalRunEnv, request: PetalRunRequest) => Promise<void>
}

interface PetalRect {
  top: number
  left: number
  width: number
  height: number
}

export function createPetalCoordinator(options: { now?: () => number } = {}): PetalCoordinator {
  const now = options.now ?? Date.now
  let generation = 0
  let animations: Animation[] = []
  let nodes: Element[] = []
  let pointer: (PetalPoint & { at: number }) | null = null
  let popAt = 0
  let listenersInstalled = false

  function teardown(env: PetalRunEnv): void {
    for (const animation of animations) {
      try {
        animation.cancel()
      } catch {
        // Already finished or already cancelled: nothing to stop.
      }
    }
    animations = []
    for (const node of nodes) {
      try {
        node.remove()
      } catch {
        // Already detached (a render replaced its subtree): nothing to drop.
      }
    }
    nodes = []
    const document = env.document
    try {
      // Belt and braces: no petal-owned node may survive a teardown.
      document.querySelectorAll(`[${PETAL_LIVE_ATTR}]`).forEach((node) => node.remove())
    } catch {
      // Query surface unavailable in a torn-down document: tracked nodes above suffice.
    }
    const root = document.documentElement
    if (root) {
      root.classList.remove(
        'petal-transition',
        'petal-dur-full',
        'petal-dur-short',
        'petal-count-3',
        'petal-count-5',
        'petal-reverse',
      )
      root.style.removeProperty('--petal-ox')
      root.style.removeProperty('--petal-oy')
    }
  }

  function track(node: Element): void {
    nodes.push(node)
  }

  function trackAnimation(animation: Animation): void {
    animations.push(animation)
  }

  function settled(promises: Promise<unknown>[], failsafeMs: number): Promise<void> {
    return new Promise<void>((resolve) => {
      let done = false
      const finish = (): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(finish, failsafeMs)
      Promise.allSettled(promises).then(finish, finish)
    })
  }

  function contentBox(env: PetalRunEnv): { main: Element | null; rect: PetalRect } {
    const main = env.document.querySelector('main[data-route-main]')
    if (main === null) {
      return { main, rect: { top: 0, left: 0, width: 0, height: 0 } }
    }
    const box = main.getBoundingClientRect()
    return {
      main,
      rect: {
        top: Number.isFinite(box.top) ? box.top : 0,
        left: Number.isFinite(box.left) ? box.left : 0,
        width: Number.isFinite(box.width) ? box.width : 0,
        height: Number.isFinite(box.height) ? box.height : 0,
      },
    }
  }

  function placeOver(node: HTMLElement, rect: PetalRect): void {
    // Interpolated lengths (never a literal "Npx" — the token lint owns those).
    node.style.top = `${Math.max(Math.round(rect.top), 0)}px`
    node.style.left = `${Math.max(Math.round(rect.left), 0)}px`
    node.style.width = `${Math.max(Math.round(rect.width), 0)}px`
    node.style.height = `${Math.max(Math.round(rect.height), 0)}px`
  }

  function makeOverlay(
    env: PetalRunEnv,
    className: string,
    rect: PetalRect,
  ): HTMLElement {
    const node = env.document.createElement('div')
    node.className = className
    node.setAttribute('aria-hidden', 'true')
    node.setAttribute(PETAL_LIVE_ATTR, 'overlay')
    placeOver(node, rect)
    env.document.body.appendChild(node)
    track(node)
    return node
  }

  async function run(env: PetalRunEnv, request: PetalRunRequest): Promise<void> {
    const current = generation + 1
    generation = current
    teardown(env)
    const isCurrent = (): boolean => generation === current

    const variant = parsePetalVariant(request.toSearch)
    const timings = PETAL_TIMINGS[variant.dur]
    const reducedMotion =
      typeof env.window.matchMedia === 'function' &&
      env.window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const startViewTransition = (env.document as Document & PetalTransitionCapable)
      .startViewTransition
    const mode = decidePetalMode({
      reducedMotion,
      viewTransitions: typeof startViewTransition === 'function',
    })

    if (mode === 'immediate') {
      // Reduced motion: commit the incoming page with no motion at all.
      try {
        await request.render()
      } finally {
        if (isCurrent()) teardown(env)
      }
      return
    }

    if (mode === 'crossfade') {
      // No View Transition API: 90ms out, render, 90ms in (180 total).
      const { main } = contentBox(env)
      if (main !== null) {
        const out = main.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: PETAL_TIMINGS.crossfade.out,
          easing: 'ease-out',
          fill: 'forwards',
        })
        trackAnimation(out)
        try {
          await out.finished
        } catch {
          // Cancelled by a newer navigation: the render below still runs
          // (every onRenderClient call renders exactly once; React's call
          // order keeps last-wins), but this generation animates no more.
        }
      }
      try {
        await request.render()
      } catch (error) {
        if (isCurrent()) teardown(env)
        throw error
      }
      if (!isCurrent()) return
      if (main !== null) {
        const into = main.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: PETAL_TIMINGS.crossfade.in,
          easing: 'ease-out',
        })
        trackAnimation(into)
        try {
          await into.finished
        } catch {
          // Cancelled by a newer navigation: teardown belongs to it now.
        }
      }
      if (isCurrent()) teardown(env)
      return
    }

    // Full path: the render runs inside the view transition; the mask
    // reveal, curl, heading settle (pseudo-element CSS), wash, and shade
    // (decorative overlays) choreograph around it.
    const transition = (startViewTransition as NonNullable<typeof startViewTransition>).bind(
      env.document,
    )
    const origin = clampPetalOrigin(
      request.origin ?? defaultPetalOrigin(request.viewport),
      request.viewport,
    )
    const reverse = decidePetalDirection(request.historyTraversal) === 'reverse'
    const { main, rect } = contentBox(env)
    const box: PetalRect =
      rect.width > 0 && rect.height > 0
        ? rect
        : { top: 0, left: 0, width: request.viewport.w, height: request.viewport.h }
    const local: PetalPoint = { x: origin.x - box.left, y: origin.y - box.top }
    const frames = buildPetalRevealFrames({
      origin: local,
      coverRadius: petalCoverRadius(local, box.width, box.height),
      petals: variant.petals,
      reverse,
    })

    const root = env.document.documentElement
    const style = env.document.createElement('style')
    style.setAttribute(PETAL_LIVE_ATTR, 'keyframes')
    style.textContent = buildPetalKeyframesCss(frames)
    env.document.head.appendChild(style)
    track(style)
    if (root) {
      root.classList.add(
        'petal-transition',
        variant.dur === 'short' ? 'petal-dur-short' : 'petal-dur-full',
        variant.petals === 5 ? 'petal-count-5' : 'petal-count-3',
      )
      if (reverse) root.classList.add('petal-reverse')
      // Origin variables inherit into the snapshot pseudo-elements
      // (transform-origin, gradient anchor); interpolated, never literals.
      root.style.setProperty('--petal-ox', `${Math.round(origin.x)}px`)
      root.style.setProperty('--petal-oy', `${Math.round(origin.y)}px`)
    }
    // The wash echoes the OUTGOING page: each prototype marks its wash key.
    const outgoingWash =
      main?.querySelector('[data-petal-wash]')?.getAttribute('data-petal-wash') === 'b'
        ? 'b'
        : 'a'

    let view: PetalTransitionLike
    try {
      view = transition(() => {
        return request.render().then(
          () => undefined,
          (error: unknown) => {
            throw error
          },
        )
      })
    } catch (error) {
      // startViewTransition itself threw (torn-down document): render
      // plainly so the navigation still commits, then clean up.
      try {
        await request.render()
      } finally {
        if (isCurrent()) teardown(env)
      }
      throw error
    }

    try {
      await view.updateCallbackDone
    } catch (error) {
      // Render failed: the transition skips, the error propagates to
      // Vike (error page), and no petal node survives.
      view.finished.catch(() => undefined)
      if (isCurrent()) teardown(env)
      throw error
    }
    if (!isCurrent()) {
      view.finished.catch(() => undefined)
      return
    }

    // Overlays mount after the new snapshot is captured, so the capture
    // never bakes them in.
    const wash = makeOverlay(env, `petal-overlay petal-wash petal-wash--${outgoingWash}`, box)
    const shade = makeOverlay(env, 'petal-overlay petal-curl-shade', box)
    const washAnimation = wash.animate(
      [
        { opacity: 0 },
        { opacity: PETAL_WASH_PEAK, offset: 0.28 },
        { opacity: 0 },
      ],
      { duration: timings.wash, easing: 'ease-out', fill: 'forwards' },
    )
    const shadeAnimation = shade.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.32 }, { opacity: 0 }],
      { duration: timings.reveal, easing: 'ease-out', fill: 'forwards' },
    )
    trackAnimation(washAnimation)
    trackAnimation(shadeAnimation)
    try {
      await settled([view.finished, washAnimation.finished, shadeAnimation.finished], timings.total + 600)
    } finally {
      if (isCurrent()) teardown(env)
    }
  }

  return {
    notePointer(x: number, y: number): void {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        pointer = { x, y, at: now() }
      }
    },
    noteHistoryTraversal(): void {
      popAt = now()
    },
    consumeOrigin(viewport: PetalViewport): PetalPoint {
      if (pointer !== null && now() - pointer.at < PETAL_POINTER_FRESH_MS) {
        return clampPetalOrigin(pointer, viewport)
      }
      return defaultPetalOrigin(viewport)
    },
    consumeHistoryTraversal(): boolean {
      const fresh = popAt > 0 && now() - popAt < PETAL_POP_FRESH_MS
      popAt = 0
      return fresh
    },
    installGlobalListeners(win: Window): void {
      if (listenersInstalled) return
      listenersInstalled = true
      // Capture + passive: the router owns the click (no preventDefault,
      // no navigation here) — this only records where the tap landed.
      win.addEventListener(
        'pointerdown',
        (event: PointerEvent) => {
          // A tap is never history traversal; Back arrives pointer-free
          // (or as an edge swipe whose pointerdown lands first and is
          // then superseded by popstate — either way popAt wins below).
          popAt = 0
          if (Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
            pointer = { x: event.clientX, y: event.clientY, at: now() }
          }
        },
        { capture: true, passive: true },
      )
      win.addEventListener('popstate', () => {
        popAt = now()
      })
    },
    cancel(env: PetalRunEnv): void {
      teardown(env)
    },
    run,
  }
}
