/**
 * Possum Print — Main Application Orchestrator (v2 Simplified Studio)
 * Wires the 3-row craft board shell (60px header · paper-first workspace · 68px nav),
 * shared integrated PRINT button, lightweight picker sheet, 5 creative modes,
 * Sticker Box gallery, Thermal Preview modal, Parent Gate/Drawer, and offline SW.
 */

import { BRAND } from './brand.js';
import {
  isNativeApp,
  initNativeChrome,
  registerAndroidBackHandler,
} from './native/platform.js';
import {
  getSettings,
  getDailyState,
  canPrint,
  subscribeGuardrails,
} from './guardrails.js';
import { printerController } from './printer/t02.js';
import { setSoundEnabled, playPop, playError } from './sound.js';
import { icon } from './ui/icons.js';
import { createTopBar } from './ui/top-bar.js';
import { createPreviewModal } from './ui/preview-modal.js';
import { createParentControls } from './ui/parent-drawer.js';
import { createStickerBox } from './ui/sticker-box.js';
import { createStickerLibrary } from './ui/sticker-library.js';
import { createDoodleMode } from './modes/doodle.js';
import { createStickersMode } from './modes/stickers.js';
import { createPhotoboothMode } from './modes/photobooth.js';
import { createBadgesMode } from './modes/badges.js';
import { createActivitiesMode } from './modes/activities.js';

/**
 * Mode registry: maps internal guardrails/mode IDs to Astra CSS `data-mode` values.
 */
const MODE_DEFS = [
  { id: 'doodle', cssMode: 'draw', label: 'Draw', iconName: 'draw', trayLabel: 'Drawing tools' },
  { id: 'stickers', cssMode: 'stickers', label: 'Stickers', iconName: 'stickers', trayLabel: 'Sticker tools' },
  { id: 'photobooth', cssMode: 'photobooth', label: 'Camera', iconName: 'camera', trayLabel: 'Camera tools' },
  { id: 'badges', cssMode: 'badges', label: 'Badges', iconName: 'badges', trayLabel: 'Badge tools' },
  { id: 'activities', cssMode: 'play', label: 'Play', iconName: 'play', trayLabel: 'Activity tools' },
];

// DOM references
const boardEl = document.getElementById('board');
const topbarEl = document.getElementById('topbar');
const workspaceEl = document.getElementById('workspace');
const stageEl = document.getElementById('stage');
const paperEl = document.getElementById('paper');
const canvasEl = document.getElementById('stage-canvas');
const overlayEl = document.getElementById('stage-overlay');
const trayEl = document.getElementById('tray');
const printParkingEl = document.getElementById('print-parking');
const printBtn = document.getElementById('print-btn');
const modeNavEl = document.getElementById('mode-nav');
const toastEl = document.getElementById('toast');

const previewDialogEl = document.getElementById('preview-dialog');
const libraryDialogEl = document.getElementById('library-dialog');
const boxDialogEl = document.getElementById('box-dialog');
const gateDialogEl = document.getElementById('gate-dialog');
const parentDialogEl = document.getElementById('parent-dialog');
const zoomDialogEl = document.getElementById('zoom-dialog');
const pickerDialogEl = document.getElementById('picker-dialog');

// Dynamic brand title
document.title = BRAND.name;

// ============================================================================
// Toast Notifications (Polite status region, supports optional Undo action)
// ============================================================================
let toastTimer = null;

function showToast(message, options = {}) {
  if (!toastEl || !message) return;
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  toastEl.innerHTML = '';
  toastEl.classList.remove('toast--action', 'toast--visible');
  toastEl.dataset.visible = 'false';

  const textSpan = document.createElement('span');
  textSpan.className = 'toast__text';
  textSpan.textContent = message;
  toastEl.appendChild(textSpan);

  if (options && typeof options.onAction === 'function') {
    toastEl.classList.add('toast--action');
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast__btn';
    actionBtn.textContent = options.actionLabel || 'Undo';
    actionBtn.addEventListener('click', () => {
      hideToast();
      options.onAction();
    });
    toastEl.appendChild(actionBtn);
  }

  requestAnimationFrame(() => {
    toastEl.classList.add('toast--visible');
    toastEl.dataset.visible = 'true';
  });

  const duration = options?.durationMs ?? (options?.onAction ? 5200 : 2800);
  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (!toastEl) return;
  toastEl.classList.remove('toast--visible');
  toastEl.dataset.visible = 'false';
}

