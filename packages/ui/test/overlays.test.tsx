import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// Node's URL, aliased: the jsdom test environment's global URL resolves
// relative URLs against the document base and drops file:// bases, and a
// same-name import is silently shadowed by that global.
import { URL as NodeURL, fileURLToPath } from 'node:url';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import type { JSX } from 'react';
import { Sheet } from '../src/shell/Sheet';
import { Dialog } from '../src/shell/Dialog';
import { MiniPlayer } from '../src/shell/MiniPlayer';
import { PlayerChip } from '../src/shell/PlayerChip';
import { IdlePlayerButton } from '../src/shell/IdlePlayerButton';
import { UpdateNotice } from '../src/shell/UpdateNotice';
import { OfflineBanner } from '../src/shell/OfflineBanner';
import { AppShell } from '../src/shell/AppShell';

describe('Sheet', () => {
  it('opens as a labelled dialog with focus on close, Escape closes', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="More">
        <p>Rows</p>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'More' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Back closes the overlay through its history entry', () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="More">
        <p>Rows</p>
      </Sheet>,
    );
    expect(window.history.state).toMatchObject({ huesOverlay: true });
    // Simulate the Back button: popstate closes without navigating.
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', {}));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closing returns focus to the trigger', async () => {
    const user = userEvent.setup();
    function Host(): JSX.Element {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            More tab
          </button>
          <Sheet open={open} onClose={() => setOpen(false)} title="More">
            <p>Rows</p>
          </Sheet>
        </>
      );
    }
    render(<Host />);
    await user.click(screen.getByRole('button', { name: 'More tab' }));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
    await user.keyboard('{Escape}');
    expect(document.activeElement?.textContent).toBe('More tab');
  });
});

describe('Dialog', () => {
  it('traps focus and guards dirty dismissal', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const originalConfirm = window.confirm;
    const confirm = vi.fn().mockReturnValue(false);
    window.confirm = confirm as typeof window.confirm;
    render(
      <Dialog open onClose={onClose} title="Edit signup" dirty>
        <button type="button">Save</button>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Edit signup' }).getAttribute('aria-modal')).toBe('true');
    await user.keyboard('{Escape}');
    expect(confirm).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    window.confirm = originalConfirm;
  });
});

