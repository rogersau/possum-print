/**
 * Web Bluetooth transport for Phomymo
 *
 * Features:
 * - First connection requires user to select device from picker
 * - Once connected, device is remembered for reconnection
 * - Automatic retry with exponential backoff for reliable connections
 * - Handles timing issues common with BLE GATT connections
 */

import { BLE } from './constants.js';

// Printer query commands (format: [0x1F, 0x11, X])
const QUERY_COMMANDS = {
  battery: [0x1F, 0x11, 0x08],
  firmware: [0x1F, 0x11, 0x07],
  serial: [0x1F, 0x11, 0x09],
  paper: [0x1F, 0x11, 0x11],
  cover: [0x1F, 0x11, 0x12],
  version: [0x1F, 0x11, 0x33],
  mac: [0x1F, 0x11, 0x20],
  power: [0x1F, 0x11, 0x0E],
  label: [0x1F, 0x11, 0x19],
};

// Fixed 3-byte `0x1A <type> <val>` notification types
const FIXED_3BYTE_TYPES = new Set([0x03, 0x04, 0x05, 0x06, 0x09, 0x0b, 0x0c, 0x0f, 0x17]);
// Variable-length `0x1A <type> <payload...>` notification types
const VARIABLE_LENGTH_TYPES = new Set([0x07, 0x08, 0x0d, 0x11]);
const ALL_KNOWN_FRAME_TYPES = new Set([...FIXED_3BYTE_TYPES, ...VARIABLE_LENGTH_TYPES]);

function dataViewToBytes(dv) {
  if (!dv) return new Uint8Array(0);
  if (dv instanceof Uint8Array) return dv;
  if (dv.buffer instanceof ArrayBuffer) {
    return new Uint8Array(dv.buffer, dv.byteOffset || 0, dv.byteLength ?? dv.buffer.byteLength);
  }
  return new Uint8Array(0);
}

// Singleton instance
let sharedInstance = null;

export class BLETransport {
  constructor() {
    this.device = null;
    this.server = null;
    this.service = null;
    this.writeChar = null;
    this.notifyChar = null;
    this.connected = false;
    this.onDisconnect = null;
    this.onPrinterInfo = null; // Callback for printer info updates
    this._useWriteWithResponse = false; // Some devices need writeValue instead of writeValueWithoutResponse
    this._pendingWaiters = new Set();
    this.printerInfo = {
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
      sharedInstance = new BLETransport();
    }
    return sharedInstance;
  }

  static isAvailable() {
    return 'bluetooth' in navigator;
  }