// ============================================================================
// Stage Paper Fit (Astra v2 Paper-First Formula via ResizeObserver)
// ============================================================================
function fitPaper() {
  if (!stageEl || !paperEl || !canvasEl) return;

  const cs = getComputedStyle(stageEl);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const tearSpace = 12; // 5px top + 5px bottom serrated teeth + clearance

  const availW = Math.max(80, stageEl.clientWidth - padX);
  const availH = Math.max(80, stageEl.clientHeight - padY - tearSpace);
  const usableH = Math.max(availH, boardEl?.clientHeight || window.innerHeight);

  const W = Math.max(1, canvasEl.width || 384);
  const H = Math.max(1, canvasEl.height || 400);

  // Target 50–60% of usable height when aspect permits; never stretch
  const targetW = Math.min(384, availW, (availH * W) / H, (0.6 * usableH * W) / H);
  const targetH = (targetW * H) / W;

  paperEl.style.width = `${Math.round(targetW * 100) / 100}px`;
  paperEl.style.height = `${Math.round(targetH * 100) / 100}px`;
  paperEl.style.setProperty('--paper-rows', String(H));
}

const stageResizeObserver = new ResizeObserver(() => fitPaper());
stageResizeObserver.observe(stageEl);
window.addEventListener('resize', fitPaper);

// ============================================================================
// Shared Lightweight Picker Sheet (`#picker-dialog`)
// Used by Draw More, Stickers Frame/Move, Camera Effects, Badges Frame/Font, Play Options
// ============================================================================
let pickerOpenerEl = null;
let pickerOnCloseCb = null;

function closePickerSheet() {
  if (pickerDialogEl && pickerDialogEl.open) {
    pickerDialogEl.close();
  }
}

function openPickerSheet({ title = 'Options', renderBody, onClose } = {}) {
  if (!pickerDialogEl) return;
  pickerOpenerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  pickerOnCloseCb = typeof onClose === 'function' ? onClose : null;

  pickerDialogEl.innerHTML = '';

  const head = document.createElement('header');
  head.className = 'sheet__head';
  const h2 = document.createElement('h2');
  h2.className = 'sheet__title';
  h2.id = 'picker-title';
  h2.tabIndex = -1;
  h2.textContent = title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn--icon';
  closeBtn.dataset.action = 'close-picker';
  closeBtn.setAttribute('aria-label', `Close ${title}`);
  closeBtn.innerHTML = `<span class="btn__face">${icon('close', 24)}</span>`;
  closeBtn.addEventListener('click', () => {
    playPop();
    closePickerSheet();
  });

  head.append(h2, closeBtn);

  const body = document.createElement('div');
  body.className = 'sheet__body';

  pickerDialogEl.append(head, body);

  if (typeof renderBody === 'function') {
    renderBody(body, closePickerSheet);
  }

  // Propagate current mode accent onto picker dialog so selected choices match active mode!
  const activeDef = MODE_DEFS.find((m) => m.id === activeModeId);
  if (activeDef) {
    pickerDialogEl.dataset.mode = activeDef.cssMode;
  }

  if (!pickerDialogEl.open) {
    pickerDialogEl.showModal();
  }
  h2.focus();
}

pickerDialogEl?.addEventListener('click', (e) => {
  if (e.target === pickerDialogEl) {
    closePickerSheet();
  }
});

pickerDialogEl?.addEventListener('close', () => {
  const cb = pickerOnCloseCb;
  pickerOnCloseCb = null;
  if (cb) {
    try {
      cb();
    } catch (err) {
      console.error('Picker onClose error:', err);
    }
  }
  if (pickerOpenerEl && typeof pickerOpenerEl.focus === 'function' && document.contains(pickerOpenerEl)) {
    pickerOpenerEl.focus();
  }
  pickerOpenerEl = null;
});

// ============================================================================
// Tray State & Shared PRINT Button Management
// ============================================================================
let printHeroMode = true;

function parkPrintButton() {
  if (printBtn && printParkingEl && printBtn.parentNode !== printParkingEl) {
    printParkingEl.appendChild(printBtn);
  }
}

function setTrayState(state = 'two') {
  const valid = state === 'none' || state === 'one' || state === 'two' || state === 'live' ? state : 'two';
  if (workspaceEl) {
    workspaceEl.dataset.tray = valid;
  }
  if (trayEl) {
    trayEl.hidden = valid === 'none';
  }
  if (valid === 'none' || valid === 'live') {
    parkPrintButton();
  }
  requestAnimationFrame(fitPaper);
}

function setPrintHero(isHero) {
  printHeroMode = Boolean(isHero);
  updatePrintAction();
}

// ============================================================================
// Shared Sheets & Chrome Controllers
// ============================================================================
const stickerLibrary = createStickerLibrary({ dialogEl: libraryDialogEl });

