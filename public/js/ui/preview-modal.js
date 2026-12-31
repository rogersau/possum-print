/**
 * Thermal Preview & Confirm Modal ("Ready?") for Possum Print
 *
 * Implements Astra's Confirm and Feed spec inside native `<dialog class="sheet sheet--preview">`:
 * - Freezes the exact 1-bit thermal bitmap immediately on open (zero pixel drift on print)
 * - Serrated `.paper` wrapper with pixelated rendering + 1:1 inspection toggle
 * - Live guardrail evaluation (zero-ticket Nap Time, ticking cooldown arc, midnight rollover)
 * - Demo mode (Save PNG primary), disconnected Connect action, paper/lid warnings
 * - Synchronous lock during printing, live `onProgress` bar, celebratory success, safe manual retry
 */

import { BRAND } from '../brand.js';
import { isNativeApp, saveOrSharePng, hapticNotify } from '../native/platform.js';
import { printerController } from '../printer/t02.js';
import { canvasToThermalCanvas } from '../imaging/dither.js';
import { T02_WIDTH_PX, mmToPx, pxToMm } from '../imaging/raster.js';
import { getSettings, getDailyState, canPrint, recordPrint, subscribeGuardrails } from '../guardrails.js';
import { saveSticker } from '../storage.js';
import { playPop, playPrintStart, playPrintDone, playError } from '../sound.js';
import { icon, sleepingMascotMarkup } from './icons.js';

function isPaperEmpty(status) {
  return status.paper === 'empty' || status.paper === 'out';
}

function isCoverOpen(status) {
  return status.cover === 'open';
}

function sanitizeFilenamePart(str) {
  const cleaned = String(str || 'sticker')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'sticker';
}

function buildStickerFilename(title) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `${BRAND.slug}-${sanitizeFilenamePart(title)}-${stamp}.png`;
}

function downloadCanvasPng(canvas, title, existingFilename = null) {
  const filename = existingFilename || buildStickerFilename(title);

  const triggerLink = (href, revokeAfter = false) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revokeAfter) {
      setTimeout(() => URL.revokeObjectURL(href), 2000);
    }
  };

  if (typeof canvas.toBlob === 'function') {
    canvas.toBlob((blob) => {
      if (!blob) {
        triggerLink(canvas.toDataURL('image/png'), false);
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerLink(url, true);
    }, 'image/png');
  } else {
    triggerLink(canvas.toDataURL('image/png'), false);
  }
}

/**
 * Create the Confirm and Feed Thermal Preview modal controller.
 *
 * @param {Object} options
 * @param {HTMLDialogElement} options.dialogEl
 * @param {(message: string) => void} [options.onToast]
 * @param {() => void} [options.onOpenParentGate]
 * @param {(saved: Object) => void} [options.onSavedToBox]
 * @returns {{ open: (opts: Object) => void, close: () => void }}
 */
