import { useEffect } from 'react'

/*
  Dusk mode (Dustin, 2026-12-23): in the visitor's evening hours the
  site settles into golden hour — the palette warms and string lights
  come on along the header (see dusk.css). Pure presentation: a
  data-dusk attribute on <html> that CSS keys off. Daylight is the
  default and the prerender; layout never changes, and the modern
  daylight rendering is untouched.

  The decision is deterministic for checks: an explicit preview
  (?dusk=1 / ?dusk=0) wins over everything, and automated browsers
  always see daylight unless they ask for dusk by name — screenshot
  baselines must never depend on what o'clock a test runner thinks
  it is.
*/

export const DUSK_START_HOUR = 17 // 5:00 PM local
export const DUSK_END_HOUR = 7 // 7:00 AM local

export function isDuskHour(hour: number): boolean {
  return hour >= DUSK_START_HOUR || hour < DUSK_END_HOUR
}

export function resolveDusk(args: {
  search: string
  webdriver: boolean
  now: Date
}): boolean {
  const param = new URLSearchParams(args.search).get('dusk')
  if (param === '1' || param === 'on') return true
  if (param === '0' || param === 'off') return false
  if (args.webdriver) return false
  return isDuskHour(args.now.getHours())
}

export function useDuskMode(): void {
  useEffect(() => {
    const apply = (): void => {
      const on = resolveDusk({
        search: window.location.search,
        webdriver: navigator.webdriver === true,
        now: new Date(),
      })
      if (on) {
        document.documentElement.dataset.dusk = 'true'
      } else {
        delete document.documentElement.dataset.dusk
      }
    }
    apply()
    // Re-check every minute so a page left open settles into evening
    // (or lifts out of it) on its own, no reload needed.
    const timer = window.setInterval(apply, 60_000)
    return () => {
      window.clearInterval(timer)
    }
  }, [])
}