const previewModal = createPreviewModal({
  dialogEl: previewDialogEl,
  onToast: showToast,
  onOpenParentGate: () => parentControls.openGate(),
  onSavedToBox: () => {
    stickerBox.refresh();
    topBar.update();
  },
  onPrinted: (printedCanvas, meta) => {
    activeMode?.onPrinted?.(printedCanvas, meta);
  },
});

let activeModeId = 'doodle';
let activeMode = null;

function getCurrentCanvasExport() {
  if (!activeMode || activeMode.isEmpty()) return null;
  const exp = activeMode.getExport();
  if (!exp || !exp.canvas) return null;
  return {
    sourceCanvas: exp.canvas,
    canvas: exp.canvas,
    ditherMode: exp.ditherMode || 'threshold',
    brightness: exp.brightness || 0,
    contrast: exp.contrast || 0,
    modeName: activeMode.id,
    title: exp.title || 'Sticker',
  };
}

const stickerBox = createStickerBox({
  dialogEl: boxDialogEl,
  getCurrentCanvas: getCurrentCanvasExport,
  onSelectSticker: (sticker) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = sticker.widthPx || img.naturalWidth || 384;
      c.height = sticker.heightPx || img.naturalHeight || 400;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      previewModal.open({
        sourceCanvas: c,
        ditherMode: 'threshold',
        brightness: 0,
        contrast: 0,
        modeName: sticker.mode || 'box',
        title: sticker.title || 'Saved Sticker',
        isTestStrip: false,
      });
    };
    img.onerror = () => {
      playError();
      showToast('Could not open that saved sticker.');
    };
    img.src = sticker.dataUrl;
  },
  onToast: showToast,
});

const parentControls = createParentControls({
  gateDialogEl,
  drawerDialogEl: parentDialogEl,
  onOpenTestStrip: (payload) => {
    previewModal.open(payload);
  },
  onSettingsChanged: (settings) => {
    setSoundEnabled(settings.soundEnabled);
    renderModeNav();
    ensureActiveModeVisible(settings);
    activeMode?.onSettingsChanged?.(settings);
    topBar.update();
    updatePrintAction();
    fitPaper();
  },
  onClearedData: () => {
    stickerBox.refresh();
    topBar.update();
    updatePrintAction();
  },
  onToast: showToast,
});

const topBar = createTopBar({
  container: topbarEl,
  onOpenBox: () => stickerBox.open(),
  onOpenParentGate: () => parentControls.openGate(),
  onToast: showToast,
});

// ============================================================================
// Mode Registry & Routing
// ============================================================================
const sharedModeCtx = {
  stageEl,
  paperEl,
  canvasEl,
  overlayEl,
  trayEl,
  libraryDialogEl,
  zoomDialogEl,
  printBtn,
  setTrayState,
  setPrintHero,
  openPickerSheet,
  closePickerSheet,
  getSettings,
  onStateChange: () => {
    updatePrintAction();
  },
  onToast: showToast,
  openStickerLibrary: (onPick, opts) => stickerLibrary.open(onPick, opts),
  fitPaper,
};

const modeInstances = {
  doodle: createDoodleMode(sharedModeCtx),
  stickers: createStickersMode(sharedModeCtx),
  photobooth: createPhotoboothMode(sharedModeCtx),
  badges: createBadgesMode(sharedModeCtx),
  activities: createActivitiesMode(sharedModeCtx),
};

function getVisibleModeDefs(settings = getSettings()) {
  const enabled = settings.enabledModes || {};
  const list = MODE_DEFS.filter((m) => enabled[m.id] !== false);
  return list.length > 0 ? list : [MODE_DEFS[0]];
}

function renderModeNav() {
  const visible = getVisibleModeDefs();
  boardEl.style.setProperty('--mode-count', String(visible.length));
  modeNavEl.style.setProperty('--mode-count', String(visible.length));

  modeNavEl.innerHTML = visible
    .map((m) => {
      const current = m.id === activeModeId;
      return `
        <button
          type="button"
          class="btn mode"
          data-mode="${m.cssMode}"
          data-mode-id="${m.id}"
          ${current ? 'aria-current="page"' : ''}
        >
          <span class="btn__face">
            <span class="mode__icon" aria-hidden="true">${icon(m.iconName, 28)}</span>
            <span class="mode__label">${m.label}</span>
          </span>
        </button>
      `;
    })
    .join('');

  modeNavEl.querySelectorAll('.mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextId = btn.dataset.modeId;
      if (nextId && nextId !== activeModeId) {
        playPop();
        switchMode(nextId);
      }
    });
  });
}

