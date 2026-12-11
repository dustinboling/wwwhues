import { useEffect, useRef } from 'react';
import type { ChangeEvent, JSX } from 'react';
import { Link } from '../media/Link';
import { Icon } from '../media/Icon';
import { useAnnouncer } from '../lib/announce';
import { cx } from '../lib/cx';

export interface Track {
  title: string;
  setLabel: string;
  href?: string;
}

/** Seek state for the in-row seek bar: times plus the slider value range. */
export interface MiniPlayerSeek {
  currentTime: number;
  duration: number;
  elapsedLabel: string;
  totalLabel: string;
  onSeek: (seconds: number) => void;
}

/** Volume state for the in-row volume control: value plus mute. */
export interface MiniPlayerVolume {
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
}

export interface MiniPlayerProps {
  /** Rendered only when a track is loaded; idle is absent, not collapsed. */
  track: Track | null;
  playing?: boolean;
  onPrevious?: () => void;
  onPlayPause?: () => void;
  onStop?: () => void;
  onNext?: () => void;
  /** Seek bar with elapsed/total times; omitted renders no seek control. */
  seek?: MiniPlayerSeek;
  /** Volume slider with mute; omitted renders no volume control. */
  volume?: MiniPlayerVolume;
  /**
   * When false the player never writes --shell-player-height: the in-header
   * placement needs no page-space reservation at any width (a phone concern).
   */
  reserveSpace?: boolean;
  className?: string;
}

/**
 * Shell music mini-player, one component for both form factors: phone floats
 * above the tab bar, desktop rides in the site header. Anatomy dot, title
 * (linking back to /music), set label, previous, play/pause, next, stop,
 * and — where the shell passes them — the seek bar and the volume control.
 * Track changes crossfade the title and announce politely without stealing
 * focus; the bar never resizes.
 */
export function MiniPlayer({ track, playing = false, onPrevious, onPlayPause, onStop, onNext, seek, volume, reserveSpace = true, className }: MiniPlayerProps): JSX.Element | null {
  const announce = useAnnouncer();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastTitle = useRef<string | null>(null);

  // The shell reserves the measured player height while present.
  useEffect(() => {
    if (!reserveSpace) return;
    const node = rootRef.current;
    if (node === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--shell-player-height', `${node.offsetHeight}px`);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--shell-player-height');
    };
  }, [track !== null, reserveSpace]);

  useEffect(() => {
    if (track !== null && track.title !== lastTitle.current) {
      lastTitle.current = track.title;
      announce(`Now playing: ${track.title}`);
    }
    if (track === null) lastTitle.current = null;
  }, [track, announce]);

  if (track === null) return null;
  // The seek slider needs a finite positive range before metadata lands;
  // until then it renders disabled at zero (never NaN into the DOM).
  const seekDuration = seek === undefined || !Number.isFinite(seek.duration) || seek.duration <= 0 ? 0 : seek.duration;
  const seekMax = Math.max(1, Math.round(seekDuration));
  const seekValue = seek === undefined || !Number.isFinite(seek.currentTime) ? 0 : Math.min(seekMax, Math.max(0, Math.round(seek.currentTime)));
  const onSeekChange = seek === undefined ? undefined : (event: ChangeEvent<HTMLInputElement>): void => {
    seek.onSeek(Number(event.target.value));
  };
  const volumeValue = volume === undefined ? 1 : Math.min(1, Math.max(0, volume.volume));
  const volumeSilent = volume !== undefined && (volume.muted || volumeValue === 0);
  const onVolumeChange = volume === undefined ? undefined : (event: ChangeEvent<HTMLInputElement>): void => {
    volume.onVolumeChange(Number(event.target.value));
  };
  return (
    <div ref={rootRef} className={cx('hues-player', className)} data-playing={playing || undefined}>
      <span className="hues-player__dot" aria-hidden="true" />
      <div key={track.title} className="hues-player__titles" data-track={track.title}>
        <Link href={track.href ?? '/music'} context="nav" className="hues-player__title">
          {track.title}
        </Link>
        <span className="hues-player__set">{track.setLabel}</span>
      </div>
      <button
        type="button"
        onClick={onPrevious}
        aria-label={onPrevious === undefined ? undefined : 'Previous track'}
        disabled={onPrevious === undefined || undefined}
        className="hues-button hues-button--icon-round hues-player__previous"
      >
        <Icon name="previous" size={20} />
      </button>
      <button
        type="button"
        onClick={onPlayPause}
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
        className="hues-player__toggle"
      >
        <Icon name={playing ? 'pause' : 'play'} size={20} />
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label={onNext === undefined ? undefined : 'Next track'}
        disabled={onNext === undefined || undefined}
        className="hues-button hues-button--icon-round hues-player__next"
      >
        <Icon name="next" size={20} />
      </button>
      <button
        type="button"
        onClick={onStop}
        aria-label={`Stop ${track.title}`}
        className="hues-button hues-button--icon-round hues-player__stop"
      >
        <Icon name="close" size={20} />
      </button>
      {seek !== undefined && (
        <div className="hues-player__seek">
          <span className="hues-player__time" aria-hidden="true">{seek.elapsedLabel}</span>
          <input
            type="range"
            min={0}
            max={seekMax}
            step={1}
            value={seekValue}
            disabled={seekDuration <= 0 || undefined}
            onChange={onSeekChange}
            aria-label={`Seek in ${track.title}`}
            aria-valuetext={`${seek.elapsedLabel} of ${seek.totalLabel}`}
            className="hues-player__slider"
          />
          <span className="hues-player__time" aria-hidden="true">{seek.totalLabel}</span>
        </div>
      )}
      {volume !== undefined && (
        <div className="hues-player__volume">
          <button
            type="button"
            onClick={volume.onToggleMute}
            aria-label={volumeSilent ? `Unmute ${track.title}` : `Mute ${track.title}`}
            aria-pressed={volume.muted}
            className="hues-button hues-button--icon-round hues-player__mute"
          >
            <Icon name={volumeSilent ? 'volume-muted' : 'volume'} size={20} />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volumeValue}
            onChange={onVolumeChange}
            aria-label="Volume"
            aria-valuetext={volume.muted ? `Muted, ${Math.round(volumeValue * 100)} percent` : `${Math.round(volumeValue * 100)} percent`}
            className="hues-player__slider hues-player__slider--volume"
          />
        </div>
      )}
    </div>
  );
}
