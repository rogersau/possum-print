/**
 * Native Capacitor BLE Transport for Possum Print (Android & iOS)
 *
 * Drop-in replacement for `BLETransport` (`ble.js`) backed by `@capacitor-community/bluetooth-le`.
 * Preserves the exact public API consumed by `printer.js` (`print`, `printBLE`, `printM02`,
 * `printDSeries`, `printM110`, `printP12`, `printM04`, `printTSPL`) and `t02.js`.
 *
 * IMPORTANT T02 BLE SCAN NOTE:
 * Some Phomemo T02 printers advertise `AF30` / `1812` instead of `FF00` in their BLE
 * advertisement packets. We therefore NEVER pass a restrictive `services` filter to
 * `BleClient.requestDevice`; we only pass `optionalServices` so T02/M02/M110/D30 always appear.
 */

import { BLE } from './constants.js';
import { storageKey } from '../brand.js';
import { isNativeApp, loadNativePlugins } from '../native/platform.js';

const LAST_DEVICE_STORAGE_KEY = storageKey('last_ble_device');

const SERVICE_FF00 = '0000ff00-0000-1000-8000-00805f9b34fb';
const SERVICE_FFE0 = '0000ffe0-0000-1000-8000-00805f9b34fb';
const SERVICE_AE30 = '0000ae30-0000-1000-8000-00805f9b34fb';
const SERVICE_AF30 = '0000af30-0000-1000-8000-00805f9b34fb';
const SERVICE_ISSC = '49535343-fe7d-4ae5-8fa9-9fafd205e455';

const WRITE_CHAR_FF02 = '0000ff02-0000-1000-8000-00805f9b34fb';
const NOTIFY_CHAR_FF03 = '0000ff03-0000-1000-8000-00805f9b34fb';

// Preferred Phomemo & thermal printer GATT service discovery order
export const FULL_OPTIONAL_SERVICES = Object.freeze([
  SERVICE_FF00,
  SERVICE_FFE0,
  SERVICE_AE30,
  SERVICE_AF30,
  SERVICE_ISSC,
]);

// Printer query commands (format: [0x1F, 0x11, X])
const QUERY_COMMANDS = Object.freeze({
  battery: [0x1f, 0x11, 0x08],
  firmware: [0x1f, 0x11, 0x07],
  serial: [0x1f, 0x11, 0x09],
  paper: [0x1f, 0x11, 0x11],
  cover: [0x1f, 0x11, 0x12],
  version: [0x1f, 0x11, 0x33],
  mac: [0x1f, 0x11, 0x20],
  power: [0x1f, 0x11, 0x0e],
  label: [0x1f, 0x11, 0x19],
});

// Fixed 3-byte `0x1A <type> <val>` notification types
const FIXED_3BYTE_TYPES = new Set([0x03, 0x04, 0x05, 0x06, 0x09, 0x0b, 0x0c, 0x0f, 0x17]);
// Variable-length `0x1A <type> <payload...>` notification types
const VARIABLE_LENGTH_TYPES = new Set([0x07, 0x08, 0x0d, 0x11]);
const ALL_KNOWN_FRAME_TYPES = new Set([...FIXED_3BYTE_TYPES, ...VARIABLE_LENGTH_TYPES]);

const SAVED_RECONNECT_TIMEOUT_MS = 4000;
const PICKER_CONNECT_TIMEOUT_MS = 10000;
const MTU_FALLBACK_CHUNK_SIZE = 20;

let sharedInstance = null;