function switchMode(nextModeId) {
  if (!modeInstances[nextModeId]) return;
  if (activeMode && activeMode.id === nextModeId) return;

  closePickerSheet();
  parkPrintButton();

  if (activeMode) {
    try {
      activeMode.unmount();
    } catch (err) {
      console.error('Error unmounting mode:', err);
    }
  }

  // Park again in case unmount touched tray DOM
  parkPrintButton();
  overlayEl.innerHTML = '';
  trayEl.innerHTML = '';
  paperEl.classList.remove('paper--pixelated');
  canvasEl.classList.remove('paper__canvas--pixelated');

  activeModeId = nextModeId;
  activeMode = modeInstances[nextModeId];
  printHeroMode = true;

  const def = MODE_DEFS.find((m) => m.id === nextModeId) || MODE_DEFS[0];
  boardEl.dataset.mode = def.cssMode;
  trayEl.setAttribute('aria-label', def.trayLabel);
  setTrayState('two');

  renderModeNav();

  activeMode.mount();
  fitPaper();
  updatePrintAction();
}

function ensureActiveModeVisible(settings) {
  const visible = getVisibleModeDefs(settings);
  if (!visible.some((m) => m.id === activeModeId)) {
    switchMode(visible[0].id);
  }
}

// ============================================================================
// Integrated Row-2 PRINT Button (Hero / Flat Green / Empty / Cooldown / Nap)
// ============================================================================
let cooldownInterval = null;

function updatePrintAction() {
  if (!printBtn) return;

  const empty = activeMode ? activeMode.isEmpty() : true;
  const check = canPrint();
  const settings = getSettings();

  if (check.reason === 'cooldown') {
    if (!cooldownInterval) {
      cooldownInterval = setInterval(() => {
        updatePrintAction();
        const latest = canPrint();
        if (latest.reason !== 'cooldown') {
          if (cooldownInterval) {
            clearInterval(cooldownInterval);
            cooldownInterval = null;
          }
          topBar.update();
        }
      }, 250);
    }
  } else if (cooldownInterval) {
    clearInterval(cooldownInterval);
    cooldownInterval = null;
  }

  if (empty) {
    const disabledReason = activeMode?.getDisabledPrintReason?.();
    printBtn.disabled = true;
    delete printBtn.dataset.state;
    printBtn.classList.remove('btn--hero', 'btn--fill', 'btn--primary');
    printBtn.setAttribute(
      'aria-label',
      disabledReason
        ? `Print disabled — ${disabledReason}`
        : 'Print sticker (add something to paper first)'
    );
    printBtn.innerHTML = `
      <span class="btn__face">
        ${icon('printer', 26)}
        <span>PRINT</span>
      </span>
    `;
    return;
  }

  // Zero tickets precedes cooldown
  if (check.reason === 'limit') {
    printBtn.disabled = false;
    printBtn.dataset.state = 'nap';
    printBtn.classList.remove('btn--hero', 'btn--fill', 'btn--primary');
    printBtn.setAttribute('aria-label', 'Nap time — 0 prints left today. Tap to view or save.');
    printBtn.innerHTML = `
      <span class="btn__face">
        <span class="nap-mascot" aria-hidden="true">
          <img src="./assets/icons/mascot.svg" alt="" width="32" height="32">
          ${icon('moon', 15)}
        </span>
        <span>Nap time</span>
      </span>
    `;
    return;
  }

  if (check.reason === 'cooldown') {
    const total = Math.max(1, settings.cooldownSeconds || 1);
    const secs = Math.max(1, Math.ceil(check.waitSeconds || 1));
    const progress = Math.max(0, Math.min(1, (check.waitSeconds || 0) / total));
    const cooldownLabel = `Wait ${secs} seconds before printing again. Tap to preview or save.`;

    printBtn.disabled = false;
    printBtn.classList.remove('btn--hero', 'btn--fill', 'btn--primary');

    if (printBtn.dataset.state === 'cooldown') {
      const ringEl = printBtn.querySelector('.cooldown-ring');
      const secsEl = printBtn.querySelector('.cooldown-ring__secs');
      if (ringEl && secsEl) {
        ringEl.style.setProperty('--cooldown-progress', progress.toFixed(3));
        const secsText = String(secs);
        if (secsEl.textContent !== secsText) {
          secsEl.textContent = secsText;
        }
        if (printBtn.getAttribute('aria-label') !== cooldownLabel) {
          printBtn.setAttribute('aria-label', cooldownLabel);
        }
        return;
      }
    }

    printBtn.dataset.state = 'cooldown';
    printBtn.setAttribute('aria-label', cooldownLabel);
    printBtn.innerHTML = `
      <span class="btn__face">
        <span class="cooldown-ring" style="--cooldown-progress:${progress.toFixed(3)}" aria-hidden="true">
          <svg viewBox="0 0 44 44" width="38" height="38">
            <circle class="cooldown-ring__track" cx="22" cy="22" r="18" fill="none" stroke-width="4" pathLength="100"></circle>
            <circle class="cooldown-ring__arc" cx="22" cy="22" r="18" fill="none" stroke-width="4" pathLength="100"></circle>
          </svg>
          <span class="cooldown-ring__secs">${secs}</span>
        </span>
        <span>Wait</span>
      </span>
    `;
    return;
  }

  // Ready state: raised hero by default, flat green when Play owns the hero slot
  printBtn.disabled = false;
  delete printBtn.dataset.state;
  printBtn.classList.remove('btn--hero', 'btn--fill', 'btn--primary');
  printBtn.classList.add('btn--primary', printHeroMode ? 'btn--hero' : 'btn--fill');
  printBtn.setAttribute('aria-label', 'Preview and print sticker');
  printBtn.innerHTML = `
    <span class="btn__face">
      ${icon('printer', 28)}
      <span>PRINT</span>
    </span>
  `;
}

