/**
 * Native Capacitor Plugin Entrypoint
 * Bundled via esbuild into public/js/native/cap-plugins.bundle.js.
 * Only loaded dynamically when window.Capacitor?.isNativePlatform?.() is true.
 */
export { Capacitor } from '@capacitor/core';
export { App } from '@capacitor/app';
export { Filesystem, Directory } from '@capacitor/filesystem';
export { Share } from '@capacitor/share';
export { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
export { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
export { SplashScreen } from '@capacitor/splash-screen';
export {
  BleClient,
  dataViewToNumbers,
  numbersToDataView,
  numberToUUID,
} from '@capacitor-community/bluetooth-le';
