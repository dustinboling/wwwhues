import { useEffect, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import {
  AppShell,
  HUES_TABS,
  Icon,
  IdlePlayerButton,
  Link,
  MiniPlayer,
  OfflineBanner,
  PlayerChip,
  Sheet,
  SheetRow,
  SiteFooter,
  SiteHeader,
  TabBar,
  TopBar,
  UpdateNotice,
  deregisterLegacyWorkers,
  focusRouteTarget,
  setMediaBaseUrl,
  transformUrl,
  useAnnouncer,
} from '@hues/ui'
import { Image } from './dusk-image'
import type { TabDefinition } from '@hues/ui'
import { tokens } from '@hues/tokens/tokens'
import { QueryClientProvider } from '@tanstack/react-query'
import { usePageContext } from 'vike-react/usePageContext'
import { AccountProvider, useAccount } from './account'
import { ButterflyLayer } from './butterflies'
import { useAfterDusk } from './after-dusk'
import { ThemeSwitcher } from './theme-switcher'
import { AFTER_DUSK_ART } from './after-dusk-art'
import { FireflyBurst } from './fireflies'
import './after-dusk.css'
import { HuesScriptLogo } from './logo'
import { MenuBadge } from './menu-badge'
import { huesQueryClient, useHourBoundarySync } from './queries'
import { ShareButton } from './share-button'
import { FacebookIcon, InstagramIcon, MailIcon, TikTokIcon } from './social-icons'
import {
  CONTACT_PHONE_HREF,
  FOOTER_BUSINESS_NAME,
  FOOTER_CITY,
  FOOTER_ENTRANCE,
  FOOTER_PHONE_COLOPHON,
  FOOTER_PHONE_CONTACT,
  FOOTER_PHONE_DISPLAY,
  FOOTER_PHONE_FULL_SITE,
  FOOTER_PHONE_LEAD,
  FOOTER_PHONE_LINKS,
  FOOTER_PHONE_SIGNOFF,
  FOOTER_SITEMAP,
  FOOTER_SOCIAL_CHIPS,
  FOOTER_SOCIALS_LABEL,
  FOOTER_STREET,
  HEADER_NAV,
  MORE_SHEET_ROWS,
  PARK_SIGNOFF,
  SHELL_ART,
} from '../content/site'
import {
  currentTrack,
  formatTime,
  nextTrack,
  playParkMusic,
  previousTrack,
  restorePlayback,
  seekTo,
  setVolume,
  stopPlayer,
  toggleMute,
  togglePlay,
  useAudioProgress,
  usePlayerState,
  usePlayerVolume,
} from './player'
import { MUSIC_SETS, SOUND_OF_HUES, musicSetByKey } from '../content/music'

// Media layer bootstrap (plan §1d): every image in the app resolves
// against the media domain. Idempotent; runs once per environment.
setMediaBaseUrl('https://media.hues.flowers')

const SOCIAL_ICONS = {
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
  mail: MailIcon,
} as const

// Round icon links at the foot of the More sheet — the share round
// first (the ShareButton below), then the socials: production's
// SHEET_SOCIALS verbatim (src/app/m/TabBar.tsx in huesflowers-live).
const SHEET_SOCIALS: {
  href: string
  label: string
  Icon: () => JSX.Element
}[] = [
  { href: 'https://instagram.com/huesflowers', label: 'Hues on Instagram', Icon: InstagramIcon },
  { href: 'https://www.facebook.com/HuesFlowerFarm', label: 'Hues on Facebook', Icon: FacebookIcon },
  { href: 'https://www.tiktok.com/@www.hues.flowers', label: 'Hues on TikTok', Icon: TikTokIcon },
  { href: 'mailto:hello@hues.flowers', label: 'Email Hues', Icon: MailIcon },
]

// The account round is a real link to /account (never a click-handler
// button — Bea §1.5(3)): the person glyph signed out, the account
// initial signed in, updating shell-wide the moment identity changes.
function AccountLink(): JSX.Element {
  const { state } = useAccount()
  if (state.status === 'in') {
    const initial = state.visitor.name.trim().charAt(0).toUpperCase() || '•'
    return (
      <Link
        href="/account"
        context="nav"
        aria-label={`Account, signed in as ${state.visitor.name}`}
        className="hues-account-button"
      >
        <span aria-hidden="true" className="hues-account-button__initial">
          {initial}
        </span>
      </Link>
    )
  }
  return (
    <Link href="/account" context="nav" aria-label="Account" className="hues-account-button">
      <Icon name="person" size={20} />
    </Link>
  )
}

// A11y #1/#2: on every client-side route change, move focus to the
// route's h1 (fallback: main) and announce the new page. Rendered inside
// AppShell so the announcer context is available. Pathname-guarded so
// StrictMode's double effect never announces the initial load.
function RouteAnnouncer(): null {
  const { urlPathname } = usePageContext()
  const announce = useAnnouncer()
  const previous = useRef(urlPathname)
  useEffect(() => {
    if (previous.current === urlPathname) return
    previous.current = urlPathname
    focusRouteTarget()
    announce(`${document.title} page`)
  }, [urlPathname, announce])
  return null
}

// Route chrome modes (P10c, P10d, P10e1, P10e2b, P10e3, P10e4b): most
// routes wear the unified shell — TopBar + phone footer below 768px,
// SiteHeader + desktop footer above. Eight routes match production's
// own chrome instead: /nursery has no /m page, so phones get
// production's desktop header and footer (P10c); P10e3 extends that
// mode to /terms, /privacy, /working-on, and /floral-park, which
// likewise have no /m edition — production's phone presentation IS
// the desktop page. /about's phone telling carries the story's own
// tagline footer, so the shell's phone footer stays away. The /admin
// dashboard (Part 2) carries its own chrome; the retired per-board
// admin pages and their mappings are gone with them (the chrome-admin
// and chrome-bare CSS stays for Part 2 to reuse). P10e1:
// production's inner /m pages (gather, help, account, volunteer,
// visit) carry no footer at all — only /m home does — so the shell's
// phone footer stays away there too (the 404 rule keys off the
// rendered NotFound in CSS, since unknown URLs share no one path).
// P10e2b: the same holds for /m arcade, music, sponsor, season, and
// the season hub — production's /m shell has no footer on these, so
// they join chrome-nofoot; home keeps its footer. P10e4b: the mirror
// of the P10c mode — /help and /arcade have no DESKTOP edition
// (production serves src/app/m/help and src/app/m/arcade at every
// width, Shell2 phone chrome with the tab bar and no footer), so at
// desktop widths these routes wear the phone TopBar + tab bar instead
// of the desktop header + footer (chrome-m, desktop-width only —
// their phone presentation is the shared phone shell, unchanged).
// P10e5b put /season/* in chrome-m too — production likewise serves
// the /m season detail at every width — but Dustin's December tablet
// report retired that parity for the season routes: a blown-up phone
// page is not a tablet presentation. The details wear the unified
// shell now (SiteHeader + desktop footer at ≥768px) with the
// season-hub chrome-nofoot precedent below it, so the phone
// presentation — TopBar + tab bar, no footer — renders byte-for-byte
// as before. Prerender-safe: urlPathname is known at build time.
function chromeClassFor(pathname: string): string | undefined {
  if (
    pathname === '/nursery' ||
    pathname === '/terms' ||
    pathname === '/privacy' ||
    pathname === '/working-on' ||
    pathname === '/floral-park'
  )
    return 'hues-shell--chrome-desktop'
  if (pathname === '/about') return 'hues-shell--chrome-story'
  if (pathname === '/help' || pathname === '/arcade')
    return 'hues-shell--chrome-m hues-shell--chrome-nofoot'
  if (
    pathname === '/gather' ||
    pathname === '/account' ||
    pathname === '/volunteer' ||
    pathname === '/visit' ||
    pathname === '/music' ||
    pathname === '/sponsor' ||
    pathname === '/whats-in-season' ||
    pathname.startsWith('/season/')
  )
    return 'hues-shell--chrome-nofoot'
  return undefined
}

// Player placement width: the shell's desktop-breakpoint token, never a
// literal (quasis carry no px, the value arrives from @hues/tokens).
// Prerender-safe: no window on the server, and the prerender is idle, so
// the player is absent either way until the client restores playback.
function useDesktopWidth(): boolean {
  const media = `(min-width: ${tokens['shell-desktop-breakpoint']})`
  const [wide, setWide] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(media).matches
      : false,
  )
  useEffect(() => {
    const query = window.matchMedia(media)
    const update = (): void => setWide(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [media])
  return wide
}

function tabArt(afterDusk: boolean): { tabs: TabDefinition[]; discArt: string; plateArt: string } {
  // After dusk the tab bar wears its night dress: the same plate, disc
  // and medallions re-rendered on sapphire (AFTER_DUSK_ART), geometry
  // untouched.
  const artFor = (key: string, width: 320 | 768): string =>
    afterDusk && AFTER_DUSK_ART[key] !== undefined ? AFTER_DUSK_ART[key] : transformUrl({ key, width })
  return {
    tabs: HUES_TABS.map((tab) => ({
      ...tab,
      medallion: artFor(
        tab.id === 'seasons' ? SHELL_ART.seasonsDisc : (SHELL_ART.tabs[tab.id] ?? SHELL_ART.tabPlate),
        320,
      ),
    })),
    discArt: artFor(SHELL_ART.seasonsDisc, 320),
    plateArt: artFor(SHELL_ART.tabPlate, 768),
  }
}

export function SiteShell({ children }: { children: ReactNode }): JSX.Element {
  return (
    <QueryClientProvider client={huesQueryClient()}>
      <AccountProvider>
        <ShellInner>{children}</ShellInner>
      </AccountProvider>
    </QueryClientProvider>
  )
}

function ShellInner({ children }: { children: ReactNode }): JSX.Element {
  const { urlPathname } = usePageContext()
  const [moreOpen, setMoreOpen] = useState(false)
  // Seasons butterfly burst (production src/app/m/TabBar.tsx): each disc
  // press bumps the counter and the layer flies one batch of 16. Held in
  // the shell — the bar is a kit component, the burst host app-side.
  const [burstKey, setBurstKey] = useState(0)
  const [swApply, setSwApply] = useState<(() => void) | null>(null)
  const [offlineSince, setOfflineSince] = useState<number | null>(null)
  const { state: accountState } = useAccount()
  // After Dusk (Dustin, 2026-12-23): after dark the shell wears the
  // sapphire reskin (renderer/after-dusk.css, keyed off the attribute
  // this hook sets on <html>) and the Seasons press releases fireflies
  // instead of butterflies.
  const afterDusk = useAfterDusk()
  const art = tabArt(afterDusk)
  // The account row's note: production shows "Signed in as {first
  // name}" when there's a session, nothing otherwise. Production
  // fetches on open; the shell's session query already holds identity.
  const accountNote =
    accountState.status === 'in' ? `Signed in as ${accountState.visitor.name.split(' ')[0]}` : null
  // Hour-boundary sync for the live-data regions (Nadia §5 table):
  // mount + visibility return come from the query defaults.
  useHourBoundarySync()
  // The shell player engine (Nadia §4.4): two crossfading decks living
  // in the shell, so playback survives client-side navigation. /music is
  // the player's full view, so the playing bar stays away there — but
  // the idle note button shows everywhere (Dustin 2026-12-07: the
  // player lives in the header at all times), /music included.
  const player = usePlayerState()
  const song = currentTrack(player)
  // Full-transport feeds for the in-header MiniPlayer (Dustin
  // 2026-12-10): live seek position plus the volume preference, from
  // the primary deck — the Music page's Progress reads the same
  // hooks, so every surface stays in sync.
  const { currentTime, duration } = useAudioProgress(song !== null)
  const playerVolume = usePlayerVolume()
  const miniTrack =
    song === null || urlPathname === '/music'
      ? null
      : {
          title: song.title,
          setLabel: `${player.groupLabel ?? 'The Sound of Hues'} · The Sound of Hues`,
          href: '/music',
        }
  // The expanded panels' shared album cover: the current set's cover
  // while a track is loaded, the default collection's cover idle. One
  // cover per collection, never per-song art (Dustin 2026-12-07).
  const playingSet = player.groupKey === null ? undefined : musicSetByKey(player.groupKey)
  const playingCover =
    playingSet === undefined ? null : { src: playingSet.coverUrl, alt: playingSet.coverAlt }
  const defaultSet = MUSIC_SETS[0]
  const idlePlayer =
    song === null && defaultSet !== undefined ? (
      <IdlePlayerButton
        title={SOUND_OF_HUES.heading}
        setLabel={defaultSet.label}
        coverSrc={defaultSet.coverUrl}
        coverAlt={defaultSet.coverAlt}
        onPlay={playParkMusic}
      />
    ) : null

  // An interrupted session restores paused at its song, once, on mount
  // (client-only — the prerender is always idle).
  useEffect(() => {
    restorePlayback()
  }, [])
  // Player placement — one instance only, ever (Dustin 2026-12-07: the
  // player lives in the header at all times). The VISIBLE header carries
  // it: the TopBar below 768px — and on the chrome-m routes (/help,
  // /arcade) at every width, since they wear the phone TopBar
  // + tab bar instead of the desktop header — the SiteHeader everywhere
  // else (including below 768px on the no-/m routes that wear it there;
  // chrome-bare hides the whole frame, player with it). While no track
  // has started the slot holds the idle note button; a loaded track
  // holds the MiniPlayer row in the desktop SiteHeader and the miniature
  // chip in every phone header. The floating corner card is gone: no
  // placement renders it at any width.
  const wide = useDesktopWidth()
  const chromeMode = chromeClassFor(urlPathname) ?? ''
  const chromeM = chromeMode.includes('chrome-m')
  const chromeDesktop = chromeMode.includes('chrome-desktop')
  const topBarPlayer = (!wide && !chromeDesktop) || (wide && chromeM)
  const siteHeaderPlayer = (wide && !chromeM) || (!wide && chromeDesktop)

  // Route changes close the More sheet (the overlay-history hook drops
  // the pushed entry silently on this path).
  useEffect(() => {
    setMoreOpen(false)
  }, [urlPathname])

  // Legacy cutover sweep (Perf #6): installed Print Edition (/m) workers
  // strand after the /m URLs become 301s. The served sw-m.js kill-switch
  // is the primary path; this client sweep removes stragglers. Once.
  useEffect(() => {
    void deregisterLegacyWorkers(['/m']).catch(() => undefined)
  }, [])

  // Offline strip state: present only while offline, labelled with when
  // the connection dropped (saved data, never posed as live).
  useEffect(() => {
    function mark(): void {
      setOfflineSince(navigator.onLine ? null : Date.now())
    }
    mark()
    window.addEventListener('online', mark)
    window.addEventListener('offline', mark)
    return () => {
      window.removeEventListener('online', mark)
      window.removeEventListener('offline', mark)
    }
  }, [])

  const offlineLabel =
    offlineSince === null
      ? null
      : `from ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(offlineSince))}`

  // The /admin dashboard (Part 2) carries its own Catalyst chrome: no
  // site header, tab bar, footer, player, or notices — just the admin
  // shell under main#content with the announcer. chrome-bare drops the
  // phone TopBar clearance (no bar is rendered) and stays otherwise
  // inert; compact density is the admin density.
  if (urlPathname === '/admin' || urlPathname.startsWith('/admin/')) {
    return (
      <AppShell theme="park" density="compact" className="hues-shell--chrome-bare">
        <RouteAnnouncer />
        {children}
      </AppShell>
    )
  }

  return (
    <AppShell
      theme="park"
      className={chromeMode === '' ? undefined : chromeMode}
      // A waiting worker surfaces as the quiet UpdateNotice pill — Apply
      // at route boundaries, never forced, never mid-form (Mina §2.7).
      // The player wins: the notice waits while audio plays.
      onServiceWorkerUpdate={(apply) => setSwApply(() => apply)}
      offline={offlineLabel !== null}
      header={
        <>
          <TopBar
            logo={<HuesScriptLogo />}
            account={
              <>
                <ThemeSwitcher />
                <AccountLink />
              </>
            }
            player={
              topBarPlayer ? (
                (idlePlayer ?? (
                  <PlayerChip
                    track={miniTrack}
                    playing={player.playing}
                    onPlayPause={togglePlay}
                    onStop={stopPlayer}
                    onNext={nextTrack}
                    cover={playingCover}
                  />
                ))
              ) : undefined
            }
          />
          <SiteHeader
            logo={<HuesScriptLogo />}
            lockup={
              <>
                <span className="hues-site-header__lockup-overline">Floral Park</span>{' '}
                <span className="hues-site-header__lockup-tagline">a little world apart</span>
              </>
            }
            items={HEADER_NAV}
            currentHref={urlPathname}
            account={
              <>
                <ThemeSwitcher />
                <AccountLink />
              </>
            }
            player={
              siteHeaderPlayer ? (
                (idlePlayer ?? (wide ? (
                  <MiniPlayer
                    track={miniTrack}
                    playing={player.playing}
                    onPrevious={previousTrack}
                    onPlayPause={togglePlay}
                    onStop={stopPlayer}
                    onNext={nextTrack}
                    seek={{
                      currentTime,
                      duration,
                      elapsedLabel: formatTime(currentTime),
                      totalLabel: formatTime(duration),
                      onSeek: seekTo,
                    }}
                    volume={{
                      volume: playerVolume.volume,
                      muted: playerVolume.muted,
                      onVolumeChange: setVolume,
                      onToggleMute: toggleMute,
                    }}
                    reserveSpace={false}
                    className="hues-player--header"
                  />
                ) : (
                  <PlayerChip
                    track={miniTrack}
                    playing={player.playing}
                    onPlayPause={togglePlay}
                    onStop={stopPlayer}
                    onNext={nextTrack}
                    cover={playingCover}
                  />
                )))
              ) : undefined
            }
          />
        </>
      }
      // The tab bar lives after the footers in DOM order (P10a): the
      // Print Edition shell (src/app/m/Shell2.tsx) renders <TabBar />
      // after <main>, so production's extracted phone text ends with the
      // tab labels. The bar is position:fixed, so the DOM move changes
      // no pixel; on desktop it is display:none either way.
      footer={
        <>
          <SiteFooter
            variant="phone"
            art={
              <Image
                src={SHELL_ART.procession}
                alt="The animal procession from the Hues watercolor"
                slot="card"
              />
            }
            logo={<HuesScriptLogo />}
            signoff={FOOTER_PHONE_SIGNOFF}
            address={FOOTER_PHONE_CONTACT}
            sitemap={
              <ul>
                {FOOTER_PHONE_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} context="nav">
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li className="hues-site-footer__full-site">
                  <Link href={FOOTER_PHONE_FULL_SITE.href} context="nav">
                    {FOOTER_PHONE_FULL_SITE.label}
                  </Link>
                </li>
              </ul>
            }
            closing={<p className="hues-visually-hidden">{FOOTER_PHONE_COLOPHON}</p>}
          />
          <SiteFooter
            variant="desktop"
            logo={<HuesScriptLogo />}
            overline="Floral Park"
            signoff={PARK_SIGNOFF}
            socialsLabel={FOOTER_SOCIALS_LABEL}
            socials={FOOTER_SOCIAL_CHIPS.map((chip) => {
              const ChipIcon = SOCIAL_ICONS[chip.icon]
              return (
                <Link
                  key={chip.href}
                  href={chip.href}
                  context="nav"
                  {...(chip.external === true ? { target: '_blank', rel: 'noreferrer' } : {})}
                >
                  <ChipIcon />
                  {chip.label}
                  {chip.external === true && (
                    <span className="hues-visually-hidden">(opens in new tab)</span>
                  )}
                </Link>
              )
            })}
            sitemap={
              <ul>
                {FOOTER_SITEMAP.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} context="nav">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            }
            address={
              <>
                {FOOTER_BUSINESS_NAME}
                <br />
                {FOOTER_STREET}
                <br />
                {FOOTER_CITY}
                <br />
                {FOOTER_ENTRANCE}
                <br />
                {FOOTER_PHONE_LEAD}
                <Link href={CONTACT_PHONE_HREF} context="nav">
                  {FOOTER_PHONE_DISPLAY}
                </Link>
              </>
            }
            copyright={
              <>
                © {new Date().getFullYear()} {FOOTER_BUSINESS_NAME}. All rights reserved.
              </>
            }
          />
          <TabBar
            tabs={art.tabs}
            currentPath={urlPathname}
            discArt={art.discArt}
            plateArt={art.plateArt}
            musicPlaying={player.playing}
            onSeasonsPress={() => setBurstKey((k) => k + 1)}
            onMoreTab={() => setMoreOpen(true)}
            moreOpen={moreOpen}
          />
        </>
      }
      notices={
        <>
          {offlineLabel !== null && <OfflineBanner ageLabel={offlineLabel} />}
          {swApply !== null && miniTrack === null && (
            <UpdateNotice
              onApply={() => {
                swApply()
                setSwApply(null)
              }}
              onDismiss={() => setSwApply(null)}
            />
          )}
          <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More at Hues" className="hues-sheet--more">
          <nav aria-label="More">
            <ul className="hues-sheet__menu">
              {MORE_SHEET_ROWS.map((item) => (
                <li key={item.href}>
                  <SheetRow
                    href={item.href}
                    current={item.href === urlPathname}
                    badge={<MenuBadge kind={item.badge} />}
                    note={item.href === '/account' ? (accountNote ?? undefined) : item.note}
                  >
                    {item.label}
                  </SheetRow>
                </li>
              ))}
            </ul>
          </nav>
          <div className="hues-sheet__socials">
            <ShareButton />
            {SHEET_SOCIALS.map(({ href, label, Icon }) => (
              <a
                key={href}
                href={href}
                aria-label={label}
                title={label}
                {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="hues-sheet__round"
              >
                <Icon />
              </a>
            ))}
          </div>
          </Sheet>
          {/* The burst layer rides with the notices, next to the sheet —
              production mounts it beside the More sheet too (z-45, under
              the sheet's z-50). Null until the first Seasons press. */}
          {afterDusk ? (
            <FireflyBurst burstKey={burstKey} />
          ) : (
            <ButterflyLayer burstKey={burstKey} />
          )}
        </>
      }
    >
      <RouteAnnouncer />
      {children}
    </AppShell>
  )
}
