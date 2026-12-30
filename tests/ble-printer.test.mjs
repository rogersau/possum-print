import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { BRAND } from '../public/js/brand.js';
import { BLE, STORAGE_KEYS } from '../public/js/printer/constants.js';
import { BLETransport } from '../public/js/printer/ble.js';
import { NativeBLETransport } from '../public/js/printer/native-ble.js';
import {
  loadPrinterDefinitions,
  getPrinterWidthBytes,
  print,
} from '../public/js/printer/printer.js';
import { PrinterController } from '../public/js/printer/t02.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRINTERS_JSON = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public/js/printer/printers.json'), 'utf8')
);

async function ensurePrinterDefsLoaded() {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => PRINTERS_JSON,
  });
  try {
    await loadPrinterDefinitions();
  } finally {
    globalThis.fetch = origFetch;
  }
}

test('constants: includes 0xAF30 alt service UUID and brand-namespaced custom printers key', () => {
  assert.ok(BLE.ALT_SERVICE_UUIDS.includes(0xaf30), 'BLE.ALT_SERVICE_UUIDS must include 0xaf30');
  assert.equal(STORAGE_KEYS.CUSTOM_PRINTERS, `${BRAND.storagePrefix}_custom_printers`);
});

test('BLETransport.connect: user cancelling device picker does NOT open a second acceptAllDevices picker', async () => {
  const transport = new BLETransport();
  let calls = 0;

  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      bluetooth: {
        async requestDevice() {
          calls += 1;
          const err = new Error('User cancelled the requestDevice() chooser.');
          err.name = 'NotFoundError';
          throw err;
        },
      },
    },
  });

  try {
    await assert.rejects(() => transport.connect(), (err) => err.name === 'NotFoundError');
    assert.equal(calls, 1, 'requestDevice must only be called once on user cancel');
  } finally {
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
    else delete globalThis.navigator;
  }
});

test('BLETransport.handleNotification: slices DataView byteOffset and decodes concatenated multi-frame 0x1A packets', () => {
  const transport = new BLETransport();
  const events = [];
  transport.onPrinterInfo = (field, value) => events.push([field, value]);

  // Prefix garbage bytes (offset 2) + cover closed (1A 05 98) + paper out (1A 06 88) + battery 75% (1A 04 4B) + invalid battery 170 (1A 04 AA)
  const backing = new Uint8Array([
    0xff, 0xff,
    0x1a, 0x05, 0x98,
    0x1a, 0x06, 0x88,
    0x1a, 0x04, 0x4b,
    0x1a, 0x04, 0xaa,
    0xee,
  ]);
  const dv = new DataView(backing.buffer, 2, 12);
  transport.handleNotification({ target: { value: dv } });

  assert.equal(transport.printerInfo.cover, 'closed');
  assert.equal(transport.printerInfo.paper, 'out');
  assert.equal(transport.printerInfo.battery, 75, 'valid 75% battery preserved and 170% ignored');
  assert.ok(events.some(([f, v]) => f === 'cover' && v === 'closed'));
  assert.ok(events.some(([f, v]) => f === 'paper' && v === 'out'));
});

test('BLETransport.waitForPrintComplete: settles immediately as cancelled on disconnect', async () => {
  const transport = new BLETransport();
  transport.notifyChar = {
    addEventListener() {},
    removeEventListener() {},
    async stopNotifications() {},
  };

  const t0 = Date.now();
  const waitPromise = transport.waitForPrintComplete(30_000);
  await transport.disconnect();
  const result = await waitPromise;
  assert.equal(result, 'cancelled');
  assert.ok(Date.now() - t0 < 1000, 'should settle immediately instead of timing out');
});

test('NativeBLETransport.send: falls back to 20B writeWithoutResponse chunks before switching to write()', async () => {
  const transport = new NativeBLETransport();
  transport.connected = true;
  transport.deviceId = 'dev-1';
  transport.serviceUuid = '0000ff00-0000-1000-8000-00805f9b34fb';
  transport.writeCharUuid = '0000ff02-0000-1000-8000-00805f9b34fb';
  transport.writeChar = transport.writeCharUuid;

  const calls = [];
  transport._plugins = {
    BleClient: {
      async writeWithoutResponse(_dev, _svc, _ch, dv) {
        calls.push({ fn: 'wo', len: dv.byteLength });
        if (dv.byteLength > 20) {
          throw new Error('Write failed');
        }
      },
      async write(_dev, _svc, _ch, dv) {
        calls.push({ fn: 'w', len: dv.byteLength });
      },
    },
  };

  const payload = new Uint8Array(64).fill(0x55);
  await transport.send(payload);

  assert.equal(transport._useWriteWithResponse, false, 'should stay on writeWithoutResponse when 20B chunks succeed');
  assert.equal(transport._mtuFallbackChunkSize, 20);
  assert.equal(calls.filter((c) => c.fn === 'w').length, 0, 'must not call write() on 64B packet');
  assert.deepEqual(
    calls.filter((c) => c.fn === 'wo' && c.len <= 20).map((c) => c.len),
    [20, 20, 20, 4]
  );
});

