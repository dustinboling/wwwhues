import { useEffect, useId, useRef, useState } from 'react';
import type { JSX, MouseEvent as ReactMouseEvent } from 'react';
import { Icon } from '../media/Icon';
import { useAnnouncer } from '../lib/announce';
import { cx } from '../lib/cx';
import { isMediaUrl } from '../lib/media';
import type { Track } from './MiniPlayer';

export interface PlayerCover {
  /** The current set's shared album cover — never per-song art. */
  src: string;
  alt: string;
}

export interface PlayerChipProps {
  /** Rendered only when a track is loaded; idle is absent, not collapsed. */
  track: Track | null;
  playing?: boolean;
  onPlayPause?: () => void;
  onStop?: () => void;
  onNext?: () => void;
  /** Shown in the expanded panel; the collapsed chip carries no art. */
  cover?: PlayerCover | null;
  className?: string;
}

/**
 * Phone header player: a miniature chip (status dot, play/pause, the track
 * title hard-truncated) living in the header's right-hand cluster below
 * 768px. Tapping the chip anywhere except its play/pause button expands the
 * full player as a panel anchored under the header bar, overlaying the page;
 * the chip again, the close control, Escape, or an outside tap collapses it.
 * The title is text in both states — nothing here ever navigates (no link).
 * Focus returns to the chip on every close path.
 */
export function PlayerChip({ track, playing = false, onPlayPause, onStop, onNext, cover = null, className }: PlayerChipProps): JSX.Element | null {
  const announce = useAnnouncer();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const expandRef = useRef<HTMLButtonElement | null>(null);
  const lastTitle = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (track !== null && track.title !== lastTitle.current) {
      lastTitle.current = track.title;
      announce(`Now playing: ${track.title}`);
    }
    if (track === null) {
      lastTitle.current = null;
      setOpen(false);
    }
  }, [track, announce]);

  // Open-panel dismissal: Escape closes, and so does any tap outside the
  // chip root (the document listener is attached only while open, so the
  // opening tap itself never re-closes). Both return focus to the chip.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
        expandRef.current?.focus({ preventScroll: true });
      }
    };
    const onClick = (event: MouseEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node | null)) {
        setOpen(false);
        expandRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onClick);
    };
  }, [open ]);

  if (track === null) return null;

  // The dot and the chip's own gaps carry no button: taps there toggle
  // through the root. Taps from any button (toggle, expand, panel controls)
  // belong to that button — the toggle in particular must never open.
  // Taps inside the expanded panel (title text, panel background) are panel
  // business, never chip taps: they must not collapse the open panel.
  const onRootClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement;
    if (target.closest('button') !== null) return;
    if (target.closest('.hues-player-chip__panel') !== null) return;
    setOpen((was) => !was);
  };
  const onClose = (): void => {
    setOpen(false);
    expandRef.current?.focus({ preventScroll: true });
  };

  return (
    // A labelled group (the lint rule's labelled-host escape): the dot and
    // the chip's own gaps expand through the root for pointer taps, while
    // keyboard and screen-reader users work the real buttons inside.
    <div
      ref={rootRef}
      role="group"
      aria-label={`Now playing: ${track.title}`}
      onClick={onRootClick}
      className={cx('hues-player-chip', className)}
      data-playing={playing || undefined}
    >
      <span className="hues-player-chip__dot" aria-hidden="true" />
      <button
        type="button"
        onClick={onPlayPause}
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
        className="hues-player-chip__toggle"
      >
        <Icon name={playing ? 'pause' : 'play'} size={16} />
      </button>
      <button
        ref={expandRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${open ? 'Hide' : 'Show'} full player: ${track.title}`}
        onClick={() => setOpen((was) => !was)}
        className="hues-player-chip__expand"
      >
        <span className="hues-player-chip__title">{track.title}</span>
      </button>
      {open && (
        <div id={panelId} role="dialog" aria-label={`Now playing: ${track.title}`} className="hues-player-chip__panel">
          <div className="hues-player-chip__panel-top">
            {cover !== null && cover !== undefined && (
              <img
                src={cover.src}
                alt={cover.alt}
                loading="lazy"
                decoding="async"
                crossOrigin={isMediaUrl(cover.src) ? 'anonymous' : undefined}
                className="hues-player-chip__cover"
              />
            )}
            <div key={track.title} className="hues-player-chip__panel-titles" data-track={track.title}>
              <span className="hues-player-chip__panel-title">{track.title}</span>
              <span className="hues-player-chip__panel-set">{track.setLabel}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="hues-button hues-button--icon-round hues-player-chip__close"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
          <div className="hues-player-chip__panel-controls">
            <button
              type="button"
              onClick={onNext}
              aria-label={onNext === undefined ? undefined : 'Next track'}
              disabled={onNext === undefined || undefined}
              className="hues-button hues-button--icon-round hues-player-chip__next"
            >
              <Icon name="next" size={20} />
            </button>
            <button
              type="button"
              onClick={onPlayPause}
              aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
              className="hues-player-chip__play"
            >
              <Icon name={playing ? 'pause' : 'play'} size={20} />
            </button>
            <button
              type="button"
              onClick={onStop}
              aria-label={`Stop ${track.title}`}
              className="hues-button hues-button--icon-round hues-player-chip__stop"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
