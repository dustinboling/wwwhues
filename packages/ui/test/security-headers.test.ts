import { describe, expect, it } from 'vitest';
import { buildSecurityHeaders, contentSecurityPolicy, renderHeadersFile } from '../src/security/headers';

describe('security headers', () => {
  it('emits the strict suite by default', () => {
    const csp = contentSecurityPolicy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self';");
    const headers = buildSecurityHeaders();
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Strict-Transport-Security']).toContain('max-age=31536000');
  });

  it('allowlists Turnstile, media, and inline styles per property', () => {
    const csp = contentSecurityPolicy({
      mediaDomain: 'https://media.hues.flowers',
      allowTurnstile: true,
      allowInlineStyles: true,
    });
    expect(csp).toContain('https://challenges.cloudflare.com');
    expect(csp).toContain('frame-src https://challenges.cloudflare.com');
    expect(csp).toContain('img-src \'self\' https://media.hues.flowers');
    // X1: the worker's own fetch() is governed by the CSP on /sw.js, so
    // the media origin must be in connect-src or every SW-controlled
    // visit refuses the media fetches and shows broken images.
    expect(csp).toContain('connect-src \'self\' https://media.hues.flowers');
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    // script-src stays strict even with inline styles allowed.
    expect(csp).toContain("script-src 'self' https://challenges.cloudflare.com");
  });

  it('allowlists Google Analytics sources only when opted in', () => {
    const base = {
      mediaDomain: 'https://media.hues.flowers',
      allowTurnstile: true,
      allowInlineStyles: true,
    };
    const off = contentSecurityPolicy(base);
    expect(off).not.toContain('googletagmanager.com');
    expect(off).not.toContain('google-analytics.com');
    const on = contentSecurityPolicy({ ...base, allowGoogleAnalytics: true });
    expect(on).toContain("script-src 'self' https://challenges.cloudflare.com https://www.googletagmanager.com");
    expect(on).toContain(
      'connect-src \'self\' https://media.hues.flowers https://www.google-analytics.com https://region1.google-analytics.com',
    );
    // Nothing else moves: apart from the GA sources the policy is identical.
    expect(
      on
        .replace(' https://www.googletagmanager.com', '')
        .replace(' https://www.google-analytics.com https://region1.google-analytics.com', ''),
    ).toBe(off);
  });

  it('renders the _headers file from the same module', () => {
    const body = renderHeadersFile({ hstsMaxAge: 300 });
    expect(body.startsWith('/*\n')).toBe(true);
    expect(body).toContain('Strict-Transport-Security: max-age=300');
    expect(body).toContain('Content-Security-Policy: ');
  });
});