function normalizeUuid(uuid) {
  if (typeof uuid === 'number' && Number.isFinite(uuid)) {
    return `0000${uuid.toString(16).toLowerCase().padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
  }
  if (typeof uuid !== 'string') return '';
  const clean = uuid.trim().toLowerCase();
  if (/^[0-9a-f]{4}$/.test(clean)) {
    return `0000${clean}-0000-1000-8000-00805f9b34fb`;
  }
  if (/^[0-9a-f]{8}$/.test(clean)) {
    return `${clean}-0000-1000-8000-00805f9b34fb`;
  }
  return clean;
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof DataView) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (input?.target?.value instanceof DataView) {
    const dv = input.target.value;
    return new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (Array.isArray(input)) {
    return new Uint8Array(input);
  }
  return new Uint8Array(0);
}

function isDisconnectError(err) {
  const msg = String(err?.message || err || '');
  return /disconnect|not\s+connected|gatt\s+server|device\s+not\s+found|connection\s+lost/i.test(msg);
}

export class NativeBLETransport {
  constructor() {
    this.deviceId = null;
    this.deviceName = null;
    this.serviceUuid = null;
    this.writeCharUuid = null;
    this.notifyCharUuid = null;

    // Parity properties checked by t02.js / top-bar.js / preview-modal.js / parent-drawer.js
    this.writeChar = null;
    this.notifyChar = null;

    this.connected = false;
    this.onDisconnect = null;
    this.onPrinterInfo = null;

    this._useWriteWithResponse = false;
    this._mtuFallbackChunkSize = null;
    this._connectionGeneration = 0;
    this._bleInitPromise = null;
    this._plugins = null;
    this._rawNotificationListeners = new Set();
    this._pendingWaiters = new Set();

    this.printerInfo = this._emptyPrinterInfo();
  }

  _emptyPrinterInfo() {
    return {
      battery: null,
      paper: null,
      firmware: null,
      serial: null,
      cover: null,
      version: null,
      mac: null,
      power: null,
      label: null,
    };
  }

  static getShared() {
    if (!sharedInstance) {
      sharedInstance = new NativeBLETransport();
    }
    return sharedInstance;
  }

  static isAvailable() {
    return isNativeApp();
  }

  /**
   * Read the last paired BLE device from localStorage.
   * @returns {{ deviceId: string, name: string } | null}
   */
  getSavedDevice() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(LAST_DEVICE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.deviceId === 'string' && parsed.deviceId.trim()) {
        return {
          deviceId: parsed.deviceId.trim(),
          name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Phomemo Printer',
        };
      }
    } catch {
      // Ignore storage/parse errors
    }
    return null;
  }

  _saveDevice(deviceId, name) {
    try {
      if (typeof localStorage === 'undefined' || !deviceId) return;
      localStorage.setItem(
        LAST_DEVICE_STORAGE_KEY,
        JSON.stringify({
          deviceId: String(deviceId),
          name: name ? String(name) : 'Phomemo Printer',
        })
      );
    } catch {
      // Ignore storage quota/availability errors
    }
  }

  /**
   * Forget the remembered BLE printer so the next connect shows the device picker.
   */
  clearSavedDevice() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.removeItem(LAST_DEVICE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Initialize `@capacitor-community/bluetooth-le` once with `androidNeverForLocation: true`.
   * @returns {Promise<Object>} loaded plugin exports
   */
  async ensureInitialized() {
    if (this._bleInitPromise) {
      return this._bleInitPromise;
    }

    this._bleInitPromise = (async () => {
      const plugins = this._plugins || (await loadNativePlugins());
      if (!plugins?.BleClient) {
        throw new Error('Native Bluetooth plugin is not available');
      }
      this._plugins = plugins;
      await plugins.BleClient.initialize({ androidNeverForLocation: true });
      return plugins;
    })().catch((err) => {
      this._bleInitPromise = null;
      throw err;
    });

    return this._bleInitPromise;
  }

  /**
   * Connect to a Phomemo thermal printer via Capacitor Native BLE.
   *
   * @param {Object} [options]
   * @param {boolean} [options.showAllDevices=false] - Skip saved-device reconnect and open the picker
   * @param {boolean} [options.silent=false] - Only try saved-device reconnect; never pop picker or throw
   * @returns {Promise<boolean>}
   */
  async connect({ showAllDevices = false, silent = false } = {}) {
    if (this.isConnected()) {
      return true;
    }

    const saved = this.getSavedDevice();

    // On silent startup reconnect, return immediately if no printer has been saved yet
    // so we don't prompt for Bluetooth permissions on first launch.
    if (silent && (!saved?.deviceId || showAllDevices)) {
      return false;
    }

    let plugins;
    try {
      plugins = await this.ensureInitialized();
    } catch (err) {
      if (silent) {
        return false;
      }
      throw err;
    }

    const { BleClient } = plugins;

    // Attempt fast reconnect to last saved device unless user asked to pick a new device
    if (!showAllDevices && saved?.deviceId) {
      try {
        console.log('Reconnecting to saved native BLE printer:', saved.name, saved.deviceId);
        await this._connectAndDiscover(BleClient, saved.deviceId, saved.name, {
          timeoutMs: SAVED_RECONNECT_TIMEOUT_MS,
        });
        return true;
      } catch (err) {
        console.log('Saved BLE printer reconnect failed:', err?.message || err);
        if (silent) {
          return false;
        }
      }
    }

    if (silent) {
      return false;
    }

    // IMPORTANT: Never pass a restrictive `services` filter — T02 printers often advertise AF30/1812
    console.log('Opening native BLE device picker (no restrictive services filter)...');
    const device = await BleClient.requestDevice({
      optionalServices: [...FULL_OPTIONAL_SERVICES],
    });

    if (!device || !device.deviceId) {
      throw new Error('No Bluetooth device selected');
    }

    const deviceName = device.name || 'Phomemo Printer';
    console.log('Selected native BLE device:', deviceName, device.deviceId);

    await this._connectAndDiscover(BleClient, device.deviceId, deviceName, {
      timeoutMs: PICKER_CONNECT_TIMEOUT_MS,
    });

    return true;
  }

  async _connectWithTimeout(BleClient, deviceId, onDisconnectCb, timeoutMs) {
    let timerId = null;
    let timedOut = false;

    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        timedOut = true;
        reject(new Error(`Bluetooth connection timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      await Promise.race([
        BleClient.connect(deviceId, onDisconnectCb, { timeout: timeoutMs }),
        timeoutPromise,
      ]);
    } catch (err) {
      if (timedOut) {
        BleClient.disconnect(deviceId).catch(() => {});
      }
      throw err;
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }
  }

  _discoverCharacteristics(services) {
    if (!Array.isArray(services) || services.length === 0) {
      return null;
    }

    const byNormUuid = new Map();
    for (const svc of services) {
      const norm = normalizeUuid(svc?.uuid);
      if (norm && !byNormUuid.has(norm)) {
        byNormUuid.set(norm, svc);
      }
    }

    const findWritable = (chars) => {
      if (!Array.isArray(chars)) return null;
      const preferred = chars.find((c) => {
        if (normalizeUuid(c?.uuid) !== WRITE_CHAR_FF02) return false;
        const p = c?.properties;
        return !p || Boolean(p.writeWithoutResponse || p.write);
      });
      if (preferred) return preferred;
      return chars.find((c) => Boolean(c?.properties?.writeWithoutResponse || c?.properties?.write)) || null;
    };

    const findNotifiable = (chars) => {
      if (!Array.isArray(chars)) return null;
      const preferred = chars.find((c) => {
        if (normalizeUuid(c?.uuid) !== NOTIFY_CHAR_FF03) return false;
        const p = c?.properties;
        return !p || Boolean(p.notify || p.indicate);
      });
      if (preferred) return preferred;
      return chars.find((c) => Boolean(c?.properties?.notify || c?.properties?.indicate)) || null;
    };

    for (const preferredServiceUuid of FULL_OPTIONAL_SERVICES) {
      const svc = byNormUuid.get(preferredServiceUuid);
      if (!svc) continue;
      const writeChar = findWritable(svc.characteristics);
      if (!writeChar) continue;
      const notifyChar = findNotifiable(svc.characteristics);
      return {
        serviceUuid: normalizeUuid(svc.uuid),
        writeCharUuid: normalizeUuid(writeChar.uuid),
        writeProps: writeChar.properties || {},
        notifyCharUuid: notifyChar ? normalizeUuid(notifyChar.uuid) : null,
      };
    }

    return null;
  }

  async _connectAndDiscover(BleClient, deviceId, deviceName, { timeoutMs = PICKER_CONNECT_TIMEOUT_MS } = {}) {
    const generation = ++this._connectionGeneration;

    // Reset active connection state before connecting
    this._resetConnectionState();

    const onDisconnectCb = (disconnectedId) => {
      if (generation !== this._connectionGeneration) {
        return;
      }
      if (this.deviceId && disconnectedId && disconnectedId !== this.deviceId) {
        return;
      }
      console.log('Native BLE device disconnected:', disconnectedId || this.deviceId);
      this._resetConnectionState();
      if (typeof this.onDisconnect === 'function') {
        this.onDisconnect();
      }
    };

    try {
      await this._connectWithTimeout(BleClient, deviceId, onDisconnectCb, timeoutMs);
    } catch (err) {
      this._connectionGeneration++;
      throw err;
    }

    // Brief settle delay before service discovery (helps Android GATT cache)
    await this.delay(150);

    let services;
    try {
      services = await BleClient.getServices(deviceId);
    } catch (err) {
      this._connectionGeneration++;
      await BleClient.disconnect(deviceId).catch(() => {});
      throw err;
    }

    const discovered = this._discoverCharacteristics(services);
    if (!discovered) {
      this._connectionGeneration++;
      await BleClient.disconnect(deviceId).catch(() => {});
      throw new Error('No compatible Bluetooth printer service found');
    }

    if (generation !== this._connectionGeneration) {
      await BleClient.disconnect(deviceId).catch(() => {});
      throw new Error('Connection superseded');
    }

    this.deviceId = deviceId;
    this.deviceName = deviceName || 'Phomemo Printer';
    this.serviceUuid = discovered.serviceUuid;
    this.writeCharUuid = discovered.writeCharUuid;
    this.writeChar = discovered.writeCharUuid;
    this._useWriteWithResponse = Boolean(
      !discovered.writeProps.writeWithoutResponse && discovered.writeProps.write
    );
    this._mtuFallbackChunkSize = null;

    // Proactively check negotiated BLE MTU if the native plugin exposes getMtu()
    if (typeof BleClient.getMtu === 'function') {
      try {
        const mtu = await BleClient.getMtu(this.deviceId);
        if (Number.isFinite(mtu) && mtu > 3 && mtu - 3 < BLE.CHUNK_SIZE) {
          this._mtuFallbackChunkSize = Math.max(MTU_FALLBACK_CHUNK_SIZE, mtu - 3);
          console.log(
            `Native BLE MTU is ${mtu}; setting proactive chunk size to ${this._mtuFallbackChunkSize}B`
          );
        }
      } catch (err) {
        console.log('Native BLE getMtu unavailable:', err?.message || err);
      }
    }

    if (discovered.notifyCharUuid) {
      try {
        await BleClient.startNotifications(
          this.deviceId,
          this.serviceUuid,
          discovered.notifyCharUuid,
          (value) => this.handleNotification(value)
        );
        this.notifyCharUuid = discovered.notifyCharUuid;
        this.notifyChar = discovered.notifyCharUuid;
        console.log('Native BLE notifications enabled on', discovered.notifyCharUuid);
      } catch (err) {
        this.notifyCharUuid = null;
        this.notifyChar = null;
        console.warn('Native BLE notifications not available:', err?.message || err);
      }
    }

    this.connected = true;
    this._saveDevice(this.deviceId, this.deviceName);
    console.log('Connected via Native BLE to', this.deviceName, 'service', this.serviceUuid);
  }

  _cancelPendingWaiters() {
    for (const cancel of Array.from(this._pendingWaiters)) {
      try {
        cancel();
      } catch {
        // Ignore waiter cleanup errors
      }
    }
    this._pendingWaiters.clear();
  }

  _resetConnectionState() {
    this.connected = false;
    this.deviceId = null;
    this.deviceName = null;
    this.serviceUuid = null;
    this.writeCharUuid = null;
    this.notifyCharUuid = null;
    this.writeChar = null;
    this.notifyChar = null;
    this._useWriteWithResponse = false;
    this._mtuFallbackChunkSize = null;
    this._cancelPendingWaiters();
  }

  /**
   * Disconnect cleanly, stopping notifications first.
   */
  async disconnect() {
    this._connectionGeneration++;

    const deviceId = this.deviceId;
    const serviceUuid = this.serviceUuid;
    const notifyCharUuid = this.notifyCharUuid;
    const BleClient = this._plugins?.BleClient;

    this._resetConnectionState();

    if (!BleClient || !deviceId) {
      return;
    }

    if (serviceUuid && notifyCharUuid) {
      try {
        await BleClient.stopNotifications(deviceId, serviceUuid, notifyCharUuid);
      } catch {
        // Ignore cleanup errors if already disconnected
      }
    }

    try {
      await BleClient.disconnect(deviceId);
    } catch {
      // Ignore disconnect errors if already disconnected
    }
  }

  isConnected() {
    return Boolean(this.connected && this.deviceId && this.serviceUuid && this.writeCharUuid);
  }

  getDeviceName() {
    return this.deviceName || 'Unknown';
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  _toDataView(bytes) {
    const numbersToDataView = this._plugins?.numbersToDataView;
    if (typeof numbersToDataView === 'function') {
      return numbersToDataView(Array.from(bytes));
    }
    const copy = new Uint8Array(bytes);
    return new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  }

  async _writePacket(BleClient, packetBytes) {
    const dataView = this._toDataView(packetBytes);

    if (this._useWriteWithResponse) {
      await BleClient.write(this.deviceId, this.serviceUuid, this.writeCharUuid, dataView);
      return;
    }

    try {
      await BleClient.writeWithoutResponse(
        this.deviceId,
        this.serviceUuid,
        this.writeCharUuid,
        dataView
      );
    } catch (err) {
      if (isDisconnectError(err)) {
        throw err;
      }
      // Always try falling back to 20B sub-chunks with writeWithoutResponse FIRST
      // before switching to write-with-response on large packets.
      if (packetBytes.length > MTU_FALLBACK_CHUNK_SIZE) {
        throw err;
      }
      console.warn('Native writeWithoutResponse failed, trying write:', err?.message || err);
      await BleClient.write(this.deviceId, this.serviceUuid, this.writeCharUuid, dataView);
      this._useWriteWithResponse = true;
    }
  }

  /**
   * Send raw bytes to the connected BLE printer.
   * Automatically chunks down to 20 bytes if a larger write hits an MTU limit.
   *
   * @param {Uint8Array|ArrayBuffer|number[]} data
   */
  async send(data) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    const BleClient = this._plugins?.BleClient;
    if (!BleClient) {
      throw new Error('Native Bluetooth plugin is not initialized');
    }

    const bytes = toUint8Array(data);
    if (bytes.length === 0) {
      return;
    }

    // If we previously hit an MTU limit on this connection, always chunk to 20 bytes
    if (this._mtuFallbackChunkSize && bytes.length > this._mtuFallbackChunkSize) {
      await this._sendInSubChunks(BleClient, bytes, this._mtuFallbackChunkSize);
      return;
    }

    try {
      await this._writePacket(BleClient, bytes);
    } catch (err) {
      if (
        bytes.length > MTU_FALLBACK_CHUNK_SIZE &&
        this.isConnected() &&
        !isDisconnectError(err)
      ) {
        console.warn(
          `Native BLE write of ${bytes.length}B failed; falling back to ${MTU_FALLBACK_CHUNK_SIZE}B chunks:`,
          err?.message || err
        );
        this._mtuFallbackChunkSize = MTU_FALLBACK_CHUNK_SIZE;
        await this._sendInSubChunks(BleClient, bytes, MTU_FALLBACK_CHUNK_SIZE);
        return;
      }
      throw err;
    }
  }

  async _sendInSubChunks(BleClient, bytes, chunkSize) {
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      await this._writePacket(BleClient, slice);
      if (offset + chunkSize < bytes.length) {
        await this.delay(8);
      }
    }
  }

  /**
   * Send data in standard BLE chunks with progress callback (API parity with BLETransport).
   */
  async sendChunked(data, onProgress = null) {
    const bytes = toUint8Array(data);
    const totalChunks = Math.ceil(bytes.length / BLE.CHUNK_SIZE);

    for (let i = 0; i < bytes.length; i += BLE.CHUNK_SIZE) {
      const chunk = bytes.subarray(i, Math.min(i + BLE.CHUNK_SIZE, bytes.length));
      await this.send(chunk);
      await this.delay(BLE.CHUNK_DELAY_MS);

      if (onProgress) {
        const chunkNum = Math.floor(i / BLE.CHUNK_SIZE) + 1;
        const progress = Math.round(((i + chunk.length) / bytes.length) * 100);
        onProgress(chunkNum, totalChunks, progress);
      }
    }
  }

  /**
   * Wait for the next BLE notification response (used by P12 init sequence).
   * @param {number} [timeout=500]
   * @returns {Promise<DataView|null>}
   */
  async waitForResponse(timeout = 500) {
    if (!this.isConnected()) {
      return null;
    }

    if (!this.notifyChar) {
      return new Promise((resolve) => {
        let settled = false;
        let timerId = null;
        const cancel = () => {
          if (settled) return;
          settled = true;
          if (timerId !== null) clearTimeout(timerId);
          this._pendingWaiters.delete(cancel);
          resolve(null);
        };
        timerId = setTimeout(cancel, timeout);
        this._pendingWaiters.add(cancel);
      });
    }

    return new Promise((resolve) => {
      let settled = false;
      let timerId = null;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timerId !== null) clearTimeout(timerId);
        this._rawNotificationListeners.delete(listener);
        this._pendingWaiters.delete(cancel);
        resolve(result);
      };

      const cancel = () => finish(null);

      const listener = (bytes) => {
        const copy = new Uint8Array(bytes);
        finish(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
      };

      timerId = setTimeout(() => finish(null), timeout);
      this._pendingWaiters.add(cancel);
      this._rawNotificationListeners.add(listener);
    });
  }

  /**
   * Wait for the printer to finish the current print job (`1A 0F 0C` complete / `1A 0B B8` cancelled).
   *
   * @param {number} [timeout=30000]
   * @returns {Promise<'complete'|'cancelled'|'timeout'>}
   */
  async waitForPrintComplete(timeout = 30000) {
    if (!this.isConnected()) {
      return 'cancelled';
    }

    if (!this.notifyChar) {
      return new Promise((resolve) => {
        let settled = false;
        let timerId = null;
        const finish = (result) => {
          if (settled) return;
          settled = true;
          if (timerId !== null) clearTimeout(timerId);
          this._pendingWaiters.delete(cancel);
          resolve(result);
        };
        const cancel = () => finish('cancelled');
        timerId = setTimeout(() => finish('timeout'), timeout);
        this._pendingWaiters.add(cancel);
      });
    }

    return new Promise((resolve) => {
      let buffer = [];
      let settled = false;
      let timerId = null;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timerId !== null) clearTimeout(timerId);
        this._rawNotificationListeners.delete(listener);
        this._pendingWaiters.delete(cancel);
        resolve(result);
      };

      const cancel = () => finish('cancelled');

      const listener = (bytes) => {
        for (let k = 0; k < bytes.length; k++) {
          buffer.push(bytes[k]);
        }

        for (let i = 0; i + 2 < buffer.length; i++) {
          if (buffer[i] === 0x1a && buffer[i + 1] === 0x0f && buffer[i + 2] === 0x0c) {
            finish('complete');
            return;
          }
          if (buffer[i] === 0x1a && buffer[i + 1] === 0x0b && buffer[i + 2] === 0xb8) {
            finish('cancelled');
            return;
          }
        }

        if (buffer.length > 64) {
          buffer = buffer.slice(-64);
        }
      };

      timerId = setTimeout(() => finish('timeout'), timeout);
      this._pendingWaiters.add(cancel);
      this._rawNotificationListeners.add(listener);
    });
  }

  /**
   * Parse incoming BLE notification bytes — handles single frames and multiple
   * concatenated `0x1A` frames in one notification packet using the fixed Phomemo mapping:
   * - Cover (`0x1A 0x05`): `0x98 => 'closed'`, `0x99 => 'open'`
   * - Paper (`0x1A 0x06`): `0x88 => 'out'`, `0x89 => 'ok'`
   * - Battery (`0x1A 0x04`), Firmware (`0x1A 0x07`), Serial (`0x1A 0x08`), Hot (`0x1A 0x03`)
   * - Print complete (`1A 0F 0C`), Cancelled (`1A 0B B8`)
   *
   * @param {DataView|Uint8Array|ArrayBuffer} dataView
   */
  handleNotification(dataView) {
    const bytes = toUint8Array(dataView);
    if (bytes.length === 0) return;

    // Notify any waiters (`waitForResponse`, `waitForPrintComplete`) first
    if (this._rawNotificationListeners.size > 0) {
      for (const listener of Array.from(this._rawNotificationListeners)) {
        try {
          listener(bytes);
        } catch (err) {
          console.error('Native BLE raw notification listener error:', err);
        }
      }
    }

    if (bytes.length < 2) return;

    // Special short result / printer type packets
    if (bytes.length === 2 && bytes[0] === 0x01) {
      return;
    }
    if (bytes.length === 3 && bytes[0] === 0x02) {
      return;
    }

    let i = 0;
    while (i < bytes.length) {
      if (bytes[i] !== 0x1a) {
        i++;
        continue;
      }

      if (i + 2 >= bytes.length) {
        break;
      }

      const type = bytes[i + 1];

      if (FIXED_3BYTE_TYPES.has(type)) {
        const rawVal = bytes[i + 2];
        this._decodeFixedFrame(type, rawVal);
        i += 3;
        continue;
      }

      if (VARIABLE_LENGTH_TYPES.has(type)) {
        let end = i + 3;
        while (end < bytes.length) {
          if (
            bytes[end] === 0x1a &&
            end + 2 < bytes.length &&
            ALL_KNOWN_FRAME_TYPES.has(bytes[end + 1])
          ) {
            break;
          }
          end++;
        }
        const payload = bytes.subarray(i + 2, end);
        this._decodeVariableFrame(type, payload);
        i = end;
        continue;
      }

      // Unknown frame type — advance past 0x1A and keep scanning for valid frames
      i += 1;
    }
  }

  _emitInfo(field, value) {
    if (typeof this.onPrinterInfo === 'function') {
      this.onPrinterInfo(field, value, this.printerInfo);
    }
  }

  _decodeFixedFrame(type, rawVal) {
    let field = null;
    let value = null;

    switch (type) {
      case 0x03: // Hot/heating status
        if (rawVal === 0xa9) value = -1;
        else if (rawVal === 0xa8) value = 0;
        else value = 1;
        field = 'hot';
        break;

      case 0x04: // Battery
        if (rawVal === 0xa4) value = 0;
        else if (rawVal === 0xa3) value = 3;
        else if (rawVal === 0xa2) value = 5;
        else if (rawVal === 0xa1) value = 10;
        else if (rawVal <= 100) value = rawVal;
        else return;
        field = 'battery';
        this.printerInfo.battery = value;
        break;

      case 0x05: // Cover (FIXED: 0x98 = closed, 0x99 = open on Phomemo T02/M02 firmware)
        value = rawVal === 0x99 ? 'open' : rawVal === 0x98 ? 'closed' : 'unknown';
        field = 'cover';
        this.printerInfo.cover = value;
        break;

      case 0x06: // Paper (0x88 = out, 0x89 = ok)
        value = rawVal === 0x88 ? 'out' : 'ok';
        field = 'paper';
        this.printerInfo.paper = value;
        break;

      case 0x09: // Power
        value = rawVal;
        field = 'power';
        this.printerInfo.power = value;
        break;

      case 0x0b: // Print status / cancelled (1A 0B B8)
        value = rawVal === 0xb8 ? -1 : rawVal;
        field = 'print';
        break;

      case 0x0c: // Label
        if (rawVal === 0x0b) value = 0;
        else if (rawVal === 0x26) value = 3;
        else value = 2;
        field = 'label';
        this.printerInfo.label = value;
        break;

      case 0x0f: // Print status / complete (1A 0F 0C)
        value = rawVal === 0x0c ? 1 : rawVal;
        field = 'print';
        break;

      case 0x17: // Chip
        value = rawVal;
        field = 'chip';
        break;

      default:
        return;
    }

    if (field !== null) {
      this._emitInfo(field, value);
    }
  }

  _decodeVariableFrame(type, payload) {
    let field = null;
    let value = null;

    switch (type) {
      case 0x07: // Firmware
        value = this.data2dots(payload, 0);
        field = 'firmware';
        this.printerInfo.firmware = value;
        break;

      case 0x08: // Serial
        value = this.data2string(payload, 0);
        field = 'serial';
        this.printerInfo.serial = value;
        break;

      case 0x0d: // MAC
        value = this.data2string(payload, 0);
        field = 'mac';
        this.printerInfo.mac = value;
        break;

      case 0x11: // Version
        value = this.data2dots(payload, 0);
        field = 'version';
        this.printerInfo.version = value;
        break;

      default:
        return;
    }

    if (field !== null) {
      this._emitInfo(field, value);
    }
  }

  data2dots(data, start = 0) {
    let str = '';
    for (let i = start; i < data.length; i++) {
      str += data[i];
      if (i < data.length - 1) str += '.';
    }
    return str;
  }

  data2string(data, start = 0) {
    let str = '';
    for (let i = start; i < data.length; i++) {
      if (data[i] === 0x00) break;
      str += String.fromCharCode(data[i]);
    }
    return str;
  }

  /**
   * Query printer for status information (`0x1F 0x11 XX`).
   * @param {'battery'|'firmware'|'serial'|'paper'|'cover'|'version'|'mac'|'power'|'label'} queryType
   */
  async query(queryType) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    const command = QUERY_COMMANDS[queryType];
    if (!command) {
      throw new Error(`Unknown query type: ${queryType}`);
    }

    await this.send(new Uint8Array(command));
  }

  /**
   * Query battery, paper, firmware, serial, and cover status.
   */
  async queryAll({ shouldCancel = null } = {}) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    if (!this.notifyChar) {
      return;
    }

    const queries = ['battery', 'paper', 'firmware', 'serial', 'cover'];
    for (const q of queries) {
      if (typeof shouldCancel === 'function' && shouldCancel()) {
        return;
      }
      try {
        await this.query(q);
        if (typeof shouldCancel === 'function' && shouldCancel()) {
          return;
        }
        await this.delay(100);
      } catch (err) {
        console.warn(`Native BLE query ${q} failed:`, err?.message || err);
      }
    }
  }

  getPrinterInfo() {
    return { ...this.printerInfo };
  }

  resetPrinterInfo() {
    this.printerInfo = this._emptyPrinterInfo();
  }
}
