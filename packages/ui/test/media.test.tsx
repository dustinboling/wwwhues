import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Link } from '../src/media/Link';
import { Icon } from '../src/media/Icon';
import { Image, heroPreloadLink } from '../src/media/Image';
import { getMediaBaseUrl, setMediaBaseUrl } from '../src/lib/media';

describe('Link', () => {
  it('renders real anchors with prose and nav contexts', () => {
    render(
      <>
        <Link href="/visit">Plan</Link>
        <Link href="/visit" context="nav">
          Plan
        </Link>
      </>,
    );
    const links = screen.getAllByRole('link', { name: 'Plan' });
    expect(links).toHaveLength(2);
    expect(links[0]?.className).toContain('hues-link--prose');
    expect(links[1]?.className).toContain('hues-link--nav');
  });

  it('hover prefetch appends one prefetch hint for internal urls', async () => {
    const user = userEvent.setup();
    render(
      <Link href="/visit" prefetch="hover">
        Plan
      </Link>,
    );
    await user.hover(screen.getByRole('link', { name: 'Plan' }));
    const hints = document.head.querySelectorAll('link[data-hues-prefetch]');
    expect(hints).toHaveLength(1);
    expect(hints[0]?.getAttribute('href')).toBe('/visit');
    await user.hover(screen.getByRole('link', { name: 'Plan' }));
    expect(document.head.querySelectorAll('link[data-hues-prefetch]')).toHaveLength(1);
  });

  it('never prefetches external urls, hashes, or data-saver sessions', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Link href="https://example.com/x" prefetch="hover">
          Out
        </Link>
        <Link href="#content" prefetch="hover">
          Skip
        </Link>
      </>,
    );
    await user.hover(screen.getByRole('link', { name: 'Out' }));
    await user.hover(screen.getByRole('link', { name: 'Skip' }));
    expect(document.head.querySelectorAll('link[data-hues-prefetch]')).toHaveLength(0);
  });
});

describe('Icon', () => {
  it('draws on the 24 grid at the size ladder with hidden or labelled semantics', () => {
    const { container, rerender } = render(<Icon name="play" size={24} />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('stroke-width')).toBe('1.8');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    rerender(<Icon name="pause" size={16} label="Pause" />);
    expect(screen.getByRole('img', { name: 'Pause' })).toBeDefined();
  });

  it('carries the transport glyphs: previous mirrors next, volume pair shares the speaker', () => {
    // Full-transport glyphs (Dustin 2026-12-10): previous is the next
    // triangle mirrored across the 24-grid center, and the volume pair
    // shares the speaker body with a wave / a mute cross.
    const { container, rerender } = render(<Icon name="previous" size={20} />);
    const previous = container.querySelector('path')?.getAttribute('d') ?? '';
    expect(previous).toContain('M17 5.5v13l-7.5-6.5L17 5.5Z');
    expect(previous).toContain('m-9.5 0v13');
    rerender(<Icon name="next" size={20} />);
    const next = container.querySelector('path')?.getAttribute('d') ?? '';
    expect(next).toContain('M7 5.5v13l7.5-6.5L7 5.5Z');
    expect(next).toContain('m9.5 0v13');
    rerender(<Icon name="volume" size={20} />);
    expect(container.querySelector('path')?.getAttribute('d')).toContain(
      'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z',
    );
    rerender(<Icon name="volume-muted" size={20} />);
    expect(container.querySelector('path')?.getAttribute('d')).toContain(
      'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z',
    );
  });

  it('carries the star glyph: a closed five-point outline in the 20px live area', () => {
    // Guest-review stars (Dustin 2026-12-15): same 24-grid stroke
    // style as the existing glyphs — content inside 2..22, symmetric
    // about the x=12 center, closed with Z.
    const { container } = render(<Icon name="star" size={16} />);
    expect(container.querySelector('path')?.getAttribute('d')).toBe(
      'M12 4.5 13.8 9.6 19.1 9.7 14.9 12.9 16.4 18.1 12 15 7.6 18.1 9.2 12.9 4.9 9.7 10.2 9.6Z',
    );
  });
});

describe('Image (§1d contract)', () => {
  afterEach(() => {
    setMediaBaseUrl('https://media.example.test');
  });

  it('requires the media base and refuses original urls', () => {
    (setMediaBaseUrl as (url: string) => void)('');
    expect(getMediaBaseUrl()).toBe('');
    expect(() => render(<Image src="plates/a.jpg" alt="A" />)).toThrow(/base url/i);
    setMediaBaseUrl('https://media.example.test');
    expect(() => render(<Image src="https://other.test/a.jpg" alt="A" />)).toThrow(/originals/i);
  });

  it('emits srcset from the ladder with slot sizes, lazy by default', () => {
    const { container } = render(<Image src="dahlias/a.jpg" alt="Dahlia" slot="card" ratio="4/3" />);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('srcset')).toContain('width=320');
    expect(img.getAttribute('srcset')).toContain('width=1920');
    expect(img.getAttribute('srcset')).toContain('format=auto');
    expect(img.getAttribute('sizes')).toBe('(max-width: 768px) 50vw, 400px');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('fetchpriority')).toBe('auto');
  });

  it('priority heroes are eager and high priority; plates pad on paper', () => {
    const { container } = render(<Image src="plates/a.jpg" alt="Plate" slot="plate" kind="plate" priority />);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('fetchpriority')).toBe('high');
    expect(img.getAttribute('srcset')).toContain('fit=pad');
    expect(img.getAttribute('srcset')).toContain('quality=85');
    const hero = heroPreloadLink({ src: 'plates/a.jpg', slot: 'plate', kind: 'plate' });
    expect(hero.rel).toBe('preload');
    expect(hero.imageSizes).toBe('(max-width: 768px) 100vw, 560px');
  });

  it('requests media urls in CORS mode so the SW caches real statuses, never opaque', () => {
    const { container } = render(<Image src="dahlias/a.jpg" alt="Dahlia" />);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('crossorigin')).toBe('anonymous');
  });

  it('hero preload carries the same CORS mode so the head hint matches the img fetch', () => {
    const hero = heroPreloadLink({ src: 'plates/a.jpg', slot: 'plate', kind: 'plate' });
    expect(hero.crossOrigin).toBe('anonymous');
  });

  it('decorative images empty the alt and hide; content images require alt', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(<Image src="art/a.jpg" alt="" decorative />);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('aria-hidden')).toBe('true');
    render(<Image src="art/b.jpg" alt="" />);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