describe('MiniPlayer', () => {
  const track = { title: 'Meadow Song', setLabel: 'Morning Set', href: '/music' };

  it('is absent when idle and announces track changes politely', async () => {
    const { rerender } = render(
      <AppShell>
        <MiniPlayer track={null} />
      </AppShell>,
    );
    expect(document.querySelector('.hues-player')).toBeNull();
    rerender(
      <AppShell>
        <MiniPlayer track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    expect(screen.getByRole('link', { name: 'Meadow Song' }).getAttribute('href')).toBe('/music');
    expect(screen.getByText('Morning Set')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Pause Meadow Song' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Next track' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Stop Meadow Song' })).toBeDefined();
    const live = screen.getByRole('status');
    await vi.waitFor(() => expect(live.textContent).toBe('Now playing: Meadow Song'));
  });

  it('measures its height into the shell reservation while present', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    const spies = { observe, disconnect };
    vi.stubGlobal(
      'ResizeObserver',
      // A class: the component news it up, and a vi.fn with an arrow
      // implementation is not a constructor.
      class {
        observe = spies.observe;
        disconnect = spies.disconnect;
      },
    );
    const { unmount } = render(<MiniPlayer track={track} />);
    expect(observe).toHaveBeenCalled();
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--shell-player-height')).toBe('');
    vi.unstubAllGlobals();
  });

  it('carries the full transport in row order: previous, toggle, next, stop, seek, volume', () => {
    // Header transport (Dustin 2026-12-10): the playing-state pill
    // carries previous, the seek bar with times, and the volume
    // control beside the existing next/toggle/stop — one row, in this
    // order, every control labelled.
    const seek = { currentTime: 65, duration: 214, elapsedLabel: '1:05', totalLabel: '3:34', onSeek: () => {} };
    const volume = { volume: 0.8, muted: false, onVolumeChange: () => {}, onToggleMute: () => {} };
    render(
      <AppShell>
        <MiniPlayer track={track} playing onPrevious={() => {}} onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} seek={seek} volume={volume} />
      </AppShell>,
    );
    const bar = document.querySelector('.hues-player') as HTMLElement;
    expect(within(bar).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Previous track',
      'Pause Meadow Song',
      'Next track',
      'Stop Meadow Song',
      'Mute Meadow Song',
    ]);
    expect(screen.getByRole('slider', { name: 'Seek in Meadow Song' })).toBeDefined();
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeDefined();
    const seekGroup = bar.querySelector('.hues-player__seek') as HTMLElement;
    expect(within(seekGroup).getByText('1:05')).toBeDefined();
    expect(within(seekGroup).getByText('3:34')).toBeDefined();
    const order = ['.hues-player__previous', '.hues-player__toggle', '.hues-player__next', '.hues-player__stop', '.hues-player__seek', '.hues-player__volume'].map(
      (selector) => [...bar.children].indexOf(bar.querySelector(selector) as Element),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('seeks through the slider and announces position as value text', () => {
    const onSeek = vi.fn();
    render(
      <AppShell>
        <MiniPlayer track={track} seek={{ currentTime: 65, duration: 214, elapsedLabel: '1:05', totalLabel: '3:34', onSeek }} />
      </AppShell>,
    );
    const slider = screen.getByRole('slider', { name: 'Seek in Meadow Song' }) as HTMLInputElement;
    expect(slider.getAttribute('type')).toBe('range');
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('214');
    expect(slider.getAttribute('step')).toBe('1');
    expect(slider.value).toBe('65');
    expect(slider.getAttribute('aria-valuetext')).toBe('1:05 of 3:34');
    slider.focus();
    expect(document.activeElement).toBe(slider);
    fireEvent.change(slider, { target: { value: '90' } });
    expect(onSeek).toHaveBeenCalledWith(90);
  });

  it('disables the seek slider until metadata lands (never NaN into the DOM)', () => {
    render(
      <AppShell>
        <MiniPlayer track={track} seek={{ currentTime: Number.NaN, duration: Number.NaN, elapsedLabel: '0:00', totalLabel: '0:00', onSeek: () => {} }} />
      </AppShell>,
    );
    const slider = document.querySelector('.hues-player__seek .hues-player__slider') as HTMLInputElement;
    expect(slider.disabled).toBe(true);
    expect(slider.max).toBe('1');
    // The zero value as rendered: jsdom's range value property
    // misreads an exact 0 (a jsdom quirk — browsers report 0), so the
    // assertion reads the attribute React wrote.
    expect(slider.getAttribute('value')).toBe('0');
  });

  it('mutes through the mute round and announces volume as percent', async () => {
    const user = userEvent.setup();
    const onToggleMute = vi.fn();
    const onVolumeChange = vi.fn();
    const { rerender } = render(
      <AppShell>
        <MiniPlayer track={track} volume={{ volume: 0.8, muted: false, onVolumeChange, onToggleMute }} />
      </AppShell>,
    );
    const slider = screen.getByRole('slider', { name: 'Volume' }) as HTMLInputElement;
    expect(slider.getAttribute('type')).toBe('range');
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('1');
    expect(slider.getAttribute('step')).toBe('0.05');
    expect(slider.value).toBe('0.8');
    expect(slider.getAttribute('aria-valuetext')).toBe('80 percent');
    slider.focus();
    expect(document.activeElement).toBe(slider);
    await user.click(screen.getByRole('button', { name: 'Mute Meadow Song' }));
    expect(onToggleMute).toHaveBeenCalledTimes(1);
    fireEvent.change(slider, { target: { value: '0.5' } });
    expect(onVolumeChange).toHaveBeenCalledWith(0.5);
    rerender(
      <AppShell>
        <MiniPlayer track={track} volume={{ volume: 0.8, muted: true, onVolumeChange, onToggleMute }} />
      </AppShell>,
    );
    expect(screen.getByRole('button', { name: 'Unmute Meadow Song' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('slider', { name: 'Volume' }).getAttribute('aria-valuetext')).toBe('Muted, 80 percent');
  });

  it('renders the base row when seek and volume are omitted', () => {
    // The extra transport is additive: without seek/volume props the
    // bar keeps its dot/title/next/toggle/stop anatomy (and no
    // previous round without its handler).
    render(
      <AppShell>
        <MiniPlayer track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    expect(screen.queryByRole('button', { name: 'Previous track' })).toBeNull();
    expect(document.querySelector('.hues-player__previous')).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(document.querySelector('.hues-player__seek')).toBeNull();
    expect(document.querySelector('.hues-player__volume')).toBeNull();
  });

  it('hides the set label and seek times in the header player at every width', () => {
    // Title-only text (Dustin 2026-12-11): the set label and the
    // elapsed/total readouts stay in the DOM but never display in the
    // header variant — each selector appears exactly once, hiding,
    // with no media query re-showing either at any width. The corner
    // card keeps its own visible set/times rules untouched.
    const sheet = readFileSync(
      join(fileURLToPath(new NodeURL('.', import.meta.url)), '..', 'src', 'styles', 'overlays.css'),
      'utf8',
    );
    const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const selector of ['.hues-player--header .hues-player__set', '.hues-player--header .hues-player__time'] as const) {
      const occurrences = code.split(selector).length - 1;
      expect(occurrences).toBe(1);
      const start = code.indexOf(selector);
      const rule = code.slice(start, code.indexOf('}', start));
      expect(rule).toContain('display: none');
    }
  });

  it('sizes the header transport from the pill-height tokens, never raw pixels', () => {
    // Rounds fill the pill (Dustin 2026-12-11): the header transport
    // rule and its glyph rule consume the size tokens, so the 32px
    // rounds track the pill height term and cannot drift from it.
    const sheet = readFileSync(
      join(fileURLToPath(new NodeURL('.', import.meta.url)), '..', 'src', 'styles', 'overlays.css'),
      'utf8',
    );
    const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    const transportStart = code.indexOf('.hues-player--header .hues-player__toggle,');
    expect(transportStart).toBeGreaterThanOrEqual(0);
    const transportRule = code.slice(transportStart, code.indexOf('}', transportStart));
    expect(transportRule).toContain('width: var(--player-header-transport-size);');
    expect(transportRule).toContain('height: var(--player-header-transport-size);');
    const glyphStart = code.indexOf('.hues-player--header .hues-player__toggle svg,');
    expect(glyphStart).toBeGreaterThanOrEqual(0);
    const glyphRule = code.slice(glyphStart, code.indexOf('}', glyphStart));
    expect(glyphRule).toContain('width: var(--player-header-icon-size);');
    expect(glyphRule).toContain('height: var(--player-header-icon-size);');
  });

  it('reserves no shell space when reserveSpace is false (in-header placement)', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    const spies = { observe, disconnect };
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = spies.observe;
        disconnect = spies.disconnect;
      },
    );
    const { unmount } = render(<MiniPlayer track={track} reserveSpace={false} />);
    expect(document.querySelector('.hues-player')).not.toBeNull();
    expect(observe).not.toHaveBeenCalled();
    unmount();
    expect(disconnect).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--shell-player-height')).toBe('');
    vi.unstubAllGlobals();
  });
});

describe('PlayerChip', () => {
  const track = { title: 'Meadow Song', setLabel: 'Morning Set', href: '/music' };

  it('carries the dot, toggle, and text title in spec order, with no link', () => {
    // Phone chip anatomy (Dustin 2026-12-07): status dot, play/pause,
    // title — the title is text in the mobile variant, never a link.
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const chip = document.querySelector('.hues-player-chip');
    expect(chip).not.toBeNull();
    expect(chip?.querySelector('a')).toBeNull();
    const dot = chip?.querySelector('.hues-player-chip__dot');
    const toggle = screen.getByRole('button', { name: 'Pause Meadow Song' });
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    expect(dot).not.toBeNull();
    expect(dot?.getAttribute('aria-hidden')).toBe('true');
    const order = [dot, toggle, expand].map((node) => [...(chip?.children ?? [])].indexOf(node as Element));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(expand.textContent).toBe('Meadow Song');
    expect(expand.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the full panel on chip tap and collapses on chip tap again', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    await user.click(expand);
    expect(expand.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(expand.getAttribute('aria-controls') as string);
    expect(panel).not.toBeNull();
    const dialog = screen.getByRole('dialog', { name: 'Now playing: Meadow Song' });
    expect(dialog).toBe(panel);
    expect(dialog.querySelector('a')).toBeNull();
    expect(within(dialog).getByText('Meadow Song')).toBeDefined();
    expect(within(dialog).getByText('Morning Set')).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Next track' })).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Pause Meadow Song' })).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Stop Meadow Song' })).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Close player' })).toBeDefined();
    await user.click(expand);
    expect(screen.queryByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeNull();
    expect(expand.getAttribute('aria-expanded')).toBe('false');
  });

  it('dot and chip-gap taps toggle the panel through the root', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const chip = document.querySelector('.hues-player-chip') as HTMLElement;
    const dot = chip.querySelector('.hues-player-chip__dot') as HTMLElement;
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    // The dot carries no button: a tap there opens through the root.
    await user.click(dot);
    expect(expand.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    // The chip's own gaps are the root itself: a tap there closes again.
    await user.click(chip);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(expand.getAttribute('aria-expanded')).toBe('false');
  });

  it('panel title and background taps never collapse the open panel', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    await user.click(expand);
    const dialog = screen.getByRole('dialog', { name: 'Now playing: Meadow Song' });
    // The panel title is a span, no button: tapping it stays open.
    await user.click(within(dialog).getByText('Meadow Song'));
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    expect(expand.getAttribute('aria-expanded')).toBe('true');
    // The panel background (the dialog host itself): tapping it stays open.
    await user.click(dialog);
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    expect(expand.getAttribute('aria-expanded')).toBe('true');
  });

  it('desktop guard sits after the base chip rule so it wins the cascade', () => {
    const sheet = readFileSync(
      join(fileURLToPath(new NodeURL('.', import.meta.url)), '..', 'src', 'styles', 'overlays.css'),
      'utf8',
    );
    const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    // The base rule paints the chip flex; both selectors are one class, so
    // source order alone decides at ≥768px — the guard must come later.
    const baseRule = code.match(/\.hues-player-chip\s*\{[^}]*\}/)?.[0];
    expect(baseRule).toContain('display: flex');
    const baseAt = code.indexOf('.hues-player-chip {');
    const guardAt = code.indexOf('@media (min-width: 768px)');
    expect(baseAt).toBeGreaterThanOrEqual(0);
    expect(guardAt).toBeGreaterThan(baseAt);
    const guardRule = code.match(/@media \(min-width: 768px\)\s*\{\s*\.hues-player-chip\s*\{[^}]*\}/)?.[0];
    expect(guardRule).toContain('display: none');
  });

  it('chip play/pause toggles without opening the panel', async () => {
    const user = userEvent.setup();
    const onPlayPause = vi.fn();
    render(
      <AppShell>
        <PlayerChip track={track} onPlayPause={onPlayPause} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    await user.click(screen.getByRole('button', { name: 'Play Meadow Song' }));
    expect(onPlayPause).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('close control collapses the panel and returns focus to the chip', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    await user.click(expand);
    await user.click(screen.getByRole('button', { name: 'Close player' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(expand);
  });

  it('Escape collapses the panel and returns focus to the chip', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    await user.click(expand);
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(expand);
  });

  it('outside taps collapse the panel and return focus to the chip', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Outside</button>
        <AppShell>
          <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
        </AppShell>
      </>,
    );
    const expand = screen.getByRole('button', { name: 'Show full player: Meadow Song' });
    await user.click(expand);
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(expand);
  });

  it('unmounts when the track unloads, closing any open panel', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    await user.click(screen.getByRole('button', { name: 'Show full player: Meadow Song' }));
    expect(screen.getByRole('dialog', { name: 'Now playing: Meadow Song' })).toBeDefined();
    rerender(
      <AppShell>
        <PlayerChip track={null} />
      </AppShell>,
    );
    expect(document.querySelector('.hues-player-chip')).toBeNull();
  });

  it('shows the shared album cover in the expanded panel, and none without one', async () => {
    // One cover per collection in the panel (Dustin 2026-12-07) — never
    // per-song art, and the collapsed chip carries no art either way.
    const user = userEvent.setup();
    const cover = { src: 'https://media.hues.flowers/music/covers/sound-of-hues-album.webp', alt: 'The Sound of Hues album cover' };
    const { rerender } = render(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} cover={cover} />
      </AppShell>,
    );
    expect(document.querySelector('.hues-player-chip img')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show full player: Meadow Song' }));
    const art = screen.getByRole('img', { name: 'The Sound of Hues album cover' });
    expect(art.getAttribute('src')).toBe(cover.src);
    expect(art.getAttribute('loading')).toBe('lazy');
    rerender(
      <AppShell>
        <PlayerChip track={track} playing onPlayPause={() => {}} onStop={() => {}} onNext={() => {}} />
      </AppShell>,
    );
    expect(screen.queryByRole('img', { name: 'The Sound of Hues album cover' })).toBeNull();
  });

});

