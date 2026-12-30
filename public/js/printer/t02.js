/**
 * Phomemo T02 (and multi-model) Printer Facade for Possum Print
 *
 * Wraps Web Bluetooth (`ble.js`) on web or Capacitor Native BLE (`native-ble.js`)
 * on Android/iOS together with the ESC/POS engine (`printer.js`), providing
 * reactive status subscriptions, concurrency guards, and thermal imaging conversion.
 */

import { BLETransport } from './ble.js';
import { NativeBLETransport } from './native-ble.js';
import { isNativeApp } from '../native/platform.js';
import {
  loadPrinterDefinitions,
  getAllPrinterDefinitions,
  getPrinterDefinition,
  getDetectedDefinition,
  getPrinterDescription,
  getPrinterWidthBytes,
  getPrinterAlignment,
  print,
} from './printer.js';
import { PRINT } from './constants.js';
import { BRAND } from '../brand.js';
import { canvasToThermalCanvas } from '../imaging/dither.js';
import {
  T02_WIDTH_PX,
  T02_WIDTH_BYTES,
  thermalCanvasToRaster,
  createTestStripCanvas,
} from '../imaging/raster.js';

function sanitizeBattery(val) {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export class PrinterController {
  constructor() {
    const useNative = isNativeApp();
    this.transportType = useNative ? 'native-ble' : 'web-bluetooth';
    this.transport = useNative ? NativeBLETransport.getShared() : BLETransport.getShared();
    this._listeners = new Set();
    this._initPromise = null;
    this._initialized = false;
    this._connectionSession = 0;
    this._telemetryInFlight = null;
    this._cancelTelemetry = false;

    this._status = {
      available: this.isBluetoothAvailable(),
      connected: false,
      connecting: false,
      printing: false,
      progress: 0,
      deviceName: null,
      detectedModel: null,
      battery: null,
      paper: null,
      cover: null,
      firmware: null,
      error: null,
    };

    this._bindTransportEvents();
  }

  _bindTransportEvents() {
    this.transport.onDisconnect = () => {
      this._connectionSession++;
      this._cancelTelemetry = true;
      this.transport.resetPrinterInfo();
      const patch = {
        connected: false,
        connecting: false,
        progress: 0,
        deviceName: null,
        detectedModel: null,
        battery: null,
        paper: null,
        cover: null,
        firmware: null,
      };
      // Keep `printing: true` if printCanvas() is still running so its finally block clears it
      if (!this._status.printing) {
        patch.printing = false;
      }
      this._updateStatus(patch);
    };

    this.transport.onPrinterInfo = (_field, _value, info) => {
      const battery =
        info.battery !== null && info.battery !== undefined
          ? sanitizeBattery(info.battery)
          : this._status.battery;
      this._updateStatus({
        battery,
        paper: info.paper ?? this._status.paper,
        cover: info.cover ?? this._status.cover,
        firmware: info.firmware ?? this._status.firmware,
      });
    };
  }

  _updateStatus(patch) {
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      if (this._status[key] !== value) {
        this._status[key] = value;
        changed = true;
      }
    }
    if (changed) {
      this._emit();
    }
  }

  _emit() {
    const snapshot = this.getStatus();
    for (const listener of this._listeners) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error('PrinterController listener error:', err);
      }
    }
  }

  /**
   * Initialize printer definitions (safe to call multiple times; loads once).
   */
  async init() {
    if (this._initialized) {
      return this.getStatus();
    }
    if (!this._initPromise) {
      this._initPromise = loadPrinterDefinitions()
        .then(() => {
          this._initialized = true;
          this._updateStatus({ available: this.isBluetoothAvailable() });
        })
        .catch((err) => {
          console.error('Failed to initialize printer definitions:', err);
          this._initialized = true;
        });
    }
    await this._initPromise;
    return this.getStatus();
  }

  /**
   * Check whether Bluetooth transport (Native BLE or Web Bluetooth) is supported.
   * @returns {boolean}
   */
  isBluetoothAvailable() {
    if (this.transportType === 'native-ble') {
      return NativeBLETransport.isAvailable();
    }
    return typeof navigator !== 'undefined' && BLETransport.isAvailable();
  }

  /**
   * Connect to a Phomemo thermal printer via Native BLE or Web Bluetooth picker.
   * @param {{ showAllDevices?: boolean }} [options]
   * @returns {Promise<boolean>}
   */
  async connect({ showAllDevices = false } = {}) {
    await this.init();

    if (!this.isBluetoothAvailable()) {
      const err = new Error(
        this.transportType === 'native-ble'
          ? 'Bluetooth is not available on this device'
          : 'Web Bluetooth is not available in this browser'
      );
      this._updateStatus({ available: false, error: err.message });
      throw err;
    }

    if (this.isConnected()) {
      return true;
    }

    if (this._status.connecting) {
      return false;
    }

    this._updateStatus({ connecting: true, error: null });

    try {
      await this.transport.connect({ showAllDevices });

      const deviceName = this.transport.getDeviceName();
      const detectedDef = getDetectedDefinition(deviceName);
      const detectedModel = detectedDef ? detectedDef.id : getPrinterDescription(deviceName, 'auto');

      this._connectionSession++;
      this._updateStatus({
        available: true,
        connected: true,
        connecting: false,
        deviceName,
        detectedModel,
        error: null,
      });

      // Query hardware telemetry asynchronously without blocking connection completion
      this._queryPrinterTelemetry();
      return true;
    } catch (err) {
      const isCancelled =
        err?.name === 'NotFoundError' ||
        /cancel|chosen|selected/i.test(err?.message || '');

      this._updateStatus({
        connected: this.isConnected(),
        connecting: false,
        error: isCancelled ? null : (err?.message || 'Could not connect to printer'),
      });

      throw err;
    }
  }

  async _queryPrinterTelemetry() {
    if (!this.isConnected() || this._status.printing) {
      return false;
    }
    if (this._telemetryInFlight) {
      return this._telemetryInFlight;
    }

    this._cancelTelemetry = false;
    const session = this._connectionSession;
    const shouldCancel = () =>
      this._cancelTelemetry ||
      this._status.printing ||
      session !== this._connectionSession ||
      !this.isConnected();

    const task = (async () => {
      try {
        if (shouldCancel()) {
          return false;
        }
        await this.transport.queryAll({ shouldCancel });
        return !shouldCancel();
      } catch (err) {
        console.warn('Printer telemetry query skipped:', err?.message || err);
        return false;
      } finally {
        if (this._telemetryInFlight === task) {
          this._telemetryInFlight = null;
        }
      }
    })();

    this._telemetryInFlight = task;
    return task;
  }

  /**
   * Manually refresh battery, paper, cover, firmware, and serial telemetry.
   * Skips safely if disconnected or if a print job is active.
   * @returns {Promise<boolean>}
   */
  async refreshStatus() {
    if (!this.isConnected() || this._status.printing) {
      return false;
    }
    await this._queryPrinterTelemetry();
    return true;
  }

  /**
   * In native mode, silently attempt to reconnect to the last saved BLE printer on startup.
   * Never pops a picker or sets an error state if the printer is powered off.
   * @returns {Promise<boolean>}
   */
  async tryAutoReconnect() {
    if (this.transportType !== 'native-ble') {
      return false;
    }

    await this.init();

    if (this.isConnected() || this._status.connecting) {
      return this.isConnected();
    }

    const saved =
      typeof this.transport?.getSavedDevice === 'function'
        ? this.transport.getSavedDevice()
        : null;
    if (!saved?.deviceId) {
      return false;
    }

    this._updateStatus({ connecting: true, error: null });

    try {
      const connected = await this.transport.connect({ silent: true });
      if (!connected || !this.isConnected()) {
        this._updateStatus({
          connected: this.isConnected(),
          connecting: false,
          error: null,
        });
        return false;
      }

      const deviceName = this.transport.getDeviceName();
      const detectedDef = getDetectedDefinition(deviceName);
      const detectedModel = detectedDef ? detectedDef.id : getPrinterDescription(deviceName, 'auto');

      this._connectionSession++;
      this._updateStatus({
        available: true,
        connected: true,
        connecting: false,
        deviceName,
        detectedModel,
        error: null,
      });

      this._queryPrinterTelemetry();
      return true;
    } catch (err) {
      console.log('Silent native BLE auto-reconnect skipped:', err?.message || err);
      this._updateStatus({
        connected: this.isConnected(),
        connecting: false,
        error: null,
      });
      return false;
    }
  }

  /**
   * Clear the saved native BLE device so the user can easily pair another printer.
   * No-op on Web Bluetooth.
   */
  clearSavedDevice() {
    if (typeof this.transport?.clearSavedDevice === 'function') {
      this.transport.clearSavedDevice();
      this._emit();
    }
  }

  /**
   * Disconnect from the currently paired printer.
   */
  async disconnect() {
    this._connectionSession++;
    this._cancelTelemetry = true;
    try {
      await this.transport.disconnect();
    } finally {
      this.transport.resetPrinterInfo();
      const patch = {
        connected: false,
        connecting: false,
        progress: 0,
        deviceName: null,
        detectedModel: null,
        battery: null,
        paper: null,
        cover: null,
        firmware: null,
        error: null,
      };
      if (!this._status.printing) {
        patch.printing = false;
      }
      this._updateStatus(patch);
    }
  }

  /**
   * @returns {boolean}
   */
  isConnected() {
    return Boolean(this.transport && this.transport.isConnected());
  }

  /**
   * Return a snapshot of current printer connection, status, and telemetry.
   */
  getStatus() {
    const savedDevice =
      typeof this.transport?.getSavedDevice === 'function'
        ? this.transport.getSavedDevice()
        : null;

    return {
      ...this._status,
      available: this.isBluetoothAvailable(),
      connected: this.isConnected(),
      transportType: this.transportType,
      savedDevice,
    };
  }

  /**
   * Return all loaded printer definitions from printers.json (+ custom).
   */
  getSupportedPrinters() {
    return getAllPrinterDefinitions();
  }

  /**
   * Subscribe to status/telemetry/progress changes.
   * @param {(status: Object) => void} listener
   * @returns {() => void} unsubscribe function
   */
  subscribe(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _resolveWidthBytes(deviceName, printerModel) {
    // Guard against fallback to 72 bytes if printers.json hasn't loaded yet for T02
    if (printerModel === 't02' && !getPrinterDefinition('t02')) {
      return T02_WIDTH_BYTES;
    }
    return getPrinterWidthBytes(deviceName, printerModel);
  }

  /**
   * Return the target print width in pixels for the connected/selected printer model.
   * Synchronous helper suitable for UI preview sizing and rasterization.
   * @param {string} [printerModel='t02']
   * @returns {number}
   */
  getTargetWidthPx(printerModel = 't02') {
    const deviceName = this.isConnected() ? this.transport.getDeviceName() : '';
    const widthBytes = this._resolveWidthBytes(deviceName, printerModel);
    const widthPx =
      Number.isFinite(widthBytes) && widthBytes > 0 ? widthBytes * 8 : T02_WIDTH_PX;
    return Math.max(64, Math.min(832, widthPx));
  }

  /**
   * Dither, rasterize, and print any HTMLCanvasElement to the connected printer.
   *
   * @param {HTMLCanvasElement} sourceCanvas
   * @param {Object} [options]
   * @param {'threshold'|'atkinson'|'floyd'|'halftone'|'comic'} [options.ditherMode='threshold']
   * @param {number} [options.brightness=0]
   * @param {number} [options.contrast=0]
   * @param {number} [options.density=6]
   * @param {number} [options.feed=120]
   * @param {number} [options.maxHeightPx=800]
   * @param {string} [options.printerModel='t02']
   * @param {(percent: number) => void} [options.onProgress]
   */
  async printCanvas(
    sourceCanvas,
    {
      ditherMode = 'threshold',
      brightness = 0,
      contrast = 0,
      density = PRINT.DEFAULT_DENSITY,
      feed = 120,
      maxHeightPx = 800,
      printerModel = 't02',
      onProgress = null,
    } = {}
  ) {
    await this.init();

    if (this._status.printing) {
      throw new Error('A print job is already in progress');
    }

    if (!this.isConnected()) {
      const err = new Error('Printer is not connected');
      this._updateStatus({ error: err.message });
      throw err;
    }

    const session = this._connectionSession;
    const deviceName = this.transport.getDeviceName();
    const widthBytes = this._resolveWidthBytes(deviceName, printerModel);
    const alignment = getPrinterAlignment(deviceName, printerModel);
    const targetWidth = this.getTargetWidthPx(printerModel);

    this._updateStatus({ printing: true, progress: 0, error: null });

    const handleProgress = (percent) => {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      this._updateStatus({ progress: clamped });
      if (typeof onProgress === 'function') {
        try {
          onProgress(clamped);
        } catch (err) {
          console.error('onProgress callback error:', err);
        }
      }
    };

    try {
      // Abort any background telemetry query and wait for in-flight GATT write to finish
      this._cancelTelemetry = true;
      if (this._telemetryInFlight) {
        await this._telemetryInFlight.catch(() => {});
      }

      if (session !== this._connectionSession || !this.isConnected()) {
        throw new Error('Printer disconnected during printing');
      }

      const isDirectRaster =
        typeof sourceCanvas?.getContext === 'function' &&
        sourceCanvas.width === targetWidth &&
        sourceCanvas.height > 0 &&
        sourceCanvas.height <= maxHeightPx &&
        ditherMode === 'threshold' &&
        brightness === 0 &&
        contrast === 0;

      const thermalCanvas = isDirectRaster
        ? sourceCanvas
        : canvasToThermalCanvas(sourceCanvas, {
            mode: ditherMode,
            targetWidth,
            maxHeightPx,
            brightness,
            contrast,
          });

      const raster = thermalCanvasToRaster(thermalCanvas, widthBytes, alignment);

      await print(this.transport, raster, {
        isBLE: true,
        deviceName,
        printerModel,
        density,
        feed,
        onProgress: handleProgress,
      });

      if (session !== this._connectionSession || !this.isConnected()) {
        throw new Error('Printer disconnected during printing');
      }

      handleProgress(100);
      return {
        widthBytes: raster.widthBytes,
        heightLines: raster.heightLines,
        byteLength: raster.data.length,
      };
    } catch (err) {
      const message = err?.message || 'Bluetooth print failed';
      this._updateStatus({
        connected: this.isConnected(),
        error: message,
      });
      throw err;
    } finally {
      this._updateStatus({ printing: false });
    }
  }

  /**
   * Print a compact calibration & density test strip.
   */
  async printTestStrip({
    density = PRINT.DEFAULT_DENSITY,
    feed = 120,
    printerModel = 't02',
    onProgress = null,
  } = {}) {
    const testCanvas = createTestStripCanvas(BRAND.name, density);
    return this.printCanvas(testCanvas, {
      ditherMode: 'threshold',
      density,
      feed,
      maxHeightPx: 320,
      printerModel,
      onProgress,
    });
  }
}

export const printerController = new PrinterController();
export default printerController;
