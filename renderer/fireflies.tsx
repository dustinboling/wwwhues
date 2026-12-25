/* eslint-disable hues/no-raw-px -- the burst geometry mirrors the
 * butterfly flight it replaces (renderer/butterflies.tsx): the 104px
 * launch line is the tab-bar clearance both flights share. */
import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import './after-dusk.css'

/*
  Fireflies for After Dusk (Dustin, 2026-12-23): warm golden-green
  points with soft halos. Two hosts:
  - FireflyField: a still, twinkling drift INSIDE an illustration
    frame (never loose on the page — lights live inside the art).
  - FireflyBurst: the Seasons-press flight after dusk, replacing the
    butterflies; the same press in daylight keeps the butterflies.
  Reduced motion gets no fireflies at all.
*/

interface Speck {
  left: number
  top: number
  size: number
  delay: number
  duration: number
  soft: boolean
}

/** Deterministic scatter (seeded), so every frame's drift is stable. */
function makeSpecks(count: number, seed: number): Speck[] {
  const specks: Speck[] = []
  let state = seed * 2654435761
  const next = (): number => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
  for (let i = 0; i < count; i++) {
    const soft = next() < 0.3
    specks.push({
      left: 4 + next() * 92,
      top: 8 + next() * 84,
      size: soft ? 9 + next() * 5 : 3.5 + next() * 4,
      delay: next() * 6,
      duration: 7 + next() * 7,
      soft,
    })
  }
  return specks
}

export function FireflyField({
  seed = 1,
  count = 18,
}: {
  seed?: number
  count?: number
}): JSX.Element | null {
  const [specks] = useState<Speck[]>(() => makeSpecks(count, seed))
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return null
  }
  return (
    <span aria-hidden="true" className="after-dusk-fireflies">
      {specks.map((s, i) => (
        <span
          key={i}
          className={s.soft ? 'after-dusk-firefly after-dusk-firefly--soft' : 'after-dusk-firefly'}
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
          }}
        />
      ))}
    </span>
  )
}

interface Floater {
  id: number
  xOff: number
  size: number
  delay: number
  dur: number
  drift: number
}

let nextFloaterId = 1

function makeFloaters(count: number): Floater[] {
  const batch: Floater[] = []
  for (let i = 0; i < count; i++) {
    batch.push({
      id: nextFloaterId++,
      xOff: (Math.random() - 0.5) * 220,
      size: 4 + Math.random() * 5,
      delay: Math.random() * 500,
      dur: 4200 + Math.random() * 2200,
      drift: (Math.random() - 0.5) * 160,
    })
  }
  return batch
}

function FloaterDot({ floater, vh }: { floater: Floater; vh: number }): JSX.Element {
  const ref = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (el === null) return
    const steps = 8
    const frames: Keyframe[] = []
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const x = floater.drift * t + Math.sin(t * Math.PI * 2.6 + floater.id) * 26 * (1 - t * 0.4)
      const y = -vh * 0.72 * t
      frames.push({
        transform: `translate(${x}px, ${y}px)`,
        opacity: t < 0.15 ? String(t / 0.15) : t > 0.8 ? String(1 - (t - 0.8) / 0.2) : '1',
        offset: t,
      })
    }
    const anim = el.animate(frames, {
      duration: floater.dur,
      delay: floater.delay,
      easing: 'ease-out',
      fill: 'both',
    })
    return () => anim.cancel()
  }, [floater, vh])

  return (
    <span
      ref={ref}
      className="after-dusk-floater"
      style={{
        left: `calc(50% + ${floater.xOff}px)`,
        bottom: '104px',
        width: floater.size,
        height: floater.size,
      }}
    />
  )
}

export function FireflyBurst({ burstKey }: { burstKey: number }): JSX.Element | null {
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [vh, setVh] = useState(800)

  useEffect(() => {
    if (burstKey === 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setVh(window.innerHeight)
    const batch = makeFloaters(18)
    setFloaters((cur) => [...cur.slice(-24), ...batch])
    const t = setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id))
      setFloaters((cur) => cur.filter((f) => !ids.has(f.id)))
    }, 7200)
    return () => clearTimeout(t)
  }, [burstKey])

  if (floaters.length === 0) return null
  return (
    <div aria-hidden="true" className="after-dusk-burst-layer">
      {floaters.map((f) => (
        <FloaterDot key={f.id} floater={f} vh={vh} />
      ))}
    </div>
  )
}