export function createPreviewModal({
  dialogEl,
  onToast,
  onOpenParentGate,
  onSavedToBox,
  onPrinted,
} = {}) {
  if (!dialogEl) {
    throw new Error('createPreviewModal requires a dialogEl element');
  }

  dialogEl.classList.add('sheet', 'sheet--preview');
  dialogEl.setAttribute('aria-labelledby', 'preview-title');

  let isOpen = false;
  let phase = 'review'; // 'review' | 'printing' | 'success' | 'error'
  let isPrinting = false;
  let isConnecting = false;
  let isActualSize = false;
  let progressPercent = 0;
  let lastErrorMessage = '';
  let lastTickKey = '';
  let lastDailyKey = '';
  let renderedCooldown = false;
  let frozenCanvas = null;
  let sessionMeta = {
    modeName: 'doodle',
    title: 'My Sticker',
    isTestStrip: false,
  };
  let openerEl = null;
  let tickTimerId = 0;
  let unsubPrinter = null;
  let unsubGuardrails = null;
  let statusRegionEl = null;

  function announce(text) {
    if (!statusRegionEl) return;
    statusRegionEl.textContent = '';
    requestAnimationFrame(() => {
      if (statusRegionEl) statusRegionEl.textContent = text;
    });
  }

  function cleanupSubscriptions() {
    if (tickTimerId) {
      clearInterval(tickTimerId);
      tickTimerId = 0;
    }
    if (unsubPrinter) {
      unsubPrinter();
      unsubPrinter = null;
    }
    if (unsubGuardrails) {
      unsubGuardrails();
      unsubGuardrails = null;
    }
  }

  function restoreOpenerFocus() {
    if (openerEl && typeof openerEl.focus === 'function' && openerEl.isConnected) {
      openerEl.focus();
    }
    openerEl = null;
  }

  function close(force = false) {
    if (isPrinting && !force) return;
    isOpen = false;
    isPrinting = false;
    isConnecting = false;
    renderedCooldown = false;
    cleanupSubscriptions();
    if (dialogEl.open) {
      dialogEl.close();
    }
    restoreOpenerFocus();
  }

  // Prevent Escape / Android Back dismissal while sending BLE bytes
  dialogEl.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (isPrinting) return;
    close();
  });

  // Backdrop click closes unless printing
  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl && !isPrinting) {
      close();
    }
  });

  function createPaperPreviewNode(compact = false) {
    const wrap = document.createElement('div');
    wrap.className = 'preview-stage';
    if (isActualSize && !compact) {
      wrap.classList.add('preview-stage--actual');
      wrap.dataset.zoom = '1:1';
    }

    const paperEl = document.createElement('div');
    paperEl.className = 'paper paper--pixelated';
    if (frozenCanvas) {
      paperEl.style.setProperty('--paper-rows', String(frozenCanvas.height));
      frozenCanvas.className = 'paper__canvas paper__canvas--pixelated';
      frozenCanvas.style.imageRendering = 'pixelated';
      if (compact) {
        paperEl.style.maxWidth = '200px';
      } else {
        paperEl.style.maxWidth = '';
      }
      paperEl.appendChild(frozenCanvas);
    }

    wrap.appendChild(paperEl);
    return wrap;
  }

  async function handleSavePng() {
    if (!frozenCanvas) return;
    playPop();
    const filename = buildStickerFilename(sessionMeta.title);

    if (isNativeApp()) {
      try {
        const dataUrl = frozenCanvas.toDataURL('image/png');
        const result = await saveOrSharePng(dataUrl, filename);
        if (result?.handled) {
          if (!result.cancelled) {
            onToast?.('Shared sticker!');
            announce('Shared sticker');
          }
          return;
        }
      } catch (err) {
        console.warn('Native sticker share failed, falling back to download:', err?.message || err);
      }
    }

    downloadCanvasPng(frozenCanvas, sessionMeta.title, filename);
    onToast?.('Saved PNG sticker!');
    announce('Saved PNG sticker');
  }

  async function handleConnectFromModal() {
    if (isConnecting || isPrinting) return;
    playPop();
    isConnecting = true;
    render();
    try {
      const ok = await printerController.connect();
      if (ok) {
        playPop();
        onToast?.('Printer connected!');
        announce('Printer connected');
      }
    } catch (err) {
      const cancelled =
        err?.name === 'NotFoundError' || /cancel|chosen|selected/i.test(String(err?.message || ''));
      if (!cancelled) {
        onToast?.(err?.message || 'Could not connect to printer.');
      }
    } finally {
      isConnecting = false;
      if (isOpen) render();
    }
  }

  async function handleRecheckFromModal() {
    playPop();
    if (printerController.getStatus().printing) {
      onToast?.('Wait for printing to finish before rechecking.');
      return;
    }
    try {
      if (printerController.isConnected()) {
        const ok = await printerController.refreshStatus();
        if (ok) {
          onToast?.('Checked printer status!');
        } else if (printerController.getStatus().printing) {
          onToast?.('Wait for printing to finish before rechecking.');
        } else {
          onToast?.('Could not check printer status right now.');
        }
      }
    } catch {
      onToast?.('Could not check printer status right now.');
    } finally {
      if (isOpen) render();
    }
  }

  async function handleConfirmPrint({ ignoreWarning = false } = {}) {
    // Synchronous re-check & lock before any async work
    if (isPrinting || !frozenCanvas) return;

    const settings = getSettings();
    const status = printerController.getStatus();
    const gate = canPrint();

    if (!sessionMeta.isTestStrip && !gate.allowed) {
      playError();
      render();
      return;
    }

    if (!status.available || !status.connected) {
      playError();
      render();
      return;
    }

    if (!ignoreWarning && (isCoverOpen(status) || isPaperEmpty(status))) {
      playError();
      render();
      return;
    }

    isPrinting = true;
    phase = 'printing';
    progressPercent = 0;
    lastErrorMessage = '';
    playPrintStart();
    render();
    announce('Printing sticker, 0 percent');

    try {
      // Send the EXACT frozen 1-bit thermalCanvas with ditherMode: 'threshold' for zero pixel drift
      await printerController.printCanvas(frozenCanvas, {
        ditherMode: 'threshold',
        brightness: 0,
        contrast: 0,
        density: settings.density,
        feed: settings.feedDots,
        maxHeightPx: frozenCanvas.height,
        printerModel: settings.printerModel,
        onProgress: (pct) => {
          progressPercent = Math.max(0, Math.min(100, Math.round(pct)));
          updatePrintingProgressDOM();
        },
      });

      if (!sessionMeta.isTestStrip) {
        recordPrint(pxToMm(frozenCanvas.height));
        try {
          const dataUrl = frozenCanvas.toDataURL('image/png');
          const saved = saveSticker({
            dataUrl,
            mode: sessionMeta.modeName || 'doodle',
            title: sessionMeta.title || 'My Sticker',
            widthPx: frozenCanvas.width,
            heightPx: frozenCanvas.height,
          });
          if (saved) {
            onSavedToBox?.(saved);
          }
        } catch (saveErr) {
          console.warn('Could not save printed sticker to Sticker Box:', saveErr);
        }
        try {
          onPrinted?.(frozenCanvas, { ...sessionMeta });
        } catch (printHookErr) {
          console.warn('onPrinted hook error:', printHookErr);
        }
      }

      isPrinting = false;
      phase = 'success';
      progressPercent = 100;
      playPrintDone();
      hapticNotify('SUCCESS');
      render();
      announce('Sticker printed! All done.');
    } catch (err) {
      isPrinting = false;
      phase = 'error';
      lastErrorMessage = err?.message || 'Bluetooth printing stopped. Check your printer and try again.';
      playError();
      render();
      announce(`Print failed: ${lastErrorMessage}`);
    }
  }

  function updatePrintingProgressDOM() {
    const bar = dialogEl.querySelector('[data-progress-bar]');
    const fill = dialogEl.querySelector('[data-progress-fill]');
    const label = dialogEl.querySelector('[data-progress-label]');
    if (bar) bar.setAttribute('aria-valuenow', String(progressPercent));
    if (fill) {
      fill.style.setProperty('--progress', String(progressPercent));
      fill.style.width = `${progressPercent}%`;
    }
    if (label) label.textContent = `${progressPercent}%`;
  }

  function updateCooldownInPlace(gate) {
    const ringEl = dialogEl.querySelector('.cooldown-ring');
    const secsEl = dialogEl.querySelector('.cooldown-ring__secs');
    const titleEl = dialogEl.querySelector('.preview-alert__title');
    const waitLabelEl = dialogEl.querySelector('[data-action="confirm-print"] [data-cooldown-label]');
    if (!ringEl || !secsEl || !titleEl || !waitLabelEl) {
      return false;
    }

    const settings = getSettings();
    const totalSec = Math.max(1, settings.cooldownSeconds);
    const secs = Math.max(1, Math.ceil(gate.waitSeconds || 1));
    const frac = Math.max(0, Math.min(1, (gate.waitSeconds || 0) / totalSec));

    ringEl.style.setProperty('--cooldown-progress', frac.toFixed(4));
    secsEl.textContent = `${secs}s`;
    titleEl.textContent = `Quick breather… ${secs}s`;
    waitLabelEl.textContent = `Wait ${secs}s`;
    return true;
  }

  function createPreviewToolsRow({ showZoom, showSave }) {
    if (!showZoom && !showSave) return null;

    const row = document.createElement('div');
    row.className = 'chip-wrap';
    row.style.justifyContent = 'center';

    if (showZoom) {
      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'btn btn--tool';
      zoomBtn.dataset.action = 'toggle-zoom';
      zoomBtn.setAttribute('aria-pressed', String(isActualSize));
      zoomBtn.setAttribute('aria-label', isActualSize ? 'Fit preview to screen' : 'Inspect at 1 to 1 actual pixels');
      zoomBtn.innerHTML = `<span class="btn__face">${icon('zoom', 20)}<span>1:1</span></span>`;
      zoomBtn.addEventListener('click', () => {
        playPop();
        isActualSize = !isActualSize;
        render();
      });
      row.appendChild(zoomBtn);
    }

    if (showSave) {
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn--tool';
      saveBtn.dataset.action = 'save-png';
      saveBtn.setAttribute('aria-label', 'Save PNG');
      saveBtn.innerHTML = `<span class="btn__face">${icon('download', 20)}<span>Save PNG</span></span>`;
      saveBtn.addEventListener('click', handleSavePng);
      row.appendChild(saveBtn);
    }

    return row;
  }

  function render() {
    if (!isOpen || !frozenCanvas) return;

    const settings = getSettings();
    const status = printerController.getStatus();
    const daily = getDailyState();
    const gate = canPrint();
    const lengthCm = (frozenCanvas.height / 80).toFixed(1);
    lastTickKey = `${gate.reason}:${gate.waitSeconds}:${daily.dateKey}:${daily.remaining}`;
    lastDailyKey = `${daily.dateKey}:${daily.remaining}:${daily.limit}`;

    const zeroTickets = !sessionMeta.isTestStrip && !gate.allowed && gate.reason === 'limit';
    const inCooldown = !sessionMeta.isTestStrip && !gate.allowed && gate.reason === 'cooldown';
    const isDemo = !status.available;
    const isDisconnected = status.available && !status.connected;
    const coverOpen = status.connected && isCoverOpen(status);
    const paperEmpty = status.connected && isPaperEmpty(status);
    const hasWarning = coverOpen || paperEmpty;
    renderedCooldown = Boolean(phase === 'review' && !zeroTickets && !isDemo && inCooldown);

    dialogEl.innerHTML = '';

    statusRegionEl = document.createElement('div');
    statusRegionEl.className = 'sr-only';
    statusRegionEl.setAttribute('role', 'status');
    statusRegionEl.setAttribute('aria-live', 'polite');

    // --- Header ---
    const head = document.createElement('header');
    head.className = 'sheet__head';

    const titleEl = document.createElement('h2');
    titleEl.id = 'preview-title';
    titleEl.className = 'sheet__title';
    titleEl.tabIndex = -1;

    if (phase === 'printing') {
      titleEl.textContent = 'Printing…';
    } else if (phase === 'success') {
      titleEl.textContent = 'All done!';
    } else if (phase === 'error') {
      titleEl.textContent = 'Oops!';
    } else if (zeroTickets) {
      titleEl.textContent = 'Nap time';
    } else {
      titleEl.textContent = 'Ready?';
    }

    head.appendChild(titleEl);

    const headMeta = document.createElement('div');
    headMeta.className = 'sheet__head-meta';

    const sizePill = document.createElement('span');
    sizePill.className = 'size-pill';
    sizePill.textContent = `~${lengthCm} cm`;
    headMeta.appendChild(sizePill);

    head.appendChild(headMeta);

    // --- Body ---
    const body = document.createElement('div');
    body.className = 'sheet__body';

    // --- Footer (1:2 grid styled by `.sheet--preview .sheet__actions`) ---
    const footer = document.createElement('footer');
    footer.className = 'sheet__actions';

    // ====== PHASE: PRINTING ======
    if (phase === 'printing') {
      const feedWrap = document.createElement('div');
      feedWrap.className = 'feed-progress';
      feedWrap.innerHTML =
        '<div class="feed-printer" aria-hidden="true">' +
          '<div class="feed-printer__window"><div class="feed-printer__strip"></div></div>' +
          '<div class="feed-printer__slot"></div>' +
        '</div>';

      const track = document.createElement('div');
      track.className = 'progress-track';
      track.dataset.progressBar = '';
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', 'Printing progress');
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', '100');
      track.setAttribute('aria-valuenow', String(progressPercent));

      const fill = document.createElement('div');
      fill.className = 'progress-track__fill';
      fill.dataset.progressFill = '';
      fill.style.setProperty('--progress', String(progressPercent));
      fill.style.width = `${progressPercent}%`;
      track.appendChild(fill);

      const pctText = document.createElement('p');
      pctText.className = 'progress-label';
      pctText.dataset.progressLabel = '';
      pctText.textContent = `${progressPercent}%`;

      const hint = document.createElement('p');
      hint.className = 'sheet__status';
      hint.textContent = 'Sending your sticker to the printer…';

      feedWrap.append(track, pctText, hint);
      body.appendChild(feedWrap);

      const lockedBtn = document.createElement('button');
      lockedBtn.type = 'button';
      lockedBtn.className = 'btn btn--primary btn--large btn--full-row';
      lockedBtn.disabled = true;
      lockedBtn.innerHTML = `<span class="btn__face">${icon('printer', 28)}<span>Printing…</span></span>`;
      footer.appendChild(lockedBtn);

      dialogEl.append(statusRegionEl, head, body, footer);
      return;
    }

    // ====== PHASE: SUCCESS ======
    if (phase === 'success') {
      const doneWrap = document.createElement('div');
      doneWrap.className = 'preview-done';
      doneWrap.innerHTML =
        `<div class="preview-done__badge" aria-hidden="true">${icon('check', 36)}</div>` +
        `<h3 class="nap-view__title">Sticker printed!</h3>` +
        `<p class="nap-view__note">${sessionMeta.isTestStrip ? 'Check the test strip darkness and tear line.' : 'Saved to your Sticker Box too!'}</p>`;

      body.append(doneWrap, createPaperPreviewNode(true));

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn--tool';
      saveBtn.dataset.action = 'save-png';
      saveBtn.innerHTML = `<span class="btn__face">${icon('download', 20)}<span class="btn__label">Save PNG</span></span>`;
      saveBtn.addEventListener('click', handleSavePng);

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'btn btn--primary btn--hero btn--large';
      doneBtn.dataset.action = 'done-print';
      doneBtn.innerHTML = `<span class="btn__face">${icon('check', 28)}<span>Done</span></span>`;
      doneBtn.addEventListener('click', () => {
        playPop();
        close();
      });

      footer.append(saveBtn, doneBtn);
      dialogEl.append(statusRegionEl, head, body, footer);
      return;
    }

    // ====== PHASE: ERROR ======
    if (phase === 'error') {
      const errBox = document.createElement('div');
      errBox.className = 'preview-alert preview-alert--danger';
      errBox.setAttribute('role', 'alert');

      const errIcon = document.createElement('span');
      errIcon.innerHTML = icon('warning', 24);

      const errBody = document.createElement('div');
      errBody.className = 'preview-alert__body';

      const errTitle = document.createElement('strong');
      errTitle.className = 'preview-alert__title';
      errTitle.textContent = 'Could not finish printing';

      const errMsg = document.createElement('p');
      errMsg.textContent = lastErrorMessage;

      errBody.append(errTitle, errMsg);
      errBox.append(errIcon, errBody);
      body.append(errBox, createPaperPreviewNode(false));
      const errTools = createPreviewToolsRow({ showZoom: true, showSave: true });
      if (errTools) body.appendChild(errTools);

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn';
      backBtn.dataset.action = 'close-preview';
      backBtn.innerHTML = `<span class="btn__face">${icon('chevron-left', 22)}<span>Back</span></span>`;
      backBtn.addEventListener('click', () => {
        playPop();
        close();
      });

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn--primary btn--hero btn--large';
      retryBtn.dataset.action = 'retry-print';
      retryBtn.innerHTML = `<span class="btn__face">${icon('refresh', 28)}<span>Try Again</span></span>`;
      retryBtn.addEventListener('click', () => {
        if (!printerController.isConnected()) {
          handleConnectFromModal();
        } else {
          handleConfirmPrint();
        }
      });

      footer.append(backBtn, retryBtn);
      dialogEl.append(statusRegionEl, head, body, footer);
      return;
    }

    // ====== PHASE: REVIEW — ZERO TICKETS ("NAP TIME") ======
    if (zeroTickets) {
      const napView = document.createElement('div');
      napView.className = 'nap-view';
      napView.innerHTML = sleepingMascotMarkup(112);

      const napTitle = document.createElement('h3');
      napTitle.className = 'nap-view__title';
      napTitle.textContent = 'Printer is taking a nap!';

      const napNote = document.createElement('p');
      napNote.className = 'nap-view__note';
      napNote.textContent = 'Ask a grown-up for more tickets';

      const unlockLink = document.createElement('button');
      unlockLink.type = 'button';
      unlockLink.className = 'btn';
      unlockLink.dataset.action = 'open-parent-gate';
      unlockLink.innerHTML = `<span class="btn__face">${icon('lock', 20)}<span>Grown-up unlock</span></span>`;
      unlockLink.addEventListener('click', () => {
        playPop();
        close();
        onOpenParentGate?.();
      });

      napView.append(napTitle, napNote, unlockLink);
      body.append(napView, createPaperPreviewNode(true));

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn';
      backBtn.dataset.action = 'close-preview';
      backBtn.innerHTML = `<span class="btn__face">${icon('chevron-left', 22)}<span>Back</span></span>`;
      backBtn.addEventListener('click', () => {
        playPop();
        close();
      });

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn--primary btn--hero btn--large';
      saveBtn.dataset.action = 'save-png';
      saveBtn.innerHTML = `<span class="btn__face">${icon('download', 28)}<span>Save PNG</span></span>`;
      saveBtn.addEventListener('click', handleSavePng);

      footer.append(backBtn, saveBtn);
      dialogEl.append(statusRegionEl, head, body, footer);
      return;
    }

    // ====== PHASE: REVIEW — STANDARD PREVIEW ======
    body.appendChild(createPaperPreviewNode(false));
    const reviewTools = createPreviewToolsRow({ showZoom: true, showSave: !isDemo });
    if (reviewTools) body.appendChild(reviewTools);

    if (isDemo) {
      const demoNote = document.createElement('p');
      demoNote.className = 'sheet__status';
      demoNote.textContent = isNativeApp()
        ? `Bluetooth is currently unavailable on this device. You can still save or share this exact ${frozenCanvas.width}px thermal PNG.`
        : `Demo mode: save this exact ${frozenCanvas.width}px thermal PNG now, or open in Chrome to print on Bluetooth.`;
      body.appendChild(demoNote);
    } else if (inCooldown) {
      const totalSec = Math.max(1, settings.cooldownSeconds);
      const frac = Math.max(0, Math.min(1, gate.waitSeconds / totalSec));

      const coolRow = document.createElement('div');
      coolRow.className = 'preview-alert';
      coolRow.style.alignItems = 'center';
      coolRow.innerHTML =
        `<span class="cooldown-ring" style="--cooldown-progress:${frac.toFixed(4)};" aria-hidden="true">` +
          '<svg viewBox="0 0 44 44">' +
            '<circle class="cooldown-ring__track" cx="22" cy="22" r="19"/>' +
            '<circle class="cooldown-ring__arc" cx="22" cy="22" r="19" pathLength="100"/>' +
          '</svg>' +
          `<span class="cooldown-ring__secs">${gate.waitSeconds}s</span>` +
        '</span>' +
        '<div class="preview-alert__body">' +
          `<strong class="preview-alert__title">Quick breather… ${gate.waitSeconds}s</strong>` +
          '<span>Print unlocks automatically when the timer finishes.</span>' +
        '</div>';
      body.appendChild(coolRow);
    } else if (hasWarning) {
      const warnBox = document.createElement('div');
      warnBox.className = 'preview-alert';
      warnBox.setAttribute('role', 'alert');

      const warnIcons = document.createElement('span');
      warnIcons.style.cssText = 'display:inline-flex;gap:4px;flex:0 0 auto;';
      warnIcons.innerHTML = `${icon('warning', 22)}${icon(coverOpen ? 'lid' : 'paper', 22)}`;

      const warnBody = document.createElement('div');
      warnBody.className = 'preview-alert__body';
      warnBody.style.flex = '1 1 auto';

      const warnTitle = document.createElement('strong');
      warnTitle.className = 'preview-alert__title';
      warnTitle.textContent = coverOpen ? 'Close lid before printing' : 'Add paper before printing';

      const warnDetail = document.createElement('p');
      warnDetail.textContent = coverOpen
        ? 'The printer lid is open. Snap it closed, then tap Recheck.'
        : 'The paper roll looks empty. Load a roll, then tap Recheck.';

      warnBody.append(warnTitle, warnDetail);

      const recheckBtn = document.createElement('button');
      recheckBtn.type = 'button';
      recheckBtn.className = 'btn btn--tool';
      recheckBtn.dataset.action = 'recheck-printer';
      recheckBtn.disabled = Boolean(status.printing);
      recheckBtn.innerHTML = `<span class="btn__face">${icon('refresh', 20)}<span>Recheck</span></span>`;
      recheckBtn.addEventListener('click', handleRecheckFromModal);

      warnBox.append(warnIcons, warnBody, recheckBtn);
      body.appendChild(warnBox);
    } else if (isDisconnected) {
      const discNote = document.createElement('p');
      discNote.className = 'sheet__status';
      discNote.textContent = 'Connect your printer right here to print, or save as a PNG.';
      body.appendChild(discNote);
    }

    // --- 1:2 Footer: Back (56px) + Primary Action (64px) ---
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn';
    backBtn.dataset.action = 'close-preview';
    backBtn.innerHTML = `<span class="btn__face">${icon('chevron-left', 22)}<span>Back</span></span>`;
    backBtn.addEventListener('click', () => {
      playPop();
      close();
    });
    footer.appendChild(backBtn);

    if (isDemo) {
      const savePrimaryBtn = document.createElement('button');
      savePrimaryBtn.type = 'button';
      savePrimaryBtn.className = 'btn btn--primary btn--hero btn--large';
      savePrimaryBtn.dataset.action = 'save-png';
      savePrimaryBtn.innerHTML = `<span class="btn__face">${icon('download', 28)}<span>Save PNG</span></span>`;
      savePrimaryBtn.addEventListener('click', handleSavePng);
      footer.appendChild(savePrimaryBtn);
    } else if (inCooldown) {
      const waitBtn = document.createElement('button');
      waitBtn.type = 'button';
      waitBtn.className = 'btn btn--primary btn--large';
      waitBtn.disabled = true;
      waitBtn.dataset.action = 'confirm-print';
      waitBtn.innerHTML = `<span class="btn__face">${icon('clock', 26)}<span data-cooldown-label>Wait ${gate.waitSeconds}s</span></span>`;
      footer.appendChild(waitBtn);
    } else if (isDisconnected) {
      const connectBtn = document.createElement('button');
      connectBtn.type = 'button';
      connectBtn.className = 'btn btn--primary btn--fill btn--large';
      connectBtn.dataset.action = 'connect-printer';
      connectBtn.disabled = isConnecting || status.connecting;
      connectBtn.innerHTML =
        `<span class="btn__face">${icon('printer', 26)}<span>${isConnecting || status.connecting ? 'Connecting…' : 'Connect Printer'}</span></span>`;
      connectBtn.addEventListener('click', handleConnectFromModal);
      footer.appendChild(connectBtn);
    } else if (hasWarning) {
      const overrideBtn = document.createElement('button');
      overrideBtn.type = 'button';
      overrideBtn.className = 'btn btn--tool btn--large';
      overrideBtn.dataset.action = 'confirm-print-anyway';
      overrideBtn.innerHTML =
        `<span class="btn__face">${icon('printer', 24)}<span>Print Anyway</span></span>`;
      overrideBtn.addEventListener('click', () => handleConfirmPrint({ ignoreWarning: true }));
      footer.appendChild(overrideBtn);
    } else {
      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'btn btn--primary btn--hero btn--large';
      printBtn.dataset.action = 'confirm-print';
      printBtn.innerHTML = `<span class="btn__face">${icon('printer', 28)}<span>Print!</span></span>`;
      printBtn.addEventListener('click', () => handleConfirmPrint());
      footer.appendChild(printBtn);
    }

    dialogEl.append(statusRegionEl, head, body, footer);
  }

  /**
   * Open the preview modal and immediately freeze the exact 1-bit thermal bitmap.
   */
  function open({
    sourceCanvas,
    ditherMode = 'threshold',
    brightness = 0,
    contrast = 0,
    modeName = 'doodle',
    title = 'My Sticker',
    isTestStrip = false,
  } = {}) {
    if (!sourceCanvas) {
      onToast?.('Nothing to preview yet!');
      return;
    }

    cleanupSubscriptions();

    openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const settings = getSettings();
    const maxHeightPx = isTestStrip ? 320 : mmToPx(settings.maxLengthMm);
    const targetWidth =
      typeof printerController.getTargetWidthPx === 'function'
        ? printerController.getTargetWidthPx(settings.printerModel)
        : T02_WIDTH_PX;

    // Freeze the exact 1-bit thermal bitmap immediately (sent untouched to printer)
    frozenCanvas = canvasToThermalCanvas(sourceCanvas, {
      mode: ditherMode || 'threshold',
      brightness: Number(brightness) || 0,
      contrast: Number(contrast) || 0,
      targetWidth,
      maxHeightPx,
    });

    sessionMeta = {
      modeName: modeName || 'doodle',
      title: title || 'My Sticker',
      isTestStrip: Boolean(isTestStrip),
    };

    isOpen = true;
    phase = 'review';
    isPrinting = false;
    isConnecting = false;
    isActualSize = false;
    progressPercent = 0;
    lastErrorMessage = '';

    render();

    if (!dialogEl.open) {
      dialogEl.showModal();
    }

    const heading = dialogEl.querySelector('#preview-title');
    heading?.focus();

    unsubPrinter = printerController.subscribe(() => {
      if (isOpen && phase === 'review') render();
    });
    unsubGuardrails = subscribeGuardrails(() => {
      if (isOpen && phase === 'review') render();
    });
    tickTimerId = setInterval(() => {
      if (!isOpen || phase !== 'review') return;
      const daily = getDailyState();
      const gate = canPrint();
      const nextKey = `${gate.reason}:${gate.waitSeconds}:${daily.dateKey}:${daily.remaining}`;
      if (nextKey === lastTickKey) return;

      const nextDailyKey = `${daily.dateKey}:${daily.remaining}:${daily.limit}`;
      const canUpdateInPlace =
        renderedCooldown &&
        !sessionMeta.isTestStrip &&
        !gate.allowed &&
        gate.reason === 'cooldown' &&
        nextDailyKey === lastDailyKey;

      if (canUpdateInPlace && updateCooldownInPlace(gate)) {
        lastTickKey = nextKey;
        return;
      }

      render();
    }, 1000);
  }

  return {
    open,
    close: () => close(false),
  };
}
