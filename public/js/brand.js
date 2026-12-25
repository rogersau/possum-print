/**
 * Centralized Brand Configuration
 * Edit brand.config.json (and sync manifest/HTML via scripts/sync-brand.mjs)
 * or change values here to rename the app cleanly everywhere.
 */
export const BRAND = Object.freeze({
  name: 'Possum Print',
  shortName: 'Possum Print',
  slug: 'possum-print',
  tagline: 'Offline sticker studio for little makers',
  domain: 'sticker.maybalco.com',
  storagePrefix: 'possum_print',
  mascotName: 'Possum',
  repoUrl: 'https://github.com/rogersau/possum-print',
});

/**
 * Helper to namespace localStorage keys cleanly under the current brand.
 * @param {string} suffix
 * @returns {string}
 */
export function storageKey(suffix) {
  return `${BRAND.storagePrefix}_${suffix}`;
}
