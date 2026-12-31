import type { JSX } from 'react'
import { setThemeChoice, useAfterDusk } from './after-dusk'
import './theme-switcher.css'

/*
  Header theme switcher (Dustin, 2026-12-31): a round sun/moon
  button in the header cluster, same size as the player and account
  rounds. In daylight it offers the moon (After Dusk); after dusk it
  offers the sun (Day). The choice persists and overrides the
  automatic 17:00–07:00 switch; first visits stay automatic.
*/
export function ThemeSwitcher(): JSX.Element {
  const afterDusk = useAfterDusk()
  return (
    <button
      type="button"
      className="hues-theme-switcher"
      aria-label={afterDusk ? 'Switch to Day' : 'Switch to After Dusk'}
      aria-pressed={afterDusk}
      title={afterDusk ? 'Day' : 'After Dusk'}
      onClick={() => setThemeChoice(afterDusk ? 'day' : 'dusk')}
    >
      {afterDusk ? (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a.7.7 0 0 0-.9-.9 10.4 10.4 0 1 0 12.6 12.6.7.7 0 0 0-.9-.9Z"
            fill="currentColor"
          />
          <path
            d="M18.6 3.4l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5Z"
            fill="currentColor"
          />
        </svg>
      )}
    </button>
  )
}
