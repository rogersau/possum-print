import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { saveImageToCameraRoll } from '../public/js/native/platform.js';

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

  // CameraRoll native plugin wiring on Android and iOS
  assert.ok(fs.existsSync(path.join(ROOT, 'android/app/src/main/java/com/maybalco/possumprint/CameraRollPlugin.java')));
  assert.match(mainActivity, /registerPlugin\(CameraRollPlugin\.class\);[\s\S]*super\.onCreate/);
  assert.match(manifest, /WRITE_EXTERNAL_STORAGE[\s\S]*maxSdkVersion="28"/);

  assert.ok(fs.existsSync(path.join(ROOT, 'ios/App/App/CameraRollPlugin.swift')));
  assert.ok(pbxproj.includes('CameraRollPlugin.swift in Sources'));
  const capView = read('ios/App/App/CapacitorView.swift');
  assert.match(capView, /registerPluginInstance\(CameraRollPlugin\(\)\)/);
});

test('platform.saveImageToCameraRoll: safe web no-op and native CameraRoll plugin delegation', async () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQg=';

  // Web environment returns safe no-op
  const webRes = await saveImageToCameraRoll(png, { filename: 'test.png' });
  assert.deepEqual(webRes, { saved: false, reason: 'web' });

  // Mock native Capacitor runtime with CameraRoll plugin
  const calls = [];
  const origWindow = globalThis.window;
  globalThis.window = {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        CameraRoll: {
          async saveImage(opts) {
            calls.push(opts);
            return { saved: true, uri: 'content://media/external/images/media/42' };
          },
        },
      },
    },
  };

  try {
    const res1 = await saveImageToCameraRoll(jpg, { filename: 'my photo real', album: 'Possum Print' });
    assert.equal(res1.saved, true);
    assert.equal(res1.method, 'camera-roll');
    assert.equal(calls[0].mimeType, 'image/jpeg');
    assert.equal(calls[0].filename, 'my-photo-real.jpg');
    assert.equal(calls[0].album, 'Possum Print');
    assert.ok(!calls[0].data.startsWith('data:'));

    const res2 = await saveImageToCameraRoll(png, { filename: 'print-copy.png' });
    assert.equal(res2.saved, true);
    assert.equal(calls[1].mimeType, 'image/png');
    assert.equal(calls[1].filename, 'print-copy.png');
  } finally {
    if (origWindow === undefined) delete globalThis.window;
    else globalThis.window = origWindow;
  }
});
