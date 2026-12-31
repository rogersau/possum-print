/**
 * Parent Guardrails, Daily Ticket Limits, Cooldown & Math Gate
 *
 * All persistence is scoped via storageKey() from ./brand.js and tracks
 * daily sticker tickets using local calendar dates (YYYY-MM-DD) so tickets
 * reset cleanly at local midnight.
 */

import { storageKey } from './brand.js';

const SETTINGS_KEY = storageKey('settings');
const USAGE_KEY = storageKey('usage');

const CURRENT_SETTINGS_VERSION = 2;

export const DEFAULT_SETTINGS = Object.freeze({
  settingsVersion: CURRENT_SETTINGS_VERSION,
  dailyLimit: 10, // 0 = unlimited
  cooldownSeconds: 10,
  maxLengthMm: 100,
  density: 6,
  feedDots: 120, // 15.0 mm (5 ESC d lines) to clear Phomemo T02 tear bar
  printerModel: 't02',
  enabledModes: Object.freeze({
    doodle: true,
    stickers: true,
    photobooth: true,
    badges: true,
    activities: true,
  }),
  soundEnabled: true,
  savePhotosToCameraRoll: true,
});

// Safe in-memory fallback when localStorage is unavailable (e.g. Node tests or restricted contexts)
const memoryStore = new Map();
const listeners = new Set();

function readStorage(key) {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // Fall through to memory fallback
  }
  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

function writeStorage(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fall through to memory fallback
  }
  memoryStore.set(key, value);
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
}

function sanitizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawModes = src.enabledModes && typeof src.enabledModes === 'object' ? src.enabledModes : {};

  const enabledModes = {};
  for (const mode of Object.keys(DEFAULT_SETTINGS.enabledModes)) {
    enabledModes[mode] =
      typeof rawModes[mode] === 'boolean'
        ? rawModes[mode]
        : DEFAULT_SETTINGS.enabledModes[mode];
  }

  const storedVersion = Number(src.settingsVersion) || 1;
  // Auto-upgrade legacy default 40-dot feed (5 mm) to T02 tear-bar lead-out (120 dots / 15 mm)
  const rawFeedDots =
    storedVersion < CURRENT_SETTINGS_VERSION && Number(src.feedDots) === 40
      ? DEFAULT_SETTINGS.feedDots
      : src.feedDots;

  return {
    settingsVersion: CURRENT_SETTINGS_VERSION,
    dailyLimit: clampInt(src.dailyLimit, 0, 500, DEFAULT_SETTINGS.dailyLimit),
    cooldownSeconds: clampInt(src.cooldownSeconds, 0, 600, DEFAULT_SETTINGS.cooldownSeconds),
    maxLengthMm: clampInt(src.maxLengthMm, 20, 200, DEFAULT_SETTINGS.maxLengthMm),
    density: clampInt(src.density, 1, 8, DEFAULT_SETTINGS.density),
    feedDots: clampInt(rawFeedDots, 0, 240, DEFAULT_SETTINGS.feedDots),
    printerModel:
      typeof src.printerModel === 'string' && src.printerModel.trim()
        ? src.printerModel.trim()
        : DEFAULT_SETTINGS.printerModel,
    enabledModes,
    soundEnabled:
      typeof src.soundEnabled === 'boolean'
        ? src.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    savePhotosToCameraRoll:
      typeof src.savePhotosToCameraRoll === 'boolean'
        ? src.savePhotosToCameraRoll
        : DEFAULT_SETTINGS.savePhotosToCameraRoll,
  };
}

function loadUsageRecord(now = new Date()) {
  const today = getLocalDateKey(now);
  let parsed = null;
  try {
    const raw = readStorage(USAGE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }

  const lastPrintAt =
    parsed && Number.isFinite(Number(parsed.lastPrintAt))
      ? Number(parsed.lastPrintAt)
      : 0;

  // Automatic local-midnight reset when stored dateKey differs from today
  if (!parsed || parsed.dateKey !== today) {
    return {
      dateKey: today,
      used: 0,
      bonus: 0,
      totalMm: 0,
      lastPrintAt,
    };
  }

  return {
    dateKey: today,
    used: Math.max(0, Math.floor(Number(parsed.used) || 0)),
    bonus: Math.max(0, Math.floor(Number(parsed.bonus) || 0)),
    totalMm: Math.max(0, Number(parsed.totalMm) || 0),
    lastPrintAt,
  };
}

function saveUsageRecord(record) {
  writeStorage(USAGE_KEY, JSON.stringify(record));
}

function notifyListeners() {
  const snapshot = {
    settings: getSettings(),
    daily: getDailyState(),
    canPrint: canPrint(),
  };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch (err) {
      console.error('Guardrails listener error:', err);
    }
  }
}

/**
 * Get current parent guardrail settings merged with defaults.
 */
export function getSettings() {
  try {
    const raw = readStorage(SETTINGS_KEY);
    if (raw) {
      return sanitizeSettings(JSON.parse(raw));
    }
  } catch {
    // Corrupt JSON falls back to defaults
  }
  return sanitizeSettings(DEFAULT_SETTINGS);
}

/**
 * Merge partial settings, persist, and notify subscribers.
 * @param {Object} partial
 */
export function updateSettings(partial) {
  const current = getSettings();
  const nextInput = {
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
    enabledModes: {
      ...current.enabledModes,
      ...(partial?.enabledModes && typeof partial.enabledModes === 'object'
        ? partial.enabledModes
        : {}),
    },
  };
  const next = sanitizeSettings(nextInput);
  writeStorage(SETTINGS_KEY, JSON.stringify(next));
  notifyListeners();
  return next;
}