printBtn.addEventListener('click', () => {
  if (!activeMode || activeMode.isEmpty()) return;
  const exp = activeMode.getExport();
  if (!exp || !exp.canvas) {
    playError();
    showToast('Nothing ready to print yet!');
    return;
  }
  playPop();
  previewModal.open({
    sourceCanvas: exp.canvas,
    ditherMode: exp.ditherMode || 'threshold',
    brightness: exp.brightness || 0,
    contrast: exp.contrast || 0,
    modeName: activeMode.id,
    title: exp.title || 'Sticker',
    isTestStrip: false,
  });
});

// ============================================================================
// Subscriptions, Midnight Refresh & Service Worker Registration
// ============================================================================
subscribeGuardrails(() => {
  topBar.update();
  updatePrintAction();
});

printerController.subscribe(() => {
  topBar.update();
});

let lastSeenDateKey = getDailyState().dateKey;
function checkDateRollover() {
  const currentKey = getDailyState().dateKey;
  if (currentKey !== lastSeenDateKey) {
    lastSeenDateKey = currentKey;
    topBar.update();
    updatePrintAction();
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    checkDateRollover();
    topBar.update();
    updatePrintAction();
    fitPaper();
  }
});

setInterval(checkDateRollover, 60_000);

if (
  !isNativeApp() &&
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration skipped:', err.message);
    });
  });
}

// ============================================================================
// Native Android Hardware Back Button Handler
// ============================================================================
if (isNativeApp()) {
  registerAndroidBackHandler(() => {
    // Never dismiss or exit while a BLE print job is actively streaming
    if (printerController.getStatus().printing) {
      return true;
    }

    const openDialogs = Array.from(document.querySelectorAll('dialog[open]'));
    if (openDialogs.length === 0) {
      if (topBar.handleBack?.()) return true;
      if (activeMode?.handleBack?.()) return true;
      return false; // Let Android minimize/exit normally
    }

    const activeDialog = document.activeElement?.closest?.('dialog[open]');
    const topDialog =
      activeDialog && openDialogs.includes(activeDialog)
        ? activeDialog
        : openDialogs[openDialogs.length - 1];

    const cancelEvent = new Event('cancel', { cancelable: true });
    const notPrevented = topDialog.dispatchEvent(cancelEvent);
    if (notPrevented && topDialog.open) {
      topDialog.close();
    }
    return true;
  });
}

// ============================================================================
// Boot Studio
// ============================================================================
async function boot() {
  const settings = getSettings();
  setSoundEnabled(settings.soundEnabled);

  await printerController.init();
  topBar.update();

  const visible = getVisibleModeDefs(settings);
  const startMode = visible.some((m) => m.id === 'doodle') ? 'doodle' : visible[0].id;
  switchMode(startMode);

  if (isNativeApp()) {
    initNativeChrome().catch((err) => {
      console.warn('Native chrome init skipped:', err?.message || err);
    });
    printerController.tryAutoReconnect().catch(() => {});
  }
}

boot().catch((err) => {
  console.error('Possum Print boot error:', err);
  if (isNativeApp()) {
    initNativeChrome().catch(() => {});
  }
  showToast('Something went wrong starting up. Try reloading!');
});
