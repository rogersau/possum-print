/**
 * Single 60px Top Bar Chrome (v2) for Possum Print
 *
 * Left to right:
 * 1. Brand mark (36px mascot + sr-only BRAND.name)
 * 2. Compact flat printer status pill (Connect / … / connected check + battery / warning / Demo)
 * 3. Passive ticket output (hidden when unlimited; gold ticket + count or moon + 0)
 * 4. Flexible spacer
 * 5. Quiet 56x56 Sticker Box icon button
 * 6. Quiet 56x56 Mute toggle button (speaker/slash icon only)
 * 7. Quiet 56x56 Parent Lock gear (3-second continuous press-and-hold clockwise ring)
 */

import { BRAND } from '../brand.js';
import { printerController } from '../printer/t02.js';
import { getSettings, updateSettings, getDailyState, subscribeGuardrails } from '../guardrails.js';
import { setSoundEnabled, playPop, playTick } from '../sound.js';
import { icon, batteryIcon } from './icons.js';

const HOLD_DURATION_MS = 3000;
const RING_RADIUS = 22;

function isPaperEmpty(status) {
  return status.paper === 'empty' || status.paper === 'out';
}

function isCoverOpen(status) {
  return status.cover === 'open';
}

function hasPrinterWarning(status) {
  return Boolean(status.connected && (isPaperEmpty(status) || isCoverOpen(status)));
}

function clampBattery(battery) {
  if (battery === null || battery === undefined || !Number.isFinite(Number(battery))) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(Number(battery))));
}

function isUserCancelledError(err) {
  if (!err) return false;
  return (
    err.name === 'NotFoundError' ||
    /cancel|chosen|selected/i.test(String(err.message || ''))
  );
}

/**
 * Create and mount the single-row 60px `.topbar` chrome inside `container`.
 *
 * @param {Object} options
 * @param {HTMLElement} options.container
 * @param {() => void} [options.onOpenBox]
 * @param {() => void} [options.onOpenParentGate]
 * @param {(message: string) => void} [options.onToast]
 * @returns {{ update: () => void, handleBack: () => boolean, destroy: () => void }}
 */
