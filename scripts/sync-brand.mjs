#!/usr/bin/env node
/**
 * Syncs brand.config.json across both Web PWA and Native (Capacitor Android & iOS) files
 * so renaming or rebranding the app is a single-file edit.
 *
 * Usage:
 *   node scripts/sync-brand.mjs [--root <project-dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function resolveRoot(argv) {
  const rootFlagIndex = argv.indexOf('--root');
  if (rootFlagIndex !== -1 && argv[rootFlagIndex + 1]) {
    return path.resolve(argv[rootFlagIndex + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAndroidXml(value) {
  return escapeXml(value).replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function escapeHtmlAttr(value) {
  return escapeXml(value).replace(/"/g, '&quot;');
}

function replaceAndroidString(xml, key, value, { insertIfMissing = true } = {}) {
  const escaped = escapeAndroidXml(value);
  const re = new RegExp(`(<string\\s+name="${key}"[^>]*>)([\\s\\S]*?)(<\\/string>)`);
  if (re.test(xml)) {
    return xml.replace(re, (_, open, _old, close) => `${open}${escaped}${close}`);
  }
  if (insertIfMissing && /<\/resources>/.test(xml)) {
    return xml.replace(/<\/resources>/, () => `    <string name="${key}">${escaped}</string>\n</resources>`);
  }
  return xml;
}

function replaceAndroidColor(xml, key, value, { insertIfMissing = true } = {}) {
  const escaped = escapeXml(value);
  const re = new RegExp(`(<color\\s+name="${key}"[^>]*>)([\\s\\S]*?)(<\\/color>)`);
  if (re.test(xml)) {
    return xml.replace(re, (_, open, _old, close) => `${open}${escaped}${close}`);
  }
  if (insertIfMissing && /<\/resources>/.test(xml)) {
    return xml.replace(/<\/resources>/, () => `    <color name="${key}">${escaped}</color>\n</resources>`);
  }
  return xml;
}

function replacePlistString(plist, key, value, { insertIfMissing = true } = {}) {
  const escaped = escapeXml(value);
  const re = new RegExp(`(<key>${key}<\\/key>\\s*<string>)([\\s\\S]*?)(<\\/string>)`);
  if (re.test(plist)) {
    return plist.replace(re, (_, open, _old, close) => `${open}${escaped}${close}`);
  }
  if (insertIfMissing && /<\/dict>\s*<\/plist>/.test(plist)) {
    const indentMatch = plist.match(/^([ \t]+)<key>/m);
    const indent = indentMatch ? indentMatch[1] : '\t';
    return plist.replace(
      /<\/dict>(\s*<\/plist>)/,
      (_, tail) => `${indent}<key>${key}</key>\n${indent}<string>${escaped}</string>\n</dict>${tail}`
    );
  }
  return plist;
}

const root = resolveRoot(process.argv.slice(2));
const brand = JSON.parse(fs.readFileSync(path.join(root, 'brand.config.json'), 'utf8'));
const synced = [];

// 1. Update public/js/brand.js
const brandJsPath = path.join(root, 'public/js/brand.js');
if (fs.existsSync(path.dirname(brandJsPath))) {
  const brandJs = `/**
 * Centralized Brand Configuration
 * Generated from brand.config.json via scripts/sync-brand.mjs
 */
