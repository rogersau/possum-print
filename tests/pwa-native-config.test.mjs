import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PWA service worker precache manifest has zero missing assets and safe handlers', () => {
  const sw = read('public/sw.js');
  const m = sw.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(m, 'PRECACHE_ASSETS array should exist in public/sw.js');

  const assets = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(assets.length >= 40);

  const missing = assets.filter((a) => a !== './' && !fs.existsSync(path.join(ROOT, 'public', a)));
  assert.deepEqual(missing, [], `Missing precache assets: ${missing.join(', ')}`);

  assert.match(sw, /endsWith\(['"]\/sw\.js['"]\)/, 'sw.js must skip intercepting itself');
  assert.match(sw, /event\.waitUntil\(networkFetch\)/, 'navigate handler must waitUntil background refresh');
  assert.match(sw, /ignoreSearch:\s*true/, 'static cache lookup should ignore query params');
});

test('security headers and HTML CSP are configured cleanly', () => {
  const headers = read('public/_headers');
  assert.match(headers, /Content-Security-Policy:/);
  assert.match(headers, /script-src 'self'/);
  assert.match(headers, /\/sw\.js[\s\S]*Cache-Control:\s*no-cache/);

  const html = read('public/index.html');
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  assert.match(html, /connect-src 'self'/);
  assert.match(html, /object-src 'none'/);
});

test('Android and iOS native configs are consistent with package.json and privacy/store rules', () => {
  const pkg = JSON.parse(read('package.json'));
  const cap = JSON.parse(read('capacitor.config.json'));

  assert.equal(cap.plugins.StatusBar.overlaysWebView, true);

  const buildGradle = read('android/app/build.gradle');
  assert.match(buildGradle, /targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/);

  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:allowBackup="false"/);

  const mainActivity = read('android/app/src/main/java/com/maybalco/possumprint/MainActivity.java');
  assert.match(mainActivity, /SystemBarStyle\.light/);

  const plist = read('ios/App/App/Info.plist');
  assert.doesNotMatch(plist, /<string>armv7<\/string>/);
  assert.match(plist, /<string>arm64<\/string>/);

  const privacy = read('ios/App/App/PrivacyInfo.xcprivacy');
  assert.match(privacy, /NSPrivacyAccessedAPICategoryUserDefaults/);
  assert.match(privacy, /NSPrivacyAccessedAPICategoryFileTimestamp/);

  const pbxproj = read('ios/App/App.xcodeproj/project.pbxproj');
  const expectedVer = `MARKETING_VERSION = ${pkg.version};`;
  assert.ok(pbxproj.includes(expectedVer), `iOS project.pbxproj should contain ${expectedVer}`);
});
