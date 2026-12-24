import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import './motes.css'

/*
  Golden motes (Dustin, 2026-12-23): pollen in late sun, drifting
  over the home page's opening paintings. Two dozen soft gold specks
  rise slowly and twinkle as they go. Compositor-only motion
  (transform/opacity through WAAPI, the butterflies' pattern), nodes
  removed on unmount, and nothing at all for visitors who prefer
  reduced motion.

  Like dusk mode, the specks are deterministic for checks: an
  explicit ?motes=1 / ?motes=0 wins, and automated browsers see the
  still painting unless they ask for motes by name, so screenshot
  baselines never depend on where a speck happened to be.
*/

const MOTE_COUNT = 22

export function motesEnabled(search: string, webdriver: boolean): boolean {
  const param = new URLSearchParams(search).get('motes')
  if (param === '1' || param === 'on') return true
  if (param === '0' || param === 'off') return false
  return !webdriver
}

export function Motes(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = ref.current
    if (host === null) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!motesEnabled(window.location.search, navigator.webdriver === true)) {
      return
    }
    const animations: Animation[] = []
    const nodes: HTMLSpanElement[] = []
    for (let i = 0; i < MOTE_COUNT; i++) {
      const mote = document.createElement('span')
      mote.className = 'hues-mote'
      const size = 3 + Math.random() * 4
      mote.style.width = `${size.toFixed(1)}px`
      mote.style.height = `${size.toFixed(1)}px`
      mote.style.left = `${(Math.random() * 98).toFixed(2)}%`
      mote.style.top = `${(45 + Math.random() * 52).toFixed(2)}%`
      host.appendChild(mote)
      nodes.push(mote)
      const rise = 42 + Math.random() * 56
      const sway = (Math.random() * 2 - 1) * 16
      const duration = 9000 + Math.random() * 9000
      animations.push(
        mote.animate(
          [
            {
              transform: 'translate3d(0px, 0px, 0px)',
              opacity: '0',
            },
            { opacity: '0.9', offset: 0.18 },
            { opacity: '0.5', offset: 0.62 },
            {
              transform: `translate3d(${sway.toFixed(1)}px, ${(-rise).toFixed(1)}px, 0px)`,
              opacity: '0',
            },
          ],
          {
            duration,
            delay: -Math.random() * duration,
            iterations: Infinity,
            easing: 'ease-in-out',
          },
        ),
      )
    }
    return () => {
      for (const animation of animations) animation.cancel()
      for (const node of nodes) node.remove()
    }
  }, [])

  return <div ref={ref} className="hues-motes" aria-hidden="true" />
}
