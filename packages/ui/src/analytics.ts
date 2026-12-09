/**
 * Google Analytics 4 constants (Dustin 2026-12-09): the GA4 property "Hues
 * Floral Park" (property ID 568700954) measures the hues.flowers SPA.
 *
 * GA_MEASUREMENT_ID is the single source of truth for the measurement ID —
 * the shared document head, the bootstrap file generator, and the client
 * page-view hook all reference this constant; the literal appears nowhere
 * else in the repo.
 */

/** GA4 measurement ID for "Hues Floral Park" — the single source of truth. */
export const GA_MEASUREMENT_ID = 'G-6MGRH9H92F';

/** gtag.js loader URL, carried async in the shared document head. */
export const GA_TAG_URL = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;

/** Tag-loader origin (script-src) and measurement origins (connect-src). */
export const GA_SCRIPT_ORIGIN = 'https://www.googletagmanager.com';
export const GA_CONNECT_ORIGINS: ReadonlyArray<string> = [
  'https://www.google-analytics.com',
  'https://region1.google-analytics.com',
];

/**
 * The gtag bootstrap file source (served same-origin as /ga-bootstrap.js):
 * the standard snippet — dataLayer init, gtag('js'), gtag('config') — as a
 * file, because the policy's script-src carries no 'unsafe-inline' and
 * would refuse the snippet inline. The config disables the automatic
 * page_view: the client hook sends exactly one explicit page_view per
 * render instead (initial load and every client-side navigation alike),
 * so the first load is never double-counted.
 */
export function renderGaBootstrap(): string {
  return `// Google Analytics 4 bootstrap for hues.flowers (generated at build time from @hues/ui — do not edit the built copy).
window.dataLayer = window.dataLayer || [];
window.gtag =
  window.gtag ||
  function () {
    window.dataLayer.push(arguments);
  };
window.gtag('js', new Date());
window.gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: false });
`;
}
