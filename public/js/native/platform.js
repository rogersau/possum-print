/**
 * Native Capacitor Platform Bridge for Possum Print
 *
 * Strictly zero-overhead on web browsers:
 * - When `isNativeApp()` is false, `./cap-plugins.bundle.js` is NEVER imported or fetched.
 * - All helpers degrade cleanly to safe no-ops or `{ handled: false }` on web.
 */

import { BRAND } from '../brand.js';

let pluginsPromise = null;
let cachedCameraRollPlugin = null;
let lastHapticNotifyKey = '';
let lastHapticNotifyAt = 0;

/**
 * Returns true only inside a Capacitor native Android or iOS shell.
 * @returns {boolean}
 */
export function isNativeApp() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
  );
}

/**
 * Returns `'android'`, `'ios'`, or `'web'`.
 * @returns {'android'|'ios'|'web'}
 */
export function getNativePlatform() {
  if (!isNativeApp()) {
    return 'web';
  }
  try {
    const platform =
      typeof window.Capacitor.getPlatform === 'function'
        ? String(window.Capacitor.getPlatform()).toLowerCase()
        : '';
    if (platform === 'android' || platform === 'ios') {
      return platform;
    }
  } catch {
    // Fall through to 'web'
  }
  return 'web';
}

/**
 * Lazily and dynamically imports the bundled Capacitor plugins only in native builds.
 * Returns `null` on web browsers without ever requesting `cap-plugins.bundle.js`.
 * @returns {Promise<Object|null>}
 */
export async function loadNativePlugins() {
  if (!isNativeApp()) {
    return null;
  }
  if (!pluginsPromise) {
    pluginsPromise = import('./cap-plugins.bundle.js').catch((err) => {
      console.warn('Failed to load native Capacitor plugins bundle:', err?.message || err);
      pluginsPromise = null;
      return null;
    });
  }
  return pluginsPromise;
}

/**
 * Configure native status bar chrome, add platform classes to `<html>`,
 * and hide the Capacitor splash screen once the studio is ready.
 * Safe no-op on web browsers.
 */
export async function initNativeChrome() {
  if (!isNativeApp()) {
    return;
  }

  const platform = getNativePlatform();

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.add('is-native', `platform-${platform}`);
  }

  const plugins = await loadNativePlugins();
  const StatusBar = plugins?.StatusBar;
  const StatusBarStyle = plugins?.StatusBarStyle;
  const SplashScreen = plugins?.SplashScreen;

  if (StatusBar) {
    try {
      await StatusBar.setStyle({
        style: StatusBarStyle?.Light ?? 'LIGHT',
      });
    } catch (err) {
      console.warn('StatusBar.setStyle skipped:', err?.message || err);
    }

    if (platform === 'android') {
      try {
        await StatusBar.setOverlaysWebView({ overlay: true });
      } catch (err) {
        console.warn('StatusBar.setOverlaysWebView skipped:', err?.message || err);
      }
    }
  }

  if (SplashScreen) {
    try {
      await SplashScreen.hide({ fadeOutDuration: 200 });
    } catch {
      try {
        await SplashScreen.hide();
      } catch (err) {
        console.warn('SplashScreen.hide skipped:', err?.message || err);
      }
    }
  } else {
    try {
      await window.Capacitor?.Plugins?.SplashScreen?.hide?.();
    } catch {
      // Ignore fallback error
    }
  }
}

/**
 * Save a PNG data URL to the native Cache directory and open the OS share/save sheet.
 * Returns `{ handled: false }` on web or if native file/share plugins fail,
 * so callers can fall back cleanly to `<a download>`.
 *
 * @param {string} dataUrl
 * @param {string} filename
 * @returns {Promise<{ handled: boolean, method?: 'share', cancelled?: boolean }>}
 */