export function createTopBar({
  container,
  onOpenBox,
  onOpenParentGate,
  onToast,
} = {}) {
  if (!container) {
    throw new Error('createTopBar requires a container element');
  }

  container.classList.add('topbar');
  container.innerHTML = '';

  // Sync Web Audio mute state with persisted setting immediately
  const initialSettings = getSettings();
  setSoundEnabled(initialSettings.soundEnabled);

  // --- Single 60px Header Row ---
  const row = document.createElement('div');
  row.className = 'topbar__row';

  // 1. Brand mark (36px mascot + sr-only BRAND.name — no brand capsule)
  const brandMark = document.createElement('div');
  brandMark.className = 'brand-mark';

  const brandImg = document.createElement('img');
  brandImg.src = './assets/icons/mascot.svg';
  brandImg.alt = '';
  brandImg.width = 36;
  brandImg.height = 36;

  const brandNameEl = document.createElement('span');
  brandNameEl.className = 'sr-only';
  brandNameEl.dataset.brandName = '';
  brandNameEl.textContent = BRAND.name;

  brandMark.append(brandImg, brandNameEl);

  // 2. Compact flat printer status pill
  const printerBtn = document.createElement('button');
  printerBtn.type = 'button';
  printerBtn.className = 'btn printer';
  printerBtn.dataset.action = 'connect';
  printerBtn.dataset.state = 'disconnected';
  const printerFace = document.createElement('span');
  printerFace.className = 'btn__face';
  printerBtn.appendChild(printerFace);

  // 3. Passive ticket counter (hidden when unlimited)
  const ticketsEl = document.createElement('output');
  ticketsEl.className = 'tickets';

  // 4. Flexible spacer
  const spacer = document.createElement('div');
  spacer.className = 'topbar__spacer';
  spacer.setAttribute('aria-hidden', 'true');

  // 5. Quiet 56x56 Sticker Box icon button
  const boxBtn = document.createElement('button');
  boxBtn.type = 'button';
  boxBtn.className = 'btn btn--icon btn--box';
  boxBtn.dataset.action = 'open-box';
  boxBtn.setAttribute('aria-label', 'Sticker Box');
  boxBtn.innerHTML = `<span class="btn__face">${icon('box', 24)}</span>`;

  // 6. Quiet 56x56 Mute toggle button (switches speaker/slash icon only)
  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'btn btn--icon btn--mute';
  muteBtn.dataset.action = 'toggle-mute';
  const muteFace = document.createElement('span');
  muteFace.className = 'btn__face';
  muteBtn.appendChild(muteFace);

  // 7. Quiet 56x56 Parent Lock gear button (3-second continuous hold ring)
  const parentBtn = document.createElement('button');
  parentBtn.type = 'button';
  parentBtn.className = 'btn btn--icon btn--parent';
  parentBtn.dataset.action = 'parent-lock';
  parentBtn.setAttribute('aria-label', 'Grown-ups settings — press and hold for 3 seconds');
  parentBtn.style.setProperty('--hold-progress', '0');
  // `.hold-ring` applies `transform: translate(-50%, -50%) rotate(-90deg)` (12 o'clock clockwise)
  // and `stroke-dasharray: 100; stroke-dashoffset: calc(100 - (var(--hold-progress, 0) * 100))`.
  // `pathLength="100"` normalizes the 48px (r=22, stroke=4) circle perimeter cleanly to 100 units.
  parentBtn.innerHTML =
    '<span class="btn__face">' +
      '<svg class="hold-ring" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
        `<circle class="hold-ring__track" cx="24" cy="24" r="${RING_RADIUS}"/>` +
        `<circle class="hold-ring__progress" cx="24" cy="24" r="${RING_RADIUS}" pathLength="100"/>` +
      '</svg>' +
      icon('gear', 24) +
    '</span>';

  row.append(brandMark, printerBtn, ticketsEl, spacer, boxBtn, muteBtn, parentBtn);

  // --- Lightweight friendly printer status popover (connected / warning states) ---
  const popover = document.createElement('div');
  popover.className = 'printer-popover';
  popover.setAttribute('role', 'region');
  popover.setAttribute('aria-label', 'Printer status');
  popover.hidden = true;
  popover.style.cssText =
    'position:absolute;top:calc(100% + 4px);left:var(--gutter,12px);right:var(--gutter,12px);' +
    'z-index:var(--z-sheet,25);background:var(--surface,#fffdf7);' +
    'border:var(--stroke-soft,1px solid var(--line,#dac5ab));' +
    'border-radius:var(--radius-md,18px);box-shadow:var(--shadow-sheet);padding:12px;' +
    'display:flex;flex-direction:column;gap:10px;';

  container.append(row, popover);

  // --- Compact narrow fallback: move Mute into Sticker Box header when space is tight ---
  function syncCompactMute() {
    if (row.dataset.compactMute === 'true') {
      muteBtn.hidden = false;
      delete row.dataset.compactMute;
      row.classList.remove('topbar__row--compact-mute');
      row.style.gridTemplateColumns = '';
    }

    const cssHidden =
      typeof getComputedStyle === 'function' &&
      getComputedStyle(muteBtn).display === 'none';

    const overflows =
      !cssHidden &&
      row.clientWidth > 0 &&
      row.scrollWidth > row.clientWidth + 1;

    if (cssHidden || overflows) {
      if (overflows) {
        muteBtn.hidden = true;
        row.dataset.compactMute = 'true';
        row.classList.add('topbar__row--compact-mute');
        const unlimited = row.classList.contains('topbar__row--unlimited');
        row.style.gridTemplateColumns = unlimited
          ? '36px minmax(56px, 104px) 1fr 56px 56px'
          : '36px minmax(56px, 104px) max-content 1fr 56px 56px';
      }
      boxBtn.setAttribute('aria-label', 'Sticker Box and sound');
    } else {
      boxBtn.setAttribute('aria-label', 'Sticker Box');
    }
  }

  // --- Render signature cache (prevents DOM thrashing / wiping open popover mid-click) ---
  let lastPrinterSig = '';
  let lastPopoverSig = '';
  let lastTicketsSig = '';
  let lastMuteSig = '';

  // --- Popover helpers ---
  function closePopover() {
    if (!popover.hidden) {
      popover.hidden = true;
      lastPopoverSig = '';
      printerBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function handleBack() {
    if (!popover.hidden) {
      closePopover();
      printerBtn.focus();
      return true;
    }
    return false;
  }

  function renderPopover(status) {
    if (popover.hidden) return;
    if (!status.connected) {
      closePopover();
      return;
    }

    const coverOpen = isCoverOpen(status);
    const paperEmpty = isPaperEmpty(status);
    const battery = clampBattery(status.battery);
    const printing = Boolean(status.printing);

    const popoverSig = `${coverOpen ? 1 : 0}:${paperEmpty ? 1 : 0}:${battery ?? 'unknown'}:${printing ? 1 : 0}`;
    if (popoverSig === lastPopoverSig) {
      return;
    }
    lastPopoverSig = popoverSig;

    const batteryText = battery !== null ? `${battery}%` : 'Unknown';

    let headline = 'Printer Ready!';
    let subtext = `Battery: ${batteryText}`;
    let badgeIcon = icon('check', 22);

    if (coverOpen) {
      headline = 'Close lid';
      subtext = 'Snap the printer cover shut, then tap Recheck.';
      badgeIcon = icon('lid', 22);
    } else if (paperEmpty) {
      headline = 'Add paper';
      subtext = 'Load a sticker paper roll, then tap Recheck.';
      badgeIcon = icon('paper', 22);
    }

    popover.innerHTML = '';

    const msgWrap = document.createElement('div');
    msgWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;';

    const titleEl = document.createElement('div');
    titleEl.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:8px;' +
      'font:var(--type-button);color:var(--ink);';

    const titleLeft = document.createElement('span');
    titleLeft.style.cssText = 'display:inline-flex;align-items:center;gap:8px;';
    titleLeft.innerHTML = badgeIcon;
    const titleText = document.createElement('span');
    titleText.textContent = headline;
    titleLeft.appendChild(titleText);

    titleEl.appendChild(titleLeft);

    if (!coverOpen && !paperEmpty) {
      const batteryWrap = document.createElement('span');
      batteryWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
      batteryWrap.innerHTML = batteryIcon(status.battery);
      titleEl.appendChild(batteryWrap);
    }

    const detailEl = document.createElement('p');
    detailEl.style.cssText = 'font:var(--type-body);color:var(--ink-muted);';
    detailEl.textContent = subtext;

    msgWrap.append(titleEl, detailEl);

    const actionsEl = document.createElement('div');
    actionsEl.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;';

    const recheckBtn = document.createElement('button');
    recheckBtn.type = 'button';
    recheckBtn.className = 'btn btn--tool';
    recheckBtn.dataset.action = 'recheck-printer';
    recheckBtn.disabled = printing;
    recheckBtn.innerHTML = `<span class="btn__face">${icon('refresh', 20)}<span class="btn__label">Recheck</span></span>`;
    recheckBtn.addEventListener('click', async () => {
      playPop();
      if (printerController.getStatus().printing) {
        onToast?.('Wait for printing to finish before rechecking.');
        return;
      }
      recheckBtn.disabled = true;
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
        recheckBtn.disabled = Boolean(printerController.getStatus().printing);
        update();
      }
    });

    const disconnectBtn = document.createElement('button');
    disconnectBtn.type = 'button';
    disconnectBtn.className = 'btn';
    disconnectBtn.dataset.action = 'disconnect-printer';
    disconnectBtn.innerHTML = `<span class="btn__face">${icon('printer-off', 20)}<span class="btn__label">Disconnect</span></span>`;
    disconnectBtn.addEventListener('click', async () => {
      playPop();
      closePopover();
      await printerController.disconnect();
      onToast?.('Printer disconnected.');
      update();
    });

    actionsEl.append(recheckBtn, disconnectBtn);
    popover.append(msgWrap, actionsEl);
  }

  function handleDocPointerDown(e) {
    if (popover.hidden) return;
    if (!popover.contains(e.target) && !printerBtn.contains(e.target)) {
      closePopover();
    }
  }

  function handleDocKeyDown(e) {
    if (e.key === 'Escape' && !popover.hidden) {
      e.stopPropagation();
      closePopover();
      printerBtn.focus();
    }
  }

  document.addEventListener('pointerdown', handleDocPointerDown);
  document.addEventListener('keydown', handleDocKeyDown);

  // --- Update UI from live printer & guardrail state ---
  function updatePrinterButton(status) {
    const coverOpen = isCoverOpen(status);
    const battery = clampBattery(status.battery);
    const warning = hasPrinterWarning(status);

    const printerSig = !status.available
      ? 'demo'
      : status.connecting
        ? 'connecting'
        : warning
          ? `warning:${coverOpen ? 'lid' : 'paper'}`
          : status.connected
            ? `connected:${battery ?? 'unknown'}`
            : 'disconnected';

    if (printerSig === lastPrinterSig) {
      if (status.connected) {
        printerBtn.setAttribute('aria-expanded', String(!popover.hidden));
        renderPopover(status);
      } else {
        closePopover();
      }
      return;
    }
    lastPrinterSig = printerSig;

    if (!status.available) {
      printerBtn.dataset.state = 'demo';
      printerBtn.disabled = false;
      printerBtn.removeAttribute('aria-busy');
      printerBtn.removeAttribute('aria-expanded');
      printerBtn.setAttribute('aria-label', 'Demo mode — Bluetooth unavailable. Tap for info.');
      printerFace.innerHTML = `${icon('download', 20)}<span class="printer__label">Demo</span>`;
      closePopover();
      return;
    }

    if (status.connecting) {
      printerBtn.dataset.state = 'connecting';
      printerBtn.disabled = true;
      printerBtn.setAttribute('aria-busy', 'true');
      printerBtn.removeAttribute('aria-expanded');
      printerBtn.setAttribute('aria-label', 'Connecting to printer…');
      printerFace.innerHTML =
        '<span class="printer__spinner" aria-hidden="true"></span><span class="printer__label">…</span>';
      closePopover();
      return;
    }

    if (warning) {
      printerBtn.dataset.state = 'warning';
      printerBtn.disabled = false;
      printerBtn.removeAttribute('aria-busy');
      printerBtn.setAttribute('aria-expanded', String(!popover.hidden));
      printerBtn.setAttribute(
        'aria-label',
        coverOpen ? 'Printer lid is open — tap for help' : 'Printer is out of paper — tap for help'
      );
      printerFace.innerHTML = `${icon('warning', 20)}${icon(coverOpen ? 'lid' : 'paper', 20)}`;
      renderPopover(status);
      return;
    }

    if (status.connected) {
      const pctLabel = battery !== null ? `${battery}%` : 'unknown';
      printerBtn.dataset.state = 'connected';
      printerBtn.disabled = false;
      printerBtn.removeAttribute('aria-busy');
      printerBtn.setAttribute('aria-expanded', String(!popover.hidden));
      printerBtn.setAttribute('aria-label', `Printer connected, battery ${pctLabel}. Tap for status.`);
      printerFace.innerHTML =
        '<span style="display:inline-flex;align-items:center;gap:2px;">' +
          icon('printer', 20) +
          icon('check', 15) +
        '</span>' +
        `<span class="printer__label">${batteryIcon(status.battery)}</span>`;
      renderPopover(status);
      return;
    }

    printerBtn.dataset.state = 'disconnected';
    printerBtn.disabled = false;
    printerBtn.removeAttribute('aria-busy');
    printerBtn.removeAttribute('aria-expanded');
    printerBtn.setAttribute('aria-label', 'Connect Bluetooth printer');
    printerFace.innerHTML = `${icon('printer', 20)}<span class="printer__label">Connect</span>`;
    closePopover();
  }

  function updateTickets() {
    const daily = getDailyState();
    const remaining = Math.max(0, Math.floor(daily.remaining));
    const ticketsSig = daily.limit === 0 ? 'unlimited' : `limited:${remaining}`;
    if (ticketsSig === lastTicketsSig) {
      return;
    }
    lastTicketsSig = ticketsSig;

    if (daily.limit === 0) {
      ticketsEl.hidden = true;
      ticketsEl.innerHTML = '';
      ticketsEl.removeAttribute('aria-label');
      delete ticketsEl.dataset.state;
      row.classList.add('topbar__row--unlimited');
      return;
    }

    row.classList.remove('topbar__row--unlimited');
    ticketsEl.hidden = false;

    const unit = remaining === 1 ? 'print' : 'prints';
    ticketsEl.setAttribute('aria-label', `${remaining} ${unit} left`);

    if (remaining === 0) {
      ticketsEl.dataset.state = 'empty';
      ticketsEl.innerHTML =
        `<span class="tickets__moon" aria-hidden="true">${icon('moon', 18)}</span>` +
        '<span class="tickets__count">0</span>';
      return;
    }

    ticketsEl.dataset.state = 'count';
    ticketsEl.innerHTML =
      `<span class="tickets__ticket-icon" aria-hidden="true">${icon('ticket', 20)}</span>` +
      `<span class="tickets__count">${remaining}</span>`;
  }

  function updateMuteButton() {
    const settings = getSettings();
    const muted = !settings.soundEnabled;
    setSoundEnabled(!muted);
    const muteSig = muted ? 'muted' : 'unmuted';
    if (muteSig === lastMuteSig) {
      return;
    }
    lastMuteSig = muteSig;
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.setAttribute('aria-label', muted ? 'Sound muted — tap to turn on' : 'Sound on — tap to mute');
    muteFace.innerHTML = icon(muted ? 'sound-off' : 'sound-on', 24);
  }

  function update() {
    const status = printerController.getStatus();
    updatePrinterButton(status);
    updateTickets();
    updateMuteButton();
    syncCompactMute();
  }

  // --- Event Handlers ---
  printerBtn.addEventListener('click', async () => {
    const status = printerController.getStatus();

    if (!status.available) {
      playPop();
      onToast?.(
        'Demo Mode: Web Bluetooth needs Chrome on Android or Desktop. You can still design and save PNG stickers!'
      );
      return;
    }

    if (status.connecting) {
      return;
    }

    if (status.connected) {
      playPop();
      if (popover.hidden) {
        popover.hidden = false;
        printerBtn.setAttribute('aria-expanded', 'true');
        renderPopover(status);
      } else {
        closePopover();
      }
      return;
    }

    // Disconnected -> invoke filtered Web Bluetooth picker directly in user gesture
    playPop();
    try {
      const ok = await printerController.connect();
      if (ok) {
        playPop();
        onToast?.('Printer connected!');
      }
    } catch (err) {
      if (isUserCancelledError(err)) {
        onToast?.('Connection cancelled — your sticker is safe!');
      } else {
        onToast?.(err?.message || 'Could not connect to printer. Make sure it is turned on!');
      }
    } finally {
      update();
    }
  });

  boxBtn.addEventListener('click', () => {
    playPop();
    closePopover();
    onOpenBox?.();
  });

  muteBtn.addEventListener('click', () => {
    const current = getSettings();
    const nextSound = !current.soundEnabled;
    setSoundEnabled(nextSound);
    updateSettings({ soundEnabled: nextSound });
    if (nextSound) {
      playPop();
    }
    updateMuteButton();
    onToast?.(nextSound ? 'Sounds on' : 'Sounds muted');
  });

  // --- 3-Second Continuous Press-and-Hold for Parent Lock Gear ---
  let holding = false;
  let holdSource = null; // 'pointer' | 'keyboard'
  let activePointerId = null;
  let activeKey = null;
  let holdStartMs = 0;
  let holdRafId = 0;
  let suppressNextClick = false;
  let suppressTimerId = 0;

  function setHoldProgress(fraction) {
    const clamped = Math.max(0, Math.min(1, fraction));
    parentBtn.style.setProperty('--hold-progress', clamped.toFixed(4));
  }

  function resetHoldState() {
    if (holdRafId) {
      cancelAnimationFrame(holdRafId);
      holdRafId = 0;
    }
    holding = false;
    holdSource = null;
    activePointerId = null;
    activeKey = null;
    parentBtn.removeAttribute('data-holding');
    parentBtn.classList.remove('is-holding');
    setHoldProgress(0);
  }

  function cancelHold() {
    if (!holding) return;
    if (activePointerId !== null) {
      try {
        if (parentBtn.hasPointerCapture?.(activePointerId)) {
          parentBtn.releasePointerCapture(activePointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    }
    resetHoldState();
  }

  function completeHold() {
    const ptrId = activePointerId;
    resetHoldState();
    if (ptrId !== null) {
      try {
        if (parentBtn.hasPointerCapture?.(ptrId)) {
          parentBtn.releasePointerCapture(ptrId);
        }
      } catch {
        // Ignore capture release errors
      }
    }

    suppressNextClick = true;
    clearTimeout(suppressTimerId);
    suppressTimerId = setTimeout(() => {
      suppressNextClick = false;
    }, 500);

    playTick();
    closePopover();
    onOpenParentGate?.();
  }

  function tickHold(now) {
    if (!holding) return;
    const elapsed = now - holdStartMs;
    const progress = elapsed / HOLD_DURATION_MS;
    if (progress >= 1) {
      setHoldProgress(1);
      completeHold();
      return;
    }
    setHoldProgress(progress);
    holdRafId = requestAnimationFrame(tickHold);
  }

  function startHold(source, token) {
    if (holding) return;
    holding = true;
    holdSource = source;
    if (source === 'pointer') {
      activePointerId = token;
    } else {
      activeKey = token;
    }
    holdStartMs = performance.now();
    parentBtn.dataset.holding = 'true';
    parentBtn.classList.add('is-holding');
    setHoldProgress(0.01);
    holdRafId = requestAnimationFrame(tickHold);
  }

  parentBtn.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  parentBtn.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      parentBtn.setPointerCapture?.(e.pointerId);
    } catch {
      // Capture may fail on synthetic events
    }
    startHold('pointer', e.pointerId);
  });

  parentBtn.addEventListener('pointermove', (e) => {
    if (!holding || holdSource !== 'pointer' || e.pointerId !== activePointerId) return;
    const rect = parentBtn.getBoundingClientRect();
    const pad = 16;
    if (
      e.clientX < rect.left - pad ||
      e.clientX > rect.right + pad ||
      e.clientY < rect.top - pad ||
      e.clientY > rect.bottom + pad
    ) {
      cancelHold();
    }
  });

  parentBtn.addEventListener('pointerup', (e) => {
    if (holding && holdSource === 'pointer' && e.pointerId === activePointerId) {
      cancelHold();
    }
  });

  parentBtn.addEventListener('pointerleave', () => {
    if (holding && holdSource === 'pointer') {
      cancelHold();
    }
  });

  parentBtn.addEventListener('pointercancel', () => {
    if (holding && holdSource === 'pointer') {
      cancelHold();
    }
  });

  parentBtn.addEventListener('lostpointercapture', () => {
    if (holding && holdSource === 'pointer') {
      cancelHold();
    }
  });

  parentBtn.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (!holding) {
      startHold('keyboard', e.key);
    }
  });

  parentBtn.addEventListener('keyup', (e) => {
    if (holding && holdSource === 'keyboard' && e.key === activeKey) {
      e.preventDefault();
      cancelHold();
    }
  });

  parentBtn.addEventListener('blur', () => {
    cancelHold();
  });

  parentBtn.addEventListener('click', (e) => {
    if (suppressNextClick) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClick = false;
      clearTimeout(suppressTimerId);
      return;
    }
    onToast?.('Hold the gear for 3 seconds for Grown-ups');
  });

  function handleWindowBlurOrHide() {
    cancelHold();
    if (!document.hidden) {
      update();
    }
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => syncCompactMute());
    resizeObserver.observe(container);
  }

  window.addEventListener('blur', cancelHold);
  window.addEventListener('resize', syncCompactMute);
  document.addEventListener('visibilitychange', handleWindowBlurOrHide);

  // Subscribe to live printer & guardrail updates + periodic midnight rollover check
  const unsubPrinter = printerController.subscribe(() => update());
  const unsubGuardrails = subscribeGuardrails(() => update());
  const midnightCheckId = setInterval(() => {
    updateTickets();
    syncCompactMute();
  }, 30000);

  // Initial render
  update();

  return {
    update,
    handleBack,
    destroy() {
      cancelHold();
      clearTimeout(suppressTimerId);
      clearInterval(midnightCheckId);
      resizeObserver?.disconnect();
      unsubPrinter();
      unsubGuardrails();
      document.removeEventListener('pointerdown', handleDocPointerDown);
      document.removeEventListener('keydown', handleDocKeyDown);
      document.removeEventListener('visibilitychange', handleWindowBlurOrHide);
      window.removeEventListener('blur', cancelHold);
      window.removeEventListener('resize', syncCompactMute);
    },
  };
}