  /**
   * Main connect method
   * @param {Object} options - Connection options
   * @param {boolean} options.showAllDevices - If true, show all Bluetooth devices instead of filtering
   */
  async connect({ showAllDevices = false } = {}) {
    if (!BLETransport.isAvailable()) {
      throw new Error('Bluetooth not supported');
    }

    // Already connected?
    if (this.isConnected()) {
      console.log('Already connected');
      return true;
    }

    // Try reconnecting to known device (from this session)
    if (this.device) {
      try {
        console.log('Reconnecting to', this.device.name);
        await this.retryWithBackoff(
          () => this.connectGATT(),
          BLE.MAX_RETRIES,
          BLE.INITIAL_RETRY_DELAY_MS
        );
        return true;
      } catch (e) {
        console.log('Reconnect failed after retries:', e.message);
        this.device = null;
      }
    }

    // Skip trying previously paired devices - they're often "ghost" entries
    // that give "Unsupported device" errors. Go straight to picker where
    // the user can select the device showing signal strength.
    if ('getDevices' in navigator.bluetooth) {
      const devices = await navigator.bluetooth.getDevices();
      console.log('Skipping paired devices (may be ghosts):', devices.map(d => d.name).join(', ') || 'none');
    }

    // No paired device worked - show picker
    // May need multiple picker selections due to "Unsupported device" issue on first pairing
    for (let pickerAttempt = 0; pickerAttempt < 3; pickerAttempt++) {
      console.log('Showing device picker...');

      // Include all potential service UUIDs for different printer models
      const optionalServices = BLE.ALT_SERVICE_UUIDS || [BLE.SERVICE_UUID];

      if (showAllDevices) {
        // User requested to see all devices (Shift+Click on Connect)
        console.log('Showing ALL Bluetooth devices (filter bypassed)');
        this.device = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices,
        });
      } else {
        // Use name prefix filter to show Phomemo printers
        // This helps filter out ghost devices while still showing the printer
        try {
          this.device = await navigator.bluetooth.requestDevice({
            filters: [
              { namePrefix: 'M' },      // M110, M220, M260, etc.
              { namePrefix: 'D' },      // D30, D110, etc.
              { namePrefix: 'P' },      // P12, P12 Pro, PM-241
              { namePrefix: 'Q' },      // M110S (advertises as Q199E... pattern)
              { namePrefix: 'T' },      // T02
              { namePrefix: 'A' },      // A30
              { namePrefix: 'Mr.in' },  // Mr.in series
              { namePrefix: 'Phomemo' },
            ],
            optionalServices,
          });
        } catch (filterError) {
          if (
            filterError?.name === 'NotFoundError' ||
            filterError?.name === 'SecurityError' ||
            (filterError?.name !== 'TypeError' && !/filter/i.test(filterError?.message || ''))
          ) {
            throw filterError;
          }
          console.log('Name filter failed, trying acceptAllDevices:', filterError.message);
          this.device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices,
          });
        }
      }

      // Log device name prominently so users can report unrecognized devices
      console.log('═══════════════════════════════════════════════════');
      console.log('SELECTED DEVICE NAME:', this.device.name);
      console.log('If this device is not recognized, please report this name');
      console.log('═══════════════════════════════════════════════════');

      // Wait for device to be ready
      await this.waitForDeviceReady();

      try {
        // Try to connect with retries
        await this.retryWithBackoff(
          () => this.connectGATT(),
          BLE.MAX_RETRIES,
          BLE.INITIAL_RETRY_DELAY_MS,
          (attempt, error) => console.log(`Connection attempt ${attempt} failed, retrying...`)
        );
        return true; // Success!
      } catch (error) {
        // If we get "Unsupported device", the device object from this requestDevice is broken
        // Clear it and try getting a fresh one from the picker
        if (error.message && error.message.includes('Unsupported')) {
          console.log('Device object appears broken, will request fresh device from picker...');
          this.device = null;
          // Small delay before showing picker again
          await this.delay(500);
          continue; // Try picker again
        }
        throw error; // Other errors, propagate up
      }
    }

    throw new Error('Failed to connect after multiple attempts');
  }

  /**
   * Wait for device to be ready by watching for advertisements
   * This helps with first-time pairing where the device isn't immediately usable
   */
  async waitForDeviceReady(timeout = 5000) {
    // Check if watchAdvertisements is supported
    if (!this.device.watchAdvertisements) {
      console.log('watchAdvertisements not supported, using 3s delay for pairing to complete...');
      await this.delay(3000);
      return;
    }

    return new Promise((resolve) => {
      const abortController = new AbortController();
      let resolved = false;

      // Timeout fallback
      const timeoutId = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          abortController.abort();
          console.log('Device ready timeout, proceeding anyway...');
          resolve();
        }
      }, timeout);

      // Listen for advertisement
      this.device.addEventListener('advertisementreceived', () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          abortController.abort();
          console.log('Device advertisement received, device is ready');
          resolve();
        }
      }, { once: true });

      // Start watching
      console.log('Waiting for device to be ready...');
      this.device.watchAdvertisements({ signal: abortController.signal })
        .catch((e) => {
          // watchAdvertisements may fail or be aborted, that's okay
          if (!resolved) {
            resolved = true;
            clearTimeout(timeoutId);
            console.log('watchAdvertisements ended:', e.message);
            resolve();
          }
        });
    });
  }

  /**
   * Connect to GATT server and get characteristics
   */
  async connectGATT() {
    // Setup disconnect handler (only once per device)
    if (!this.device._hasDisconnectHandler) {
      this.device.addEventListener('gattserverdisconnected', () => {
        // A link dropped during connectGATT() can report after we've already
        // reconnected - don't tear down the new, working connection
        if (this.device?.gatt?.connected) {
          console.log('Ignoring stale disconnect event');
          return;
        }
        console.log('Disconnected');
        this.connected = false;
        this.server = null;
        this.service = null;
        this.writeChar = null;
        // Remove notification listener to prevent memory leaks
        if (this.notifyChar && this._notificationHandler) {
          this.notifyChar.removeEventListener('characteristicvaluechanged', this._notificationHandler);
        }
        this.notifyChar = null;
        this._notificationHandler = null;
        this._cancelPendingWaiters();
        if (this.onDisconnect) this.onDisconnect();
      });
      this.device._hasDisconnectHandler = true;
    }

    // Reset state before attempting connection (important for retries)
    this.connected = false;
    this.server = null;
    this.service = null;
    this.writeChar = null;
    this.notifyChar = null;

    console.log('Connecting GATT...');
    this.server = await this.device.gatt.connect();

    // Small delay after GATT connect before service discovery
    // This helps with timing issues on some devices
    await this.delay(100);

    // Try to find a working service (some printers use different UUIDs)
    console.log('Getting service...');
    const servicesToTry = BLE.ALT_SERVICE_UUIDS || [BLE.SERVICE_UUID];
    let lastError = null;

    for (const serviceUuid of servicesToTry) {
      try {
        console.log(`Trying service UUID: ${typeof serviceUuid === 'number' ? '0x' + serviceUuid.toString(16) : serviceUuid}`);
        this.service = await this.server.getPrimaryService(serviceUuid);
        console.log('Service found!');
        break;
      } catch (e) {
        lastError = e;
        console.log(`Service ${typeof serviceUuid === 'number' ? '0x' + serviceUuid.toString(16) : serviceUuid} not found`);
      }
    }

    if (!this.service) {
      throw new Error(`No compatible Bluetooth service found. Last error: ${lastError?.message}`);
    }

    console.log('Getting characteristics...');
    let discoveredChars = null;
    const getAllChars = async () => {
      if (!discoveredChars) {
        discoveredChars = await this.service.getCharacteristics();
      }
      return discoveredChars;
    };

    try {
      this.writeChar = await this.service.getCharacteristic(BLE.WRITE_CHAR_UUID);
    } catch (e) {
      const chars = await getAllChars();
      this.writeChar =
        chars.find((c) => Boolean(c?.properties?.writeWithoutResponse || c?.properties?.write)) ||
        null;
      if (!this.writeChar) {
        throw new Error(`No writable characteristic found on service: ${e?.message || e}`);
      }
      console.log('Discovered fallback write characteristic:', this.writeChar.uuid);
    }

    // Log characteristic properties for debugging
    const props = this.writeChar.properties;
    console.log('Write characteristic properties:', {
      write: props.write,
      writeWithoutResponse: props.writeWithoutResponse,
      read: props.read,
      notify: props.notify,
    });

    // Determine if we need to use writeValue instead of writeValueWithoutResponse
    this._useWriteWithResponse = !props.writeWithoutResponse && props.write;
    if (this._useWriteWithResponse) {
      console.log('Device requires writeValue (with response)');
    }

    if (this.device._skipNotifications) {
      console.log('Skipping notifications for this device (previous attempt dropped the connection)');
    } else {
      try {
        try {
          this.notifyChar = await this.service.getCharacteristic(BLE.NOTIFY_CHAR_UUID);
        } catch {
          const chars = await getAllChars();
          this.notifyChar =
            chars.find((c) => Boolean(c?.properties?.notify || c?.properties?.indicate)) || null;
          if (!this.notifyChar) {
            throw new Error('No notifiable characteristic found on service');
          }
          console.log('Discovered fallback notify characteristic:', this.notifyChar.uuid);
        }
        await this.notifyChar.startNotifications();

        // Set up notification handler (store reference for cleanup)
        this._notificationHandler = (event) => {
          this.handleNotification(event);
        };
        this.notifyChar.addEventListener('characteristicvaluechanged', this._notificationHandler);

        console.log('Notifications enabled');
      } catch (e) {
        this.notifyChar = null;
        console.warn('Notifications not available:', e.message);

        // On Windows, enabling notifications on an unbonded printer (e.g. D30)
        // can drop the GATT link entirely. Give the stack a moment to report it,
        // then reconnect without notifications rather than reporting a dead link.
        await this.delay(300);
        if (!this.device.gatt.connected) {
          console.warn('Enabling notifications dropped the connection (known Windows issue with unbonded printers). Reconnecting without notifications...');
          this.device._skipNotifications = true;
          return this.connectGATT();
        }
      }
    }

    this.connected = true;
    console.log('Connected to', this.device.name);
  }

  /**
   * Disconnect from device
   */
  async disconnect() {
    // Stop notifications and remove listener before disconnecting
    if (this.notifyChar) {
      try {
        if (this._notificationHandler) {
          this.notifyChar.removeEventListener('characteristicvaluechanged', this._notificationHandler);
        }
        await this.notifyChar.stopNotifications();
      } catch (e) {
        // Ignore errors during cleanup (device may already be disconnected)
      }
    }
    if (this.device && this.device.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.connected = false;
    this.device = null;
    this.server = null;
    this.service = null;
    this.writeChar = null;
    this.notifyChar = null;
    this._notificationHandler = null;
    this._cancelPendingWaiters();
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

  /**
   * Send data to the printer
   */
  async send(data) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    // Ensure we have a proper ArrayBuffer with only the data we want
    let buffer;
    if (data instanceof ArrayBuffer) {
      buffer = data;
    } else if (data instanceof Uint8Array) {
      // Create a new buffer with just this data (handles slices correctly)
      buffer = new Uint8Array(data).buffer;
    } else {
      buffer = new Uint8Array(data).buffer;
    }

    // Use the appropriate write method based on characteristic properties
    if (this._useWriteWithResponse) {
      await this.writeChar.writeValue(buffer);
    } else {
      try {
        await this.writeChar.writeValueWithoutResponse(buffer);
      } catch (e) {
        // Fallback to writeValue if writeValueWithoutResponse fails
        console.warn('writeValueWithoutResponse failed, trying writeValue:', e.message);
        this._useWriteWithResponse = true;
        await this.writeChar.writeValue(buffer);
      }
    }
  }

  /**
   * Wait for a response from the printer (BLE notification)
   * Used by P12 protocol to wait for status query responses
   * @param {number} timeout - Maximum time to wait in ms (default 500)
   * @returns {Promise<DataView|null>} Response data or null if timeout
   */
  async waitForResponse(timeout = 500) {
    if (!this.isConnected()) {
      return null;
    }

    const notifyChar = this.notifyChar;
    if (!notifyChar) {
      // No notification characteristic, use cancellable delay fallback
      return new Promise((resolve) => {
        let settled = false;
        let timer = null;
        const cancel = () => {
          if (settled) return;
          settled = true;
          if (timer !== null) clearTimeout(timer);
          this._pendingWaiters.delete(cancel);
          resolve(null);
        };
        timer = setTimeout(cancel, timeout);
        this._pendingWaiters.add(cancel);
      });
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer = null;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        notifyChar.removeEventListener('characteristicvaluechanged', handler);
        this._pendingWaiters.delete(cancel);
        resolve(result);
      };

      const cancel = () => finish(null);

      const handler = (event) => {
        const data = dataViewToBytes(event?.target?.value);
        console.log('[BLE Response]', Array.from(data).map(b => b.toString(16).padStart(2, '0')).join(' '));
        finish(event?.target?.value || null);
      };

      timer = setTimeout(() => finish(null), timeout);
      this._pendingWaiters.add(cancel);
      notifyChar.addEventListener('characteristicvaluechanged', handler);
    });
  }

  /**
   * Wait for the printer to finish the current print job.
   *
   * M-series printers report `1A 0F 0C` when the page is complete and
   * `1A 0B B8` when the job is cancelled/rejected. Waiting for this is
   * important: starting the next job before the printer is done can
   * desynchronise its raster parser and make it feed without printing.
   *
   * @param {number} timeout - Maximum time to wait in ms
   * @returns {Promise<'complete'|'cancelled'|'timeout'>}
   */
  async waitForPrintComplete(timeout = 30000) {
    if (!this.isConnected()) {
      return 'cancelled';
    }

    const notifyChar = this.notifyChar;
    if (!notifyChar) {
      // No notifications (e.g. some Android Chrome stacks). Fall back to a
      // conservative cancellable delay so disconnect settles immediately.
      return new Promise((resolve) => {
        let settled = false;
        let timer = null;
        const finish = (result) => {
          if (settled) return;
          settled = true;
          if (timer !== null) clearTimeout(timer);
          this._pendingWaiters.delete(cancel);
          resolve(result);
        };
        const cancel = () => finish('cancelled');
        timer = setTimeout(() => finish('timeout'), timeout);
        this._pendingWaiters.add(cancel);
      });
    }

    return new Promise((resolve) => {
      let buffer = [];
      let settled = false;
      let timer = null;
      let handler = null;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        notifyChar.removeEventListener('characteristicvaluechanged', handler);
        this._pendingWaiters.delete(cancel);
        resolve(result);
      };

      const cancel = () => finish('cancelled');

      timer = setTimeout(() => finish('timeout'), timeout);

      handler = (event) => {
        const bytes = dataViewToBytes(event?.target?.value);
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

        // Keep only the tail in case a frame is split across notifications.
        if (buffer.length > 64) buffer = buffer.slice(-64);
      };

      this._pendingWaiters.add(cancel);
      notifyChar.addEventListener('characteristicvaluechanged', handler);
    });
  }

  /**
   * Send data in chunks with delays
   */
  async sendChunked(data, onProgress = null) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const totalChunks = Math.ceil(bytes.length / BLE.CHUNK_SIZE);

    for (let i = 0; i < bytes.length; i += BLE.CHUNK_SIZE) {
      const chunk = bytes.slice(i, Math.min(i + BLE.CHUNK_SIZE, bytes.length));
      await this.send(chunk);
      await this.delay(BLE.CHUNK_DELAY_MS);

      if (onProgress) {
        const chunkNum = Math.floor(i / BLE.CHUNK_SIZE) + 1;
        const progress = Math.round((i + chunk.length) / bytes.length * 100);
        onProgress(chunkNum, totalChunks, progress);
      }
    }
  }

  /**
   * Delay helper
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Retry a function with exponential backoff
   * @param {Function} fn - Async function to retry
   * @param {number} maxRetries - Maximum number of retries
   * @param {number} delay - Initial delay in ms (doubles each retry)
   * @param {Function} onRetry - Optional callback on retry (receives attempt number, error)
   */
  async retryWithBackoff(fn, maxRetries = BLE.MAX_RETRIES, delay = BLE.INITIAL_RETRY_DELAY_MS, onRetry = null) {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        if (attempt < maxRetries) {
          const waitTime = delay * Math.pow(2, attempt);
          console.log(`Attempt ${attempt + 1} failed: ${error.message}. Retrying in ${waitTime}ms...`);
          if (onRetry) onRetry(attempt + 1, error);
          await this.delay(waitTime);
        }
      }
    }
    throw lastError;
  }

  /**
   * Check if connected and ready to send data
   */
  isConnected() {
    return this.connected &&
           this.device?.gatt?.connected &&
           this.writeChar !== null;
  }

  /**
   * Get device name
   */
  getDeviceName() {
    return this.device?.name || 'Unknown';
  }

  /**
   * Handle notification data from printer
   * Handles single frames and multiple concatenated 0x1A frames in one notification packet.
   */
  handleNotification(event) {
    const bytes = dataViewToBytes(event?.target?.value);
    if (bytes.length === 0) return;

    console.log('[BLE <<<]', Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join(' '));

    if (bytes.length < 2) return;

    // Handle special result/printer type responses (2-3 bytes)
    if (bytes.length === 2 && bytes[0] === 0x01) {
      console.log('Result:', bytes[1]);
      return;
    }
    if (bytes.length === 3 && bytes[0] === 0x02) {
      console.log('Printer type:', bytes[1]);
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
      console.log('Unknown response type:', type.toString(16));
      i += 1;
    }
  }

  _emitInfo(field, value) {
    console.log(`Printer ${field}:`, value);
    if (this.onPrinterInfo) {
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

      case 0x05: // Cover (0x98 = closed, 0x99 = open on Phomemo T02/M02 firmware)
        value = rawVal === 0x99 ? 'open' : (rawVal === 0x98 ? 'closed' : 'unknown');
        field = 'cover';
        this.printerInfo.cover = value;
        break;

      case 0x06: // Paper
        value = rawVal === 0x88 ? 'out' : 'ok';
        field = 'paper';
        this.printerInfo.paper = value;
        break;

      case 0x09: // Power
        value = rawVal;
        field = 'power';
        this.printerInfo.power = value;
        break;

      case 0x0b: // Print status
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

      case 0x0f: // Print status alt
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

  /**
   * Convert data bytes to dot-separated string (for firmware/version)
   */
  data2dots(data, start = 0) {
    let str = '';
    for (let i = start; i < data.length; i++) {
      str += data[i];
      if (i < data.length - 1) str += '.';
    }
    return str;
  }

  /**
   * Convert data bytes to ASCII string
   */
  data2string(data, start = 0) {
    let str = '';
    for (let i = start; i < data.length; i++) {
      if (data[i] === 0x00) break;
      str += String.fromCharCode(data[i]);
    }
    return str;
  }

  /**
   * Query printer for status information
   * @param {string} queryType - One of: battery, firmware, serial, paper, cover, version, mac, power, label
   */
  async query(queryType) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    const command = QUERY_COMMANDS[queryType];
    if (!command) {
      throw new Error(`Unknown query type: ${queryType}`);
    }

    console.log(`Querying ${queryType}...`);
    await this.send(new Uint8Array(command));
  }

  /**
   * Query all available printer info
   */
  async queryAll({ shouldCancel = null } = {}) {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }

    // Replies arrive via notifications - without them, queries are just extra writes
    if (!this.notifyChar) {
      console.log('Skipping printer info query (notifications not available)');
      return;
    }

    console.log('Querying all printer info...');

    // Query each type with a small delay between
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
      } catch (e) {
        console.warn(`Query ${q} failed:`, e.message);
      }
    }
  }

  /**
   * Get current printer info
   */
  getPrinterInfo() {
    return { ...this.printerInfo };
  }

  /**
   * Reset printer info (on disconnect)
   */
  resetPrinterInfo() {
    this.printerInfo = {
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
}