export async function saveOrSharePng(dataUrl, filename = 'possum-sticker.png') {
  if (!isNativeApp()) {
    return { handled: false };
  }

  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { handled: false };
  }

  try {
    const plugins = await loadNativePlugins();
    const Filesystem = plugins?.Filesystem;
    const Directory = plugins?.Directory;
    const Share = plugins?.Share;

    if (!Filesystem || !Directory || !Share) {
      return { handled: false };
    }

    const base64Data = dataUrl.replace(/^data:image\/[^;]+;base64,/i, '').trim();
    if (!base64Data) {
      return { handled: false };
    }

    const cleanedName = String(filename || 'possum-sticker.png')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const safeName = cleanedName.toLowerCase().endsWith('.png')
      ? cleanedName
      : `${cleanedName || 'possum-sticker'}.png`;

    const EXPORT_DIR = 'possum-exports';
    const MAX_CACHED_EXPORTS = 3;
    const exportPath = `${EXPORT_DIR}/${safeName}`;

    if (typeof Filesystem.readdir === 'function' && typeof Filesystem.deleteFile === 'function') {
      try {
        const { files = [] } = await Filesystem.readdir({
          path: EXPORT_DIR,
          directory: Directory.Cache,
        });
        const existingFiles = files
          .map((entry) =>
            typeof entry === 'string'
              ? { name: entry, type: 'file', mtime: 0 }
              : {
                  name: entry?.name || '',
                  type: entry?.type || 'file',
                  mtime: Number(entry?.mtime ?? entry?.ctime ?? 0) || 0,
                }
          )
          .filter((entry) => entry.name && entry.type !== 'directory' && entry.name !== safeName)
          .sort((a, b) => b.mtime - a.mtime);

        const toPrune = existingFiles.slice(MAX_CACHED_EXPORTS - 1);
        if (toPrune.length > 0) {
          await Promise.allSettled(
            toPrune.map((entry) =>
              Filesystem.deleteFile({
                path: `${EXPORT_DIR}/${entry.name}`,
                directory: Directory.Cache,
              })
            )
          );
        }
      } catch {
        // Directory may not exist yet or readdir may be unavailable; continue cleanly
      }
    }

    await Filesystem.writeFile({
      path: exportPath,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });

    const { uri } = await Filesystem.getUri({
      path: exportPath,
      directory: Directory.Cache,
    });

    if (!uri) {
      return { handled: false };
    }

    try {
      await Share.share({
        title: safeName,
        files: [uri],
        dialogTitle: 'Save or share your sticker',
      });
      return { handled: true, method: 'share' };
    } catch (shareErr) {
      const msg = String(shareErr?.message || shareErr || '');
      if (/cancel|dismiss|abort/i.test(msg)) {
        return { handled: true, method: 'share', cancelled: true };
      }
      throw shareErr;
    }
  } catch (err) {
    console.warn('Native saveOrSharePng failed, falling back to browser download:', err?.message || err);
    return { handled: false };
  }
}

async function resolveCameraRollPlugin() {
  if (!isNativeApp()) return null;
  if (cachedCameraRollPlugin) return cachedCameraRollPlugin;

  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (cap?.Plugins?.CameraRoll && typeof cap.Plugins.CameraRoll.saveImage === 'function') {
    cachedCameraRollPlugin = cap.Plugins.CameraRoll;
    return cachedCameraRollPlugin;
  }

  const plugins = await loadNativePlugins();
  if (plugins?.CameraRoll && typeof plugins.CameraRoll.saveImage === 'function') {
    cachedCameraRollPlugin = plugins.CameraRoll;
    return cachedCameraRollPlugin;
  }

  if (typeof cap?.registerPlugin === 'function') {
    const registered = cap.registerPlugin('CameraRoll');
    if (registered && typeof registered.saveImage === 'function') {
      cachedCameraRollPlugin = registered;
      return cachedCameraRollPlugin;
    }
  }

  return null;
}

/**
 * Save a PNG or JPEG data URL directly to the native device Camera Roll / Photos library
 * via the local `CameraRoll` Capacitor plugin (MediaStore on Android, PHPhotoLibrary on iOS).
 * Safe no-op returning `{ saved: false, reason: 'web' }` on web browsers.
 *
 * @param {string} dataUrl
 * @param {{ filename?: string, album?: string }} [options]
 * @returns {Promise<{ saved: boolean, method?: 'camera-roll', uri?: string, reason?: string }>}
 */
