import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PETAL_DEFAULT_VARIANT,
  PETAL_LIVE_ATTR,
  PETAL_NUB_RADIUS,
  PETAL_POINTER_FRESH_MS,
  PETAL_POP_FRESH_MS,
  PETAL_PREVIEW_A,
  PETAL_PREVIEW_B,
  PETAL_REVEAL_KEYFRAMES,
  PETAL_TIMINGS,
  PETAL_WASH_PEAK,
  buildPetalKeyframesCss,
  buildPetalMaskPath,
  buildPetalRevealFrames,
  clampPetalOrigin,
  createPetalCoordinator,
  decidePetalDirection,
  decidePetalMode,
  defaultPetalOrigin,
  isPetalPreviewPath,
  parsePetalVariant,
  pathnameOf,
  petalCoverRadius,
  shouldPetalTransition,
  type PetalPoint,
  type PetalRunEnv,
} from '../../renderer/petal-transition'
import { CANONICAL_ROUTES } from '../../content/routes'
import { buildLlmsTxt, buildRobotsTxt, buildSitemapXml } from '../../content/nonhtml'
import {
  FOOTER_PHONE_LINKS,
  FOOTER_SITEMAP,
  HEADER_NAV,
  MORE_SHEET_ROWS,
} from '../../content/site'

// Petal Unfold prototype coordinator (brief step 1, isolated): the scope
// gate, the variant/origin math, the mask topology, the choreography
// budgets, and the orchestration (immediate / crossfade / transition)
// against a stub DOM — no browser needed.

const ROOT = new URL('../..', import.meta.url)

function sourceOf(file: string): string {
  return readFileSync(new URL(file, ROOT), 'utf8')
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

// ---------------------------------------------------------------------------
// Minimal stub DOM: the narrow surface the coordinator touches. Real DOM
// satisfies the same calls; the fakes record them for assertions.
// ---------------------------------------------------------------------------

interface RecordedAnimation {
  keyframes: unknown
  options: unknown
}

class FakeAnimation {
  readonly finished: Promise<void>
  #settle!: () => void
  #reject!: (error: unknown) => void
  #settled = false
  cancelled = false

  constructor(autoSettle: boolean) {
    this.finished = new Promise<void>((resolve, reject) => {
      this.#settle = () => {
        if (this.#settled) return
        this.#settled = true
        resolve()
      }
      this.#reject = (error: unknown) => {
        if (this.#settled) return
        this.#settled = true
        reject(error)
      }
    })
    // Unhandled rejections are test failures: a default no-op catch marks
    // the promise handled; awaiting code still observes the rejection.
    this.finished.catch(() => undefined)
    if (autoSettle) queueMicrotask(() => this.#settle())
  }

  finish(): void {
    this.#settle()
  }

  cancel(): void {
    this.cancelled = true
    this.#reject(new Error('AbortError'))
  }
}

class FakeStyle {
  #props = new Map<string, string>()

  setProperty(name: string, value: string): void {
    this.#props.set(name, value)
  }

  getProperty(name: string): string | undefined {
    return this.#props.get(name)
  }

  removeProperty(name: string): void {
    this.#props.delete(name)
  }
}

class FakeClassList {
  #classes = new Set<string>()

  add(...names: string[]): void {
    for (const name of names) this.#classes.add(name)
  }

  remove(...names: string[]): void {
    for (const name of names) this.#classes.delete(name)
  }

  contains(name: string): boolean {
    return this.#classes.has(name)
  }

  toArray(): string[] {
    return [...this.#classes]
  }
}

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ''
  style = new FakeStyle()
  classList = new FakeClassList()
  textContent: string | null = null
  recordedAnimations: RecordedAnimation[] = []
  autoSettleAnimations = true
  rect = { top: 0, left: 0, width: 0, height: 0 }
  #attrs = new Map<string, string>()
  washValue: string | null = null

  constructor(tagName: string) {
    this.tagName = tagName
  }

  setAttribute(name: string, value: string): void {
    this.#attrs.set(name, value)
  }

  getAttribute(name: string): string | null {
    return this.#attrs.get(name) ?? null
  }

  appendChild<T extends FakeElement>(child: T): T {
    child.parent = this
    this.children.push(child)
    return child
  }

  remove(): void {
    if (this.parent !== null) {
      this.parent.children = this.parent.children.filter((child) => child !== this)
      this.parent = null
    }
  }

  getBoundingClientRect(): { top: number; left: number; width: number; height: number } {
    return { ...this.rect }
  }

  animate(keyframes: unknown, options: unknown): FakeAnimation {
    this.recordedAnimations.push({ keyframes, options })
    return new FakeAnimation(this.autoSettleAnimations)
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === '[data-petal-wash]') {
      if (this.washValue === null) return null
      const node = new FakeElement('div')
      node.setAttribute('data-petal-wash', this.washValue)
      return node
    }
    return null
  }
}

interface FakeTransition {
  updateCallbackDone: Promise<void>
  ready: Promise<void>
  finished: Promise<void>
  release: () => void
  abort: () => void
}

class FakeDocument {
  documentElement = new FakeElement('html')
  head = new FakeElement('head')
  body = new FakeElement('body')
  main: FakeElement | null = null
  transitions: FakeTransition[] = []
  startViewTransition:
    | ((update: () => void | Promise<void>) => FakeTransition)
    | undefined = undefined

  constructor(options: { viewTransitions?: boolean } = {}) {
    if (options.viewTransitions === true) {
      this.startViewTransition = (update: () => void | Promise<void>): FakeTransition => {
        // A newer transition aborts the previous one, like the real API.
        const previous = this.transitions[this.transitions.length - 1]
        previous?.abort()
        let release!: () => void
        let abort!: () => void
        const finished = new Promise<void>((resolve, reject) => {
          release = () => resolve()
          abort = () => reject(new Error('AbortError'))
        })
        finished.catch(() => undefined)
        const updateCallbackDone = Promise.resolve().then(() => update())
        const transition: FakeTransition = {
          updateCallbackDone,
          ready: Promise.resolve(),
          finished,
          release,
          abort,
        }
        this.transitions.push(transition)
        return transition
      }
    }
    const main = new FakeElement('main')
    main.rect = { top: 64, left: 0, width: 390, height: 780 }
    main.washValue = 'a'
    this.main = main
    this.body.appendChild(main)
  }

  createElement(tagName: string): FakeElement {
    return new FakeElement(tagName)
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === 'main[data-route-main]') return this.main
    return null
  }

  querySelectorAll(selector: string): FakeElement[] {
    const found: FakeElement[] = []
    const walk = (node: FakeElement): void => {
      for (const child of node.children) {
        if (selector === `[${PETAL_LIVE_ATTR}]` && child.getAttribute(PETAL_LIVE_ATTR) !== null) {
          found.push(child)
        }
        walk(child)
      }
    }
    walk(this.head)
    walk(this.body)
    return found
  }
}

