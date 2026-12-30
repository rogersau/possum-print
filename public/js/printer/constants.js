/**
 * Printer & BLE Transport Constants
 * Single source of truth for thermal printing defaults, BLE UUIDs, and storage keys.
 */

import { storageKey } from '../brand.js';

// =============================================================================
// PRINT SETTINGS
// =============================================================================
export const PRINT = {
  MIN_COPIES: 1,
  MAX_COPIES: 99,
  DEFAULT_COPIES: 1,
  DEFAULT_DENSITY: 6,
  DEFAULT_FEED: 32,
};

// =============================================================================
// BLE TRANSPORT
// =============================================================================
export const BLE = {
  SERVICE_UUID: 0xff00,
  WRITE_CHAR_UUID: 0xff02,
  NOTIFY_CHAR_UUID: 0xff03,
  // Alternative service UUIDs for different printer models (T02, PM-241, etc.)
  ALT_SERVICE_UUIDS: [
    0xff00,           // Standard Phomemo
    0xffe0,           // Common thermal printer service
    0xae30,           // Some label printers
    0xaf30,           // Phomemo T02 alternate service
    '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISS (Issc) service
    '0000ff00-0000-1000-8000-00805f9b34fb', // Full UUID variant
  ],
  CHUNK_SIZE: 128,
  CHUNK_DELAY_MS: 20,
  MAX_RETRIES: 1,
  INITIAL_RETRY_DELAY_MS: 300,
};

// =============================================================================
// STORAGE KEYS
// =============================================================================
export const STORAGE_KEYS = {
  CUSTOM_PRINTERS: storageKey('custom_printers'),
};
