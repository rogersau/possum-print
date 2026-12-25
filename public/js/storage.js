/**
 * Saved Sticker Box Gallery Storage
 *
 * Persists up to 16 recent/saved stickers in localStorage under storageKey('gallery'),
 * automatically pruning oldest entries when exceeding the cap or hitting storage quota.
 */

import { storageKey } from './brand.js';

const GALLERY_KEY = storageKey('gallery');
const MAX_SAVED_STICKERS = 16;

// In-memory fallback if localStorage is unavailable
let memoryGallery = null;

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `stk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function readRawGallery() {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(GALLERY_KEY);
    }
  } catch {
    // Fall through to memory fallback
  }
  return memoryGallery;
}

function writeRawGallery(serialized) {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(GALLERY_KEY, serialized);
    return;
  }
  memoryGallery = serialized;
}

function removeRawGallery() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(GALLERY_KEY);
    }
  } catch {
    // Ignore storage removal errors
  }
  memoryGallery = null;
}

function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

function normalizeEntry(entry) {
  return {
    id: typeof entry?.id === 'string' && entry.id.trim() ? entry.id.trim() : generateId(),
    dataUrl: typeof entry?.dataUrl === 'string' ? entry.dataUrl : '',
    mode: typeof entry?.mode === 'string' && entry.mode.trim() ? entry.mode.trim() : 'doodle',
    title: typeof entry?.title === 'string' && entry.title.trim() ? entry.title.trim() : 'My Sticker',
    createdAt: Number.isFinite(Number(entry?.createdAt)) ? Number(entry.createdAt) : Date.now(),
    widthPx: Math.max(1, Math.round(Number(entry?.widthPx) || 384)),
    heightPx: Math.max(1, Math.round(Number(entry?.heightPx) || 384)),
  };
}

function persistWithPruning(items) {
  const list = items.slice(0, MAX_SAVED_STICKERS);
  while (list.length > 0) {
    try {
      writeRawGallery(JSON.stringify(list));
      return true;
    } catch (err) {
      if (isQuotaError(err) && list.length > 1) {
        // Drop oldest entry (end of newest-first list) and retry
        list.pop();
        continue;
      }
      // Last-resort: try saving only the newest sticker or fail cleanly
      if (isQuotaError(err)) {
        return false;
      }
      console.error('Failed to persist sticker gallery:', err);
      return false;
    }
  }
  return false;
}

/**
 * List saved stickers sorted newest-first.
 * @returns {Array<{ id: string, dataUrl: string, mode: string, title: string, createdAt: number, widthPx: number, heightPx: number }>}
 */
export function listSavedStickers() {
  try {
    const raw = readRawGallery();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.dataUrl === 'string' && item.dataUrl.length > 0)
      .map(normalizeEntry)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_SAVED_STICKERS);
  } catch {
    return [];
  }
}

/**
 * Save a sticker entry to the Sticker Box (newest first, max 16, auto-prunes on overflow/quota).
 * @param {{ id?: string, dataUrl: string, mode?: string, title?: string, createdAt?: number, widthPx?: number, heightPx?: number }} entry
 */
export function saveSticker(entry) {
  if (!entry || typeof entry.dataUrl !== 'string' || !entry.dataUrl) {
    return null;
  }

  const normalized = normalizeEntry(entry);
  const existing = listSavedStickers().filter((item) => item.id !== normalized.id);
  const updated = [normalized, ...existing]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_SAVED_STICKERS);

  const ok = persistWithPruning(updated);
  return ok ? normalized : null;
}

/**
 * Delete a single saved sticker by id.
 * @param {string} id
 * @returns {boolean}
 */
export function deleteSavedSticker(id) {
  const existing = listSavedStickers();
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) {
    return false;
  }
  if (next.length === 0) {
    removeRawGallery();
    return true;
  }
  return persistWithPruning(next);
}

/**
 * Clear all saved stickers from the Sticker Box.
 * @returns {boolean}
 */
export function clearSavedStickers() {
  removeRawGallery();
  return true;
}