describe('IdlePlayerButton', () => {
  const idle = {
    title: 'The Sound of Hues',
    setLabel: 'With Vocals',
    coverSrc: 'https://media.hues.flowers/music/covers/sound-of-hues-album.webp',
    coverAlt: 'The Sound of Hues album cover',
  };

  it('renders the circular note button: an SVG glyph, never an emoji', () => {
    // Idle presence (Dustin 2026-12-07): the header holds a music-note
    // circle while no track has started, at every width.
    render(
      <AppShell>
        <IdlePlayerButton {...idle} onPlay={() => {}} />
      </AppShell>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    expect(button.classList.contains('hues-player-idle')).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    const glyph = button.querySelector('svg');
    expect(glyph).not.toBeNull();
    expect(glyph?.querySelector('path')?.getAttribute('d')).toContain('M4.5 17');
    expect(glyph?.querySelector('path')?.getAttribute('d')).toContain('V6.5H19.5V17');
    expect(button.textContent).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the full panel on tap: cover, real-text titles, play, close — no link', async () => {
    const user = userEvent.setup();
    const onPlay = vi.fn();
    render(
      <AppShell>
        <IdlePlayerButton {...idle} onPlay={onPlay} />
      </AppShell>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    await user.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(button.getAttribute('aria-controls') as string);
    expect(panel).not.toBeNull();
    const dialog = screen.getByRole('dialog', { name: 'Music player: The Sound of Hues' });
    expect(dialog).toBe(panel);
    expect(dialog.querySelector('a')).toBeNull();
    const art = within(dialog).getByRole('img', { name: idle.coverAlt });
    expect(art.getAttribute('src')).toBe(idle.coverSrc);
    expect(art.getAttribute('loading')).toBe('lazy');
    expect(within(dialog).getByText('The Sound of Hues')).toBeDefined();
    expect(within(dialog).getByText('With Vocals')).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Play The Sound of Hues' })).toBeDefined();
    expect(within(dialog).getByRole('button', { name: 'Close player' })).toBeDefined();
    // The panel's play starts the collection; opening never navigates.
    await user.click(within(dialog).getByRole('button', { name: 'Play The Sound of Hues' }));
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('tapping the note button again collapses the panel', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <IdlePlayerButton {...idle} onPlay={() => {}} />
      </AppShell>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    await user.click(button);
    expect(screen.getByRole('dialog', { name: 'Music player: The Sound of Hues' })).toBeDefined();
    await user.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('close control collapses the panel and returns focus to the note button', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <IdlePlayerButton {...idle} onPlay={() => {}} />
      </AppShell>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Close player' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('Escape collapses the panel and returns focus to the note button', async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <IdlePlayerButton {...idle} onPlay={() => {}} />
      </AppShell>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    await user.click(button);
    expect(screen.getByRole('dialog', { name: 'Music player: The Sound of Hues' })).toBeDefined();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('outside taps collapse the panel and return focus to the note button', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Outside</button>
        <AppShell>
          <IdlePlayerButton {...idle} onPlay={() => {}} />
        </AppShell>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Open the music player' });
    await user.click(button);
    expect(screen.getByRole('dialog', { name: 'Music player: The Sound of Hues' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('binds the note circle to the header player token expression, never a pixel value', () => {
    // The rendered circle matches the account round exactly (Dustin
    // 2026-12-07): the same calc the header player and the chip bind.
    const sheet = readFileSync(
      join(fileURLToPath(new NodeURL('.', import.meta.url)), '..', 'src', 'styles', 'overlays.css'),
      'utf8',
    );
    const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = code.match(/\.hues-player-idle\s*\{[^}]*\}/)?.[0];
    expect(rule).toContain('height: calc(var(--button-icon-round-size) - 2 * var(--space-050));');
    expect(rule).toContain('width: calc(var(--button-icon-round-size) - 2 * var(--space-050));');
    expect(rule).not.toMatch(/\b\d+px\b/);
  });

  it('brings the chip back on chrome-m at desktop widths, after the guard', () => {
    // Chrome-m routes wear the phone TopBar at every width, so the chip
    // shows there at ≥768px too — no floating corner card anywhere.
    const sheet = readFileSync(
      join(fileURLToPath(new NodeURL('.', import.meta.url)), '..', 'src', 'styles', 'overlays.css'),
      'utf8',
    );
    const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    const guardAt = code.indexOf('@media (min-width: 768px)');
    const overrideAt = code.indexOf('.hues-shell--chrome-m .hues-player-chip {');
    expect(guardAt).toBeGreaterThanOrEqual(0);
    expect(overrideAt).toBeGreaterThan(guardAt);
    expect(code.slice(overrideAt, code.indexOf('}', overrideAt))).toContain('display: flex');
  });
});

describe('Notices', () => {
  it('update notice applies and dismisses without reload', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<UpdateNotice onApply={onApply} />);
    expect(screen.getByText('A fresh version of Hues is ready')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Dismiss update notice' }));
    expect(screen.queryByText('A fresh version of Hues is ready')).toBeNull();
  });

  it('offline banner always labels the saved-data age', () => {
    render(<OfflineBanner ageLabel="from 8:04 AM" />);
    expect(screen.getByRole('status').textContent).toContain('from 8:04 AM');
  });
});
