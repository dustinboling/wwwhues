import { useEffect, useState, type JSX } from 'react'
import { ArrowRightIcon } from '@heroicons/react/24/outline'
import {
  CardRail,
  Icon,
  Link,
  PacketCard,
  PhotoBand,
  PlateFrame,
  RailEndCard,
} from '@hues/ui'
import { Image, SpotArt } from '../../renderer/dusk-image'
import { HuesScriptLogo } from '../../renderer/logo'
import { ReviewQuote } from '../../renderer/review-quote'
import { useAfterDusk } from '../../renderer/after-dusk'
import { FireflyField } from '../../renderer/fireflies'
import { parkTodayLabel } from '../../content/park-date'
import {
  ARCADE_BANNER,
  DAHLIA_STRIP,
  DUSK_BAND,
  HERO,
  HOME_CARDS,
  HOME_PHONE,
  HOME_SOUND,
  MASTHEAD,
  MEET_DUSTY,
  MUSIC_CARD,
  PROCESSION,
  RIGHT_NOW,
  SEASON_CHAPTERS,
  SEASON_STATUS,
  VISIT_PACKET,
  VOLUNTEER_BAR,
} from '../../content/home'
import {
  currentTrack,
  nextTrack,
  playParkMusic,
  togglePlay,
  usePlayerState,
} from '../../renderer/player'
import './home.css'

function Eyebrow({ children }: { children: string }): JSX.Element {
  return <p className="home-eyebrow">{children}</p>
}

// After Dusk illustrations (Dustin, 2026-12-23): the garden after dark,
// painted to the settled standard — sapphire night, a mixed cottage
// planting in soft drifts, dahlias a sparse accent in varied forms at
// true life size, flowers never the focal point, string lights and
// fireflies inside the artwork only. Prototype set, served locally
// until the set is final and moves to the media bucket.
const AFTER_DUSK_SCENES = [
  {
    src: '/after-dusk/path.webp',
    alt: 'Watercolor of the stone path through the mixed beds after dusk, fireflies drifting and the cottage windows lit',
    caption: 'The Path · After Dusk',
    seed: 11,
  },
  {
    src: '/after-dusk/bench.webp',
    alt: 'Watercolor of the bench under the rose arch after dusk, string lights woven through the arch and fireflies over the path',
    caption: 'The Bench · After Dusk',
    seed: 23,
  },
  {
    src: '/after-dusk/pond.webp',
    alt: 'Watercolor of the koi pond after dusk, the stone lantern lit and fireflies doubled in the reflection',
    caption: 'The Pond · After Dusk',
    seed: 37,
  },
  {
    src: '/after-dusk/rows.webp',
    alt: 'Watercolor of the planting rows after dusk, a grass path to the cottage and fireflies scattered over the field',
    caption: 'The Rows · After Dusk',
    seed: 41,
  },
] as const

// First-visit gate for the phone opening rise (motion.css: "First-visit
// grace treatments; never on a tab return (apps gate on revealed)").
// Module state survives client-side navigation for the session, so the
// rise plays on the first home mount only; later returns render settled.
// The render reads the flag (pure — StrictMode-safe), the mount marks it
// in an effect (which never runs in the prerender, so the static HTML
// always carries the rise and hydration matches).
let homeOpeningPlayed = false

function useFirstHomeVisit(): boolean {
  const [first] = useState(() => !homeOpeningPlayed)
  useEffect(() => {
    homeOpeningPlayed = true
  }, [])
  return first
}

