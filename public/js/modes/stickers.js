/**
 * Stickers Mode for Possum Print (v2 Simplified Studio)
 *
 * Implements Astra's v2 progressive-disclosure 2-row tray with ZERO paper jump:
 * - 384 x H thermal paper canvas (default 480px = 6 cm, respecting maxLengthMm)
 * - NEVER auto-opens the Sticker Library on empty visit; shows calm centered hint ("Tap Add Sticker!")
 *   and opens the library when tapping Add Sticker or the empty white paper
 * - Idle state (2 rows, 128px):
 *   - Row 1 (.tray__row.tray__row--stickers-idle): flat sunny yellow Add button + up to 3 recent 56px stamp tiles
 *     (3rd tile carries .recent-thumb--extra so CSS hides it below 360px leaving 2 recents cleanly)
 *   - Row 2 (.tray__row.tray__row--action): Frame button (opens Choose a Frame picker sheet + Zoom) + shared PRINT hero
 * - Selected state (replaces controls in the EXACT same 128px height):
 *   - Row 1 (.tray__row.tray__row--five): 5 equal icon tools — Bigger (+15%), Smaller (-15%), Rotate (+15°), Flip, Delete (with Undo toast!)
 *   - Row 2 (.tray__row.tray__row--action): Move (opens Move Sticker sheet with nudge arrows, Center, To Front, Zoom) + Done (quiet) + shared PRINT hero
 * - Direct canvas manipulation: tap topmost hit to select, drag to move (clamped),
 *   two-finger pinch to scale & rotate around midpoint, tap blank to deselect
 * - Dashed .sticker-selection strictly inside overlayEl (never painted into exported canvas pixels)
 */

import { getStickerById, svgToImage } from '../content/stickers.js';
import { FRAMES, drawFrameOnCanvas } from '../content/frames.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop, playStamp, playUndo, playError } from '../sound.js';
import { icon } from '../ui/icons.js';

const DEFAULT_HEIGHT_PX = 480; // 6 cm
const MIN_STICKER_SIZE = 56;
const MAX_STICKER_SIZE = 360;
const MAX_UNDO = 25;
const MAX_RECENTS = 12;
const NUDGE_STEP_PX = 12;

const DEFAULT_RECENT_IDS = Object.freeze([
  'possum-smile',
  't-rex',
  'rocket',
  'unicorn',
  'monster-1eye',
  'chunky-star',
]);

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function cloneItems(list) {
  return list.map((item) => ({ ...item }));
}

/**
 * Create the Stickers creative mode controller.
 *
 * @param {Object} ctx
 * @returns {{ id: string, mount: () => void, unmount: () => void, isEmpty: () => boolean, getExport: () => Object, onSettingsChanged: (settings: Object) => void }}
 */