export const BRAND = Object.freeze({
  name: ${JSON.stringify(brand.name)},
  shortName: ${JSON.stringify(brand.shortName)},
  slug: ${JSON.stringify(brand.slug)},
  appId: ${JSON.stringify(brand.appId ?? '')},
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
  fs.writeFileSync(brandJsPath, brandJs);
  synced.push('public/js/brand.js');
}

// 2. Update public/manifest.webmanifest if present
const manifestPath = path.join(root, 'public/manifest.webmanifest');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.name = brand.name;
  manifest.short_name = brand.shortName;
  manifest.description = brand.tagline;
  if (brand.themeColor) {
    manifest.background_color = brand.themeColor;
    manifest.theme_color = brand.themeColor;
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  synced.push('public/manifest.webmanifest');
}

// 3. Update public/index.html <title> and brand meta tags if present
const indexPath = path.join(root, 'public/index.html');
if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeXml(brand.name)}</title>`);
  html = html.replace(
    /(<meta\s+name="apple-mobile-web-app-title"\s+content=")[^"]*(")/,
    (_, open, close) => `${open}${escapeHtmlAttr(brand.shortName)}${close}`
  );
  html = html.replace(
    /(<meta\s+name="application-name"\s+content=")[^"]*(")/,
    (_, open, close) => `${open}${escapeHtmlAttr(brand.shortName)}${close}`
  );
  if (brand.tagline) {
    html = html.replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/,
      (_, open, close) => `${open}${escapeHtmlAttr(brand.tagline)}${close}`
    );
  }
  if (brand.themeColor) {
    html = html.replace(
      /(<meta\s+name="theme-color"\s+content=")[^"]*(")/,
      (_, open, close) => `${open}${escapeHtmlAttr(brand.themeColor)}${close}`
    );
  }
  fs.writeFileSync(indexPath, html);
  synced.push('public/index.html');
}

// 4. Update capacitor.config.json if present
const capConfigPath = path.join(root, 'capacitor.config.json');
if (fs.existsSync(capConfigPath)) {
  const capConfig = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));
  if (brand.appId) capConfig.appId = brand.appId;
  capConfig.appName = brand.name;
  if (brand.themeColor) {
    capConfig.backgroundColor = brand.themeColor;
    if (capConfig.android && 'backgroundColor' in capConfig.android) {
      capConfig.android.backgroundColor = brand.themeColor;
    }
    if (capConfig.ios && 'backgroundColor' in capConfig.ios) {
      capConfig.ios.backgroundColor = brand.themeColor;
    }
    if (capConfig.plugins?.SplashScreen && 'backgroundColor' in capConfig.plugins.SplashScreen) {
      capConfig.plugins.SplashScreen.backgroundColor = brand.themeColor;
    }
    if (capConfig.plugins?.StatusBar && 'backgroundColor' in capConfig.plugins.StatusBar) {
      capConfig.plugins.StatusBar.backgroundColor = brand.themeColor;
    }
  }
  fs.writeFileSync(capConfigPath, JSON.stringify(capConfig, null, 2) + '\n');
  synced.push('capacitor.config.json');
}

// 5. Update android/app/src/main/res/values/strings.xml if present
const androidStringsPath = path.join(root, 'android/app/src/main/res/values/strings.xml');
if (fs.existsSync(androidStringsPath)) {
  let xml = fs.readFileSync(androidStringsPath, 'utf8');
  xml = replaceAndroidString(xml, 'app_name', brand.name);
  xml = replaceAndroidString(xml, 'title_activity_main', brand.name);
  if (brand.appId) {
    xml = replaceAndroidString(xml, 'package_name', brand.appId);
    xml = replaceAndroidString(xml, 'custom_url_scheme', brand.appId);
  }
  fs.writeFileSync(androidStringsPath, xml);
  synced.push('android/app/src/main/res/values/strings.xml');
}

// 6. Update ios/App/App/Info.plist if present
const iosPlistPath = path.join(root, 'ios/App/App/Info.plist');
if (fs.existsSync(iosPlistPath)) {
  let plist = fs.readFileSync(iosPlistPath, 'utf8');
  const bluetoothUsage = `${brand.name} connects to your Bluetooth thermal sticker printer to print your drawings, stickers, and photos.`;
  const cameraUsage = `${brand.name} uses your camera for Photo Booth mode so you can print black-and-white thermal photo stickers.`;
  const photoAddUsage = `${brand.name} can save your finished stickers to your photo library when you tap Save PNG.`;

  plist = replacePlistString(plist, 'CFBundleDisplayName', brand.name);
  plist = replacePlistString(plist, 'NSBluetoothAlwaysUsageDescription', bluetoothUsage);
  plist = replacePlistString(plist, 'NSBluetoothPeripheralUsageDescription', bluetoothUsage, {
    insertIfMissing: false,
  });
  plist = replacePlistString(plist, 'NSCameraUsageDescription', cameraUsage);
  plist = replacePlistString(plist, 'NSPhotoLibraryAddUsageDescription', photoAddUsage, {
    insertIfMissing: false,
  });

  fs.writeFileSync(iosPlistPath, plist);
  synced.push('ios/App/App/Info.plist');
}

// 7. Update wrangler.jsonc if present
const wranglerPath = path.join(root, 'wrangler.jsonc');
if (fs.existsSync(wranglerPath)) {
  let wrangler = fs.readFileSync(wranglerPath, 'utf8');
  if (brand.slug) {
    wrangler = wrangler.replace(
      /("name"\s*:\s*)"[^"]*"/,
      (_, prefix) => `${prefix}${JSON.stringify(brand.slug)}`
    );
  }
  if (brand.domain) {
    wrangler = wrangler.replace(
      /("pattern"\s*:\s*)"[^"]*"/,
      (_, prefix) => `${prefix}${JSON.stringify(brand.domain)}`
    );
  }
  fs.writeFileSync(wranglerPath, wrangler);
  synced.push('wrangler.jsonc');
}

// 8. Update android/app/src/main/res/values/colors.xml if present
const androidColorsPath = path.join(root, 'android/app/src/main/res/values/colors.xml');
if (fs.existsSync(androidColorsPath)) {
  let colorsXml = fs.readFileSync(androidColorsPath, 'utf8');
  if (brand.themeColor) {
    colorsXml = replaceAndroidColor(colorsXml, 'colorPrimary', brand.themeColor);
  }
  if (brand.accentColor) {
    colorsXml = replaceAndroidColor(colorsXml, 'colorAccent', brand.accentColor);
  }
  fs.writeFileSync(androidColorsPath, colorsXml);
  synced.push('android/app/src/main/res/values/colors.xml');
}

const idSummary = brand.appId ? `${brand.appId} / ${brand.domain}` : brand.domain;
console.log(`Synced brand "${brand.name}" (${idSummary}) -> ${synced.join(', ')}`);