// The Sound of Hues card (Dustin 2026-12-07): a control surface on the
// one shared shell player (renderer/player.ts) — the same playback state
// and crossfading decks the Music page and the header player use.
// Never its own queue, never its own element, never fixed or overlay:
// once playing, the audible surface on other pages is the header player
// (desktop) / header chip (mobile); this card is one packet in the home
// column at both widths.
//
// From idle the play button starts the park music through the one shared
// start (playParkMusic: the default collection's first song, the same
// entry point as the Music page's first song row and the header idle
// panel), so starting here produces exactly the site-wide result of
// starting there. While a track is loaded the card shows the live title
// with the standard toggle + next controls, staying in sync with the
// header presentations through the shared state.
function HomeSound({ rise }: { rise: string }): JSX.Element {
  const player = usePlayerState()
  const song = currentTrack(player)

  return (
    <section className={`home-sound hues-packet-card${rise}`} aria-labelledby="home-sound-title">
      <Eyebrow>{HOME_SOUND.eyebrow}</Eyebrow>
      <h2 id="home-sound-title" className="home-sound__title">
        {HOME_SOUND.heading}
      </h2>
      <p className="home-sound__copy">{HOME_SOUND.copy}</p>
      {song === null ? (
        <button
          type="button"
          onClick={playParkMusic}
          className="hues-button hues-button--primary home-sound__play"
        >
          <Icon name="play" size={20} />
          {HOME_SOUND.playLabel}
        </button>
      ) : (
        <div className="home-sound__now">
          <p className="home-sound__state" data-playing={player.playing || undefined}>
            <span aria-hidden="true" className="home-sound__dot" />
            {player.playing ? 'Now playing' : 'Paused'}
          </p>
          <Link href="/music" context="nav" className="home-sound__track">
            {song.title}
          </Link>
          <div className="home-sound__controls">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={player.playing ? `Pause ${song.title}` : `Play ${song.title}`}
              className="home-sound__toggle"
            >
              <Icon name={player.playing ? 'pause' : 'play'} size={20} />
            </button>
            <button
              type="button"
              onClick={nextTrack}
              aria-label="Next track"
              className="home-sound__next"
            >
              <Icon name="next" size={20} />
            </button>
          </div>
        </div>
      )}
      <p className="home-sound__more">
        <Link href={HOME_SOUND.more.href} context="prose">
          {HOME_SOUND.more.label}
        </Link>
      </p>
    </section>
  )
}

