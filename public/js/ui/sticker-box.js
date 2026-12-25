/**
 * Sticker Box Saved Gallery Modal (v2) for Possum Print
 *
 * Implements Astra's v2 Sticker Box `<dialog class="sheet sheet--box">`:
 * - Header "Sticker Box" + optional compact Mute toggle (<330px or hidden topbar mute) + quiet flat Close button
 * - Flat green "Save Current Sticker" (`.btn.btn--primary.btn--fill.btn--full`)
 * - 3-column grid of clean borderless white saved thumbnails (pixelated crisp art + explicit confirm-before-delete)
 * - Tapping a saved tile calls `onSelectSticker(sticker)` to open normal Thermal Preview
 * - Empty state with 112px possum mascot + friendly Patrick Hand note
 */

import { canvasToThermalCanvas } from '../imaging/dither.js';
import { T02_WIDTH_PX, mmToPx, pxToMm } from '../imaging/raster.js';
import { getSettings, updateSettings } from '../guardrails.js';
import { listSavedStickers, saveSticker, deleteSavedSticker } from '../storage.js';
import { setSoundEnabled, playPop, playStamp, playUndo, playError } from '../sound.js';
import { icon } from './icons.js';

/**
 * Normalize whatever `getCurrentCanvas()` returns into `{ canvas, mode, title, ditherMode, brightness, contrast }`.
 */
function resolveCurrentCanvasPayload(raw) {
  if (!raw) return null;
  if (typeof HTMLCanvasElement !== 'undefined' && raw instanceof HTMLCanvasElement) {
    return {
      canvas: raw,
      mode: 'doodle',
      title: 'My Sticker',
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
    };
  }
  const canvas = raw.canvas || raw.sourceCanvas || null;
  if (!canvas || !canvas.width || !canvas.height) return null;
  return {
    canvas,
    mode: raw.mode || raw.modeName || 'doodle',
    title: raw.title || 'My Sticker',
    ditherMode: raw.ditherMode || 'threshold',
    brightness: Number(raw.brightness) || 0,
    contrast: Number(raw.contrast) || 0,
  };
}

/**
 * Determine whether the Sticker Box header should include the compact Mute toggle
 * (when viewport is very narrow <330px or the top-bar mute button is hidden).
 */
function shouldShowHeaderMute() {
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 330) {
    return true;
  }
  if (typeof document !== 'undefined') {
    const topMute = document.querySelector('#topbar .btn--mute, .topbar .btn--mute');
    if (topMute) {
      if (topMute.hidden) return true;
      if (typeof getComputedStyle === 'function' && getComputedStyle(topMute).display === 'none') {
        return true;
      }
    }
  }
  return false;
}

/**
 * Create the Sticker Box modal controller.
 *
 * @param {Object} options
 * @param {HTMLDialogElement} options.dialogEl
 * @param {() => (HTMLCanvasElement | { canvas?: HTMLCanvasElement, sourceCanvas?: HTMLCanvasElement, mode?: string, modeName?: string, title?: string, ditherMode?: string, brightness?: number, contrast?: number } | null)} [options.getCurrentCanvas]
 * @param {(sticker: Object) => void} [options.onSelectSticker]
 * @param {(message: string) => void} [options.onToast]
 * @returns {{ open: () => void, close: () => void, refresh: () => void }}
 */
