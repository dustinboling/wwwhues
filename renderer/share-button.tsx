import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'

// Share-with-a-friend round button — a 1:1 port of production's
// ShareButton (src/app/m/ShareButton.tsx in huesflowers-live), first in
// the More sheet's social row. Shares the homepage through the native
// share sheet where the browser offers one, and falls back to copying
// the link, with a brief check mark so the tapper knows it worked.
// Cancelling the share sheet is a quiet no-op. The round dress is the
// shared .hues-sheet__round (production's SHEET_ROUND_LINK values).
export function ShareButton(): JSX.Element {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  async function onShare(): Promise<void> {
    const shareData = {
      title: 'Hues Floral Park',
      text: 'Hues Floral Park, A little world apart.',
      url: 'https://hues.flowers/',
    }
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share(shareData)
        return
      } catch (err) {
        // The visitor closed the share sheet — nothing to do.
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(shareData.url)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      // No share sheet and no clipboard (rare): leave the button be.
    }
  }

  return (
    <button
      type="button"
      onClick={onShare}
      aria-label="Share Hues Floral Park with a friend"
      title="Share with a friend"
      className="hues-sheet__round"
    >
      {copied ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          className="hues-sheet__round-icon hues-sheet__round-icon--check"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="hues-sheet__round-icon"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15V4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m6.5 8.5 5.5-5.5 5.5 5.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5" />
        </svg>
      )}
      <span aria-live="polite" className="hues-visually-hidden">
        {copied ? 'Link copied' : ''}
      </span>
    </button>
  )
}