// Home (/): prerendered with the complete primary content. The composition
// is per-breakpoint (Slice H opening + P6 sections): phone renders the /m
// page order (masthead, Procession, status, the Sound of Hues card, Right
// Now with spot art, the season rail, the dahlia rail, the full-bleed dusk
// band, Meet Dusty, the visit packet, Gather/Sponsor side by side with the
// green Volunteer bar, the Music packet, the Arcade banner); desktop renders
// the H1 hero block with the framed plate, the overlapping status packet,
// the Sound of Hues card, packet cards, the framed dahlia strip, and the
// framed bands. Phone-only and desktop-only variants share no ids; the
// inactive variant is display:none, so the visible heading outline stays one
// h1 per breakpoint. Copy is unchanged from the content module; link targets
// stay on the unified canonicals.
export default function Page(): JSX.Element {
  const buildDate = parkTodayLabel()
  // Phone opening rise: production's /m masthead staggers its opening
  // with p-rise (0.9s, house ease) across four steps — logo 0ms, caps
  // 100ms, tagline 220ms, rule 360ms. The port reuses the kit's
  // .hues-rise (same 900ms, same ease) and maps production's four steps
  // onto the SPA opening in order: the brand block merges production's
  // logo + caps lines into step 0, the tagline and rule share the
  // masthead's second step, then the Procession figure, and the Sound
  // card with the status block. First mount of the session only (see the
  // gate above);
  // phone-only and desktop-stood-down in home.css.
  const afterDusk = useAfterDusk()
  const firstVisit = useFirstHomeVisit()
  const rise = (step: 0 | 1 | 2 | 3): string =>
    firstVisit ? ` hues-rise home-rise-${step}` : ''
  return (
    <div className="home">
      <section className="home-masthead">
        {/* Brand block, not a heading (P10e2b): production's /m
            masthead carries no h1 — the status packet below holds the
            page h1 at phone width. */}
        <p className={`home-masthead__brand${rise(0)}`}>
          <HuesScriptLogo className="home-masthead__logo" />
          <span className="home-masthead__park">{MASTHEAD.park}</span>
        </p>
        <p className={`home-masthead__tagline${rise(1)}`}>{MASTHEAD.tagline}</p>
        <div className={`home-masthead__rule${rise(1)}`} aria-hidden="true">
          <i />
        </div>
      </section>

      <figure className={`home-procession${rise(2)}`}>
        {afterDusk ? (
          <span className="after-dusk-frame after-dusk-frame--procession">
            <img
              src="/after-dusk/bench.webp"
              alt="Watercolor of the bench under the rose arch after dusk, string lights in the arch and fireflies over the path"
              style={{ objectPosition: '50% 30%' }}
            />
            <FireflyField seed={5} count={16} />
          </span>
        ) : (
          <Image
            src={PROCESSION.artKey}
            alt={PROCESSION.artAlt}
            kind="plate"
            slot="plate"
            ratio="3/2"
          />
        )}
        <figcaption className="home-procession__caption">
          {afterDusk ? 'After Dusk · Hues Floral Park' : PROCESSION.caption}
        </figcaption>
      </figure>

      <section className="home-hero" aria-labelledby="home-title">
        <Eyebrow>{HERO.eyebrow}</Eyebrow>
        <h1 id="home-title" data-route-title className="home-hero__title">
          {HERO.heading}
        </h1>
        <p className="home-hero__lede">{HERO.lede}</p>
        <div className="home-hero__ctas">
          <Link
            href={HERO.primaryCta.href}
            context="nav"
            className="hues-button hues-button--primary"
          >
            {HERO.primaryCta.label}
          </Link>
          <Link href={HERO.secondaryCta.href} context="prose" className="home-hero__more">
            {HERO.secondaryCta.label}
            {/* Wordless arrow icon, as production renders it (P10e5):
                a text → here would split the "What's in season GOLDEN
                Hour…" run — the icon keeps the extracted text exact. */}
            <ArrowRightIcon className="home-hero__arrow" aria-hidden="true" />
          </Link>
        </div>
        <PlateFrame
          size="plate"
          overlay={afterDusk ? 'After Dusk · Hues Floral Park' : HERO.artCaption}
          className="home-hero__plate"
        >
          {afterDusk ? (
            <span className="after-dusk-frame after-dusk-frame--hero">
              <img
                src="/after-dusk/rows.webp"
                alt="Watercolor of the planting rows after dusk, a grass path to the cottage and fireflies scattered over the field"
                style={{ objectPosition: '50% 38%' }}
              />
              <FireflyField seed={9} count={20} />
            </span>
          ) : (
            <Image
              src={HERO.artKey}
              alt={HERO.artAlt}
              kind="plate"
              slot="hero"
              ratio="16/9"
              priority
            />
          )}
        </PlateFrame>
      </section>

      <section className={`home-status hues-packet-card${rise(3)}`} aria-label="Season status">
        <Eyebrow>{`${SEASON_STATUS.eyebrow} · ${buildDate}`}</Eyebrow>
        {/* Dual-level status headline (P10e2b): production's /m home
            holds its page h1 here, while desktop keeps the h2 under
            the hero h1 — one shows per breakpoint, so the visible
            outline matches production at both widths. */}
        <h1 data-route-title className="home-status__headline home-status__headline--m">
          {SEASON_STATUS.headline}
        </h1>
        <h2 className="home-status__headline home-status__headline--d">
          {SEASON_STATUS.headline}
        </h2>
        <p className="home-status__detail">{SEASON_STATUS.detail}</p>
        <div className="home-status__ctas">
          <Link
            href={SEASON_STATUS.primaryCta.href}
            context="nav"
            className="hues-button hues-button--primary"
          >
            {SEASON_STATUS.primaryCta.label}
          </Link>
        </div>
        <p className="home-status__snapshot">{SEASON_STATUS.snapshotNote(buildDate)}</p>
      </section>

      {/* The Sound of Hues card (Dustin 2026-12-07) sits below the
          status packet at both breakpoints — under the desktop hero
          heading and under the phone heading the status packet holds
          (Dustin 2026-12-10: the card never sits above the heading).
          The status packet keeps its direct-after-hero position, so
          its plate overlap (the -5rem pull) is untouched. The card
          rides the opening's last rise step with the status block
          (see home.css); one shared card, no -m/-d variants. */}
      <HomeSound rise={rise(3)} />

      <section className="home-section home-rightnow" aria-labelledby="right-now">
        <div className="home-headrow">
          <div>
            <Eyebrow>{RIGHT_NOW.eyebrow}</Eyebrow>
            <h2 id="right-now" className="home-section__title">
              {RIGHT_NOW.heading}
            </h2>
          </div>
          <SpotArt
            src={HOME_PHONE.rightNowSpotKey}
            size="sm"
            placement="beside"
            className="home-rightnow__spot"
          />
        </div>
        <div className="home-trio">
          {RIGHT_NOW.items.map((item, index) => (
            <article key={item.title} className="home-trio__card hues-content-card">
              <span className="home-trio__index" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="home-trio__title">{item.title}</h3>
              <p className="home-trio__text">{item.text}</p>
            </article>
          ))}
        </div>
        <Link href={RIGHT_NOW.more.href} context="prose">
          {RIGHT_NOW.more.label}
        </Link>
      </section>

      <section className="home-section home-seasons-m" aria-labelledby="year-in-blooms-m">
        <div className="home-seasons-m__head">
          <SpotArt src={HOME_PHONE.bloomsSpotKey} size="lg" placement="above" />
          <Eyebrow>{SEASON_CHAPTERS.eyebrow}</Eyebrow>
          <h2 id="year-in-blooms-m" className="home-section__title">
            {SEASON_CHAPTERS.heading}
          </h2>
          <p className="home-section__lede">{HOME_PHONE.chaptersLede}</p>
        </div>
        <CardRail gap="roomy" className="home-bleed">
          {/* Card names come from the card content (no aria-label):
              production's "— meet the flowers" label fails label-in-name
              (WCAG 2.5.3) against the card's visible text. */}
          {SEASON_CHAPTERS.chapters.map((chapter) => (
            <Link
              key={chapter.slug}
              href={`/season/${chapter.slug}`}
              context="nav"
              className="home-chapterlink"
            >
              <PacketCard
                title=""
                radius="md"
                art={
                  <span className="home-chapterart home-chapterart--m">
                    <Image
                      src={chapter.artKey}
                      alt=""
                      decorative
                      kind="photo"
                      slot="card"
                    />
                    <span className="home-chapterart__when">{chapter.when}</span>
                  </span>
                }
                className="home-chaptercard"
              >
                <h3 className="home-chaptercard__title">{chapter.title}</h3>
                <p className="home-chaptercard__text">{chapter.text}</p>
              </PacketCard>
            </Link>
          ))}
          <RailEndCard href={SEASON_CHAPTERS.more.href} title={HOME_PHONE.seasonEndCard} />
        </CardRail>
      </section>

      <section
        className="home-section home-seasons home-seasons-d"
        aria-labelledby="year-in-blooms"
      >
        <Eyebrow>{SEASON_CHAPTERS.eyebrow}</Eyebrow>
        <h2 id="year-in-blooms" className="home-section__title">
          {SEASON_CHAPTERS.heading}
        </h2>
        <p className="home-section__lede">{SEASON_CHAPTERS.lede}</p>
        <div className="home-trio">
          {SEASON_CHAPTERS.chapters.map((chapter) => (
            <Link
              key={chapter.slug}
              href={`/season/${chapter.slug}`}
              context="nav"
              className="home-chapterlink"
            >
              <PacketCard
                title=""
                radius="xl"
                art={
                  <span className="home-chapterart home-chapterart--d">
                    <Image
                      src={chapter.artKey}
                      alt=""
                      decorative
                      kind="photo"
                      slot="card"
                    />
                    <span className="home-chapterart__when">{chapter.when}</span>
                  </span>
                }
                className="home-chaptercard"
              >
                <h3 className="home-chaptercard__title">{chapter.title}</h3>
                <p className="home-chaptercard__text">{chapter.text}</p>
              </PacketCard>
            </Link>
          ))}
        </div>
        <div className="home-section__cta">
          <Link
            href={SEASON_CHAPTERS.more.href}
            context="nav"
            className="hues-button hues-button--primary"
          >
            {SEASON_CHAPTERS.more.label}
          </Link>
        </div>
      </section>

      <section className="home-section home-dahlia-m" aria-labelledby="dahlias-m">
        <div className="home-headrow">
          <div>
            <Eyebrow>{DAHLIA_STRIP.eyebrow}</Eyebrow>
            <h2 id="dahlias-m" className="home-section__title">
              {DAHLIA_STRIP.heading}
            </h2>
          </div>
          <SpotArt src={HOME_PHONE.dahliaSpotKey} size="xs" placement="beside" />
        </div>
        <CardRail gap="tight" className="home-bleed">
          {DAHLIA_STRIP.artKeys.map((key) => (
            <PlateFrame key={key} size="tile" className="home-dtile-m">
              <Image src={key} alt={DAHLIA_STRIP.artAlt} slot="card" kind="photo" />
            </PlateFrame>
          ))}
          {/* Stacked end card in route styles (not P5 RailEndCard): the
              component's hardcoded aria-label holds the title only, which
              fails label-in-name against the visible kicker — the route
              card takes its name from its content instead. */}
          <Link href={DAHLIA_STRIP.more.href} context="nav" className="home-railend-stack">
            <span className="home-railend-stack__kicker">{HOME_PHONE.dahliaEndKicker}</span>
            <span className="home-railend-stack__body">
              <span className="home-railend-stack__heading">{HOME_PHONE.dahliaEndTitle}</span>
              <span aria-hidden="true" className="home-railend-stack__arrow">
                →
              </span>
            </span>
          </Link>
        </CardRail>
        <p className="home-dahlia-m__copy">{DAHLIA_STRIP.copy}</p>
        <Link href={DAHLIA_STRIP.more.href} context="prose" className="home-dahlia-m__more">
          {DAHLIA_STRIP.more.label}
        </Link>
      </section>

      <section className="home-section home-dahlia-d" aria-labelledby="dahlias">
        <Eyebrow>{DAHLIA_STRIP.eyebrow}</Eyebrow>
        <h2 id="dahlias" className="home-section__title">
          {DAHLIA_STRIP.heading}
        </h2>
        <div className="home-strip">
          {DAHLIA_STRIP.artKeys.map((key) => (
            <PlateFrame key={key} size="tile" className="home-dtile-d">
              <Image src={key} alt={DAHLIA_STRIP.artAlt} slot="card" kind="photo" />
            </PlateFrame>
          ))}
        </div>
        <p className="home-dahlia-d__copy">{DAHLIA_STRIP.copy}</p>
        <Link href={DAHLIA_STRIP.more.href} context="prose" className="home-dahlia-d__more">
          {DAHLIA_STRIP.more.label}
        </Link>
      </section>

      <div className="home-bandframe home-bleed">
        <PhotoBand
          band="dusk"
          src={DUSK_BAND.artKey}
          alt={DUSK_BAND.artAlt}
          focalPoint="50% 70%"
          caption={
            <>
              <p className="home-band__quote">{DUSK_BAND.quote}</p>
              <p className="home-band__text">{DUSK_BAND.caption}</p>
            </>
          }
        />
      </div>

      {afterDusk && (
        <section className="home-section after-dusk-gallery" aria-labelledby="after-dusk-title">
          <Eyebrow>After Dusk</Eyebrow>
          <h2 id="after-dusk-title" className="home-section__title">
            The garden, after dark
          </h2>
          <p className="home-section__lede">
            When the light goes, the park changes its clothes — sapphire sky, lamplight in the
            windows, string lights in the paintings, and fireflies out over the beds.
          </p>
          <div className="after-dusk-gallery__grid">
            {AFTER_DUSK_SCENES.map((scene) => (
              <figure key={scene.src} className="after-dusk-gallery__item">
                <span className="after-dusk-frame">
                  <img src={scene.src} alt={scene.alt} loading="lazy" />
                  <FireflyField seed={scene.seed} count={18} />
                </span>
                <figcaption className="after-dusk-gallery__caption">{scene.caption}</figcaption>
              </figure>
            ))}
          </div>
          <p className="after-dusk-gallery__note">
            <Link href="/?afterdusk=0" context="prose">
              Back to daylight
            </Link>
          </p>
        </section>
      )}

      {/* Guest voice (Dustin 2026-12-15): the one shared review
          quote, low on the page beside the sunset band it speaks to —
          below the status and Sound of Hues content, never near the
          hero. One instance, shared by both breakpoints. */}
      <ReviewQuote page="home" />

      <section className="home-dusty" aria-label="Meet Dusty">
        <div className="home-dusty__media">
          <PhotoBand
            band="meet-dusty"
            src={MEET_DUSTY.circleArtKey}
            alt={MEET_DUSTY.circleArtAlt}
          />
          <span className="home-dusty__portrait">
            <Image
              src={MEET_DUSTY.portraitArtKey}
              alt={MEET_DUSTY.portraitArtAlt}
              slot="card"
              kind="photo"
              ratio="1/1"
            />
          </span>
        </div>
        <div className="home-dusty__body">
          <p className="home-dusty__quote">{MEET_DUSTY.quote}</p>
          <p className="home-dusty__copy">{MEET_DUSTY.copy}</p>
          <Link href={MEET_DUSTY.more.href} context="nav" className="home-dusty__cta">
            {MEET_DUSTY.more.label}
          </Link>
        </div>
      </section>

      <section className="home-section home-visitwrap" aria-label={VISIT_PACKET.title}>
        <SpotArt
          src={HOME_PHONE.visitSpotKey}
          size="lg"
          placement="above"
          className="home-visit__spot"
        />
        <div className="home-visit hues-packet-card">
          <Eyebrow>{VISIT_PACKET.title}</Eyebrow>
          <ul className="home-visit__facts">
            {VISIT_PACKET.facts.map((fact) => (
              <li key={fact.text} className="home-visit__fact">
                <span aria-hidden="true">{fact.icon}</span>
                <span>{fact.text}</span>
              </li>
            ))}
          </ul>
          <p className="home-visit__remembrance">
            <Link href={VISIT_PACKET.remembrance.href} context="prose">
              {VISIT_PACKET.remembrance.label}
            </Link>
          </p>
          <p className="home-visit__ucut">
            <Link href={VISIT_PACKET.ucut.href} context="prose">
              {VISIT_PACKET.ucut.label}
            </Link>
          </p>
        </div>
      </section>

      <section className="home-section home-gsv-m" aria-label="Gather, sponsor, volunteer">
        <div className="home-gsv-m__grid">
          {HOME_CARDS.slice(0, 2).map((card) => (
            <Link key={card.href} href={card.href} context="nav" className="home-gpcardlink">
              <PacketCard
                title={card.title}
                radius="xl"
                className="home-gpcard home-gpcard--compact"
              >
                <span className="home-eyebrow home-gpcard__eyebrow">{card.eyebrow}</span>
                <span className="home-gpcard__text">{card.text}</span>
                <span className="home-gpcard__cta">{card.cta}</span>
              </PacketCard>
            </Link>
          ))}
        </div>
        <Link href={VOLUNTEER_BAR.href} context="nav" className="home-volbar">
          <span className="home-volbar__titles">
            <span className="home-volbar__title">{VOLUNTEER_BAR.title}</span>
            <span className="home-volbar__text">{VOLUNTEER_BAR.text}</span>
          </span>
          <span aria-hidden="true" className="home-volbar__arrow">
            →
          </span>
        </Link>
      </section>

      <section className="home-section home-gsv-d" aria-label="Gather, sponsor, volunteer">
        <div className="home-trio">
          {HOME_CARDS.map((card) => (
            <Link key={card.href} href={card.href} context="nav" className="home-gpcardlink">
              {/* Eyebrow-first in the DOM (P10e5): production's cards
                  extract GATHER → Project gatherings…, so the eyebrow
                  rides the eyebrow prop ahead of the title — visuals
                  unchanged, extraction now matches. */}
              <PacketCard
                title={card.title}
                eyebrow={
                  <span className="home-eyebrow home-gpcard__eyebrow">{card.eyebrow}</span>
                }
                radius="xl"
                className="home-gpcard"
              >
                <span className="home-gpcard__text">{card.text}</span>
                <span className="home-gpcard__cta">{card.cta}</span>
              </PacketCard>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section home-music" aria-label="Music">
        {/* Unlinked PacketCards throughout this route: the component's
            linked variant names the link from the title alone, which fails
            label-in-name (WCAG 2.5.3) against the card body — the outer
            route link takes its name from the whole card instead. */}
        <Link href={MUSIC_CARD.href} context="nav" className="home-gpcardlink">
          <PacketCard title={MUSIC_CARD.title} radius="xl" className="home-gpcard home-music__card">
            <span className="home-eyebrow home-gpcard__eyebrow">{MUSIC_CARD.eyebrow}</span>
            <span className="home-gpcard__text">{MUSIC_CARD.text}</span>
            <span className="home-music__pill">{MUSIC_CARD.cta}</span>
          </PacketCard>
        </Link>
      </section>

      <section className="home-section home-arcade" aria-label="Hues Arcade">
        <Link href={ARCADE_BANNER.href} context="nav" className="home-arcade__card">
          <span className="home-arcade__art">
            <Image
              src={ARCADE_BANNER.artKey}
              alt=""
              decorative
              slot="card"
              kind="photo"
              focalPoint="50% 70%"
            />
          </span>
          <span aria-hidden="true" className="home-arcade__fade" />
          <span className="home-arcade__body">
            <span className="home-arcade__title">
              {ARCADE_BANNER.titleLead}
              <span className="home-arcade__accent">{ARCADE_BANNER.titleAccent}</span>
            </span>
            <span className="home-arcade__text">{ARCADE_BANNER.text}</span>
            <span className="home-arcade__pill">{ARCADE_BANNER.cta}</span>
          </span>
        </Link>
      </section>
    </div>
  )
}
