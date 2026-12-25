import { useEffect, useState } from 'react'

/*
  After Dusk (Dustin, 2026-12-23): the site's after-dark reskin.
  Sapphire palette, After Dusk illustrations in place of the daytime
  paintings, fireflies instead of butterflies — and no string lights
  anywhere outside the illustrations themselves.

  Active when the visitor's local time is at or after 17:00 and before
  07:00. Prototype overrides: ?afterdusk=1 (or ?dusk=1) forces it on,
  ?afterdusk=0 forces daylight. Automated browsers stay in daylight
  unless an override forces it, so the visual gate never sees dusk.
*/

function computeAfterDusk(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  const override = params.get('afterdusk') ?? params.get('dusk')
  if (override === '1' || override === 'on' || override === 'true') return true
  if (override === '0' || override === 'off' || override === 'false') return false
  if (navigator.webdriver) return false
  const hour = new Date().getHours()
  return hour >= 17 || hour < 7
}

export function useAfterDusk(): boolean {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const update = (): void => {
      const on = computeAfterDusk()
      setActive(on)
      if (on) {
        document.documentElement.setAttribute('data-after-dusk', 'true')
      } else {
        document.documentElement.removeAttribute('data-after-dusk')
      }
    }
    update()
    const timer = window.setInterval(update, 60_000)
    return () => {
      window.clearInterval(timer)
      document.documentElement.removeAttribute('data-after-dusk')
    }
  }, [])

  return active
}
