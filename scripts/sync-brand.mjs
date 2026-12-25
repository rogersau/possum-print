#!/usr/bin/env node
/**
 * Syncs brand.config.json into public/js/brand.js, public/manifest.webmanifest,
 * and public/index.html title/meta tags so renaming the app is a single-file edit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brand = JSON.parse(fs.readFileSync(path.join(root, 'brand.config.json'), 'utf8'));

// 1. Update public/js/brand.js
const brandJs = `/**
 * Centralized Brand Configuration
 * Generated from brand.config.json via scripts/sync-brand.mjs
 */
export const BRAND = Object.freeze({
  name: ${JSON.stringify(brand.name)},
  shortName: ${JSON.stringify(brand.shortName)},
  slug: ${JSON.stringify(brand.slug)},
  tagline: ${JSON.stringify(brand.tagline)},
  domain: ${JSON.stringify(brand.domain)},
  storagePrefix: ${JSON.stringify(brand.storagePrefix)},
  mascotName: ${JSON.stringify(brand.mascotName)},
  repoUrl: ${JSON.stringify(brand.repoUrl)},
});

/**
 * Helper to namespace localStorage keys cleanly under the current brand.
 * @param {string} suffix
 * @returns {string}
 */
export function storageKey(suffix) {
  return \`\${BRAND.storagePrefix}_\${suffix}\`;
}
`;
fs.writeFileSync(path.join(root, 'public/js/brand.js'), brandJs);

// 2. Update public/manifest.webmanifest if present
const manifestPath = path.join(root, 'public/manifest.webmanifest');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.name = brand.name;
  manifest.short_name = brand.shortName;
  manifest.description = brand.tagline;
  if (brand.themeColor) manifest.theme_color = brand.themeColor;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

// 3. Update public/index.html <title> and brand meta tags if present
const indexPath = path.join(root, 'public/index.html');
if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${brand.name}</title>`);
  html = html.replace(
    /(<meta\s+name="apple-mobile-web-app-title"\s+content=")[^"]*(")/,
    `$1${brand.shortName}$2`
  );
  html = html.replace(
    /(<meta\s+name="application-name"\s+content=")[^"]*(")/,
    `$1${brand.shortName}$2`
  );
  fs.writeFileSync(indexPath, html);
}

console.log(`Synced brand "${brand.name}" (${brand.domain}) across project files.`);
