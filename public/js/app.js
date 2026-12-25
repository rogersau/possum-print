/**
 * Possum Print — Main Application Orchestrator
 * Wires the craft board shell, top bar, 5 kid creative modes,
 * shared sticker library, Sticker Box gallery, Thermal Preview modal,
 * Parent Gate & Settings drawer, and offline PWA Service Worker.
 */

import { BRAND } from './brand.js';
import {
  getSettings,
  updateSettings,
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
const stageEl = document.getElementById('stage');
const paperEl = document.getElementById('paper');
const canvasEl = document.getElementById('stage-canvas');
const overlayEl = document.getElementById('stage-overlay');
const trayEl = document.getElementById('tray');
const printBtn = document.getElementById('print-btn');
const modeNavEl = document.getElementById('mode-nav');
const toastEl = document.getElementById('toast');

const previewDialogEl = document.getElementById('preview-dialog');
const libraryDialogEl = document.getElementById('library-dialog');
const boxDialogEl = document.getElementById('box-dialog');
const gateDialogEl = document.getElementById('gate-dialog');
const parentDialogEl = document.getElementById('parent-dialog');
const zoomDialogEl = document.getElementById('zoom-dialog');
const toolsDialogEl = document.getElementById('tools-dialog');

// Dynamic brand title & metadata
document.title = BRAND.name;

// ============================================================================
// Toast Notifications (Polite status region, supports optional Undo action)
// ============================================================================
let toastTimer = null;

/**
 * Show a polite toast message (optionally with an Undo action button).
 * @param {string} message
 * @param {{ actionLabel?: string, onAction?: () => void, durationMs?: number }} [options]
 */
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

  // Trigger visible transition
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
// Stage Paper Fit (Astra exact formula via ResizeObserver)
// ============================================================================
function fitPaper() {
  if (!stageEl || !paperEl || !canvasEl) return;

  const cs = getComputedStyle(stageEl);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const tearSpace = 14; // top + bottom 5px serrated teeth + subtle drop-shadow clearance

  const availW = Math.max(80, stageEl.clientWidth - padX);
  const availH = Math.max(80, stageEl.clientHeight - padY - tearSpace);

  const W = Math.max(1, canvasEl.width || 384);
  const H = Math.max(1, canvasEl.height || 400);

  const targetW = Math.min(384, availW, (availH * W) / H);
  const targetH = (targetW * H) / W;

  paperEl.style.width = `${Math.round(targetW * 100) / 100}px`;
  paperEl.style.height = `${Math.round(targetH * 100) / 100}px`;
  paperEl.style.setProperty('--paper-rows', String(H));
}

const stageResizeObserver = new ResizeObserver(() => fitPaper());
stageResizeObserver.observe(stageEl);
window.addEventListener('resize', fitPaper);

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
});

let activeModeId = 'doodle';
let activeMode = null;

function getCurrentCanvasExport() {
  if (!activeMode) return null;
  if (activeMode.isEmpty()) return null;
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
    // Load saved thermal PNG into an offscreen canvas and open normal preview modal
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

// Ultra-short screen (<460px height) collapsed tools sheet
function openCompactToolsSheet() {
  const settings = getSettings();
  const muted = !settings.soundEnabled;

  toolsDialogEl.innerHTML = `
    <header class="sheet__head">
      <h2 class="sheet__title" id="tools-title" tabindex="-1">${BRAND.name}</h2>
      <button type="button" class="btn btn--icon btn--flat" data-action="close-tools" aria-label="Close menu">
        <span class="btn__face">${icon('close', 24)}</span>
      </button>
    </header>
    <div class="sheet__body">
      <div class="sheet__actions sheet__actions--stack">
        <button type="button" class="btn btn--full" data-action="compact-box">
          <span class="btn__face">${icon('box', 24)} <span>Sticker Box</span></span>
        </button>
        <button type="button" class="btn btn--full" data-action="compact-mute" aria-pressed="${muted ? 'true' : 'false'}">
          <span class="btn__face">${icon(muted ? 'sound-off' : 'sound-on', 24)} <span>${muted ? 'Sound Off' : 'Sound On'}</span></span>
        </button>
        <button type="button" class="btn btn--full btn--flat" data-action="compact-parent">
          <span class="btn__face">${icon('gear', 24)} <span>Grown-ups (Hold 3s)</span></span>
        </button>
      </div>
    </div>
  `;

  toolsDialogEl.querySelector('[data-action="close-tools"]')?.addEventListener('click', () => {
    playPop();
    toolsDialogEl.close();
  });
  toolsDialogEl.querySelector('[data-action="compact-box"]')?.addEventListener('click', () => {
    playPop();
    toolsDialogEl.close();
    stickerBox.open();
  });
  toolsDialogEl.querySelector('[data-action="compact-mute"]')?.addEventListener('click', () => {
    const next = !getSettings().soundEnabled;
    updateSettings({ soundEnabled: next });
    setSoundEnabled(next);
    if (next) playPop();
    topBar.update();
    openCompactToolsSheet();
  });

  // 3-second hold on parent button inside compact sheet
  const parentBtn = toolsDialogEl.querySelector('[data-action="compact-parent"]');
  if (parentBtn) {
    let holdTimer = null;
    const startHold = () => {
      holdTimer = setTimeout(() => {
        holdTimer = null;
        toolsDialogEl.close();
        parentControls.openGate();
      }, 3000);
    };
    const cancelHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };
    parentBtn.addEventListener('pointerdown', startHold);
    parentBtn.addEventListener('pointerup', cancelHold);
    parentBtn.addEventListener('pointerleave', cancelHold);
    parentBtn.addEventListener('pointercancel', cancelHold);
  }

  if (!toolsDialogEl.open) {
    toolsDialogEl.showModal();
  }
  toolsDialogEl.querySelector('#tools-title')?.focus();
}