export function createStickerBox({
  dialogEl,
  getCurrentCanvas,
  onSelectSticker,
  onToast,
} = {}) {
  if (!dialogEl) {
    throw new Error('createStickerBox requires a dialogEl element');
  }

  dialogEl.classList.add('sheet', 'sheet--box');
  dialogEl.setAttribute('aria-labelledby', 'box-title');

  let openerEl = null;
  let pendingDeleteSticker = null;
  let statusRegionEl = null;

  function announce(text) {
    if (!statusRegionEl) return;
    statusRegionEl.textContent = '';
    requestAnimationFrame(() => {
      if (statusRegionEl) statusRegionEl.textContent = text;
    });
  }

  function restoreOpener() {
    if (openerEl && typeof openerEl.focus === 'function' && openerEl.isConnected) {
      openerEl.focus();
    }
    openerEl = null;
  }

  function close(shouldRestoreOpener = true) {
    pendingDeleteSticker = null;
    if (dialogEl.open) {
      dialogEl.close();
    }
    if (shouldRestoreOpener) {
      restoreOpener();
    }
  }

  // Escape / Android Back cancels pending delete first, then closes dialog
  dialogEl.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (pendingDeleteSticker) {
      pendingDeleteSticker = null;
      refresh();
      announce('Delete cancelled');
      return;
    }
    close(true);
  });

  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl) {
      if (pendingDeleteSticker) {
        pendingDeleteSticker = null;
        refresh();
        return;
      }
      close(true);
    }
  });

  function handleSaveCurrent() {
    const payload = resolveCurrentCanvasPayload(getCurrentCanvas?.());
    if (!payload) {
      playError();
      onToast?.('Make a sticker on the paper first!');
      announce('Nothing on the paper to save yet');
      return;
    }

    const settings = getSettings();
    const thermalCanvas = canvasToThermalCanvas(payload.canvas, {
      mode: payload.ditherMode,
      brightness: payload.brightness,
      contrast: payload.contrast,
      targetWidth: T02_WIDTH_PX,
      maxHeightPx: mmToPx(settings.maxLengthMm),
    });

    const dataUrl = thermalCanvas.toDataURL('image/png');
    const saved = saveSticker({
      dataUrl,
      mode: payload.mode,
      title: payload.title,
      widthPx: thermalCanvas.width,
      heightPx: thermalCanvas.height,
    });

    if (!saved) {
      playError();
      onToast?.('Sticker Box is full — delete an old sticker to make room.');
      announce('Could not save sticker because storage is full');
      return;
    }

    pendingDeleteSticker = null;
    playStamp();
    refresh();
    onToast?.('Saved to Sticker Box!');
    announce('Saved current sticker to Sticker Box');
  }

  function refresh() {
    const stickers = listSavedStickers();

    if (pendingDeleteSticker && !stickers.some((s) => s.id === pendingDeleteSticker.id)) {
      pendingDeleteSticker = null;
    }

    dialogEl.innerHTML = '';

    statusRegionEl = document.createElement('div');
    statusRegionEl.className = 'sr-only';
    statusRegionEl.setAttribute('role', 'status');
    statusRegionEl.setAttribute('aria-live', 'polite');

    // --- Header ---
    const head = document.createElement('header');
    head.className = 'sheet__head';

    const title = document.createElement('h2');
    title.id = 'box-title';
    title.className = 'sheet__title';
    title.tabIndex = -1;
    title.textContent = 'Sticker Box';

    const headControls = document.createElement('div');
    headControls.className = 'sheet__head-meta';

    // Optional quiet Mute toggle on very narrow screens (<330px) or when top-bar mute is hidden
    if (shouldShowHeaderMute()) {
      const settings = getSettings();
      const muted = !settings.soundEnabled;
      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'btn btn--icon btn--mute';
      muteBtn.dataset.action = 'toggle-mute';
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.setAttribute(
        'aria-label',
        muted ? 'Sound muted — tap to turn on' : 'Sound on — tap to mute'
      );
      muteBtn.innerHTML = `<span class="btn__face">${icon(muted ? 'sound-off' : 'sound-on', 24)}</span>`;
      muteBtn.addEventListener('click', () => {
        const nextSound = !getSettings().soundEnabled;
        setSoundEnabled(nextSound);
        updateSettings({ soundEnabled: nextSound });
        if (nextSound) playPop();
        const nextMuted = !nextSound;
        muteBtn.setAttribute('aria-pressed', String(nextMuted));
        muteBtn.setAttribute(
          'aria-label',
          nextMuted ? 'Sound muted — tap to turn on' : 'Sound on — tap to mute'
        );
        muteBtn.innerHTML = `<span class="btn__face">${icon(nextMuted ? 'sound-off' : 'sound-on', 24)}</span>`;
        onToast?.(nextSound ? 'Sounds on' : 'Sounds muted');
        announce(nextSound ? 'Sounds on' : 'Sounds muted');
      });
      headControls.appendChild(muteBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn--icon';
    closeBtn.dataset.action = 'close-box';
    closeBtn.setAttribute('aria-label', 'Close Sticker Box');
    closeBtn.innerHTML = `<span class="btn__face">${icon('close', 24)}</span>`;
    closeBtn.addEventListener('click', () => {
      playPop();
      close(true);
    });

    headControls.appendChild(closeBtn);
    head.append(title, headControls);

    // --- Scrollable Body ---
    const body = document.createElement('div');
    body.className = 'sheet__body';

    // Top action: flat green Save Current Sticker
    const saveCurrentBtn = document.createElement('button');
    saveCurrentBtn.type = 'button';
    saveCurrentBtn.className = 'btn btn--primary btn--fill btn--full';
    saveCurrentBtn.dataset.action = 'save-current';
    saveCurrentBtn.innerHTML = `<span class="btn__face">${icon('save', 24)}<span>Save Current Sticker</span></span>`;
    saveCurrentBtn.addEventListener('click', handleSaveCurrent);
    body.appendChild(saveCurrentBtn);

    // Explicit delete confirmation banner (Cancel focused by default)
    if (pendingDeleteSticker) {
      const target = pendingDeleteSticker;
      const confirmBar = document.createElement('div');
      confirmBar.className = 'preview-alert preview-alert--danger';
      confirmBar.setAttribute('role', 'alertdialog');
      confirmBar.setAttribute('aria-label', `Confirm deleting ${target.title}`);
      confirmBar.style.flexDirection = 'column';
      confirmBar.style.alignItems = 'stretch';

      const msg = document.createElement('p');
      msg.textContent = `Delete "${target.title}" from your Sticker Box?`;

      const actions = document.createElement('div');
      actions.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn';
      cancelBtn.dataset.action = 'cancel-delete';
      cancelBtn.innerHTML = `<span class="btn__face">${icon('close', 20)}<span>Cancel</span></span>`;
      cancelBtn.addEventListener('click', () => {
        playPop();
        pendingDeleteSticker = null;
        refresh();
        announce('Delete cancelled');
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn--danger';
      deleteBtn.dataset.action = 'confirm-delete';
      deleteBtn.innerHTML = `<span class="btn__face">${icon('trash', 20)}<span>Delete</span></span>`;
      deleteBtn.addEventListener('click', () => {
        deleteSavedSticker(target.id);
        pendingDeleteSticker = null;
        playUndo();
        refresh();
        onToast?.('Sticker deleted.');
        announce('Sticker deleted');
      });

      actions.append(cancelBtn, deleteBtn);
      confirmBar.append(msg, actions);
      body.appendChild(confirmBar);

      requestAnimationFrame(() => {
        if (cancelBtn.isConnected) cancelBtn.focus();
      });
    }

    // Empty state or 3-column saved sticker grid
    if (stickers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';

      const mascotWrap = document.createElement('div');
      mascotWrap.className = 'empty-state__mascot';
      const mascot = document.createElement('img');
      mascot.src = './assets/icons/mascot.svg';
      mascot.alt = '';
      mascot.width = 112;
      mascot.height = 112;
      mascotWrap.appendChild(mascot);

      const note = document.createElement('p');
      note.className = 'empty-state__text';
      note.textContent = 'No saved stickers yet — print or save one to fill your box!';

      empty.append(mascotWrap, note);
      body.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'box-grid';

      for (const sticker of stickers) {
        const tile = document.createElement('div');
        tile.className = 'box-tile';
        tile.style.cssText = 'position:relative;display:flex;flex-direction:column;gap:4px;';

        const pickBtn = document.createElement('button');
        pickBtn.type = 'button';
        pickBtn.className = 'btn box-item';
        pickBtn.dataset.action = 'select-sticker';
        pickBtn.dataset.stickerId = sticker.id;
        pickBtn.setAttribute(
          'aria-label',
          `Open ${sticker.title} (${(sticker.heightPx / 80).toFixed(1)} cm, ${pxToMm(sticker.heightPx)} mm)`
        );

        const face = document.createElement('span');
        face.className = 'btn__face';

        const img = document.createElement('img');
        img.className = 'box-item__thumb';
        img.src = sticker.dataUrl;
        img.alt = '';
        img.style.imageRendering = 'pixelated';

        const meta = document.createElement('span');
        meta.className = 'box-item__meta';
        meta.textContent = `~${(sticker.heightPx / 80).toFixed(1)} cm`;

        face.append(img, meta);
        pickBtn.appendChild(face);
        pickBtn.addEventListener('click', () => {
          playPop();
          close(false);
          onSelectSticker?.(sticker);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn--icon box-tile__delete';
        delBtn.dataset.action = 'request-delete';
        delBtn.dataset.stickerId = sticker.id;
        delBtn.setAttribute('aria-label', `Delete ${sticker.title}`);
        delBtn.style.width = '100%';
        delBtn.innerHTML = `<span class="btn__face">${icon('trash', 22)}</span>`;
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          playPop();
          pendingDeleteSticker = sticker;
          refresh();
        });

        tile.append(pickBtn, delBtn);
        grid.appendChild(tile);
      }

      body.appendChild(grid);
    }

    dialogEl.append(statusRegionEl, head, body);
  }

  function open() {
    openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pendingDeleteSticker = null;
    refresh();

    if (!dialogEl.open) {
      dialogEl.showModal();
    }

    const heading = dialogEl.querySelector('#box-title');
    heading?.focus();
  }

  return {
    open,
    close: () => close(true),
    refresh,
  };
}