test('NativeBLETransport: ignores battery > 100 and settles waitForPrintComplete on disconnect', async () => {
  const transport = new NativeBLETransport();
  transport.handleNotification(new Uint8Array([0x1a, 0x04, 0x32])); // 50%
  assert.equal(transport.printerInfo.battery, 50);
  transport.handleNotification(new Uint8Array([0x1a, 0x04, 0xaa])); // 170 -> ignored
  assert.equal(transport.printerInfo.battery, 50);

  transport.notifyChar = '0000ff03-0000-1000-8000-00805f9b34fb';
  const t0 = Date.now();
  const waitPromise = transport.waitForPrintComplete(30_000);
  await transport.disconnect();
  assert.equal(await waitPromise, 'cancelled');
  assert.ok(Date.now() - t0 < 1000);
});

test('printer.js: d-series resolves to 12 bytes (96px) and printM02 honors feed', async () => {
  await ensurePrinterDefsLoaded();
  assert.equal(getPrinterWidthBytes('', 'd-series'), 12);
  assert.equal(getPrinterWidthBytes('', 't02'), 48);
  assert.equal(getPrinterWidthBytes('', 'p12'), 12);

  const sent = [];
  const mockTransport = {
    async send(bytes) {
      sent.push(Array.from(bytes));
    },
    async delay() {},
  };

  await print(
    mockTransport,
    { data: new Uint8Array(48 * 4), widthBytes: 48, heightLines: 4 },
    { isBLE: true, deviceName: 'M02', printerModel: 'm02', density: 6, feed: 120 }
  );

  const hasEscD5 = sent.some((pkt) => pkt.length === 3 && pkt[0] === 0x1b && pkt[1] === 0x64 && pkt[2] === 5);
  assert.ok(hasEscD5, 'printM02 should emit ESC d 5 for feed=120 dots');
});

test('PrinterController: getTargetWidthPx, refreshStatus print guard, and disconnect-during-print rejection', async () => {
  await ensurePrinterDefsLoaded();
  const ctrl = new PrinterController();
  ctrl._initialized = true;

  assert.equal(ctrl.getTargetWidthPx('t02'), 384);
  assert.equal(ctrl.getTargetWidthPx('p12'), 96);
  assert.equal(ctrl.getTargetWidthPx('d-series'), 96);

  // Mock connected transport
  let isConn = true;
  let queryAllCalls = 0;
  ctrl.transport = {
    onDisconnect: null,
    onPrinterInfo: null,
    notifyChar: 'notify',
    isConnected: () => isConn,
    getDeviceName: () => 'T02',
    resetPrinterInfo() {},
    async delay() {},
    async send() {},
    async queryAll() {
      queryAllCalls += 1;
    },
  };
  ctrl._bindTransportEvents();

  // refreshStatus blocked while printing
  ctrl._status.printing = true;
  assert.equal(await ctrl.refreshStatus(), false);
  assert.equal(queryAllCalls, 0);
  ctrl._status.printing = false;
  assert.equal(await ctrl.refreshStatus(), true);
  assert.equal(queryAllCalls, 1);

  // Simulate disconnect during print tail delay -> printCanvas MUST reject!
  let sendCount = 0;
  ctrl.transport.send = async () => {
    sendCount += 1;
  };
  ctrl.transport.delay = async (ms) => {
    if (ms >= 800 && sendCount > 0) {
      isConn = false;
      ctrl.transport.onDisconnect?.();
    }
  };

  const fakeCanvas = {
    width: 384,
    height: 4,
    getContext: () => ({
      getImageData: () => ({ data: new Uint8ClampedArray(384 * 4 * 4).fill(255) }),
    }),
  };

  await assert.rejects(
    () =>
      ctrl.printCanvas(fakeCanvas, {
        ditherMode: 'threshold',
        brightness: 0,
        contrast: 0,
        printerModel: 't02',
        maxHeightPx: 4,
      }),
    /disconnect/i
  );
  assert.equal(ctrl.getStatus().printing, false);
});