toolsDialogEl?.addEventListener('click', (e) => {
  if (e.target === toolsDialogEl) toolsDialogEl.close();
});

const topBar = createTopBar({
  container: topbarEl,
  onOpenBox: () => stickerBox.open(),
  onOpenParentGate: () => parentControls.openGate(),
  onOpenToolsSheet: openCompactToolsSheet,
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
            <span class="mode__icon" aria-hidden="true">${icon(m.iconName, 32)}</span>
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

  // Unmount old mode cleanly (stops camera tracks, preserves drafts)
  if (activeMode) {
    try {
      activeMode.unmount();
    } catch (err) {
      console.error('Error unmounting mode:', err);
    }
  }

  // Reset shared stage overlay & tray cleanly
  overlayEl.innerHTML = '';
  trayEl.innerHTML = '';
  paperEl.classList.remove('paper--pixelated');
  canvasEl.classList.remove('paper__canvas--pixelated');

  activeModeId = nextModeId;
  activeMode = modeInstances[nextModeId];

  const def = MODE_DEFS.find((m) => m.id === nextModeId) || MODE_DEFS[0];
  boardEl.dataset.mode = def.cssMode;
  trayEl.setAttribute('aria-label', def.trayLabel);

  renderModeNav();

  // Mount new mode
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
// Floating Action Bar PRINT Button (Ready / Empty / Cooldown / Nap Time)
// ============================================================================
let cooldownInterval = null;

function updatePrintAction() {
  if (!printBtn) return;

  const empty = activeMode ? activeMode.isEmpty() : true;
  const check = canPrint();
  const settings = getSettings();

  // Manage ticking interval during active cooldown
  if (check.reason === 'cooldown') {
    if (!cooldownInterval) {
      cooldownInterval = setInterval(() => {
        const latest = canPrint();
        updatePrintAction();
        topBar.update();
        if (latest.reason !== 'cooldown' && cooldownInterval) {
          clearInterval(cooldownInterval);
          cooldownInterval = null;
        }
      }, 250);
    }
  } else if (cooldownInterval) {
    clearInterval(cooldownInterval);
    cooldownInterval = null;
  }

  printBtn.disabled = empty;
  delete printBtn.dataset.state;

  if (empty) {
    printBtn.setAttribute('aria-label', 'Print sticker (add something to paper first)');
    printBtn.innerHTML = `
      <span class="btn__face">
        ${icon('printer', 32)}
        <span>PRINT</span>
      </span>
    `;
    return;
  }

  // Zero tickets takes precedence over cooldown (per Astra DESIGN.md)
  if (check.reason === 'limit') {
    printBtn.dataset.state = 'nap';
    printBtn.setAttribute('aria-label', 'Nap time — 0 prints left today. Tap to view or save.');
    printBtn.innerHTML = `
      <span class="btn__face">
        <span class="nap-mascot" aria-hidden="true">
          <img src="./assets/icons/mascot.svg" alt="" width="36" height="36">
          <span class="nap-mascot__zzz">${icon('moon', 14)} Zzz</span>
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

    printBtn.dataset.state = 'cooldown';
    printBtn.setAttribute('aria-label', `Wait ${secs} seconds before printing again. Tap to preview or save.`);
    printBtn.innerHTML = `
      <span class="btn__face">
        <span class="cooldown-ring" style="--cooldown-progress:${progress.toFixed(3)}" aria-hidden="true">
          <svg viewBox="0 0 44 44" width="44" height="44">
            <circle class="cooldown-ring__track" cx="22" cy="22" r="18" fill="none" stroke-width="4" pathLength="100"></circle>
            <circle class="cooldown-ring__arc" cx="22" cy="22" r="18" fill="none" stroke-width="4" pathLength="100"></circle>
          </svg>
          <span class="cooldown-ring__secs">${secs}</span>
        </span>
        <span>Wait ${secs}s</span>
      </span>
    `;
    return;
  }

  // Ready state
  printBtn.setAttribute('aria-label', 'Preview and print sticker');
  printBtn.innerHTML = `
    <span class="btn__face">
      ${icon('printer', 36)}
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

// Re-evaluate midnight rollover & limits whenever returning to the app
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

// Register offline Service Worker
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration skipped:', err.message);
    });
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
}

boot().catch((err) => {
  console.error('Possum Print boot error:', err);
  showToast('Something went wrong starting up. Try reloading!');
});
