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

/*
  Iconography after dusk: the browser icon, the Apple touch icon and
  the theme colour trade their daytime dress for the sapphire set in
  /after-dusk/icons/. Originals are remembered and restored at dawn.
  (An already-installed PWA keeps the icon it was installed with —
  the manifest is a static file; the swap covers the live browser
  chrome and any home-screen add made after dark.)
*/
let iconOriginals: { apple: string | null; theme: string | null } | null = null

function duskThemeColor(): string {
  // The sapphire lives in after-dusk.css as --after-dusk-theme; read
  // the computed value so no raw colour is named here.
  return getComputedStyle(document.documentElement).getPropertyValue('--after-dusk-theme').trim()
}

function applyDuskIcons(on: boolean): void {
  const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (iconOriginals === null) {
    iconOriginals = {
      apple: apple?.getAttribute('href') ?? null,
      theme: theme?.getAttribute('content') ?? null,
    }
  }
  if (on) {
    if (apple !== null) apple.setAttribute('href', '/after-dusk/icons/apple-touch-icon.png')
    if (theme !== null) theme.setAttribute('content', duskThemeColor())
    if (icon === null) {
      icon = document.createElement('link')
      icon.setAttribute('rel', 'icon')
      document.head.appendChild(icon)
    }
    icon.setAttribute('href', '/after-dusk/icons/icon-192.png')
    icon.setAttribute('type', 'image/png')
  } else {
    if (apple !== null && iconOriginals.apple !== null) apple.setAttribute('href', iconOriginals.apple)
    if (theme !== null && iconOriginals.theme !== null) theme.setAttribute('content', iconOriginals.theme)
    if (icon !== null) icon.setAttribute('href', '/m-icons/icon-192.png')
  }
}

/*
  Many components use this hook at once (the shell, the home page, and
  every swapped image), so the <html> attribute and the icon swap are
  reference-counted: the first mounted instance turns dusk on, and it
  lifts only when the last instance unmounts. Without the count, any
  single image unmounting would strip the attribute from a page that
  is still after dusk.
*/
let duskMounts = 0

export function useAfterDusk(): boolean {
  // Initial state reads the boot script's verdict (after-dusk-boot.js
  // ran in <head> before first paint), so dusk illustrations render
  // on the first client pass instead of swapping in after mount.
  const [active, setActive] = useState(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-after-dusk') === 'true',
  )

  useEffect(() => {
    duskMounts += 1
    const update = (): void => {
      const on = computeAfterDusk()
      setActive(on)
      if (on) {
        document.documentElement.setAttribute('data-after-dusk', 'true')
      } else {
        document.documentElement.removeAttribute('data-after-dusk')
      }
      applyDuskIcons(on)
    }
    update()
    const timer = window.setInterval(update, 60_000)
    return () => {
      window.clearInterval(timer)
      duskMounts -= 1
      if (duskMounts <= 0) {
        duskMounts = 0
        document.documentElement.removeAttribute('data-after-dusk')
        applyDuskIcons(false)
      }
    }
  }, [])

  return active
}
