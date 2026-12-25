/**
 * Centralized Brand Configuration
 * Generated from brand.config.json via scripts/sync-brand.mjs
 */
export const BRAND = Object.freeze({
  name: "Possum Print",
  shortName: "Possum Print",
  slug: "possum-print",
  appId: "com.maybalco.possumprint",
  tagline: "Offline sticker studio for little makers",
  domain: "sticker.maybalco.com",
  storagePrefix: "possum_print",
  mascotName: "Possum",
  repoUrl: "https://github.com/rogersau/possum-print",
});

/**
 * Helper to namespace localStorage keys cleanly under the current brand.
 * @param {string} suffix
 * @returns {string}
 */
export function storageKey(suffix) {
  return `${BRAND.storagePrefix}_${suffix}`;
}
