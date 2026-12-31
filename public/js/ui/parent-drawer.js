/**
 * Parent Math Lock Gate & Grown-ups Settings Drawer for Possum Print
 *
 * Implements Astra's Grown-ups specification:
 * - Math Gate (`.sheet--gate`): fresh multiplication prompt, numeric input, gentle shake on wrong answer;
 *   settings stay completely unmounted until unlocked; closing drawer always relocks.
 * - Grown-ups Drawer (`.sheet--parent`): 6 groups in exact order:
 *   1. Daily Limit (+5 Bonus Tickets, midnight reset hint)
 *   2. Cooldown & Max Length (mm + row counts)
 *   3. Print Quality (Density 1-8 + Test Strip, Tear Feed Margin 16-96 dots + mm)
 *   4. Visible Modes (5 toggle switches, always keeps >= 1 enabled)
 *   5. Printer & Diagnostics (Model select defaulting to Phomemo T02 + Auto + Phomymo models, live BLE readout)
 *   6. Danger Zone (separate Clear Saved Stickers & Reset Settings with explicit 2nd confirm, Cancel focused)
 */

import { BRAND } from '../brand.js';
import { printerController } from '../printer/t02.js';
import { createTestStripCanvas, pxToMm } from '../imaging/raster.js';
import {
  getSettings,
  updateSettings,
  resetSettings,
  getDailyState,
  addBonusTickets,
  generateMathChallenge,
  verifyMathChallenge,
  subscribeGuardrails,
} from '../guardrails.js';
import { clearSavedStickers } from '../storage.js';
import { setSoundEnabled, playPop, playUnlock, playUndo, playError } from '../sound.js';
import { icon } from './icons.js';

const DAILY_LIMIT_CHOICES = Object.freeze([
  { value: 0, label: 'Off' },
  { value: 3, label: '3' },
  { value: 5, label: '5' },
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
]);

