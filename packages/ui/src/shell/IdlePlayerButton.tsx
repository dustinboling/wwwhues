import { useEffect, useId, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Icon } from '../media/Icon';
import { isMediaUrl } from '../lib/media';
import { cx } from '../lib/cx';

export interface IdlePlayerButtonProps {
  /** The collection title, real text in the panel (never baked into art). */
  title: string;
  /** The queue preview line under the title (the default set's label line). */
  setLabel: string;
  /** The collection's ONE shared album cover — never per-song art. */
  coverSrc: string;
  coverAlt: string;
  /** Starts the default collection (the panel's play button). */
  onPlay?: () => void;
  className?: string;
}

/**
 * Header player, idle state (Dustin 2026-12-07): a circular music-note
 * button living in the header's right cluster at every width while no
 * track has started. Tapping it opens the full player as a panel
 * anchored under the header bar, overlaying the page; the note button
 * again, the close control, Escape, or an outside tap collapses it.
 * Opening never navigates anywhere. The panel carries the collection's
 * shared cover, the real-text titles, and the play button that starts
 * the park music. Focus returns to the note button on every close path.
 */
export function IdlePlayerButton({ title, setLabel, coverSrc, coverAlt, onPlay, className }: IdlePlayerButtonProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  // Open-panel dismissal, the phone chip's behavior verbatim: Escape
  // closes, and so does any tap outside the root (the document listener
  // is attached only while open, so the opening tap itself never
  // re-closes). Both return focus to the note button.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
    const onClick = (event: MouseEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node | null)) {
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick);
    };
  }, [open]);

  const onClose = (): void => {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  };

  return (
    // Display-contents root: the note button is the cluster's flex item
    // (the sizing binds on it alone), while the panel anchors to the
    // header bar and the root still scopes outside-tap dismissal.
    <div ref={rootRef} className={cx('hues-player-idle-root', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Open the music player"
        onClick={() => setOpen((was) => !was)}
        className="hues-player-idle"
      >
        <Icon name="music-note" size={20} />
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label={`Music player: ${title}`} className="hues-player-idle__panel">
          <div className="hues-player-idle__panel-top">
            <img
              src={coverSrc}
              alt={coverAlt}
              loading="lazy"
              decoding="async"
              crossOrigin={isMediaUrl(coverSrc) ? 'anonymous' : undefined}
              className="hues-player-idle__cover"
            />
            <div className="hues-player-idle__panel-titles">
              <span className="hues-player-idle__panel-title">{title}</span>
              <span className="hues-player-idle__panel-set">{setLabel}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="hues-button hues-button--icon-round hues-player-idle__close"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
          <div className="hues-player-idle__panel-controls">
            <button
              type="button"
              onClick={onPlay}
              aria-label={`Play ${title}`}
              className="hues-player-idle__play"
            >
              <Icon name="play" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