/**
 * Reset all parent settings back to defaults.
 */
export function resetSettings() {
  const defaults = sanitizeSettings(DEFAULT_SETTINGS);
  writeStorage(SETTINGS_KEY, JSON.stringify(defaults));
  notifyListeners();
  return defaults;
}

/**
 * Get today's ticket allowance and usage state (auto-resets at local midnight).
 * @param {Date} [now]
 * @returns {{ dateKey: string, used: number, bonus: number, limit: number, totalAllowance: number, remaining: number }}
 */
export function getDailyState(now = new Date()) {
  const settings = getSettings();
  const usage = loadUsageRecord(now);
  const limit = settings.dailyLimit;

  if (limit === 0) {
    return {
      dateKey: usage.dateKey,
      used: usage.used,
      bonus: usage.bonus,
      limit: 0,
      totalAllowance: Infinity,
      remaining: Infinity,
    };
  }

  const totalAllowance = limit + usage.bonus;
  const remaining = Math.max(0, totalAllowance - usage.used);

  return {
    dateKey: usage.dateKey,
    used: usage.used,
    bonus: usage.bonus,
    limit,
    totalAllowance,
    remaining,
  };
}

/**
 * Check if a print is currently permitted under daily limit and cooldown rules.
 * @param {number} [nowMs=Date.now()]
 * @returns {{ allowed: boolean, reason: 'ok'|'limit'|'cooldown', waitSeconds: number, remaining: number }}
 */
export function canPrint(nowMs = Date.now()) {
  const nowDate = new Date(nowMs);
  const settings = getSettings();
  const daily = getDailyState(nowDate);

  if (daily.limit > 0 && daily.remaining <= 0) {
    return {
      allowed: false,
      reason: 'limit',
      waitSeconds: 0,
      remaining: 0,
    };
  }

  const usage = loadUsageRecord(nowDate);
  if (settings.cooldownSeconds > 0 && usage.lastPrintAt > 0) {
    const cooldownMs = settings.cooldownSeconds * 1000;
    const elapsedMs = nowMs - usage.lastPrintAt;
    if (elapsedMs < 0) {
      const backwardSkewMs = usage.lastPrintAt - nowMs;
      if (backwardSkewMs <= 5000) {
        return {
          allowed: false,
          reason: 'cooldown',
          waitSeconds: settings.cooldownSeconds,
          remaining: daily.remaining,
        };
      }
      // Major backward clock step (>5s): do not lock out indefinitely;
      // allow print so recordPrint() resets lastPrintAt to the current clock.
    } else if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      return {
        allowed: false,
        reason: 'cooldown',
        waitSeconds,
        remaining: daily.remaining,
      };
    }
  }

  return {
    allowed: true,
    reason: 'ok',
    waitSeconds: 0,
    remaining: daily.remaining,
  };
}

/**
 * Record a completed print, increment today's usage, and start cooldown timer.
 * @param {number} [lengthMm=0]
 */
export function recordPrint(lengthMm = 0) {
  const now = new Date();
  const usage = loadUsageRecord(now);
  usage.used += 1;
  usage.totalMm += Math.max(0, Number(lengthMm) || 0);
  usage.lastPrintAt = now.getTime();
  saveUsageRecord(usage);
  notifyListeners();
  return getDailyState(now);
}

/**
 * Grant bonus sticker tickets for today.
 * @param {number} [count=5]
 */
export function addBonusTickets(count = 5) {
  const add = Math.max(0, Math.floor(Number(count) || 0));
  const now = new Date();
  const usage = loadUsageRecord(now);
  usage.bonus += add;
  saveUsageRecord(usage);
  notifyListeners();
  return getDailyState(now);
}

/**
 * Reset today's usage counter, bonus tickets, and active cooldown.
 */
export function resetDailyUsage() {
  const now = new Date();
  saveUsageRecord({
    dateKey: getLocalDateKey(now),
    used: 0,
    bonus: 0,
    totalMm: 0,
    lastPrintAt: 0,
  });
  notifyListeners();
  return getDailyState(now);
}

/**
 * Generate a kid-proof multiplication challenge for the parent gate (factors 4..9).
 * @returns {{ a: number, b: number, prompt: string, answer: number }}
 */
export function generateMathChallenge() {
  const min = 4;
  const max = 9;
  const a = min + Math.floor(Math.random() * (max - min + 1));
  const b = min + Math.floor(Math.random() * (max - min + 1));
  return {
    a,
    b,
    prompt: `${a} × ${b} = ?`,
    answer: a * b,
  };
}

/**
 * Verify a user's answer against a generated math challenge.
 * @param {{ answer: number }} challenge
 * @param {string|number} userInput
 * @returns {boolean}
 */
export function verifyMathChallenge(challenge, userInput) {
  if (!challenge || !Number.isFinite(challenge.answer)) {
    return false;
  }
  const cleaned = String(userInput ?? '').trim();
  if (!/^\d+$/.test(cleaned)) {
    return false;
  }
  return Number(cleaned) === challenge.answer;
}

/**
 * Subscribe to guardrail setting or ticket/cooldown state updates.
 * @param {(state: Object) => void} listener
 * @returns {() => void} unsubscribe function
 */
export function subscribeGuardrails(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