class FakeWindow {
  reducedMotion = false
  listeners = new Map<string, Array<(event: unknown) => void>>()

  matchMedia = (query: string): { matches: boolean } => ({
    matches: query === '(prefers-reduced-motion: reduce)' && this.reducedMotion,
  })

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  emit(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
}

function makeEnv(options: { viewTransitions?: boolean; reducedMotion?: boolean } = {}): {
  env: PetalRunEnv
  document: FakeDocument
  window: FakeWindow
} {
  const document = new FakeDocument({ viewTransitions: options.viewTransitions })
  const window = new FakeWindow()
  window.reducedMotion = options.reducedMotion === true
  const env = {
    document: document as unknown as Document,
    window: window as unknown as Window,
  }
  return { env, document, window }
}

function liveNodes(document: FakeDocument): FakeElement[] {
  return document.querySelectorAll(`[${PETAL_LIVE_ATTR}]`)
}

function tick(times = 10): Promise<void> {
  let chain = Promise.resolve()
  for (let i = 0; i < times; i += 1) chain = chain.then(() => undefined)
  return chain
}

// ---------------------------------------------------------------------------
// Scope: the coordinator engages only between the prototype routes.
// ---------------------------------------------------------------------------

describe('petal scope gate', () => {
  it('engages A→B and B→A, nothing else', () => {
    expect(shouldPetalTransition(PETAL_PREVIEW_A, PETAL_PREVIEW_B)).toBe(true)
    expect(shouldPetalTransition(PETAL_PREVIEW_B, PETAL_PREVIEW_A)).toBe(true)
    expect(shouldPetalTransition(PETAL_PREVIEW_A, PETAL_PREVIEW_A)).toBe(false)
    expect(shouldPetalTransition(PETAL_PREVIEW_B, PETAL_PREVIEW_B)).toBe(false)
    expect(shouldPetalTransition(PETAL_PREVIEW_A, '/visit')).toBe(false)
    expect(shouldPetalTransition('/visit', PETAL_PREVIEW_A)).toBe(false)
    expect(shouldPetalTransition('/visit', '/music')).toBe(false)
    expect(shouldPetalTransition('/', '/preview/petal-a')).toBe(false)
  })

  it('matches exactly the two prototype pathnames', () => {
    expect(isPetalPreviewPath('/preview/petal-a')).toBe(true)
    expect(isPetalPreviewPath('/preview/petal-b')).toBe(true)
    expect(isPetalPreviewPath('/preview/petal-a/')).toBe(false)
    expect(isPetalPreviewPath('/preview')).toBe(false)
    expect(isPetalPreviewPath('/preview/petal-c')).toBe(false)
  })

  it('strips query and hash before comparing', () => {
    expect(pathnameOf('/preview/petal-a?petals=5&dur=short')).toBe('/preview/petal-a')
    expect(pathnameOf('/preview/petal-b#top')).toBe('/preview/petal-b')
    expect(pathnameOf('https://hues.flowers/preview/petal-a?dur=short')).toBe('/preview/petal-a')
    expect(pathnameOf('/')).toBe('/')
  })

  it('keeps the prototypes out of the canonical inventory and generators', () => {
    expect(CANONICAL_ROUTES.some((route) => route.path.startsWith('/preview/'))).toBe(false)
    expect(buildSitemapXml()).not.toContain('/preview/')
    expect(buildRobotsTxt()).not.toContain('/preview/')
    expect(buildLlmsTxt()).not.toContain('/preview/')
  })

  it('keeps the prototypes unlinked from every nav surface', () => {
    const hrefs = [
      ...HEADER_NAV.map((item) => item.href),
      ...FOOTER_SITEMAP.map((item) => item.href),
      ...FOOTER_PHONE_LINKS.map((item) => item.href),
      ...MORE_SHEET_ROWS.map((item) => item.href),
    ]
    expect(hrefs.some((href) => href.includes('/preview/'))).toBe(false)
    // Tab membership lives in the kit source (importing it would drag
    // package sources into the app typecheck — scan the text instead).
    for (const file of [
      'content/site.ts',
      'renderer/shell.tsx',
      'packages/ui/src/shell/tabs.ts',
    ]) {
      expect(sourceOf(file)).not.toContain('/preview/')
    }
  })
})

// ---------------------------------------------------------------------------
// Variants, origins, direction, mode.
// ---------------------------------------------------------------------------

describe('petal variants and origins', () => {
  it('parses petals/dur with safe defaults', () => {
    expect(parsePetalVariant('?petals=5&dur=short')).toEqual({ petals: 5, dur: 'short' })
    expect(parsePetalVariant('?petals=3&dur=full')).toEqual(PETAL_DEFAULT_VARIANT)
    expect(parsePetalVariant('')).toEqual(PETAL_DEFAULT_VARIANT)
    expect(parsePetalVariant(null)).toEqual(PETAL_DEFAULT_VARIANT)
    expect(parsePetalVariant(undefined)).toEqual(PETAL_DEFAULT_VARIANT)
    expect(parsePetalVariant('?petals=9&dur=warp')).toEqual(PETAL_DEFAULT_VARIANT)
    expect(parsePetalVariant({ petals: '5', dur: 'short' })).toEqual({
      petals: 5,
      dur: 'short',
    })
    expect(parsePetalVariant({})).toEqual(PETAL_DEFAULT_VARIANT)
  })

  it('defaults the origin to lower-center and clamps taps to the viewport', () => {
    expect(defaultPetalOrigin({ w: 390, h: 844 })).toEqual({ x: 195, y: 658.32 })
    expect(clampPetalOrigin({ x: 100, y: 200 }, { w: 390, h: 844 })).toEqual({ x: 100, y: 200 })
    expect(clampPetalOrigin({ x: -40, y: 9999 }, { w: 390, h: 844 })).toEqual({ x: 0, y: 844 })
    expect(clampPetalOrigin({ x: NaN, y: 10 }, { w: 390, h: 844 })).toEqual(
      defaultPetalOrigin({ w: 390, h: 844 }),
    )
  })

  it('reverses only for history traversal', () => {
    expect(decidePetalDirection(true)).toBe('reverse')
    expect(decidePetalDirection(false)).toBe('forward')
  })

  it('prefers reduced-motion, then crossfade, then the transition', () => {
    expect(decidePetalMode({ reducedMotion: true, viewTransitions: true })).toBe('immediate')
    expect(decidePetalMode({ reducedMotion: true, viewTransitions: false })).toBe('immediate')
    expect(decidePetalMode({ reducedMotion: false, viewTransitions: false })).toBe('crossfade')
    expect(decidePetalMode({ reducedMotion: false, viewTransitions: true })).toBe('transition')
  })

  it('tracks the tapped origin and the popstate flag with freshness windows', () => {
    let at = 1000
    const coordinator = createPetalCoordinator({ now: () => at })
    const viewport = { w: 390, h: 844 }
    // No pointer yet: lower-center default.
    expect(coordinator.consumeOrigin(viewport)).toEqual(defaultPetalOrigin(viewport))
    expect(coordinator.consumeHistoryTraversal()).toBe(false)
    coordinator.notePointer(3900, -50)
    expect(coordinator.consumeOrigin(viewport)).toEqual({ x: 390, y: 0 })
    // Stale pointers fall back to the default.
    at += PETAL_POINTER_FRESH_MS + 1
    expect(coordinator.consumeOrigin(viewport)).toEqual(defaultPetalOrigin(viewport))
    coordinator.noteHistoryTraversal()
    expect(coordinator.consumeHistoryTraversal()).toBe(true)
    // One-shot: consumed flags never leak into the next navigation.
    expect(coordinator.consumeHistoryTraversal()).toBe(false)
    coordinator.noteHistoryTraversal()
    at += PETAL_POP_FRESH_MS + 1
    expect(coordinator.consumeHistoryTraversal()).toBe(false)
  })

  it('records pointerdown origins and popstate without touching navigation', () => {
    const coordinator = createPetalCoordinator()
    const window = new FakeWindow()
    coordinator.installGlobalListeners(window as unknown as Window)
    coordinator.installGlobalListeners(window as unknown as Window)
    // Installed once: a second call adds no duplicate listeners.
    expect(window.listeners.get('pointerdown')).toHaveLength(1)
    expect(window.listeners.get('popstate')).toHaveLength(1)
    window.emit('pointerdown', { clientX: 120, clientY: 700 })
    expect(coordinator.consumeOrigin({ w: 390, h: 844 })).toEqual({ x: 120, y: 700 })
    window.emit('popstate', {})
    expect(coordinator.consumeHistoryTraversal()).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Mask topology: one composite path(), matched from/to frames.
// ---------------------------------------------------------------------------

describe('petal mask frames', () => {
  it.each([3, 5] as const)('builds %i-lobe frames with matching topology', (petals) => {
    const origin: PetalPoint = { x: 120, y: 500 }
    const frames = buildPetalRevealFrames({
      origin,
      coverRadius: 1200,
      petals,
      reverse: false,
    })
    for (const frame of [frames.from, frames.to]) {
      expect(frame.startsWith('M ')).toBe(true)
      expect(frame.endsWith(' Z')).toBe(true)
      // Two cubic segments per lobe, no other commands: the frames
      // interpolate instead of crossfading.
      expect(countOccurrences(frame, 'C ')).toBe(petals * 2)
      expect(frame).not.toContain('L ')
      expect(frame).not.toContain('Q ')
      expect(frame).not.toContain('A ')
    }
    // The nub starts small at the origin; the cover clears the box.
    expect(PETAL_NUB_RADIUS).toBeLessThan(60)
    const numbers = frames.from.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
    for (let i = 0; i < numbers.length; i += 2) {
      const dx = (numbers[i] ?? 0) - origin.x
      const dy = (numbers[i + 1] ?? 0) - origin.y
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(PETAL_NUB_RADIUS * 1.05)
    }
  })

  it('mirrors the frames for reverse without changing topology', () => {
    const options = { origin: { x: 195, y: 400 }, coverRadius: 1000, petals: 5 as const }
    const forward = buildPetalRevealFrames({ ...options, reverse: false })
    const reverse = buildPetalRevealFrames({ ...options, reverse: true })
    expect(reverse.from).not.toBe(forward.from)
    expect(reverse.to).not.toBe(forward.to)
    expect(countOccurrences(reverse.from, 'C ')).toBe(countOccurrences(forward.from, 'C '))
    expect(countOccurrences(reverse.to, 'C ')).toBe(countOccurrences(forward.to, 'C '))
  })

  it('covers every content corner from any origin', () => {
    for (const origin of [
      { x: 0, y: 0 },
      { x: 390, y: 780 },
      { x: 195, y: 390 },
      { x: -50, y: 900 },
    ]) {
      const radius = petalCoverRadius(origin, 390, 780)
      for (const corner of [
        { x: 0, y: 0 },
        { x: 390, y: 0 },
        { x: 0, y: 780 },
        { x: 390, y: 780 },
      ]) {
        // Even the valleys (60% of radius) clear the farthest corner.
        expect(radius * 0.6).toBeGreaterThanOrEqual(
          Math.hypot(corner.x - origin.x, corner.y - origin.y),
        )
      }
    }
  })

  it('injects one composite mask: a single path() per frame, never wedges', () => {
    const frames = buildPetalRevealFrames({
      origin: { x: 100, y: 100 },
      coverRadius: 900,
      petals: 5,
      reverse: false,
    })
    const css = buildPetalKeyframesCss(frames)
    expect(css).toContain(`@keyframes ${PETAL_REVEAL_KEYFRAMES}`)
    expect(countOccurrences(css, 'clip-path')).toBe(2)
    expect(countOccurrences(css, 'path("M ')).toBe(2)
    expect(css).not.toMatch(/radial|wedge|conic/i)
  })

  it('varies the lobe profile (asymmetric, never uniform)', () => {
    // Same radius, different lobes reach different extents: the parsed
    // tip distances spread instead of landing on one circle.
    const frame = buildPetalMaskPath(0, 0, 100, 5)
    const numbers = frame.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
    const radii = []
    for (let i = 0; i < numbers.length; i += 2) {
      radii.push(Math.hypot(numbers[i] ?? 0, numbers[i + 1] ?? 0))
    }
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(20)
  })
})

// ---------------------------------------------------------------------------
// Choreography budgets.
// ---------------------------------------------------------------------------

describe('petal choreography budgets', () => {
  it('holds the brief totals: 650-750 full, 250-350 short', () => {
    expect(PETAL_TIMINGS.full.total).toBeGreaterThanOrEqual(650)
    expect(PETAL_TIMINGS.full.total).toBeLessThanOrEqual(750)
    expect(PETAL_TIMINGS.short.total).toBeGreaterThanOrEqual(250)
    expect(PETAL_TIMINGS.short.total).toBeLessThanOrEqual(350)
    expect(PETAL_TIMINGS.full.reveal).toBeLessThanOrEqual(PETAL_TIMINGS.full.total)
    expect(PETAL_TIMINGS.short.reveal).toBeLessThanOrEqual(PETAL_TIMINGS.short.total)
  })

  it('keeps the fallback crossfade at 150-200ms', () => {
    expect(PETAL_TIMINGS.crossfade.total).toBeGreaterThanOrEqual(150)
    expect(PETAL_TIMINGS.crossfade.total).toBeLessThanOrEqual(200)
    expect(PETAL_TIMINGS.crossfade.out + PETAL_TIMINGS.crossfade.in).toBe(
      PETAL_TIMINGS.crossfade.total,
    )
  })

  it('keeps the wash restrained and gone by ~750ms', () => {
    expect(PETAL_WASH_PEAK).toBeGreaterThanOrEqual(0.05)
    expect(PETAL_WASH_PEAK).toBeLessThanOrEqual(0.12)
    expect(PETAL_TIMINGS.full.wash).toBeLessThanOrEqual(750)
    expect(PETAL_TIMINGS.short.wash).toBeLessThanOrEqual(750)
  })

  it('mirrors the budgets in the snapshot stylesheet', () => {
    const css = sourceOf('renderer/petal-transition.css')
    // Reveal + curl durations per variant.
    expect(css).toContain(`petal-reveal-live ${PETAL_TIMINGS.full.reveal}ms`)
    expect(css).toContain(`petal-reveal-live ${PETAL_TIMINGS.short.reveal}ms`)
    expect(css).toContain(`petal-curl-old ${PETAL_TIMINGS.full.curl}ms`)
    expect(css).toContain(`petal-curl-old ${PETAL_TIMINGS.short.curl}ms`)
    // Heading settle: duration + delay per variant, 8px, no bounce curve.
    expect(css).toContain(
      `petal-heading-settle ${PETAL_TIMINGS.full.heading}ms`,
    )
    expect(css).toContain(`${PETAL_TIMINGS.full.headingDelay}ms both`)
    expect(css).toContain(
      `petal-heading-settle ${PETAL_TIMINGS.short.heading}ms`,
    )
    expect(css).toContain(`${PETAL_TIMINGS.short.headingDelay}ms both`)
    expect(css).toContain('translateY(8px)')
    // No spring/bounce curves and no overshooting bezier ordinates —
    // comments stripped, since the contract note names "bounce" itself.
    const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code).not.toMatch(/cubic-bezier\([^)]* [12]\.|spring|bounce/i)
  })

  it('names only the route main and the prototype heading', () => {
    const css = sourceOf('renderer/petal-transition.css')
    expect(countOccurrences(css, 'view-transition-name')).toBe(2)
    expect(css).toContain('main[data-route-main]')
    expect(css).toContain('.petal-prototype [data-route-title]')
    expect(css).not.toMatch(/topbar|tabbar|mini-?player|site-header|site-footer/)
  })

  it('keeps decorative layers aria-hidden with no pointer events', () => {
    expect(sourceOf('renderer/petal-transition.ts')).toContain("setAttribute('aria-hidden', 'true')")
    const css = sourceOf('renderer/petal-transition.css')
    expect(css).toContain('pointer-events: none')
  })
})

// ---------------------------------------------------------------------------
// Orchestration against the stub DOM.
// ---------------------------------------------------------------------------

describe('petal orchestration', () => {
  const viewport = { w: 390, h: 844 }

  it('reduced-motion commits immediately with no spatial animation', async () => {
    const { env, document } = makeEnv({ viewTransitions: true, reducedMotion: true })
    const coordinator = createPetalCoordinator()
    let renders = 0
    await coordinator.run(env, {
      toSearch: '?petals=5&dur=short',
      origin: { x: 120, y: 700 },
      viewport,
      historyTraversal: false,
      render: async () => {
        renders += 1
      },
    })
    expect(renders).toBe(1)
    // No animations anywhere, no injected keyframes, no overlays, no classes.
    expect(document.main?.recordedAnimations).toHaveLength(0)
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
  })

  it('falls back to a 150-200ms opacity crossfade without the API', async () => {
    const { env, document } = makeEnv({ viewTransitions: false })
    const coordinator = createPetalCoordinator()
    const order: string[] = []
    await coordinator.run(env, {
      toSearch: '?petals=3&dur=full',
      origin: null,
      viewport,
      historyTraversal: false,
      render: async () => {
        order.push('render')
      },
    })
    const animations = document.main?.recordedAnimations ?? []
    expect(animations).toHaveLength(2)
    const durations = animations.map(
      (animation) => (animation.options as { duration: number }).duration,
    )
    expect(durations).toEqual([PETAL_TIMINGS.crossfade.out, PETAL_TIMINGS.crossfade.in])
    expect(durations[0]! + durations[1]!).toBeGreaterThanOrEqual(150)
    expect(durations[0]! + durations[1]!).toBeLessThanOrEqual(200)
    // Opacity-only: no transform, no clip-path, on live DOM.
    for (const animation of animations) {
      for (const frame of animation.keyframes as Array<Record<string, unknown>>) {
        expect(Object.keys(frame).every((key) => key === 'opacity')).toBe(true)
      }
    }
    expect(order).toEqual(['render'])
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
  })

  it('runs the view transition with origin, variant, wash, and full cleanup', async () => {
    const { env, document } = makeEnv({ viewTransitions: true })
    const coordinator = createPetalCoordinator()
    let renders = 0
    const run = coordinator.run(env, {
      toSearch: { petals: '5', dur: 'short' },
      origin: { x: 120, y: 700 },
      viewport,
      historyTraversal: false,
      render: async () => {
        renders += 1
      },
    })
    await tick()
    // The transition started: variant classes up, keyframes injected.
    expect(document.transitions).toHaveLength(1)
    expect(document.documentElement.classList.contains('petal-transition')).toBe(true)
    expect(document.documentElement.classList.contains('petal-dur-short')).toBe(true)
    expect(document.documentElement.classList.contains('petal-count-5')).toBe(true)
    const style = liveNodes(document).find((node) => node.tagName === 'style')
    expect(style?.textContent).toContain(`@keyframes ${PETAL_REVEAL_KEYFRAMES}`)
    // The wash echoes the outgoing page (stub main is wash "a").
    const wash = liveNodes(document).find((node) => node.className.includes('petal-wash'))
    expect(wash?.className).toContain('petal-wash--a')
    expect(wash?.getAttribute('aria-hidden')).toBe('true')
    // Live main is never animated on the full path (snapshots + overlays only).
    expect(document.main?.recordedAnimations).toHaveLength(0)
    document.transitions[0]?.release()
    await run
    expect(renders).toBe(1)
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
    expect(document.documentElement.style.getProperty('--petal-ox')).toBeUndefined()
  })

  it('marks reverse navigations and defaults missing origins', async () => {
    const { env, document } = makeEnv({ viewTransitions: true })
    const coordinator = createPetalCoordinator()
    const run = coordinator.run(env, {
      toSearch: '',
      origin: null,
      viewport,
      historyTraversal: true,
      render: async () => {},
    })
    await tick()
    expect(document.documentElement.classList.contains('petal-reverse')).toBe(true)
    // Default lower-center origin reaches the snapshot custom properties.
    expect(document.documentElement.style.getProperty('--petal-ox')).toBe('195px')
    expect(document.documentElement.style.getProperty('--petal-oy')).toBe('658px')
    document.transitions[0]?.release()
    await run
    expect(liveNodes(document)).toHaveLength(0)
  })

  it('lets the latest navigation win: rapid A→B→A strands no overlay', async () => {
    const { env, document } = makeEnv({ viewTransitions: true })
    const coordinator = createPetalCoordinator()
    const order: string[] = []
    const first = coordinator.run(env, {
      toSearch: '?petals=5&dur=full',
      origin: { x: 40, y: 700 },
      viewport,
      historyTraversal: false,
      render: async () => {
        order.push('first')
      },
    })
    await tick()
    expect(document.transitions).toHaveLength(1)
    expect(liveNodes(document).length).toBeGreaterThan(0)
    // Second navigation before the first finished: teardown + new transition.
    const second = coordinator.run(env, {
      toSearch: '?petals=3&dur=short',
      origin: { x: 350, y: 700 },
      viewport,
      historyTraversal: false,
      render: async () => {
        order.push('second')
      },
    })
    await tick()
    expect(document.transitions).toHaveLength(2)
    document.transitions[1]?.release()
    await second
    await first
    // Both renders committed in order; no node, animation, or class survives.
    expect(order).toEqual(['first', 'second'])
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
  })

  it('cleans up when the render fails, then propagates the error', async () => {
    const { env, document } = makeEnv({ viewTransitions: true })
    const coordinator = createPetalCoordinator()
    const failure = new Error('route exploded')
    await expect(
      coordinator.run(env, {
        toSearch: '',
        origin: null,
        viewport,
        historyTraversal: false,
        render: async () => {
          throw failure
        },
      }),
    ).rejects.toBe(failure)
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
  })

  it('cleans up when the crossfade render fails', async () => {
    const { env, document } = makeEnv({ viewTransitions: false })
    const coordinator = createPetalCoordinator()
    const failure = new Error('route exploded')
    await expect(
      coordinator.run(env, {
        toSearch: '',
        origin: null,
        viewport,
        historyTraversal: false,
        render: async () => {
          throw failure
        },
      }),
    ).rejects.toBe(failure)
    expect(liveNodes(document)).toHaveLength(0)
  })

  it('cancel() is idempotent and clears everything', async () => {
    const { env, document } = makeEnv({ viewTransitions: true })
    const coordinator = createPetalCoordinator()
    coordinator.cancel(env)
    const run = coordinator.run(env, {
      toSearch: '',
      origin: null,
      viewport,
      historyTraversal: false,
      render: async () => {},
    })
    await tick()
    expect(liveNodes(document).length).toBeGreaterThan(0)
    coordinator.cancel(env)
    coordinator.cancel(env)
    expect(liveNodes(document)).toHaveLength(0)
    expect(document.documentElement.classList.toArray()).toHaveLength(0)
    document.transitions[0]?.release()
    await run
    expect(liveNodes(document)).toHaveLength(0)
  })

  it('commits plainly when the main is missing', async () => {
    const { env, document } = makeEnv({ viewTransitions: false })
    document.main = null
    const coordinator = createPetalCoordinator()
    let renders = 0
    await coordinator.run(env, {
      toSearch: '',
      origin: null,
      viewport,
      historyTraversal: false,
      render: async () => {
        renders += 1
      },
    })
    expect(renders).toBe(1)
  })
})
