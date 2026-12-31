// Prepares the SPA's static-asset dir (public-spa/) before vike build.
//
// Vite copies public-spa/ → dist/client/ verbatim; with publicDir pointed
// here, NOTHING from the Next.js public/ tree leaks into the SPA build.
// Everything written is generated from repo sources (no hand-maintained
// copies that can drift):
//   _headers            from the kit's security-headers module (SecOps #1:
//                       the same module the Worker code applies — one policy,
//                       two serving paths).
//   ga-bootstrap.js     the gtag bootstrap (kit renderGaBootstrap): the
//                       standard snippet as a same-origin file, since
//                       script-src has no 'unsafe-inline' for it inline.
//   sw-m.js             the legacy kill-switch (kit LEGACY_KILL_SWITCH_SOURCE):
//                       existing /m-scope registrations update to it, then it
//                       unregisters itself and clears the old caches (Perf #6).
//   m-icons/*           installability art, copied from the current site's
//                       public/m-icons (the manifest references these paths
//                       byte-identical; the Elena pipeline re-cuts them).
//   apple-touch-icon.png  iOS home-screen icon (iOS ignores manifest icons).

import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public-spa')

// Deep file imports (not the package root): the kit's dist root uses
// extensionless re-exports that plain Node ESM cannot resolve — the
// bundlers handle them, this script cannot. Same modules, same bytes.
const { buildSecurityHeaders } = await import('../packages/ui/dist/security/headers.js')
const { LEGACY_KILL_SWITCH_SOURCE } = await import('../packages/ui/dist/sw/kill-switch.js')
const { renderGaBootstrap } = await import('../packages/ui/dist/analytics.js')

mkdirSync(join(out, 'm-icons'), { recursive: true })

const headers = buildSecurityHeaders({
  mediaDomain: 'https://media.hues.flowers',
  allowTurnstile: true,
  allowGoogleAnalytics: true,
  // Same justification as the Worker path (server/api.ts): React sets
  // presentation through style props; script-src stays strict.
  allowInlineStyles: true,
})
const lines = ['/*']
for (const [name, value] of Object.entries(headers)) {
  lines.push(`  ${name}: ${value}`)
}
writeFileSync(join(out, '_headers'), `${lines.join('\n')}\n`)

writeFileSync(join(out, 'ga-bootstrap.js'), renderGaBootstrap())

// After Dusk boot (Dustin, 2026-12-29: no day-theme flash before the
// dusk theme loads). A tiny synchronous same-origin script in <head>
// decides dusk before first paint — same rule as renderer/after-dusk.ts
// (stored hues-theme choice first, else 17:00-07:00 local,
// ?afterdusk override, webdriver stays daylight) —
// sets the attribute the CSS keys on, paints the ground sapphire, and
// swaps theme-color, all before the app bundle arrives. The sapphire
// literal is the --after-dusk-theme value; a boot script cannot read
// CSS variables before the stylesheet exists.
/* eslint-disable hues/no-raw-hex -- pre-paint boot literal, see above */
writeFileSync(
  join(out, 'after-dusk-boot.js'),
  `(function(){try{var p=new URLSearchParams(location.search);var o=p.get('afterdusk')||p.get('dusk');var on;if(o==='1'||o==='on'||o==='true')on=true;else if(o==='0'||o==='off'||o==='false')on=false;else{var t=null;try{t=localStorage.getItem('hues-theme')}catch(e){}if(t==='dusk')on=true;else if(t==='day')on=false;else if(navigator.webdriver)on=false;else{var h=new Date().getHours();on=h>=17||h<7}}if(on){document.documentElement.setAttribute('data-after-dusk','true');document.documentElement.style.backgroundColor='#00275e';var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#00275e')}}catch(e){}})();\n`,
)
/* eslint-enable hues/no-raw-hex */

writeFileSync(join(out, 'sw-m.js'), `${LEGACY_KILL_SWITCH_SOURCE}`)

for (const icon of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
  copyFileSync(join(root, 'public', 'm-icons', icon), join(out, 'm-icons', icon))
}

// After Dusk illustrations and icons (Dustin, 2026-12-23): the painted
// night set lives in public/after-dusk/ until the final set moves to
// the media bucket; the SPA serves them same-origin meanwhile. Copied
// recursively: the four scene paintings at the top, every swapped
// illustration under art/, and the sapphire icon set under icons/.
mkdirSync(join(out, 'after-dusk'), { recursive: true })
const copyAfterDusk = (fromDir, toDir) => {
  mkdirSync(toDir, { recursive: true })
  for (const entry of readdirSync(fromDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      copyAfterDusk(join(fromDir, entry.name), join(toDir, entry.name))
    } else if (entry.name.endsWith('.webp') || entry.name.endsWith('.png')) {
      copyFileSync(join(fromDir, entry.name), join(toDir, entry.name))
    }
  }
}
copyAfterDusk(join(root, 'public', 'after-dusk'), join(out, 'after-dusk'))

// Real photographs served same-origin (Dustin's 2026-12-29 set):
// public/photos/*.webp copied verbatim.
mkdirSync(join(out, 'photos'), { recursive: true })
for (const entry of readdirSync(join(root, 'public', 'photos'))) {
  if (entry.endsWith('.webp')) copyFileSync(join(root, 'public', 'photos', entry), join(out, 'photos', entry))
}

console.log('prepare-spa-public: wrote public-spa/ (_headers, ga-bootstrap.js, sw-m.js, m-icons/)')
