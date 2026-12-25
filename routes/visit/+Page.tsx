import type { JSX } from 'react'
import {
  ContentCard,
  Link,
  PhoneHero,
} from '@hues/ui'
import { Image, SpotArt } from '../../renderer/dusk-image'
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../content/site'
import {
  VISIT_FACTS,
  VISIT_FAQS,
  VISIT_HERO,
  VISIT_NEXT_STEPS,
  VISIT_PHONE_FACTS,
  VISIT_PHONE_INSTALL,
  VISIT_PHONE_UCUT_DOOR,
  VISIT_REMEMBRANCE,
  type VisitFact,
} from '../../content/visit'
import '../../renderer/content.css'
import './visit.css'

function Eyebrow({ children }: { children: string }): JSX.Element {
  return <p className="c-eyebrow">{children}</p>
}

function FactBody({
  fact,
  cue,
  mapsNote,
}: {
  fact: VisitFact
  cue?: string
  mapsNote?: boolean
}): JSX.Element {
  return (
    <>
      <span className="visit-m__facticon" aria-hidden="true">
        {fact.icon}
      </span>
      <div>
        <h2 className="visit-m__facttitle">{fact.title}</h2>
        <p className="visit-m__facttext">{fact.text}</p>
        {cue !== undefined && (
          <p className="visit-m__cue">
            {cue} <span aria-hidden="true">→</span>
            {mapsNote === true && <span className="hues-visually-hidden">(opens in Maps)</span>}
          </p>
        )}
      </div>
    </>
  )
}

// Visit (/visit): a quiet closed notice (Dustin 2026-12-07), in a
// per-breakpoint composition. Phone renders the photo hero, the
// Remembrance/Call pills, the closed-notice fact cards, the How U-Cut
// door, and the Take Hues With You install card. Desktop renders the
// hero with its h1 title, the fact grid, the FAQ (mirrored in FAQPage
// JSON-LD from the same source), and next-step cards — no driving
// directions, no Maps doors on a closed park. The two variants share no
// ids; the inactive one is display:none, so the visible outline holds
// one h1 per breakpoint (the P9b precedent).
export default function Page(): JSX.Element {
  return (
    <div className="visit">
      <div className="visit-m">
        <PhoneHero
          photo={{ src: VISIT_HERO.artKey, alt: VISIT_HERO.artAlt, priority: true }}
          eyebrow={VISIT_HERO.eyebrow}
          title={VISIT_HERO.heading}
          routeTitle
        />
        <div className="visit-m__body">
          <div className="visit-m__pills">
            <Link
              href={VISIT_REMEMBRANCE.href}
              context="nav"
              className="hues-button hues-button--primary"
            >
              {VISIT_REMEMBRANCE.label}
            </Link>
            <Link
              href={CONTACT_PHONE_HREF}
              context="nav"
              className="hues-button hues-button--secondary"
            >
              Call {CONTACT_PHONE_DISPLAY}
            </Link>
          </div>

          <section className="visit-m__facts" aria-label="Visitor facts">
            {VISIT_PHONE_FACTS.map((fact) => (
              <div key={fact.title} className="visit-m__fact">
                <FactBody fact={fact} />
              </div>
            ))}
          </section>

          <section className="visit-m__door" aria-label="How U-Cut works">
            <Link href={VISIT_PHONE_UCUT_DOOR.href} context="nav" className="visit-m__fact">
              <FactBody
                fact={{
                  icon: VISIT_PHONE_UCUT_DOOR.icon,
                  title: VISIT_PHONE_UCUT_DOOR.title,
                  text: VISIT_PHONE_UCUT_DOOR.text,
                }}
                cue={VISIT_PHONE_UCUT_DOOR.cta}
              />
            </Link>
          </section>

          <section className="visit-m__install" aria-label="Take Hues with you">
            <SpotArt src={VISIT_PHONE_INSTALL.spotKey} size="lg" placement="above" />
            <div className="visit-m__panel">
              <h2 className="visit-m__paneltitle">{VISIT_PHONE_INSTALL.heading}</h2>
              <p className="visit-m__panelbody">{VISIT_PHONE_INSTALL.body}</p>
              <ol className="visit-m__steps">
                {VISIT_PHONE_INSTALL.steps.map((step, index) => (
                  <li key={step.strong}>
                    <span className="visit-m__stepnum" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>
                      {step.lead}
                      <strong>{step.strong}</strong>
                      {step.tail}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

        </div>
      </div>

      <div className="visit-d c-page">
        <section className="c-head" aria-labelledby="visit-title">
          <Eyebrow>{VISIT_HERO.eyebrow}</Eyebrow>
          {/* h1, as production renders it (P9d): the phone hero carries
              the page h1 at its breakpoint and this title carries it at
              desktop — the inactive variant is display:none, so the
              visible outline holds one h1 either way. */}
          <h1 id="visit-title" data-route-title className="c-title">
            {VISIT_HERO.heading}
          </h1>
          <p className="c-lede">{VISIT_HERO.lede}</p>
          <div className="c-ctas">
            <Link
              href={VISIT_REMEMBRANCE.href}
              context="nav"
              className="hues-button hues-button--primary"
            >
              {VISIT_REMEMBRANCE.label}
            </Link>
            <Link href={CONTACT_PHONE_HREF} context="nav" className="hues-button hues-button--secondary">
              Call {CONTACT_PHONE_DISPLAY}
            </Link>
          </div>
        </section>

        <figure className="c-plate hues-packet-card">
          <Image
            src={VISIT_HERO.artKey}
            alt={VISIT_HERO.artAlt}
            slot="hero"
            ratio="21/9"
            priority
          />
          <figcaption className="c-plate__caption">{VISIT_HERO.caption}</figcaption>
        </figure>

        <section className="c-section" aria-label="Visitor facts">
          <div className="c-grid c-grid--3">
            {VISIT_FACTS.map((fact) => (
              <article key={fact.title} className="c-fact hues-packet-card">
                <span className="c-fact__icon" aria-hidden="true">
                  {fact.icon}
                </span>
                <div>
                  <h2 className="c-fact__title">{fact.title}</h2>
                  <p className="c-fact__text">{fact.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="c-section" aria-labelledby="visit-faq">
          <div className="c-head">
            <Eyebrow>Good questions</Eyebrow>
            <h2 id="visit-faq" className="c-section__title">
              Questions, answered
            </h2>
          </div>
          <div className="c-cols2">
            {VISIT_FAQS.map((faq) => (
              <div key={faq.question}>
                <h3 className="c-faq__question">{faq.question}</h3>
                <p className="c-faq__answer">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="c-section" aria-labelledby="visit-next">
          <div className="c-head">
            <Eyebrow>Keep exploring</Eyebrow>
            <h2 id="visit-next" className="c-section__title">
              What would you like to see next?
            </h2>
          </div>
          <div className="c-grid c-grid--3">
            {VISIT_NEXT_STEPS.map((step) => (
              <ContentCard
                key={step.href}
                eyebrow={step.eyebrow}
                title={step.title}
                description={step.text}
                cta="Continue →"
                href={step.href}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