const COOLDOWN_CHOICES = Object.freeze([
  { value: 0, label: 'Off' },
  { value: 10, label: '10s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
]);

const MAX_LENGTH_CHOICES = Object.freeze([
  { value: 50, label: '50 mm', rows: 400 },
  { value: 75, label: '75 mm', rows: 600 },
  { value: 100, label: '100 mm', rows: 800 },
  { value: 130, label: '130 mm', rows: 1040 },
]);

const MODE_DEFINITIONS = Object.freeze([
  { key: 'doodle', label: 'Draw', iconName: 'draw' },
  { key: 'stickers', label: 'Stickers', iconName: 'stickers' },
  { key: 'photobooth', label: 'Camera', iconName: 'camera' },
  { key: 'badges', label: 'Badges', iconName: 'badges' },
  { key: 'activities', label: 'Play', iconName: 'play' },
]);

const FEED_MIN = 0;
const FEED_MAX = 240;
const FEED_STEP = 24;

/**
 * Create the Parent Math Gate & Grown-ups Settings Drawer controllers.
 *
 * @param {Object} options
 * @param {HTMLDialogElement} options.gateDialogEl
 * @param {HTMLDialogElement} options.drawerDialogEl
 * @param {(previewOptions: { sourceCanvas: HTMLCanvasElement, ditherMode: string, brightness: number, contrast: number, modeName: string, title: string, isTestStrip: boolean }) => void} [options.onOpenTestStrip]
 * @param {(settings: Object) => void} [options.onSettingsChanged]
 * @param {(scope: 'stickers'|'settings') => void} [options.onClearedData]
 * @param {(message: string) => void} [options.onToast]
 * @returns {{ openGate: () => void, openDrawer: () => void, closeAll: () => void }}
 */
export function createParentControls({
  gateDialogEl,
  drawerDialogEl,
  onOpenTestStrip,
  onSettingsChanged,
  onClearedData,
  onToast,
} = {}) {
  if (!gateDialogEl || !drawerDialogEl) {
    throw new Error('createParentControls requires both gateDialogEl and drawerDialogEl');
  }

  gateDialogEl.classList.add('sheet', 'sheet--gate');
  gateDialogEl.setAttribute('aria-labelledby', 'gate-title');

  drawerDialogEl.classList.add('sheet', 'sheet--parent');
  drawerDialogEl.setAttribute('aria-labelledby', 'parent-title');

  let openerEl = null;
  let currentChallenge = null;
  let isUnlocked = false;
  let pendingDangerAction = null; // null | 'clear-stickers' | 'reset-settings'
  let unsubPrinter = null;
  let unsubGuardrails = null;
  let drawerLiveEl = null;

  function announceDrawer(text) {
    if (!drawerLiveEl) return;
    drawerLiveEl.textContent = '';
    requestAnimationFrame(() => {
      if (drawerLiveEl) drawerLiveEl.textContent = text;
    });
  }

  function restoreOpener() {
    if (openerEl && typeof openerEl.focus === 'function' && openerEl.isConnected) {
      openerEl.focus();
    }
    openerEl = null;
  }

  function teardownDrawer() {
    isUnlocked = false;
    pendingDangerAction = null;
    if (unsubPrinter) {
      unsubPrinter();
      unsubPrinter = null;
    }
    if (unsubGuardrails) {
      unsubGuardrails();
      unsubGuardrails = null;
    }
    if (drawerDialogEl.open) {
      drawerDialogEl.close();
    }
    // Completely unmount settings DOM while locked
    drawerDialogEl.innerHTML = '';
    drawerLiveEl = null;
  }

  function closeGate(shouldRestoreOpener = true) {
    currentChallenge = null;
    if (gateDialogEl.open) {
      gateDialogEl.close();
    }
    gateDialogEl.innerHTML = '';
    if (shouldRestoreOpener) {
      restoreOpener();
    }
  }

  function closeDrawer(shouldRestoreOpener = true) {
    teardownDrawer();
    if (shouldRestoreOpener) {
      restoreOpener();
    }
  }

  function closeAll() {
    closeGate(false);
    closeDrawer(false);
    restoreOpener();
  }

  gateDialogEl.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeGate(true);
  });

  gateDialogEl.addEventListener('click', (e) => {
    if (e.target === gateDialogEl) {
      closeGate(true);
    }
  });

  drawerDialogEl.addEventListener('cancel', (e) => {
    e.preventDefault();
    // Never accept a destructive prompt on dismiss
    if (pendingDangerAction) {
      pendingDangerAction = null;
      renderDrawerContent();
      announceDrawer('Cancelled');
      return;
    }
    closeDrawer(true);
  });

  drawerDialogEl.addEventListener('click', (e) => {
    if (e.target === drawerDialogEl) {
      if (pendingDangerAction) {
        pendingDangerAction = null;
        renderDrawerContent();
        return;
      }
      closeDrawer(true);
    }
  });

  // =========================================================================
  // PART 1: MATH LOCK DIALOG (`.sheet--gate`)
  // =========================================================================

  function openGate() {
    teardownDrawer();

    openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    currentChallenge = generateMathChallenge();

    gateDialogEl.innerHTML = '';

    const liveRegion = document.createElement('div');
    liveRegion.className = 'sr-only';
    liveRegion.setAttribute('role', 'status');
    liveRegion.setAttribute('aria-live', 'polite');

    const head = document.createElement('header');
    head.className = 'sheet__head';

    const title = document.createElement('h2');
    title.id = 'gate-title';
    title.className = 'sheet__title';
    title.tabIndex = -1;
    title.textContent = 'Grown-ups Only';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn--icon';
    closeBtn.dataset.action = 'close-gate';
    closeBtn.setAttribute('aria-label', 'Cancel');
    closeBtn.innerHTML = `<span class="btn__face">${icon('close', 24)}</span>`;
    closeBtn.addEventListener('click', () => {
      playPop();
      closeGate(true);
    });

    head.append(title, closeBtn);

    const form = document.createElement('form');
    form.noValidate = true;
    form.style.cssText = 'display:flex;flex-direction:column;min-height:0;flex:1 1 auto;';

    const body = document.createElement('div');
    body.className = 'sheet__body';

    const card = document.createElement('div');
    card.className = 'gate-card';

    const hint = document.createElement('p');
    hint.className = 'gate-prompt';
    hint.textContent = 'Solve this quick multiplication problem to unlock Grown-ups settings:';

    const promptEl = document.createElement('p');
    promptEl.className = 'gate-question';
    promptEl.textContent = currentChallenge.prompt;

    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'gate-input';
    inputEl.setAttribute('inputmode', 'numeric');
    inputEl.setAttribute('pattern', '[0-9]*');
    inputEl.setAttribute('autocomplete', 'off');
    inputEl.setAttribute('autocorrect', 'off');
    inputEl.setAttribute('spellcheck', 'false');
    inputEl.setAttribute('aria-label', `Answer to ${currentChallenge.prompt}`);
    inputEl.placeholder = '?';

    const feedbackEl = document.createElement('p');
    feedbackEl.className = 'gate-error';
    feedbackEl.setAttribute('aria-live', 'polite');

    card.append(hint, promptEl, inputEl, feedbackEl);
    body.appendChild(card);

    const footer = document.createElement('footer');
    footer.className = 'sheet__actions sheet__actions--equal';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.dataset.action = 'cancel-gate';
    cancelBtn.innerHTML = `<span class="btn__face">${icon('close', 22)}<span>Cancel</span></span>`;
    cancelBtn.addEventListener('click', () => {
      playPop();
      closeGate(true);
    });

    const unlockBtn = document.createElement('button');
    unlockBtn.type = 'submit';
    unlockBtn.className = 'btn btn--primary btn--hero';
    unlockBtn.dataset.action = 'unlock-gate';
    unlockBtn.innerHTML = `<span class="btn__face">${icon('lock', 24)}<span>Unlock</span></span>`;

    footer.append(cancelBtn, unlockBtn);
    form.append(body, footer);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (verifyMathChallenge(currentChallenge, inputEl.value)) {
        playUnlock();
        isUnlocked = true;
        closeGate(false);
        openDrawer();
      } else {
        playError();
        inputEl.value = '';
        feedbackEl.textContent = 'Not quite — try again!';
        liveRegion.textContent = 'Incorrect answer, try again.';
        inputEl.classList.remove('gate-input--error');
        void inputEl.offsetWidth;
        inputEl.classList.add('gate-input--error');
        inputEl.focus();
      }
    });

    gateDialogEl.append(liveRegion, head, form);

    if (!gateDialogEl.open) {
      gateDialogEl.showModal();
    }
    title.focus();
  }

  // =========================================================================
  // PART 2: GROWN-UPS SETTINGS DRAWER (`.sheet--parent`)
  // =========================================================================

  function makeChipButton({ label, sublabel = '', selected, onClick, actionName }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--tool chip';
    if (actionName) btn.dataset.action = actionName;
    btn.setAttribute('aria-pressed', String(Boolean(selected)));

    const face = document.createElement('span');
    face.className = 'btn__face';

    const checkWrap = document.createElement('span');
    checkWrap.className = 'chip__check';
    checkWrap.innerHTML = icon('check', 18);
    face.appendChild(checkWrap);

    const textEl = document.createElement('span');
    textEl.textContent = sublabel ? `${label} (${sublabel})` : label;
    face.appendChild(textEl);

    btn.appendChild(face);
    btn.addEventListener('click', onClick);
    return btn;
  }

  function updateDiagnosticsDOM(diagEl) {
    if (!diagEl) return;
    const status = printerController.getStatus();

    const transportLabel =
      status.transportType === 'native-ble' ? 'Native Bluetooth' : 'Web Bluetooth';

    const connLabel = !status.available
      ? status.transportType === 'native-ble'
        ? 'Unavailable (Bluetooth disabled)'
        : 'Unavailable (No Web Bluetooth)'
      : status.connecting
        ? 'Connecting…'
        : status.connected
          ? `Connected${status.deviceName ? ` (${status.deviceName})` : ''}`
          : 'Disconnected';

    const batteryLabel =
      status.battery !== null && status.battery !== undefined && Number.isFinite(Number(status.battery))
        ? `${Math.max(0, Math.min(100, Math.round(Number(status.battery))))}%`
        : 'Unavailable';

    const firmwareLabel = status.firmware ? String(status.firmware) : 'Unavailable';

    const paperLabel =
      status.paper === 'ok'
        ? 'Loaded'
        : status.paper === 'out' || status.paper === 'empty'
          ? 'Empty / Out'
          : 'Unavailable';

    const coverLabel =
      status.cover === 'closed'
        ? 'Closed'
        : status.cover === 'open'
          ? 'Open'
          : 'Unavailable';

    const errorLabel = status.error ? String(status.error) : 'None';

    const rows = [
      ['Transport', transportLabel],
      ['Connection', connLabel],
      ['Battery', batteryLabel],
      ['Firmware', firmwareLabel],
      ['Paper', paperLabel],
      ['Cover', coverLabel],
      ['Last Error', errorLabel],
    ];

    // `<dt>` and `<dd>` are direct children of `.diag-list` (2-column CSS grid)
    diagEl.innerHTML = '';
    for (const [term, val] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = val;
      diagEl.append(dt, dd);
    }
  }

  function populatePrinterSelect(selectEl, currentModel) {
    const printers = printerController.getSupportedPrinters();
    selectEl.innerHTML = '';

    // 1. Default Phomemo T02 first
    const t02Def = printers.find((p) => p.id === 't02');
    const t02Opt = document.createElement('option');
    t02Opt.value = 't02';
    t02Opt.textContent = t02Def
      ? `Phomemo ${t02Def.name} — ${t02Def.description}`
      : 'Phomemo T02 — Mini sticker printer (48mm)';
    selectEl.appendChild(t02Opt);

    // 2. Auto-detect
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Auto-detect by Bluetooth name';
    selectEl.appendChild(autoOpt);

    // 3. All other Phomymo-supported printer definitions
    const others = printers.filter((p) => p.id !== 't02');
    if (others.length > 0) {
      const group = document.createElement('optgroup');
      group.label = 'Other Phomemo Printers';
      for (const def of others) {
        const opt = document.createElement('option');
        opt.value = def.id;
        opt.textContent = def.description ? `${def.name} — ${def.description}` : def.name;
        group.appendChild(opt);
      }
      selectEl.appendChild(group);
    }

    const hasCurrent = Array.from(selectEl.options).some((o) => o.value === currentModel);
    selectEl.value = hasCurrent ? currentModel : 't02';
  }

  function renderDrawerContent() {
    if (!isUnlocked) return;

    const settings = getSettings();
    const daily = getDailyState();
    const status = printerController.getStatus();

    const prevScrollTop = drawerDialogEl.querySelector('.sheet__body')?.scrollTop || 0;

    drawerDialogEl.innerHTML = '';

    drawerLiveEl = document.createElement('div');
    drawerLiveEl.className = 'sr-only';
    drawerLiveEl.setAttribute('role', 'status');
    drawerLiveEl.setAttribute('aria-live', 'polite');

    // --- Header ("Grown-ups" + Done button on right) ---
    const head = document.createElement('header');
    head.className = 'sheet__head';

    const title = document.createElement('h2');
    title.id = 'parent-title';
    title.className = 'sheet__title';
    title.tabIndex = -1;
    title.textContent = 'Grown-ups';

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--primary btn--fill';
    doneBtn.dataset.action = 'close-parent';
    doneBtn.innerHTML = `<span class="btn__face">${icon('check', 22)}<span>Done</span></span>`;
    doneBtn.addEventListener('click', () => {
      playPop();
      closeDrawer(true);
    });

    head.append(title, doneBtn);

    // --- Scrollable Single-Column Body ---
    const body = document.createElement('div');
    body.className = 'sheet__body';

    // =====================================================================
    // GROUP 1: Daily Limit
    // =====================================================================
    const g1 = document.createElement('section');
    g1.className = 'settings-group';

    const g1Label = document.createElement('h3');
    g1Label.className = 'settings-group__label';
    g1Label.textContent = 'Daily Sticker Limit';

    const limitChips = document.createElement('div');
    limitChips.className = 'chip-wrap chip-wrap--limits';
    limitChips.setAttribute('role', 'group');
    limitChips.setAttribute('aria-label', 'Daily sticker limit');

    for (const choice of DAILY_LIMIT_CHOICES) {
      limitChips.appendChild(
        makeChipButton({
          label: choice.label,
          selected: settings.dailyLimit === choice.value,
          actionName: 'set-daily-limit',
          onClick: () => {
            playPop();
            const next = updateSettings({ dailyLimit: choice.value });
            onSettingsChanged?.(next);
            announceDrawer(
              choice.value === 0 ? 'Daily limit turned off' : `Daily limit set to ${choice.value} prints`
            );
            renderDrawerContent();
          },
        })
      );
    }

    const statRow = document.createElement('div');
    statRow.className = 'settings-row';
    statRow.style.flexWrap = 'wrap';

    const remainingStat = document.createElement('span');
    remainingStat.className = 'settings-stat';
    if (daily.limit === 0) {
      remainingStat.textContent = `Unlimited today (${daily.used} printed)`;
    } else {
      const bonusNote = daily.bonus > 0 ? ` · +${daily.bonus} bonus` : '';
      remainingStat.textContent = `${daily.remaining} / ${daily.totalAllowance} left today${bonusNote}`;
    }
    statRow.appendChild(remainingStat);

    if (settings.dailyLimit > 0) {
      const bonusBtn = document.createElement('button');
      bonusBtn.type = 'button';
      bonusBtn.className = 'btn btn--tool';
      bonusBtn.dataset.action = 'add-bonus-tickets';
      bonusBtn.innerHTML = `<span class="btn__face">${icon('ticket', 22)}<span>+5 Bonus Tickets</span></span>`;
      bonusBtn.addEventListener('click', () => {
        playPop();
        addBonusTickets(5);
        onSettingsChanged?.(getSettings());
        onToast?.('+5 bonus tickets added!');
        announceDrawer('Added 5 bonus tickets');
        renderDrawerContent();
      });
      statRow.appendChild(bonusBtn);
    }

    const midnightHint = document.createElement('p');
    midnightHint.className = 'settings-group__hint';
    midnightHint.textContent = 'Resets at local midnight';

    g1.append(g1Label, limitChips, statRow, midnightHint);

    // =====================================================================
    // GROUP 2: Cooldown & Max Length
    // =====================================================================
    const g2 = document.createElement('section');
    g2.className = 'settings-group';

    const g2CoolLabel = document.createElement('h3');
    g2CoolLabel.className = 'settings-group__label';
    g2CoolLabel.textContent = 'Cooldown Between Prints';

    const coolChips = document.createElement('div');
    coolChips.className = 'chip-wrap';
    coolChips.setAttribute('role', 'group');
    coolChips.setAttribute('aria-label', 'Cooldown between prints');

    for (const choice of COOLDOWN_CHOICES) {
      coolChips.appendChild(
        makeChipButton({
          label: choice.label,
          selected: settings.cooldownSeconds === choice.value,
          actionName: 'set-cooldown',
          onClick: () => {
            playPop();
            const next = updateSettings({ cooldownSeconds: choice.value });
            onSettingsChanged?.(next);
            announceDrawer(
              choice.value === 0 ? 'Cooldown turned off' : `Cooldown set to ${choice.value} seconds`
            );
            renderDrawerContent();
          },
        })
      );
    }

    g2.append(g2CoolLabel, coolChips);

    if (!COOLDOWN_CHOICES.some((c) => c.value === settings.cooldownSeconds)) {
      const customCoolHint = document.createElement('p');
      customCoolHint.className = 'settings-group__hint';
      customCoolHint.textContent = `Current cooldown: ${settings.cooldownSeconds}s`;
      g2.appendChild(customCoolHint);
    }

    const g2LenLabel = document.createElement('h3');
    g2LenLabel.className = 'settings-group__label';
    g2LenLabel.style.marginTop = '8px';
    g2LenLabel.textContent = 'Max Sticker Length';

    const lenChips = document.createElement('div');
    lenChips.className = 'chip-wrap';
    lenChips.setAttribute('role', 'group');
    lenChips.setAttribute('aria-label', 'Max sticker length');

    for (const choice of MAX_LENGTH_CHOICES) {
      lenChips.appendChild(
        makeChipButton({
          label: choice.label,
          sublabel: `${choice.rows} rows`,
          selected: settings.maxLengthMm === choice.value,
          actionName: 'set-max-length',
          onClick: () => {
            playPop();
            const next = updateSettings({ maxLengthMm: choice.value });
            onSettingsChanged?.(next);
            announceDrawer(`Max sticker length set to ${choice.value} millimeters`);
            renderDrawerContent();
          },
        })
      );
    }

    g2.append(g2LenLabel, lenChips);

    // =====================================================================
    // GROUP 3: Print Quality (Density 1-8 + Test Strip, Tear Feed Margin)
    // =====================================================================
    const g3 = document.createElement('section');
    g3.className = 'settings-group';

    const g3Label = document.createElement('h3');
    g3Label.className = 'settings-group__label';
    g3Label.textContent = 'Print Quality';

    // Density slider 1-8
    const densityLabel = document.createElement('label');
    densityLabel.className = 'settings-group__hint';
    densityLabel.htmlFor = 'parent-density-slider';
    densityLabel.textContent = 'Darkness (Density 1–8)';

    const densityRow = document.createElement('div');
    densityRow.className = 'settings-row';

    const densitySlider = document.createElement('input');
    densitySlider.id = 'parent-density-slider';
    densitySlider.className = 'slider';
    densitySlider.type = 'range';
    densitySlider.min = '1';
    densitySlider.max = '8';
    densitySlider.step = '1';
    densitySlider.value = String(settings.density);

    const densityValueEl = document.createElement('span');
    densityValueEl.className = 'slider-value';
    densityValueEl.textContent = `${settings.density} / 8`;

    densitySlider.addEventListener('input', () => {
      const val = Number(densitySlider.value);
      densityValueEl.textContent = `${val} / 8`;
      const next = updateSettings({ density: val });
      onSettingsChanged?.(next);
    });

    densityRow.append(densitySlider, densityValueEl);

    const testStripBtn = document.createElement('button');
    testStripBtn.type = 'button';
    testStripBtn.className = 'btn btn--tool btn--full';
    testStripBtn.dataset.action = 'print-test-strip';
    testStripBtn.innerHTML = `<span class="btn__face">${icon('printer', 24)}<span>Print Test Strip</span></span>`;
    testStripBtn.addEventListener('click', () => {
      playPop();
      const latest = getSettings();
      const testCanvas = createTestStripCanvas(BRAND.name, latest.density);
      closeDrawer(false);
      onOpenTestStrip?.({
        sourceCanvas: testCanvas,
        ditherMode: 'threshold',
        brightness: 0,
        contrast: 0,
        modeName: 'calibration',
        title: 'Test Strip',
        isTestStrip: true,
      });
    });

    // Tear Feed Margin (16-96 dots, default 40, showing equivalent mm)
    const clampedFeed = Math.max(FEED_MIN, Math.min(FEED_MAX, settings.feedDots));

    const feedLabel = document.createElement('label');
    feedLabel.className = 'settings-group__hint';
    feedLabel.style.marginTop = '8px';
    feedLabel.htmlFor = 'parent-feed-slider';
    feedLabel.textContent = 'Tear Feed Margin';

    const feedRow = document.createElement('div');
    feedRow.className = 'settings-row';

    const feedSlider = document.createElement('input');
    feedSlider.id = 'parent-feed-slider';
    feedSlider.className = 'slider';
    feedSlider.type = 'range';
    feedSlider.min = String(FEED_MIN);
    feedSlider.max = String(FEED_MAX);
    feedSlider.step = String(FEED_STEP);
    feedSlider.value = String(clampedFeed);

    const formatFeedLabel = (dots) => {
      const lines = Math.round(dots / 24);
      const lineWord = lines === 1 ? 'line' : 'lines';
      return `${dots} dots (${pxToMm(dots).toFixed(1)} mm · ${lines} ${lineWord})`;
    };

    const feedValueEl = document.createElement('span');
    feedValueEl.className = 'slider-value';
    feedValueEl.style.minWidth = '140px';
    feedValueEl.textContent = formatFeedLabel(clampedFeed);

    const applyFeedValue = (raw) => {
      const nextVal = Math.max(FEED_MIN, Math.min(FEED_MAX, Math.round(raw)));
      feedSlider.value = String(nextVal);
      feedValueEl.textContent = formatFeedLabel(nextVal);
      const next = updateSettings({ feedDots: nextVal });
      onSettingsChanged?.(next);
    };

    const feedMinusBtn = document.createElement('button');
    feedMinusBtn.type = 'button';
    feedMinusBtn.className = 'btn btn--icon btn--tool';
    feedMinusBtn.setAttribute('aria-label', 'Decrease tear feed margin');
    feedMinusBtn.innerHTML = `<span class="btn__face">${icon('minus', 22)}</span>`;
    feedMinusBtn.addEventListener('click', () => {
      playPop();
      applyFeedValue(Number(feedSlider.value) - FEED_STEP);
    });

    const feedPlusBtn = document.createElement('button');
    feedPlusBtn.type = 'button';
    feedPlusBtn.className = 'btn btn--icon btn--tool';
    feedPlusBtn.setAttribute('aria-label', 'Increase tear feed margin');
    feedPlusBtn.innerHTML = `<span class="btn__face">${icon('plus', 22)}</span>`;
    feedPlusBtn.addEventListener('click', () => {
      playPop();
      applyFeedValue(Number(feedSlider.value) + FEED_STEP);
    });

    feedSlider.addEventListener('input', () => {
      applyFeedValue(Number(feedSlider.value));
    });

    feedRow.append(feedMinusBtn, feedSlider, feedPlusBtn);

    const feedReadoutRow = document.createElement('p');
    feedReadoutRow.className = 'settings-group__hint';
    feedReadoutRow.appendChild(feedValueEl);

    g3.append(g3Label, densityLabel, densityRow, testStripBtn, feedLabel, feedRow, feedReadoutRow);

    // =====================================================================
    // GROUP 4: Visible Modes (5 labeled switches, keep >= 1 enabled)
    // =====================================================================
    const g4 = document.createElement('section');
    g4.className = 'settings-group';

    const g4Label = document.createElement('h3');
    g4Label.className = 'settings-group__label';
    g4Label.textContent = 'Visible Modes';

    g4.appendChild(g4Label);

    const enabledCount = MODE_DEFINITIONS.filter((m) => settings.enabledModes[m.key] !== false).length;

    for (const modeDef of MODE_DEFINITIONS) {
      const isOn = settings.enabledModes[modeDef.key] !== false;
      const isLastEnabled = isOn && enabledCount <= 1;

      const row = document.createElement('div');
      row.className = 'switch-row';

      const labelEl = document.createElement('span');
      labelEl.id = `mode-switch-label-${modeDef.key}`;
      labelEl.className = 'switch-row__label';
      labelEl.innerHTML = icon(modeDef.iconName, 24);
      const textSpan = document.createElement('span');
      textSpan.textContent = modeDef.label;
      labelEl.appendChild(textSpan);

      const switchBtn = document.createElement('button');
      switchBtn.type = 'button';
      switchBtn.className = 'switch';
      switchBtn.setAttribute('role', 'switch');
      switchBtn.setAttribute('aria-checked', String(isOn));
      switchBtn.setAttribute('aria-labelledby', labelEl.id);
      switchBtn.dataset.action = 'toggle-mode';
      switchBtn.dataset.modeKey = modeDef.key;
      switchBtn.innerHTML = '<span class="switch__track"><span class="switch__thumb"></span></span>';

      switchBtn.addEventListener('click', () => {
        if (isLastEnabled) {
          playError();
          onToast?.('Keep at least one creative mode turned on!');
          announceDrawer('At least one mode must stay enabled');
          return;
        }
        playPop();
        const next = updateSettings({
          enabledModes: { [modeDef.key]: !isOn },
        });
        onSettingsChanged?.(next);
        announceDrawer(`${modeDef.label} ${!isOn ? 'enabled' : 'hidden'}`);
        renderDrawerContent();
      });

      row.append(labelEl, switchBtn);
      g4.appendChild(row);
    }

    // Photo Booth auto-save to Camera Roll toggle (default ON)
    const camRollRow = document.createElement('div');
    camRollRow.className = 'switch-row';
    camRollRow.style.marginTop = '8px';
    camRollRow.style.paddingTop = '10px';
    camRollRow.style.borderTop = 'var(--stroke-soft)';

    const camRollLabel = document.createElement('span');
    camRollLabel.id = 'save-photos-camera-roll-label';
    camRollLabel.className = 'switch-row__label';
    camRollLabel.innerHTML = icon('image', 24);
    const camRollText = document.createElement('span');
    camRollText.textContent = 'Save Photos to Camera Roll';
    camRollLabel.appendChild(camRollText);

    const camRollOn = settings.savePhotosToCameraRoll !== false;
    const camRollSwitch = document.createElement('button');
    camRollSwitch.type = 'button';
    camRollSwitch.className = 'switch';
    camRollSwitch.setAttribute('role', 'switch');
    camRollSwitch.setAttribute('aria-checked', String(camRollOn));
    camRollSwitch.setAttribute('aria-labelledby', camRollLabel.id);
    camRollSwitch.dataset.action = 'toggle-camera-roll-autosave';
    camRollSwitch.innerHTML = '<span class="switch__track"><span class="switch__thumb"></span></span>';
    camRollSwitch.addEventListener('click', () => {
      playPop();
      const next = updateSettings({ savePhotosToCameraRoll: !camRollOn });
      onSettingsChanged?.(next);
      announceDrawer(`Save photos to camera roll ${!camRollOn ? 'enabled' : 'disabled'}`);
      renderDrawerContent();
    });

    camRollRow.append(camRollLabel, camRollSwitch);

    const camRollHint = document.createElement('p');
    camRollHint.className = 'settings-group__hint';
    camRollHint.textContent =
      'Saves both the real color photo and the thermal print copy to your Camera Roll when taking photos in the app.';

    g4.append(camRollRow, camRollHint);

    // =====================================================================
    // GROUP 5: Printer & Diagnostics
    // =====================================================================
    const g5 = document.createElement('section');
    g5.className = 'settings-group';

    const g5Label = document.createElement('h3');
    g5Label.className = 'settings-group__label';
    g5Label.textContent = 'Printer & Diagnostics';

    const modelLabel = document.createElement('label');
    modelLabel.className = 'settings-group__hint';
    modelLabel.htmlFor = 'parent-printer-model';
    modelLabel.textContent = 'Printer Model';

    const modelSelect = document.createElement('select');
    modelSelect.id = 'parent-printer-model';
    modelSelect.className = 'select-control';
    populatePrinterSelect(modelSelect, settings.printerModel);

    modelSelect.addEventListener('change', () => {
      playPop();
      const next = updateSettings({ printerModel: modelSelect.value });
      onSettingsChanged?.(next);
      announceDrawer(
        `Printer model set to ${modelSelect.options[modelSelect.selectedIndex]?.textContent || modelSelect.value}`
      );
    });

    if (printerController.getSupportedPrinters().length === 0) {
      printerController.init().then(() => {
        if (isUnlocked && modelSelect.isConnected) {
          populatePrinterSelect(modelSelect, getSettings().printerModel);
        }
      });
    }

    const diagList = document.createElement('dl');
    diagList.className = 'diag-list';
    diagList.dataset.diagList = '';
    updateDiagnosticsDOM(diagList);

    const bleActions = document.createElement('div');
    bleActions.className = 'danger-actions';

    const reconnectBtn = document.createElement('button');
    reconnectBtn.type = 'button';
    reconnectBtn.className = 'btn btn--tool btn--full';
    reconnectBtn.dataset.action = 'ble-reconnect';
    reconnectBtn.disabled = !status.available || status.connecting || Boolean(status.printing);
    reconnectBtn.innerHTML =
      `<span class="btn__face">${icon('refresh', 22)}<span>${status.connected ? 'Refresh Status' : 'Reconnect'}</span></span>`;
    reconnectBtn.addEventListener('click', async () => {
      playPop();
      if (printerController.getStatus().printing) {
        onToast?.('Wait for printing to finish before refreshing status.');
        return;
      }
      try {
        if (printerController.isConnected()) {
          const ok = await printerController.refreshStatus();
          if (ok) {
            onToast?.('Refreshed printer diagnostics.');
          } else if (printerController.getStatus().printing) {
            onToast?.('Wait for printing to finish before refreshing status.');
          } else {
            onToast?.('Could not refresh printer status right now.');
          }
        } else {
          await printerController.connect({ showAllDevices: false });
          onToast?.('Printer connected!');
        }
      } catch (err) {
        const cancelled =
          err?.name === 'NotFoundError' || /cancel|chosen|selected/i.test(String(err?.message || ''));
        if (!cancelled) {
          onToast?.(err?.message || 'Bluetooth connection failed.');
        }
      } finally {
        if (isUnlocked) renderDrawerContent();
      }
    });

    const showAllBtBtn = document.createElement('button');
    showAllBtBtn.type = 'button';
    showAllBtBtn.className = 'btn btn--tool btn--full';
    showAllBtBtn.dataset.action = 'ble-show-all';
    showAllBtBtn.disabled = !status.available || status.connecting || Boolean(status.printing);
    showAllBtBtn.innerHTML =
      `<span class="btn__face">${icon('printer', 22)}<span>Show All Bluetooth Devices</span></span>`;
    showAllBtBtn.addEventListener('click', async () => {
      playPop();
      try {
        if (printerController.isConnected()) {
          await printerController.disconnect();
        }
        await printerController.connect({ showAllDevices: true });
        onToast?.('Printer connected!');
      } catch (err) {
        const cancelled =
          err?.name === 'NotFoundError' || /cancel|chosen|selected/i.test(String(err?.message || ''));
        if (!cancelled) {
          onToast?.(err?.message || 'Bluetooth connection failed.');
        }
      } finally {
        if (isUnlocked) renderDrawerContent();
      }
    });

    bleActions.append(reconnectBtn, showAllBtBtn);

    if (status.savedDevice) {
      const forgetBtn = document.createElement('button');
      forgetBtn.type = 'button';
      forgetBtn.className = 'btn btn--tool btn--full';
      forgetBtn.dataset.action = 'ble-forget-saved';
      const savedLabel = status.savedDevice.name ? ` (${status.savedDevice.name})` : '';
      forgetBtn.setAttribute('aria-label', `Forget saved printer${savedLabel}`);
      forgetBtn.innerHTML =
        `<span class="btn__face">${icon('printer-off', 22)}<span>Forget Saved Printer</span></span>`;
      forgetBtn.addEventListener('click', () => {
        playPop();
        printerController.clearSavedDevice();
        onToast?.('Forgot saved printer.');
        announceDrawer('Forgot saved printer');
        if (isUnlocked) renderDrawerContent();
      });
      bleActions.appendChild(forgetBtn);
    }

    g5.append(g5Label, modelLabel, modelSelect, diagList, bleActions);

    // =====================================================================
    // GROUP 6: Danger Zone (separate Clear Saved Stickers & Reset Settings, 2nd confirm w/ Cancel focused)
    // =====================================================================
    const g6 = document.createElement('section');
    g6.className = 'settings-group';

    const g6Label = document.createElement('h3');
    g6Label.className = 'settings-group__label';
    g6Label.textContent = 'Danger Zone';
    g6.appendChild(g6Label);

    if (pendingDangerAction) {
      const isClear = pendingDangerAction === 'clear-stickers';
      const confirmBox = document.createElement('div');
      confirmBox.className = 'preview-alert preview-alert--danger';
      confirmBox.setAttribute('role', 'alertdialog');
      confirmBox.setAttribute('aria-label', isClear ? 'Confirm clearing saved stickers' : 'Confirm resetting settings');
      confirmBox.style.flexDirection = 'column';
      confirmBox.style.alignItems = 'stretch';

      const confirmText = document.createElement('p');
      confirmText.textContent = isClear
        ? 'Delete every saved sticker from the Sticker Box on this device? This cannot be undone.'
        : 'Reset daily limit, cooldown, max length, darkness, tear margin, printer model, and visible modes back to defaults? Saved stickers will stay.';

      const confirmBtns = document.createElement('div');
      confirmBtns.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;';

      const cancelConfirmBtn = document.createElement('button');
      cancelConfirmBtn.type = 'button';
      cancelConfirmBtn.className = 'btn';
      cancelConfirmBtn.dataset.action = 'cancel-danger';
      cancelConfirmBtn.innerHTML = `<span class="btn__face">${icon('close', 20)}<span>Cancel</span></span>`;
      cancelConfirmBtn.addEventListener('click', () => {
        playPop();
        pendingDangerAction = null;
        renderDrawerContent();
      });

      const execConfirmBtn = document.createElement('button');
      execConfirmBtn.type = 'button';
      execConfirmBtn.className = 'btn btn--danger';
      execConfirmBtn.dataset.action = 'confirm-danger';
      execConfirmBtn.innerHTML =
        `<span class="btn__face">${icon(isClear ? 'trash' : 'refresh', 20)}<span class="btn__label">${isClear ? 'Clear Stickers' : 'Reset Settings'}</span></span>`;
      execConfirmBtn.addEventListener('click', () => {
        playUndo();
        if (isClear) {
          clearSavedStickers();
          pendingDangerAction = null;
          onClearedData?.('stickers');
          onToast?.('All saved stickers cleared.');
          announceDrawer('All saved stickers cleared');
        } else {
          const defaults = resetSettings();
          setSoundEnabled(defaults.soundEnabled);
          pendingDangerAction = null;
          onSettingsChanged?.(defaults);
          onClearedData?.('settings');
          onToast?.('Settings reset to defaults.');
          announceDrawer('Settings reset to defaults');
        }
        renderDrawerContent();
      });

      confirmBtns.append(cancelConfirmBtn, execConfirmBtn);
      confirmBox.append(confirmText, confirmBtns);
      g6.appendChild(confirmBox);

      // Focus Cancel by default on destructive confirmation
      requestAnimationFrame(() => {
        if (cancelConfirmBtn.isConnected) cancelConfirmBtn.focus();
      });
    } else {
      const dangerWrap = document.createElement('div');
      dangerWrap.className = 'danger-actions';

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn--danger-soft btn--full';
      clearBtn.dataset.action = 'request-clear-stickers';
      clearBtn.innerHTML = `<span class="btn__face">${icon('trash', 22)}<span>Clear Saved Stickers</span></span>`;
      clearBtn.addEventListener('click', () => {
        playPop();
        pendingDangerAction = 'clear-stickers';
        renderDrawerContent();
      });

      const clearHint = document.createElement('p');
      clearHint.className = 'settings-group__hint';
      clearHint.textContent = 'Removes all thumbnails saved in your Sticker Box.';

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn--danger-soft btn--full';
      resetBtn.dataset.action = 'request-reset-settings';
      resetBtn.innerHTML = `<span class="btn__face">${icon('refresh', 22)}<span>Reset Settings</span></span>`;
      resetBtn.addEventListener('click', () => {
        playPop();
        pendingDangerAction = 'reset-settings';
        renderDrawerContent();
      });

      const resetHint = document.createElement('p');
      resetHint.className = 'settings-group__hint';
      resetHint.textContent = 'Restores limits, darkness, printer model, and visible modes to defaults.';

      dangerWrap.append(clearBtn, clearHint, resetBtn, resetHint);
      g6.appendChild(dangerWrap);
    }

    body.append(g1, g2, g3, g4, g5, g6);
    drawerDialogEl.append(drawerLiveEl, head, body);

    if (prevScrollTop > 0) {
      body.scrollTop = prevScrollTop;
    }
  }

  function openDrawer() {
    if (!openerEl) {
      openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    isUnlocked = true;
    pendingDangerAction = null;

    renderDrawerContent();

    if (!drawerDialogEl.open) {
      drawerDialogEl.showModal();
    }

    const heading = drawerDialogEl.querySelector('#parent-title');
    heading?.focus();

    if (!unsubPrinter) {
      unsubPrinter = printerController.subscribe(() => {
        if (!isUnlocked) return;
        const diag = drawerDialogEl.querySelector('[data-diag-list]');
        if (diag) {
          updateDiagnosticsDOM(diag);
        }
        const liveStatus = printerController.getStatus();
        const reconnectEl = drawerDialogEl.querySelector('[data-action="ble-reconnect"]');
        if (reconnectEl) {
          reconnectEl.disabled = !liveStatus.available || liveStatus.connecting || Boolean(liveStatus.printing);
        }
        const showAllEl = drawerDialogEl.querySelector('[data-action="ble-show-all"]');
        if (showAllEl) {
          showAllEl.disabled = !liveStatus.available || liveStatus.connecting || Boolean(liveStatus.printing);
        }
        const hasForgetBtn = Boolean(drawerDialogEl.querySelector('[data-action="ble-forget-saved"]'));
        const hasSavedDevice = Boolean(liveStatus.savedDevice);
        if (
          hasForgetBtn !== hasSavedDevice &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'SELECT'
        ) {
          renderDrawerContent();
        }
      });
    }
    if (!unsubGuardrails) {
      unsubGuardrails = subscribeGuardrails(() => {
        if (
          isUnlocked &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'SELECT'
        ) {
          renderDrawerContent();
        }
      });
    }
  }

  return {
    openGate,
    openDrawer,
    closeAll,
  };
}