export async function saveImageToCameraRoll(dataUrl, { filename, album = BRAND.name } = {}) {
  if (!isNativeApp()) {
    return { saved: false, reason: 'web' };
  }

  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { saved: false, reason: 'invalid-data' };
  }

  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/i);
  if (!match) {
    return { saved: false, reason: 'invalid-format' };
  }

  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2].trim();
  if (!base64Data) {
    return { saved: false, reason: 'empty-data' };
  }

  const defaultExt = mimeType === 'image/jpeg' ? '.jpg' : '.png';
  const cleanedName = String(filename || `possum-photo${defaultExt}`)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const lower = cleanedName.toLowerCase();
  const safeName =
    lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')
      ? cleanedName
      : `${cleanedName || 'possum-photo'}${defaultExt}`;

  try {
    const plugin = await resolveCameraRollPlugin();
    if (!plugin) {
      return { saved: false, reason: 'unavailable' };
    }

    const result = await plugin.saveImage({
      data: base64Data,
      mimeType,
      filename: safeName,
      album: String(album || BRAND.name),
    });

    return {
      saved: Boolean(result?.saved !== false),
      method: 'camera-roll',
      ...(result?.uri ? { uri: result.uri } : {}),
    };
  } catch (err) {
    const msg = String(err?.message || err || '');
    console.warn('Native saveImageToCameraRoll failed:', msg);
    const reason = /denied|permission/i.test(msg) ? 'permission-denied' : 'error';
    return { saved: false, reason };
  }
}

/**
 * Trigger a subtle tactile impact haptic on native builds (safe no-op on web).
 * @param {'LIGHT'|'MEDIUM'|'HEAVY'} [style='LIGHT']
 */
export async function hapticImpact(style = 'LIGHT') {
  if (!isNativeApp()) {
    return;
  }
  try {
    const plugins = await loadNativePlugins();
    const Haptics = plugins?.Haptics;
    const ImpactStyle = plugins?.ImpactStyle;
    if (!Haptics) return;

    const key = String(style || 'LIGHT').toUpperCase();
    const mapped =
      key === 'HEAVY'
        ? (ImpactStyle?.Heavy ?? 'HEAVY')
        : key === 'MEDIUM'
          ? (ImpactStyle?.Medium ?? 'MEDIUM')
          : (ImpactStyle?.Light ?? 'LIGHT');

    await Haptics.impact({ style: mapped });
  } catch {
    // Swallow haptic errors cleanly
  }
}

/**
 * Trigger a tactile notification haptic on native builds (safe no-op on web).
 * Deduplicates identical rapid triggers within 100ms.
 * @param {'SUCCESS'|'WARNING'|'ERROR'} [type='SUCCESS']
 */
export async function hapticNotify(type = 'SUCCESS') {
  if (!isNativeApp()) {
    return;
  }

  const key = String(type || 'SUCCESS').toUpperCase();
  const now = Date.now();
  if (key === lastHapticNotifyKey && now - lastHapticNotifyAt < 100) {
    return;
  }
  lastHapticNotifyKey = key;
  lastHapticNotifyAt = now;

  try {
    const plugins = await loadNativePlugins();
    const Haptics = plugins?.Haptics;
    const NotificationType = plugins?.NotificationType;
    if (!Haptics) return;

    const mapped =
      key === 'ERROR'
        ? (NotificationType?.Error ?? 'ERROR')
        : key === 'WARNING'
          ? (NotificationType?.Warning ?? 'WARNING')
          : (NotificationType?.Success ?? 'SUCCESS');

    await Haptics.notification({ type: mapped });
  } catch {
    // Swallow haptic errors cleanly
  }
}

/**
 * Register an Android hardware Back button handler via Capacitor App plugin.
 * No-op on web and iOS.
 * If `callback(event)` returns `false`, minimizes (or exits) the Android app cleanly.
 *
 * @param {(event: { canGoBack?: boolean }) => boolean | void} callback
 * @returns {Promise<() => void>} cleanup function
 */
export async function registerAndroidBackHandler(callback) {
  if (!isNativeApp() || getNativePlatform() !== 'android' || typeof callback !== 'function') {
    return () => {};
  }

  try {
    const plugins = await loadNativePlugins();
    const App = plugins?.App;
    if (!App || typeof App.addListener !== 'function') {
      return () => {};
    }

    const handle = await App.addListener('backButton', (event) => {
      try {
        const handled = callback(event);
        if (handled === false) {
          if (typeof App.minimizeApp === 'function') {
            App.minimizeApp().catch(() => {
              if (typeof App.exitApp === 'function') {
                App.exitApp();
              }
            });
          } else if (typeof App.exitApp === 'function') {
            App.exitApp();
          }
        }
      } catch (err) {
        console.error('Android backButton handler error:', err);
      }
    });

    return () => {
      try {
        handle?.remove?.();
      } catch {
        // Ignore listener removal errors
      }
    };
  } catch (err) {
    console.warn('Failed to register Android back handler:', err?.message || err);
    return () => {};
  }
}