export function createStickersMode(ctx) {
  const {
    paperEl,
    canvasEl,
    overlayEl,
    trayEl,
    zoomDialogEl,
    printBtn,
    setTrayState,
    setPrintHero,
    openPickerSheet,
    closePickerSheet,
    getSettings,
    onStateChange,
    onToast,
    openStickerLibrary,
    fitPaper,
  } = ctx;

  // Persistent composition state across mount/unmount cycles
  let canvasHeight = DEFAULT_HEIGHT_PX;
  let items = []; // { id, stickerId, x, y, size, rotation, flipX }
  let selectedId = null;
  let frameId = 'none';
  let recentIds = DEFAULT_RECENT_IDS.filter((id) => Boolean(getStickerById(id)));
  const undoStack = [];
  let nextItemSeq = 1;

  // Cached decoded SVG images for synchronous 60fps drag/pinch rendering
  const imageMap = new Map();

  // Mounted & transient UI state
  let mounted = false;
  let resizeObserver = null;
  let pendingResizeHeight = null;
  let renderedTrayMode = null; // 'idle' | 'selected' | null
  let trayRefs = {};

  // Pointer gesture tracking on stage canvas
  const activePointers = new Map();
  let gestureState = null;

  // Zoom viewer state
  let zoomOpen = false;
  let zoomActual = false;
  let zoomCanvasEl = null;
  let zoomStageEl = null;
  let zoomOpenerEl = null;
  let zoomCleanupFns = [];

  function getMaxAllowedRows(settingsOverride) {
    const settings = settingsOverride || getSettings?.() || {};
    const maxMm = Number(settings.maxLengthMm);
    if (!Number.isFinite(maxMm) || maxMm <= 0) return 800;
    return Math.max(320, mmToPx(maxMm));
  }

  function getSelectedItem() {
    if (!selectedId) return null;
    return items.find((item) => item.id === selectedId) || null;
  }

  function clampItemToCanvas(item) {
    item.size = clamp(Math.round(item.size), MIN_STICKER_SIZE, MAX_STICKER_SIZE);
    const margin = 28;
    item.x = clamp(item.x, margin, T02_WIDTH_PX - margin);
    item.y = clamp(item.y, margin, canvasHeight - margin);
  }

  function captureUndoSnapshot() {
    return {
      items: cloneItems(items),
      frameId,
      selectedId,
      canvasHeight,
    };
  }

  function pushUndo(snapshot) {
    if (!snapshot) return;
    undoStack.push(snapshot);
    while (undoStack.length > MAX_UNDO) {
      undoStack.shift();
    }
  }

  function recordRecent(stickerId) {
    if (!stickerId || !getStickerById(stickerId)) return;
    recentIds = [stickerId, ...recentIds.filter((id) => id !== stickerId)].slice(0, MAX_RECENTS);
  }

  function ensureImageLoaded(stickerId) {
    if (imageMap.has(stickerId)) {
      return Promise.resolve(imageMap.get(stickerId));
    }
    const def = getStickerById(stickerId);
    if (!def) return Promise.resolve(null);
    return svgToImage(def.svg)
      .then((img) => {
        imageMap.set(stickerId, img);
        if (mounted) {
          renderCanvas();
        }
        return img;
      })
      .catch(() => null);
  }

  // =========================================================================
  // Canvas Rendering (clean opaque white -> stickers -> frame on top)
  // =========================================================================

  function renderSceneToContext(c2d, height) {
    c2d.save();
    c2d.fillStyle = '#ffffff';
    c2d.fillRect(0, 0, T02_WIDTH_PX, height);

    for (const item of items) {
      const img = imageMap.get(item.stickerId);
      if (!img) {
        ensureImageLoaded(item.stickerId);
        continue;
      }
      c2d.save();
      c2d.translate(item.x, item.y);
      c2d.rotate((item.rotation * Math.PI) / 180);
      if (item.flipX) {
        c2d.scale(-1, 1);
      }
      c2d.drawImage(img, -item.size / 2, -item.size / 2, item.size, item.size);
      c2d.restore();
    }

    if (frameId && frameId !== 'none') {
      drawFrameOnCanvas(c2d, frameId, T02_WIDTH_PX, height);
    }
    c2d.restore();
  }

  function syncCanvasDimensions() {
    if (!canvasEl) return;
    if (canvasEl.width !== T02_WIDTH_PX) {
      canvasEl.width = T02_WIDTH_PX;
    }
    if (canvasEl.height !== canvasHeight) {
      canvasEl.height = canvasHeight;
    }
    paperEl?.style.setProperty('--paper-rows', String(canvasHeight));
    fitPaper?.(canvasHeight);
  }

  function renderCanvas() {
    if (mounted && canvasEl) {
      const c2d = canvasEl.getContext('2d');
      if (c2d) {
        renderSceneToContext(c2d, canvasHeight);
      }
    }
    if (zoomOpen && zoomCanvasEl) {
      if (zoomCanvasEl.width !== T02_WIDTH_PX) zoomCanvasEl.width = T02_WIDTH_PX;
      if (zoomCanvasEl.height !== canvasHeight) zoomCanvasEl.height = canvasHeight;
      const zCtx = zoomCanvasEl.getContext('2d');
      if (zCtx) {
        renderSceneToContext(zCtx, canvasHeight);
      }
    }
  }

  // =========================================================================
  // Sticker Actions (Add, Transform, Delete, Deselect, Undo, Frame)
  // =========================================================================

  function focusAddButton() {
    const addBtn = trayRefs.addBtn || trayEl?.querySelector('[data-action="add-sticker"]');
    if (addBtn && addBtn.isConnected) {
      addBtn.focus({ preventScroll: true });
    }
  }

  async function addStickerFromSelection(rawSticker) {
    const sticker =
      typeof rawSticker === 'string'
        ? getStickerById(rawSticker)
        : rawSticker?.svg
          ? rawSticker
          : rawSticker?.id
            ? getStickerById(rawSticker.id)
            : null;

    if (!sticker) return;

    const img = await ensureImageLoaded(sticker.id);
    if (!img || !mounted) {
      if (!img) {
        playError();
        onToast?.('Could not load sticker.');
      }
      return;
    }

    pushUndo(captureUndoSnapshot());

    const baseSize = Math.round(T02_WIDTH_PX * 0.6); // 230px (~60% paper width)
    const fittedSize = Math.min(baseSize, Math.round(canvasHeight * 0.72));

    // Slight playful offset if another sticker sits right at dead center
    const cx = T02_WIDTH_PX / 2;
    const cy = canvasHeight / 2;
    const overlappingCenter = items.filter((it) => Math.hypot(it.x - cx, it.y - cy) < 18).length;
    const step = (overlappingCenter % 4) * 14;
    const offsetX = overlappingCenter === 0 ? 0 : overlappingCenter % 2 === 1 ? step : -step;
    const offsetY = overlappingCenter === 0 ? 0 : step * 0.75;

    const newItem = {
      id: `stk-${nextItemSeq++}`,
      stickerId: sticker.id,
      x: cx + offsetX,
      y: cy + offsetY,
      size: fittedSize,
      rotation: 0,
      flipX: false,
    };
    clampItemToCanvas(newItem);

    items.push(newItem);
    selectedId = newItem.id;
    recordRecent(sticker.id);

    playStamp();
    renderCanvas();
    renderOverlay();
    renderTray();
    onStateChange?.();
  }

  function openPicker() {
    if (typeof openStickerLibrary !== 'function') return;
    openStickerLibrary((sticker) => {
      addStickerFromSelection(sticker);
    });
  }

  function transformSelected(mutator, soundFn = playPop) {
    const item = getSelectedItem();
    if (!item) return;
    const before = captureUndoSnapshot();
    const changed = mutator(item);
    if (changed === false) return;
    clampItemToCanvas(item);
    pushUndo(before);
    soundFn();
    renderCanvas();
    renderOverlay();
    syncSelectedTrayStates();
    onStateChange?.();
  }

  function bringSelectedToFront() {
    const idx = items.findIndex((it) => it.id === selectedId);
    if (idx < 0 || idx === items.length - 1) {
      onToast?.('Already on top!');
      return;
    }
    pushUndo(captureUndoSnapshot());
    const [moved] = items.splice(idx, 1);
    items.push(moved);
    playPop();
    renderCanvas();
    renderOverlay();
    onToast?.('Brought to front!');
  }

  function deselectSticker(returnFocus = true) {
    if (selectedId === null) return;
    selectedId = null;
    playPop();
    renderOverlay();
    renderTray();
    if (returnFocus) {
      focusAddButton();
    }
  }

  function deleteSelected() {
    const idx = items.findIndex((it) => it.id === selectedId);
    if (idx < 0) return;
    pushUndo(captureUndoSnapshot());
    items.splice(idx, 1);
    selectedId = null;
    playUndo();
    renderCanvas();
    renderOverlay();
    renderTray();
    focusAddButton();
    onStateChange?.();
    onToast?.('Sticker deleted', {
      actionLabel: 'Undo',
      onAction: () => performUndo(),
    });
  }

  function performUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack.pop();
    const hadSelection = Boolean(selectedId);
    items = cloneItems(prev.items);
    frameId = prev.frameId;
    selectedId = prev.selectedId;
    if (prev.canvasHeight && prev.canvasHeight !== canvasHeight) {
      canvasHeight = prev.canvasHeight;
      syncCanvasDimensions();
    }
    playUndo();
    for (const it of items) {
      ensureImageLoaded(it.stickerId);
    }
    renderCanvas();
    renderOverlay();
    renderTray();
    if (hadSelection && !selectedId) {
      focusAddButton();
    }
    onStateChange?.();
  }

  function selectFrame(nextFrameId) {
    if (frameId === nextFrameId) return;
    pushUndo(captureUndoSnapshot());
    frameId = nextFrameId;
    playPop();
    renderCanvas();
    renderOverlay();
    syncIdleTrayStates();
    onStateChange?.();
  }

  // =========================================================================
  // Direct Canvas Manipulation (Tap Hit-Test, Drag, Two-Finger Pinch/Rotate)
  // =========================================================================

  function clientToCanvasPoint(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function hitTestSticker(px, py) {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      const dx = px - item.x;
      const dy = py - item.y;
      const rad = (-item.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const half = Math.max(item.size / 2, 28);
      if (Math.abs(lx) <= half && Math.abs(ly) <= half) {
        return item;
      }
    }
    return null;
  }

  function initGestureFromActivePointers(existingBeforeSnapshot = null) {
    const item = getSelectedItem();
    if (!item || activePointers.size === 0) {
      gestureState = null;
      return;
    }

    const beforeSnapshot = existingBeforeSnapshot || captureUndoSnapshot();

    if (activePointers.size === 1) {
      const [pt] = activePointers.values();
      gestureState = {
        mode: 'drag',
        itemId: item.id,
        beforeSnapshot,
        changed: Boolean(existingBeforeSnapshot),
        startPx: pt.x,
        startPy: pt.y,
        startX: item.x,
        startY: item.y,
      };
    } else {
      const [p1, p2] = Array.from(activePointers.values());
      gestureState = {
        mode: 'pinch',
        itemId: item.id,
        beforeSnapshot,
        changed: Boolean(existingBeforeSnapshot),
        startDist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        startAngle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
        startMidX: (p1.x + p2.x) / 2,
        startMidY: (p1.y + p2.y) / 2,
        startX: item.x,
        startY: item.y,
        startSize: item.size,
        startRot: item.rotation,
      };
    }
  }

  function onCanvasPointerDown(e) {
    if (pendingResizeHeight) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const pt = clientToCanvasPoint(canvasEl, e.clientX, e.clientY);
    try {
      canvasEl.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    activePointers.set(e.pointerId, pt);

    if (activePointers.size === 1) {
      const hit = hitTestSticker(pt.x, pt.y);
      if (hit) {
        const changedSelection = selectedId !== hit.id;
        selectedId = hit.id;
        if (changedSelection) {
          playPop();
        }
        initGestureFromActivePointers(null);
        renderOverlay();
        if (renderedTrayMode !== 'selected') {
          renderTray();
        } else {
          syncSelectedTrayStates();
        }
      } else {
        gestureState = null;
        if (selectedId !== null) {
          deselectSticker(true);
        } else if (items.length === 0) {
          // Tapping empty white paper opens the Sticker Library
          activePointers.delete(e.pointerId);
          playPop();
          openPicker();
        }
      }
      return;
    }

    // Second finger down: seamlessly upgrade to pinch scale + rotate!
    if (activePointers.size === 2) {
      if (!getSelectedItem()) {
        const [p1, p2] = Array.from(activePointers.values());
        const hit =
          hitTestSticker((p1.x + p2.x) / 2, (p1.y + p2.y) / 2) ||
          hitTestSticker(p1.x, p1.y) ||
          hitTestSticker(p2.x, p2.y);
        if (hit) {
          selectedId = hit.id;
          renderOverlay();
          renderTray();
        }
      }
      const preservedBefore = gestureState?.beforeSnapshot || null;
      initGestureFromActivePointers(preservedBefore);
    }
  }

  function onCanvasPointerMove(e) {
    if (!activePointers.has(e.pointerId)) return;
    e.preventDefault();
    activePointers.set(e.pointerId, clientToCanvasPoint(canvasEl, e.clientX, e.clientY));

    if (!gestureState) return;
    const item = items.find((it) => it.id === gestureState.itemId);
    if (!item) return;

    if (gestureState.mode === 'pinch' && activePointers.size >= 2) {
      const [p1, p2] = Array.from(activePointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      item.size = gestureState.startSize * (dist / gestureState.startDist);
      item.rotation = gestureState.startRot + ((angle - gestureState.startAngle) * 180) / Math.PI;
      item.x = gestureState.startX + (midX - gestureState.startMidX);
      item.y = gestureState.startY + (midY - gestureState.startMidY);
      clampItemToCanvas(item);
      gestureState.changed = true;
      renderCanvas();
      positionSelectionBox();
    } else if (gestureState.mode === 'drag' && activePointers.size === 1) {
      const pt = activePointers.get(e.pointerId);
      const dx = pt.x - gestureState.startPx;
      const dy = pt.y - gestureState.startPy;
      if (Math.hypot(dx, dy) > 2) {
        gestureState.changed = true;
      }
      if (gestureState.changed) {
        item.x = gestureState.startX + dx;
        item.y = gestureState.startY + dy;
        clampItemToCanvas(item);
        renderCanvas();
        positionSelectionBox();
      }
    }
  }

  function onCanvasPointerUp(e) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    try {
      if (canvasEl.hasPointerCapture?.(e.pointerId)) {
        canvasEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (activePointers.size === 1 && gestureState) {
      // Transition cleanly back to single-finger drag preserving the original beforeSnapshot
      initGestureFromActivePointers(gestureState.changed ? gestureState.beforeSnapshot : null);
      return;
    }

    if (activePointers.size === 0 && gestureState) {
      if (gestureState.changed) {
        pushUndo(gestureState.beforeSnapshot);
        syncSelectedTrayStates();
        onStateChange?.();
      }
      gestureState = null;
    }
  }

  // =========================================================================
  // Overlay Rendering (Empty State, Dashed Selection Box, Resize Prompt)
  // =========================================================================

  let selectionBoxEl = null;

  function getPaperMetricsInOverlay() {
    const canvasRect = canvasEl.getBoundingClientRect();
    const overlayRect = overlayEl.getBoundingClientRect();
    const scaleX = canvasRect.width > 0 ? canvasRect.width / canvasEl.width : 1;
    const scaleY = canvasRect.height > 0 ? canvasRect.height / canvasEl.height : 1;
    return {
      offsetX: canvasRect.left - overlayRect.left,
      offsetY: canvasRect.top - overlayRect.top,
      width: canvasRect.width,
      height: canvasRect.height,
      scaleX,
      scaleY,
    };
  }

  function positionSelectionBox() {
    if (!selectionBoxEl) return;
    const item = getSelectedItem();
    if (!item) return;
    const m = getPaperMetricsInOverlay();
    const left = m.offsetX + (item.x - item.size / 2) * m.scaleX;
    const top = m.offsetY + (item.y - item.size / 2) * m.scaleY;
    const w = item.size * m.scaleX;
    const h = item.size * m.scaleY;

    selectionBoxEl.style.left = `${left}px`;
    selectionBoxEl.style.top = `${top}px`;
    selectionBoxEl.style.width = `${w}px`;
    selectionBoxEl.style.height = `${h}px`;
    selectionBoxEl.style.transform = `rotate(${item.rotation}deg)`;
  }

  function renderOverlay() {
    if (!mounted || !overlayEl) return;
    overlayEl.innerHTML = '';
    selectionBoxEl = null;

    const m = getPaperMetricsInOverlay();

    // 1. Calm centered empty paper hint (NEVER inside canvas pixels)
    if (items.length === 0 && frameId === 'none' && !pendingResizeHeight) {
      const empty = document.createElement('div');
      empty.className = 'paper__empty';
      if (m.width > 0 && m.height > 0) {
        empty.style.left = `${m.offsetX}px`;
        empty.style.top = `${m.offsetY}px`;
        empty.style.right = 'auto';
        empty.style.bottom = 'auto';
        empty.style.width = `${m.width}px`;
        empty.style.height = `${m.height}px`;
      }
      empty.innerHTML =
        `<span class="paper__empty-icon" aria-hidden="true">${icon('stickers', 48)}</span>` +
        '<p class="paper__empty-text">Tap Add Sticker!</p>';
      overlayEl.appendChild(empty);
    }

    // 2. Dashed selection box around active sticker (outside bitmap)
    const selected = getSelectedItem();
    if (selected) {
      const box = document.createElement('div');
      box.className = 'sticker-selection';
      box.style.transformOrigin = 'center center';
      box.innerHTML =
        '<span class="sticker-selection__handle sticker-selection__handle--nw"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--ne"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--sw"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--se"></span>';
      selectionBoxEl = box;
      overlayEl.appendChild(box);
      positionSelectionBox();
    }

    // 3. Gentle resize confirmation if parent lowered maxLengthMm below active non-empty canvas
    if (pendingResizeHeight) {
      const card = document.createElement('div');
      card.className = 'preview-alert';
      card.setAttribute('role', 'alertdialog');
      card.setAttribute('aria-label', 'Confirm resizing sticker paper');
      card.style.position = 'absolute';
      card.style.left = '12px';
      card.style.right = '12px';
      card.style.bottom = '12px';
      card.style.flexDirection = 'column';
      card.style.gap = '10px';
      card.style.pointerEvents = 'auto';
      card.style.zIndex = '4';

      const msg = document.createElement('p');
      msg.style.font = 'var(--type-body)';
      msg.textContent = `Max sticker length is now ${(pendingResizeHeight / 80).toFixed(1)} cm. Fit your stickers to the new size?`;

      const actions = document.createElement('div');
      actions.style.display = 'grid';
      actions.style.gridTemplateColumns = '1fr 1fr';
      actions.style.gap = '8px';
      actions.style.width = '100%';

      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'btn btn--tool';
      keepBtn.innerHTML = `<span class="btn__face">${icon('close', 20)}<span class="btn__label">Keep</span></span>`;
      keepBtn.addEventListener('click', () => {
        playPop();
        pendingResizeHeight = null;
        renderOverlay();
      });

      const fitBtn = document.createElement('button');
      fitBtn.type = 'button';
      fitBtn.className = 'btn btn--fill';
      fitBtn.innerHTML = `<span class="btn__face">${icon('check', 20)}<span class="btn__label">Fit</span></span>`;
      fitBtn.addEventListener('click', () => {
        const targetH = pendingResizeHeight;
        pendingResizeHeight = null;
        pushUndo(captureUndoSnapshot());
        const scaleRatio = targetH / canvasHeight;
        canvasHeight = targetH;
        for (const it of items) {
          it.y = it.y * scaleRatio;
          it.size = Math.min(it.size, Math.round(canvasHeight * 0.78));
          clampItemToCanvas(it);
        }
        playPop();
        syncCanvasDimensions();
        renderCanvas();
        renderOverlay();
        onStateChange?.();
      });

      actions.append(keepBtn, fitBtn);
      card.append(msg, actions);
      overlayEl.appendChild(card);

      requestAnimationFrame(() => {
        if (keepBtn.isConnected) keepBtn.focus();
      });
    }
  }

  // =========================================================================
  // Shared Picker Sheets (Choose a Frame + Move Sticker)
  // =========================================================================

  function openFrameSheet(openerEl) {
    if (typeof openPickerSheet !== 'function') return;

    openPickerSheet({
      title: 'Choose a Frame',
      renderBody(bodyEl, close) {
        const grid = document.createElement('div');
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', 'Sticker frames');
        grid.style.display = 'grid';
        grid.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
        grid.style.gap = '8px';

        for (const frame of FRAMES) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--tool frame-chip';
          btn.dataset.action = `frame-${frame.id}`;
          btn.setAttribute('aria-pressed', String(frameId === frame.id));
          btn.setAttribute('aria-label', frame.name);
          btn.style.width = '100%';
          btn.style.minWidth = '0';
          btn.style.height = 'auto';
          btn.style.minHeight = '76px';
          btn.innerHTML =
            '<span class="btn__face" style="flex-direction:column;gap:4px;padding:8px 6px;">' +
              `<span style="width:46px;height:46px;display:flex;align-items:center;justify-content:center;" aria-hidden="true">${frame.previewSvg}</span>` +
              `<span style="font:600 0.75rem/1.15 var(--font-body);color:var(--ink);text-align:center;">${frame.name}</span>` +
            '</span>';
          btn.addEventListener('click', () => {
            selectFrame(frame.id);
            close();
          });
          grid.appendChild(btn);
        }

        const footerWrap = document.createElement('div');
        footerWrap.style.paddingTop = '10px';
        footerWrap.style.borderTop = '1px solid var(--line)';

        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'btn btn--tool btn--full';
        zoomBtn.dataset.action = 'open-zoom';
        zoomBtn.setAttribute('aria-label', 'Zoom sticker view');
        zoomBtn.innerHTML = `<span class="btn__face">${icon('zoom', 24)}<span class="btn__label">Zoom</span></span>`;
        zoomBtn.addEventListener('click', () => {
          playPop();
          close();
          openZoomViewer(openerEl || trayRefs.frameBtn);
        });

        footerWrap.appendChild(zoomBtn);
        bodyEl.append(grid, footerWrap);
      },
    });
  }

  function openMoveSheet(openerEl) {
    if (typeof openPickerSheet !== 'function' || !getSelectedItem()) return;

    openPickerSheet({
      title: 'Move Sticker',
      renderBody(bodyEl, close) {
        const pad = document.createElement('div');
        pad.className = 'nudge-pad';
        pad.setAttribute('role', 'group');
        pad.setAttribute('aria-label', 'Move sticker arrows');

        const nudges = [
          {
            id: 'up',
            cls: 'nudge-pad__up',
            label: 'Move up',
            ico: icon('arrow-up', 26),
            dx: 0,
            dy: -NUDGE_STEP_PX,
          },
          {
            id: 'left',
            cls: 'nudge-pad__left',
            label: 'Move left',
            ico: icon('arrow-left', 26),
            dx: -NUDGE_STEP_PX,
            dy: 0,
          },
          {
            id: 'right',
            cls: 'nudge-pad__right',
            label: 'Move right',
            ico: icon('arrow-right', 26),
            dx: NUDGE_STEP_PX,
            dy: 0,
          },
          {
            id: 'down',
            cls: 'nudge-pad__down',
            label: 'Move down',
            ico: icon('arrow-down', 26),
            dx: 0,
            dy: NUDGE_STEP_PX,
          },
        ];

        for (const dir of nudges) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn btn--icon btn--tool ${dir.cls}`;
          btn.dataset.action = `nudge-${dir.id}`;
          btn.setAttribute('aria-label', dir.label);
          btn.innerHTML = `<span class="btn__face">${dir.ico}</span>`;
          btn.addEventListener('click', () => {
            transformSelected((it) => {
              it.x += dir.dx;
              it.y += dir.dy;
            });
          });
          pad.appendChild(btn);
        }

        const centerBtn = document.createElement('button');
        centerBtn.type = 'button';
        centerBtn.className = 'btn btn--tool nudge-pad__center';
        centerBtn.dataset.action = 'nudge-center';
        centerBtn.setAttribute('aria-label', 'Center sticker');
        centerBtn.innerHTML =
          `<span class="btn__face" style="flex-direction:column;gap:2px;padding:4px;">` +
            `${icon('sparkle', 20)}` +
            `<span style="font:600 0.7rem/1 var(--font-display);">Center</span>` +
          '</span>';
        centerBtn.addEventListener('click', () => {
          transformSelected((it) => {
            it.x = T02_WIDTH_PX / 2;
            it.y = canvasHeight / 2;
          });
        });
        pad.appendChild(centerBtn);

        const actionsRow = document.createElement('div');
        actionsRow.style.display = 'grid';
        actionsRow.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
        actionsRow.style.gap = '8px';
        actionsRow.style.paddingTop = '10px';
        actionsRow.style.borderTop = '1px solid var(--line)';

        const frontBtn = document.createElement('button');
        frontBtn.type = 'button';
        frontBtn.className = 'btn btn--tool';
        frontBtn.dataset.action = 'layer-front';
        frontBtn.setAttribute('aria-label', 'Bring sticker to front');
        frontBtn.innerHTML = `<span class="btn__face">${icon('stickers', 22)}<span class="btn__label">To Front</span></span>`;
        frontBtn.addEventListener('click', bringSelectedToFront);

        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'btn btn--tool';
        zoomBtn.dataset.action = 'open-zoom';
        zoomBtn.setAttribute('aria-label', 'Zoom sticker view');
        zoomBtn.innerHTML = `<span class="btn__face">${icon('zoom', 22)}<span class="btn__label">Zoom</span></span>`;
        zoomBtn.addEventListener('click', () => {
          playPop();
          close();
          openZoomViewer(openerEl || trayRefs.moveBtn);
        });

        actionsRow.append(frontBtn, zoomBtn);
        bodyEl.append(pad, actionsRow);
      },
    });
  }

  // =========================================================================
  // Zoom / Full-Height Inspection Sheet (zoomDialogEl)
  // =========================================================================

  function teardownZoomListeners() {
    for (const fn of zoomCleanupFns) {
      try {
        fn();
      } catch {
        // Ignore
      }
    }
    zoomCleanupFns = [];
  }

  function closeZoomViewer(restoreFocus = true) {
    if (!zoomOpen) return;
    zoomOpen = false;
    teardownZoomListeners();
    zoomCanvasEl = null;
    zoomStageEl = null;
    if (zoomDialogEl?.open) {
      zoomDialogEl.close();
    }
    if (zoomDialogEl) {
      zoomDialogEl.innerHTML = '';
      zoomDialogEl.classList.remove('sheet--zoom');
    }
    if (restoreFocus && zoomOpenerEl?.isConnected) {
      zoomOpenerEl.focus();
    }
    zoomOpenerEl = null;
  }

  function applyZoomLayout() {
    if (!zoomStageEl) return;
    const zPaper = zoomStageEl.querySelector('.paper');
    if (!zPaper) return;
    zoomStageEl.classList.toggle('zoom-stage--fit', !zoomActual);

    if (zoomActual) {
      zPaper.style.width = `${T02_WIDTH_PX}px`;
      zPaper.style.maxWidth = 'none';
      zPaper.style.maxHeight = 'none';
    } else {
      const availW = Math.max(120, zoomStageEl.clientWidth - 32);
      const availH = Math.max(120, zoomStageEl.clientHeight - 40);
      const fitW = Math.min(T02_WIDTH_PX, availW, (availH * T02_WIDTH_PX) / canvasHeight);
      zPaper.style.width = `${Math.floor(fitW)}px`;
      zPaper.style.maxWidth = 'none';
      zPaper.style.maxHeight = 'none';
    }
  }

  function openZoomViewer(opener) {
    if (!zoomDialogEl || zoomOpen) return;
    zoomOpenerEl = opener || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    zoomOpen = true;
    zoomActual = true;

    teardownZoomListeners();
    zoomDialogEl.innerHTML = '';
    zoomDialogEl.classList.add('sheet', 'sheet--zoom');
    zoomDialogEl.setAttribute('aria-labelledby', 'zoom-stickers-title');

    const head = document.createElement('header');
    head.className = 'sheet__head';

    const title = document.createElement('h2');
    title.id = 'zoom-stickers-title';
    title.className = 'sheet__title';
    title.tabIndex = -1;
    title.textContent = 'Sticker View';

    const toolbar = document.createElement('div');
    toolbar.className = 'zoom-toolbar';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn--tool btn--pill';
    toggleBtn.dataset.action = 'zoom-toggle-scale';
    toggleBtn.setAttribute('aria-pressed', String(zoomActual));
    toggleBtn.innerHTML = `<span class="btn__face">${icon('zoom', 20)}<span class="btn__label">100%</span></span>`;
    toggleBtn.addEventListener('click', () => {
      playPop();
      zoomActual = !zoomActual;
      toggleBtn.setAttribute('aria-pressed', String(zoomActual));
      toggleBtn.querySelector('.btn__label').textContent = zoomActual ? '100%' : 'Fit';
      applyZoomLayout();
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--fill';
    doneBtn.dataset.action = 'zoom-done';
    doneBtn.innerHTML = `<span class="btn__face">${icon('check', 22)}<span class="btn__label">Done</span></span>`;
    doneBtn.addEventListener('click', () => {
      playPop();
      closeZoomViewer(true);
    });

    toolbar.append(toggleBtn, doneBtn);
    head.append(title, toolbar);

    const stage = document.createElement('div');
    stage.className = 'zoom-stage';
    zoomStageEl = stage;

    const zPaper = document.createElement('div');
    zPaper.className = 'paper paper--pixelated';
    zPaper.style.setProperty('--paper-rows', String(canvasHeight));
    zPaper.style.margin = 'var(--paper-tear) 0';

    const zCanvas = document.createElement('canvas');
    zCanvas.width = T02_WIDTH_PX;
    zCanvas.height = canvasHeight;
    zCanvas.className = 'paper__canvas paper__canvas--pixelated';
    zCanvas.style.touchAction = 'pan-x pan-y';
    zoomCanvasEl = zCanvas;

    zPaper.appendChild(zCanvas);
    stage.appendChild(zPaper);
    zoomDialogEl.append(head, stage);

    const onCancel = (e) => {
      e.preventDefault();
      closeZoomViewer(true);
    };
    const onResize = () => applyZoomLayout();
    zoomDialogEl.addEventListener('cancel', onCancel);
    window.addEventListener('resize', onResize);

    zoomCleanupFns.push(() => {
      zoomDialogEl.removeEventListener('cancel', onCancel);
      window.removeEventListener('resize', onResize);
    });

    if (!zoomDialogEl.open) {
      zoomDialogEl.showModal();
    }
    renderCanvas();
    requestAnimationFrame(() => {
      applyZoomLayout();
      title.focus();
    });
  }

  // =========================================================================
  // Progressive-Disclosure 2-Row Tray (Idle vs Selected — EXACT same 128px!)
  // =========================================================================

  function detachSharedPrintBtn() {
    if (printBtn && trayEl && trayEl.contains(printBtn)) {
      printBtn.remove();
    }
  }

  function syncIdleTrayStates() {
    if (!mounted || renderedTrayMode !== 'idle') return;
    if (trayRefs.frameBtn) {
      if (frameId !== 'none') {
        trayRefs.frameBtn.setAttribute('aria-pressed', 'true');
      } else {
        trayRefs.frameBtn.removeAttribute('aria-pressed');
      }
    }
  }

  function syncSelectedTrayStates() {
    if (!mounted || renderedTrayMode !== 'selected') return;
    const selected = getSelectedItem();
    if (!selected) {
      renderTray();
      return;
    }

    const biggerDisabled = selected.size >= MAX_STICKER_SIZE;
    const smallerDisabled = selected.size <= MIN_STICKER_SIZE;

    if (trayRefs.biggerBtn) {
      const wasFocused = document.activeElement === trayRefs.biggerBtn;
      trayRefs.biggerBtn.disabled = biggerDisabled;
      if (wasFocused && biggerDisabled && trayRefs.smallerBtn && !smallerDisabled) {
        trayRefs.smallerBtn.focus({ preventScroll: true });
      }
    }

    if (trayRefs.smallerBtn) {
      const wasFocused = document.activeElement === trayRefs.smallerBtn;
      trayRefs.smallerBtn.disabled = smallerDisabled;
      if (wasFocused && smallerDisabled && trayRefs.biggerBtn && !biggerDisabled) {
        trayRefs.biggerBtn.focus({ preventScroll: true });
      }
    }

    if (trayRefs.flipBtn) {
      trayRefs.flipBtn.setAttribute('aria-pressed', String(Boolean(selected.flipX)));
    }
  }

  function renderIdleTray() {
    detachSharedPrintBtn();
    trayEl.innerHTML = '';
    trayRefs = {};
    renderedTrayMode = 'idle';

    // --- Row 1: Sunny yellow Add Sticker button + up to 3 recent stamp tiles ---
    const recentsToShow = recentIds
      .map((id) => getStickerById(id))
      .filter(Boolean)
      .slice(0, 3);

    const row1 = document.createElement('div');
    row1.className = 'tray__row tray__row--stickers-idle';
    row1.setAttribute('role', 'group');
    row1.setAttribute('aria-label', 'Add sticker and quick recents');
    if (recentsToShow.length === 0) {
      row1.style.justifyContent = 'center';
    }

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn--fill btn--add-sticker';
    addBtn.dataset.action = 'add-sticker';
    addBtn.setAttribute('aria-label', 'Add Sticker');
    addBtn.innerHTML = `<span class="btn__face">${icon('plus', 24)}<span class="btn__label">Add</span></span>`;
    addBtn.addEventListener('click', () => {
      playPop();
      openPicker();
    });
    row1.appendChild(addBtn);

    recentsToShow.forEach((sticker, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = idx === 2 ? 'btn recent-thumb recent-thumb--extra' : 'btn recent-thumb';
      btn.dataset.action = 'quick-stamp';
      btn.dataset.stickerId = sticker.id;
      btn.setAttribute('aria-label', `Add ${sticker.name}`);
      btn.innerHTML = `<span class="btn__face">${sticker.svg}</span>`;
      btn.addEventListener('click', () => {
        addStickerFromSelection(sticker);
      });
      row1.appendChild(btn);
    });

    // --- Row 2: Action row (Frame on left, shared PRINT hero on right) ---
    const row2 = document.createElement('div');
    row2.className = 'tray__row tray__row--action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left';

    const frameBtn = document.createElement('button');
    frameBtn.type = 'button';
    frameBtn.className = 'btn btn--tool';
    frameBtn.dataset.action = 'toggle-frames';
    frameBtn.setAttribute('aria-haspopup', 'dialog');
    frameBtn.setAttribute('aria-label', 'Choose a frame');
    if (frameId !== 'none') {
      frameBtn.setAttribute('aria-pressed', 'true');
    }
    frameBtn.innerHTML = `<span class="btn__face">${icon('frame', 24)}<span class="btn__label">Frame</span></span>`;
    frameBtn.addEventListener('click', () => {
      playPop();
      openFrameSheet(frameBtn);
    });

    leftGroup.appendChild(frameBtn);
    row2.appendChild(leftGroup);
    if (printBtn) {
      row2.appendChild(printBtn);
    }

    trayRefs = { addBtn, frameBtn };
    trayEl.append(row1, row2);
  }

  function renderSelectedTray(selected) {
    detachSharedPrintBtn();
    trayEl.innerHTML = '';
    trayRefs = {};
    renderedTrayMode = 'selected';

    // --- Row 1: 5 equal icon buttons (Bigger, Smaller, Rotate, Flip, Delete) ---
    const row1 = document.createElement('div');
    row1.className = 'tray__row tray__row--five';
    row1.setAttribute('role', 'group');
    row1.setAttribute('aria-label', 'Selected sticker actions');

    const biggerBtn = document.createElement('button');
    biggerBtn.type = 'button';
    biggerBtn.className = 'btn btn--icon btn--tool';
    biggerBtn.dataset.action = 'bigger';
    biggerBtn.disabled = selected.size >= MAX_STICKER_SIZE;
    biggerBtn.setAttribute('aria-label', 'Make sticker 15% bigger');
    biggerBtn.innerHTML = `<span class="btn__face">${icon('plus', 24)}</span>`;
    biggerBtn.addEventListener('click', () => {
      transformSelected((it) => {
        it.size = Math.round(it.size * 1.15);
      });
    });

    const smallerBtn = document.createElement('button');
    smallerBtn.type = 'button';
    smallerBtn.className = 'btn btn--icon btn--tool';
    smallerBtn.dataset.action = 'smaller';
    smallerBtn.disabled = selected.size <= MIN_STICKER_SIZE;
    smallerBtn.setAttribute('aria-label', 'Make sticker 15% smaller');
    smallerBtn.innerHTML = `<span class="btn__face">${icon('minus', 24)}</span>`;
    smallerBtn.addEventListener('click', () => {
      transformSelected((it) => {
        it.size = Math.round(it.size * 0.85);
      });
    });

    const rotateBtn = document.createElement('button');
    rotateBtn.type = 'button';
    rotateBtn.className = 'btn btn--icon btn--tool';
    rotateBtn.dataset.action = 'rotate';
    rotateBtn.setAttribute('aria-label', 'Rotate sticker 15 degrees clockwise');
    rotateBtn.innerHTML = `<span class="btn__face">${icon('rotate', 24)}</span>`;
    rotateBtn.addEventListener('click', () => {
      transformSelected((it) => {
        it.rotation = (it.rotation + 15) % 360;
      });
    });

    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'btn btn--icon btn--tool';
    flipBtn.dataset.action = 'flip';
    flipBtn.setAttribute('aria-label', 'Flip sticker horizontally');
    flipBtn.setAttribute('aria-pressed', String(Boolean(selected.flipX)));
    flipBtn.innerHTML = `<span class="btn__face">${icon('flip', 24)}</span>`;
    flipBtn.addEventListener('click', () => {
      transformSelected((it) => {
        it.flipX = !it.flipX;
      });
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn--icon btn--tool btn--danger-soft';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.setAttribute('aria-label', 'Delete selected sticker');
    deleteBtn.innerHTML = `<span class="btn__face">${icon('trash', 24)}</span>`;
    deleteBtn.addEventListener('click', deleteSelected);

    row1.append(biggerBtn, smallerBtn, rotateBtn, flipBtn, deleteBtn);

    // --- Row 2: Action row (Move + Done on left, shared PRINT hero on right) ---
    const row2 = document.createElement('div');
    row2.className = 'tray__row tray__row--action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left';

    const moveBtn = document.createElement('button');
    moveBtn.type = 'button';
    moveBtn.className = 'btn';
    moveBtn.dataset.action = 'move';
    moveBtn.setAttribute('aria-haspopup', 'dialog');
    moveBtn.setAttribute('aria-label', 'Move sticker');
    moveBtn.innerHTML = `<span class="btn__face">${icon('hand', 22)}<span class="btn__label">Move</span></span>`;
    moveBtn.addEventListener('click', () => {
      playPop();
      openMoveSheet(moveBtn);
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--icon';
    doneBtn.dataset.action = 'done-select';
    doneBtn.setAttribute('aria-label', 'Done editing sticker');
    doneBtn.innerHTML = `<span class="btn__face">${icon('check', 24)}</span>`;
    doneBtn.addEventListener('click', () => {
      deselectSticker(true);
    });

    leftGroup.append(moveBtn, doneBtn);
    row2.appendChild(leftGroup);
    if (printBtn) {
      row2.appendChild(printBtn);
    }

    trayRefs = { biggerBtn, smallerBtn, rotateBtn, flipBtn, deleteBtn, moveBtn, doneBtn };
    trayEl.append(row1, row2);
  }

  function renderTray() {
    if (!mounted || !trayEl) return;
    const selected = getSelectedItem();
    if (selected) {
      renderSelectedTray(selected);
    } else {
      renderIdleTray();
    }
  }

  // =========================================================================
  // Keyboard Support & Lifecycle
  // =========================================================================

  function onKeyDown(e) {
    if (!mounted || zoomOpen) return;
    if (e.key === 'Escape') {
      if (pendingResizeHeight) {
        e.preventDefault();
        pendingResizeHeight = null;
        renderOverlay();
      } else if (selectedId) {
        e.preventDefault();
        deselectSticker(true);
      }
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        deleteSelected();
      }
    } else if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        performUndo();
      }
    }
  }

  function mount() {
    if (mounted) return;
    mounted = true;

    setTrayState?.('two');
    setPrintHero?.(true);

    const maxRows = getMaxAllowedRows();
    if (isEmpty() && canvasHeight > maxRows) {
      canvasHeight = Math.min(DEFAULT_HEIGHT_PX, maxRows);
    }

    syncCanvasDimensions();
    renderCanvas();

    // Warm image cache for seeded recents and any existing placed items
    for (const it of items) {
      ensureImageLoaded(it.stickerId);
    }
    for (const rid of recentIds) {
      ensureImageLoaded(rid);
    }

    canvasEl.addEventListener('pointerdown', onCanvasPointerDown);
    canvasEl.addEventListener('pointermove', onCanvasPointerMove);
    canvasEl.addEventListener('pointerup', onCanvasPointerUp);
    canvasEl.addEventListener('pointercancel', onCanvasPointerUp);
    document.addEventListener('keydown', onKeyDown);

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!mounted) return;
        if (selectionBoxEl) {
          positionSelectionBox();
        } else {
          renderOverlay();
        }
      });
      resizeObserver.observe(canvasEl);
      if (overlayEl) resizeObserver.observe(overlayEl);
    }

    renderTray();
    renderOverlay();
    onStateChange?.();
  }

  function unmount() {
    if (!mounted) return;
    closePickerSheet?.();
    if (zoomOpen) {
      closeZoomViewer(false);
    }
    activePointers.clear();
    gestureState = null;
    pendingResizeHeight = null;
    renderedTrayMode = null;
    mounted = false;

    canvasEl.removeEventListener('pointerdown', onCanvasPointerDown);
    canvasEl.removeEventListener('pointermove', onCanvasPointerMove);
    canvasEl.removeEventListener('pointerup', onCanvasPointerUp);
    canvasEl.removeEventListener('pointercancel', onCanvasPointerUp);
    document.removeEventListener('keydown', onKeyDown);

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    detachSharedPrintBtn();
    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
    trayRefs = {};
    selectionBoxEl = null;
  }

  function isEmpty() {
    return items.length === 0 && frameId === 'none';
  }

  function handleBack() {
    if (pendingResizeHeight) {
      pendingResizeHeight = null;
      renderOverlay();
      return true;
    }
    if (selectedId) {
      deselectSticker(true);
      return true;
    }
    return false;
  }

  function getExport() {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = T02_WIDTH_PX;
    exportCanvas.height = canvasHeight;
    const exportCtx = exportCanvas.getContext('2d');
    renderSceneToContext(exportCtx, canvasHeight);
    return {
      canvas: exportCanvas,
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
      title: 'Sticker',
    };
  }

  function onSettingsChanged(settings) {
    const maxRows = getMaxAllowedRows(settings);
    const targetH = Math.min(DEFAULT_HEIGHT_PX, maxRows);

    if (canvasHeight > maxRows) {
      if (isEmpty()) {
        canvasHeight = targetH;
        if (mounted) {
          syncCanvasDimensions();
          renderCanvas();
          renderOverlay();
        }
      } else if (mounted) {
        closePickerSheet?.();
        pendingResizeHeight = targetH;
        renderOverlay();
      }
    } else if (isEmpty() && canvasHeight < targetH) {
      canvasHeight = targetH;
      if (mounted) {
        syncCanvasDimensions();
        renderCanvas();
        renderOverlay();
      }
    }
  }

  return {
    id: 'stickers',
    mount,
    unmount,
    isEmpty,
    handleBack,
    getExport,
    onSettingsChanged,
  };
}
