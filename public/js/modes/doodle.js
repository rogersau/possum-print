/**
 * Draw (Doodle) Mode for Possum Print
 *
 * Implements Astra's Draw mode spec:
 * - Always 384px wide backing canvas; Short (400 / 5 cm default), Medium (600 / 7.5 cm), Long (800 / 10 cm)
 * - Default first-visit state: Short (5 cm) + Chunky (14px) brush
 * - Smooth continuous pointer strokes with quadratic midpoint interpolation & pointer capture
 * - Row 1 rail: Thin (6px), Chunky (14px), Giant (26px), Stamp Brush (Stars / Dots), Eraser (26px white), Magnifier
 * - Row 2: Undo, Redo (30 snapshots), Hold-to-Clear (1.5s progress ring, undoable), Add Sticker (interactive placement)
 * - Row 3: Short / Medium / Long paper silhouette chips with crop confirmation when shortening over ink
 * - Full-height Zoomed Strip Editor in zoomDialogEl with Fit/Width toggle and Hand pan tool
 * - Non-printable empty state hint & placement preview strictly inside overlayEl
 */

import { getStickerById, svgToImage } from '../content/stickers.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop, playStamp, playUndo, playError } from '../sound.js';
import { icon } from '../ui/icons.js';

const MAX_HISTORY = 30;
const CLEAR_HOLD_MS = 1500;
const STAMP_STAR_SPACING = 38;
const STAMP_DOT_SPACING = 30;

const PAPER_LENGTHS = Object.freeze([
  { id: 'short', label: '5 cm', name: 'Short', rows: 400, mm: 50, paperClass: 'length-chip__paper--short' },
  { id: 'medium', label: '7.5 cm', name: 'Medium', rows: 600, mm: 75, paperClass: 'length-chip__paper--medium' },
  { id: 'long', label: '10 cm', name: 'Long', rows: 800, mm: 100, paperClass: 'length-chip__paper--long' },
]);

const BRUSH_WIDTHS = Object.freeze({
  thin: 6,
  chunky: 14,
  giant: 26,
  eraser: 26,
});

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function createWhiteCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const c2d = c.getContext('2d', { willReadFrequently: true });
  c2d.fillStyle = '#ffffff';
  c2d.fillRect(0, 0, width, height);
  return c;
}

function hasDarkInkInRange(canvas, startRow = 0, endRow = canvas.height) {
  const y0 = Math.max(0, Math.floor(startRow));
  const y1 = Math.min(canvas.height, Math.ceil(endRow));
  if (y1 <= y0 || canvas.width <= 0) return false;
  const c2d = canvas.getContext('2d', { willReadFrequently: true });
  const data = c2d.getImageData(0, y0, canvas.width, y1 - y0).data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 20 && (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240)) {
      return true;
    }
  }
  return false;
}

function clientToCanvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    return { x: 0, y: 0 };
  }
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

function drawFivePointStar(c2d, cx, cy, outerR, innerR, rotRad, filled) {
  c2d.save();
  c2d.translate(cx, cy);
  c2d.rotate(rotRad);
  c2d.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) c2d.moveTo(px, py);
    else c2d.lineTo(px, py);
  }
  c2d.closePath();
  if (filled) {
    c2d.fillStyle = '#000000';
    c2d.fill();
  } else {
    c2d.fillStyle = '#ffffff';
    c2d.fill();
    c2d.strokeStyle = '#000000';
    c2d.lineWidth = 3.2;
    c2d.lineJoin = 'round';
    c2d.stroke();
  }
  c2d.restore();
}

function drawStampDot(c2d, cx, cy, index) {
  const radius = index % 2 === 0 ? 10.5 : 7;
  c2d.save();
  c2d.fillStyle = '#000000';
  c2d.beginPath();
  c2d.arc(cx, cy, radius, 0, Math.PI * 2);
  c2d.fill();
  c2d.restore();
}

function stampDotsIcon(size = 26) {
  return (
    `<svg class="icon icon--stamp-dots" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    'fill="currentColor" stroke="none" aria-hidden="true" focusable="false">' +
    '<circle cx="7" cy="9" r="3.2"/>' +
    '<circle cx="16.5" cy="7.5" r="2.6"/>' +
    '<circle cx="13" cy="16.5" r="3.6"/>' +
    '</svg>'
  );
}

function drawStampMark(c2d, kind, x, y, index) {
  if (kind === 'dots') {
    drawStampDot(c2d, x, y, index);
    return;
  }
  const jitter = ((index * 37) % 31 - 15) * (Math.PI / 180);
  const filled = index % 3 !== 1;
  drawFivePointStar(c2d, x, y, 14.5, 6.5, jitter, filled);
}

/**
 * Create the Draw (Doodle) creative mode controller.
 *
 * @param {Object} ctx
 * @returns {{ id: string, mount: () => void, unmount: () => void, isEmpty: () => boolean, getExport: () => Object, onSettingsChanged: (settings: Object) => void }}
 */
export function createDoodleMode(ctx) {
  const {
    paperEl,
    canvasEl,
    overlayEl,
    trayEl,
    zoomDialogEl,
    getSettings,
    onStateChange,
    onToast,
    openStickerLibrary,
    fitPaper,
  } = ctx;

  // Persistent draft state across mount/unmount cycles
  let draftHeight = PAPER_LENGTHS[0].rows; // Default: Short (400px = 5 cm)
  let draftCanvas = createWhiteCanvas(T02_WIDTH_PX, draftHeight);
  let draftCtx = draftCanvas.getContext('2d', { willReadFrequently: true });
  let blank = true;

  // Tool state — default to Chunky (14px) on first visit
  let activeTool = 'chunky'; // 'thin' | 'chunky' | 'giant' | 'stamp' | 'eraser'
  let stampKind = 'stars'; // 'stars' | 'dots'
  let showStampPicker = false;

  // History stacks (up to 30 edit snapshots)
  const undoStack = [];
  const redoStack = [];

  // Mounted lifecycle & transient UI state
  let mounted = false;
  let resizeObserver = null;
  let pendingCrop = null; // { targetRows, label, reason } | null
  let placement = null; // { sticker, img, x, y, size, rotation } | null

  // Active drawing stroke state
  let strokeState = null;

  // Clear button 1.5s hold state
  let clearHold = null;

  // Zoom editor state
  let zoomOpen = false;
  let zoomMode = 'width'; // 'fit' | 'width'
  let zoomHandTool = false;
  let lastZoomScrollTop = 0;
  let zoomCanvasEl = null;
  let zoomStageEl = null;
  let zoomOpenerEl = null;
  let zoomCleanupFns = [];

  // Cached tray references for fast state syncing without tearing down hold/focus
  let trayRefs = {};

  function getMaxAllowedRows(settingsOverride) {
    const settings = settingsOverride || getSettings?.() || {};
    const maxMm = Number(settings.maxLengthMm);
    if (!Number.isFinite(maxMm) || maxMm <= 0) return 800;
    return Math.max(PAPER_LENGTHS[0].rows, mmToPx(maxMm));
  }

  function getVisibleLengths(settingsOverride) {
    const maxRows = getMaxAllowedRows(settingsOverride);
    const allowed = PAPER_LENGTHS.filter((len) => len.rows <= maxRows);
    return allowed.length > 0 ? allowed : [PAPER_LENGTHS[0]];
  }

  function captureSnapshot() {
    return {
      width: draftCanvas.width,
      height: draftCanvas.height,
      imageData: draftCtx.getImageData(0, 0, draftCanvas.width, draftCanvas.height),
    };
  }

  function pushUndoSnapshot(snapshot) {
    if (!snapshot) return;
    undoStack.push(snapshot);
    while (undoStack.length > MAX_HISTORY) {
      undoStack.shift();
    }
    redoStack.length = 0;
  }

  function applyDraftSize(newHeight, preserveContent = true) {
    const targetH = Math.max(160, Math.round(newHeight));
    if (draftCanvas.height !== targetH) {
      const nextCanvas = createWhiteCanvas(T02_WIDTH_PX, targetH);
      const nextCtx = nextCanvas.getContext('2d', { willReadFrequently: true });
      if (preserveContent) {
        nextCtx.drawImage(draftCanvas, 0, 0);
      }
      draftCanvas = nextCanvas;
      draftCtx = nextCtx;
      draftHeight = targetH;
    }

    if (mounted) {
      syncCanvasDimensions();
      syncVisibleCanvases();
    }
  }

  function restoreSnapshot(snapshot) {
    if (!snapshot) return;
    applyDraftSize(snapshot.height, false);
    draftCtx.putImageData(snapshot.imageData, 0, 0);
    recomputeEmptyAndNotify();
    syncVisibleCanvases();
    renderOverlay();
    renderTray();
    if (zoomOpen) {
      renderZoomDialog();
    }
  }

  function syncCanvasDimensions() {
    if (canvasEl.width !== T02_WIDTH_PX) {
      canvasEl.width = T02_WIDTH_PX;
    }
    if (canvasEl.height !== draftHeight) {
      canvasEl.height = draftHeight;
    }
    paperEl?.style.setProperty('--paper-rows', String(draftHeight));
    fitPaper?.(draftHeight);
  }

  function syncVisibleCanvases() {
    if (mounted && canvasEl) {
      const visCtx = canvasEl.getContext('2d');
      if (visCtx) {
        visCtx.fillStyle = '#ffffff';
        visCtx.fillRect(0, 0, canvasEl.width, canvasEl.height);
        visCtx.drawImage(draftCanvas, 0, 0);
      }
    }
    if (zoomOpen && zoomCanvasEl) {
      if (zoomCanvasEl.width !== T02_WIDTH_PX) zoomCanvasEl.width = T02_WIDTH_PX;
      if (zoomCanvasEl.height !== draftHeight) zoomCanvasEl.height = draftHeight;
      const zCtx = zoomCanvasEl.getContext('2d');
      if (zCtx) {
        zCtx.fillStyle = '#ffffff';
        zCtx.fillRect(0, 0, zoomCanvasEl.width, zoomCanvasEl.height);
        zCtx.drawImage(draftCanvas, 0, 0);
      }
    }
  }

  function recomputeEmptyAndNotify() {
    const prevBlank = blank;
    blank = !hasDarkInkInRange(draftCanvas, 0, draftCanvas.height);
    if (prevBlank !== blank) {
      renderOverlay();
    }
    updateTrayControlStates();
    onStateChange?.();
  }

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

  // =========================================================================
  // Smooth Drawing & Stamp Trail Engine (shared by main stage & zoom canvas)
  // =========================================================================

  function paintBrushSegment(fromMid, ctrl, toMid, width, color) {
    draftCtx.save();
    draftCtx.strokeStyle = color;
    draftCtx.lineWidth = width;
    draftCtx.lineCap = 'round';
    draftCtx.lineJoin = 'round';
    draftCtx.beginPath();
    draftCtx.moveTo(fromMid.x, fromMid.y);
    draftCtx.quadraticCurveTo(ctrl.x, ctrl.y, toMid.x, toMid.y);
    draftCtx.stroke();
    draftCtx.restore();
  }

  function paintBrushDot(pt, width, color) {
    draftCtx.save();
    draftCtx.fillStyle = color;
    draftCtx.beginPath();
    draftCtx.arc(pt.x, pt.y, width / 2, 0, Math.PI * 2);
    draftCtx.fill();
    draftCtx.restore();
  }

  function beginStroke(targetCanvas, e) {
    if (placement || pendingCrop) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (strokeState) return;
    if (blank && activeTool === 'eraser') return;

    e.preventDefault();

    // Hide stamp picker popover immediately as soon as the kid starts drawing
    if (showStampPicker) {
      showStampPicker = false;
      renderOverlay();
    }

    const pt = clientToCanvasPoint(targetCanvas, e.clientX, e.clientY);
    const beforeSnapshot = captureSnapshot();

    try {
      targetCanvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    strokeState = {
      canvas: targetCanvas,
      pointerId: e.pointerId,
      tool: activeTool,
      stampKind,
      beforeSnapshot,
      lastPt: pt,
      lastMid: pt,
      stampDistAccum: 0,
      stampIndex: 0,
      dirty: true,
    };

    if (activeTool === 'stamp') {
      drawStampMark(draftCtx, stampKind, pt.x, pt.y, 0);
      strokeState.stampIndex = 1;
      playStamp();
    } else {
      const color = activeTool === 'eraser' ? '#ffffff' : '#000000';
      const width = BRUSH_WIDTHS[activeTool] || BRUSH_WIDTHS.chunky;
      paintBrushDot(pt, width, color);
    }

    // Immediately dismiss empty state on first non-eraser mark
    if (blank && activeTool !== 'eraser') {
      blank = false;
      renderOverlay();
      updateTrayControlStates();
      onStateChange?.();
    }

    syncVisibleCanvases();
  }

  function moveStroke(targetCanvas, e) {
    if (!strokeState || strokeState.pointerId !== e.pointerId || strokeState.canvas !== targetCanvas) {
      return;
    }

    e.preventDefault();
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const samples = events.length > 0 ? events : [e];

    if (strokeState.tool === 'stamp') {
      const spacing = strokeState.stampKind === 'dots' ? STAMP_DOT_SPACING : STAMP_STAR_SPACING;
      for (const ev of samples) {
        const pt = clientToCanvasPoint(targetCanvas, ev.clientX, ev.clientY);
        let dx = pt.x - strokeState.lastPt.x;
        let dy = pt.y - strokeState.lastPt.y;
        let segLen = Math.hypot(dx, dy);

        while (segLen > 0.001 && strokeState.stampDistAccum + segLen >= spacing) {
          const need = spacing - strokeState.stampDistAccum;
          const t = need / segLen;
          const sx = strokeState.lastPt.x + dx * t;
          const sy = strokeState.lastPt.y + dy * t;
          drawStampMark(draftCtx, strokeState.stampKind, sx, sy, strokeState.stampIndex++);
          strokeState.lastPt = { x: sx, y: sy };
          strokeState.stampDistAccum = 0;
          dx = pt.x - sx;
          dy = pt.y - sy;
          segLen = Math.hypot(dx, dy);
        }

        strokeState.stampDistAccum += segLen;
        strokeState.lastPt = pt;
      }
      syncVisibleCanvases();
      return;
    }

    const color = strokeState.tool === 'eraser' ? '#ffffff' : '#000000';
    const width = BRUSH_WIDTHS[strokeState.tool] || BRUSH_WIDTHS.chunky;

    for (const ev of samples) {
      const pt = clientToCanvasPoint(targetCanvas, ev.clientX, ev.clientY);
      const mid = {
        x: (strokeState.lastPt.x + pt.x) / 2,
        y: (strokeState.lastPt.y + pt.y) / 2,
      };
      paintBrushSegment(strokeState.lastMid, strokeState.lastPt, mid, width, color);
      strokeState.lastPt = pt;
      strokeState.lastMid = mid;
    }

    syncVisibleCanvases();
  }

  function finishStroke(targetCanvas, e) {
    if (!strokeState || strokeState.pointerId !== e.pointerId || strokeState.canvas !== targetCanvas) {
      return;
    }

    const active = strokeState;
    strokeState = null;

    if (active.tool !== 'stamp') {
      const color = active.tool === 'eraser' ? '#ffffff' : '#000000';
      const width = BRUSH_WIDTHS[active.tool] || BRUSH_WIDTHS.chunky;
      draftCtx.save();
      draftCtx.strokeStyle = color;
      draftCtx.lineWidth = width;
      draftCtx.lineCap = 'round';
      draftCtx.lineJoin = 'round';
      draftCtx.beginPath();
      draftCtx.moveTo(active.lastMid.x, active.lastMid.y);
      draftCtx.lineTo(active.lastPt.x, active.lastPt.y);
      draftCtx.stroke();
      draftCtx.restore();
    }

    try {
      if (targetCanvas.hasPointerCapture?.(active.pointerId)) {
        targetCanvas.releasePointerCapture(active.pointerId);
      }
    } catch {
      // Ignore capture errors
    }

    if (active.dirty) {
      pushUndoSnapshot(active.beforeSnapshot);
    }

    syncVisibleCanvases();
    recomputeEmptyAndNotify();
    if (zoomOpen) {
      updateZoomToolbarStates();
    }
  }

  function cancelActiveStroke() {
    if (!strokeState) return;
    const active = strokeState;
    strokeState = null;
    try {
      if (active.canvas.hasPointerCapture?.(active.pointerId)) {
        active.canvas.releasePointerCapture(active.pointerId);
      }
    } catch {
      // Ignore
    }
    if (active.dirty) {
      pushUndoSnapshot(active.beforeSnapshot);
    }
    syncVisibleCanvases();
    recomputeEmptyAndNotify();
  }

  // Stage canvas listeners
  function onStagePointerDown(e) {
    beginStroke(canvasEl, e);
  }
  function onStagePointerMove(e) {
    moveStroke(canvasEl, e);
  }
  function onStagePointerUp(e) {
    finishStroke(canvasEl, e);
  }

  // =========================================================================
  // Undo / Redo / Clear
  // =========================================================================

  function performUndo() {
    if (undoStack.length === 0) return;
    const current = captureSnapshot();
    redoStack.push(current);
    const prev = undoStack.pop();
    playUndo();
    restoreSnapshot(prev);
  }

  function performRedo() {
    if (redoStack.length === 0) return;
    const current = captureSnapshot();
    undoStack.push(current);
    const next = redoStack.pop();
    playPop();
    restoreSnapshot(next);
  }

  function performClear() {
    if (blank) return;
    pushUndoSnapshot(captureSnapshot());
    draftCtx.fillStyle = '#ffffff';
    draftCtx.fillRect(0, 0, draftCanvas.width, draftCanvas.height);
    pendingCrop = null;
    playUndo();
    syncVisibleCanvases();
    recomputeEmptyAndNotify();
    renderOverlay();
    onToast?.('Paper cleared — tap Undo to bring it back!');
  }

  // =========================================================================
  // Paper Length Switching & Gentle Crop Prompt
  // =========================================================================

  function requestLengthChange(targetRows, label, reason = 'user') {
    if (targetRows === draftHeight) {
      pendingCrop = null;
      renderOverlay();
      return;
    }

    if (targetRows < draftHeight && hasDarkInkInRange(draftCanvas, targetRows, draftHeight)) {
      pendingCrop = { targetRows, label, reason };
      playPop();
      renderOverlay();
      return;
    }

    applyLengthChange(targetRows, label);
  }

  function applyLengthChange(targetRows, label) {
    pendingCrop = null;
    pushUndoSnapshot(captureSnapshot());
    applyDraftSize(targetRows, true);
    playPop();
    recomputeEmptyAndNotify();
    renderOverlay();
    renderTray();
    if (label) {
      onToast?.(`Paper set to ${label}`);
    }
  }

  // =========================================================================
  // Interactive Sticker Placement Mode (on overlayEl before stamping!)
  // =========================================================================

  function clampPlacement(p) {
    const pad = 28;
    p.size = clamp(Math.round(p.size), 56, 356);
    p.x = clamp(p.x, pad, T02_WIDTH_PX - pad);
    p.y = clamp(p.y, pad, draftHeight - pad);
  }

  async function enterStickerPlacement(rawSticker) {
    const sticker =
      typeof rawSticker === 'string'
        ? getStickerById(rawSticker)
        : rawSticker?.svg
          ? rawSticker
          : rawSticker?.id
            ? getStickerById(rawSticker.id)
            : null;

    if (!sticker) return;

    try {
      const img = await svgToImage(sticker.svg);
      if (!mounted) return;
      showStampPicker = false;
      pendingCrop = null;
      const defaultSize = Math.min(200, Math.round(draftHeight * 0.56));
      placement = {
        sticker,
        img,
        x: T02_WIDTH_PX / 2,
        y: draftHeight / 2,
        size: defaultSize,
        rotation: 0,
      };
      clampPlacement(placement);
      playPop();
      renderOverlay();
      renderTray();
    } catch {
      playError();
      onToast?.('Could not load that sticker.');
    }
  }

  function cancelStickerPlacement() {
    if (!placement) return;
    placement = null;
    playPop();
    renderOverlay();
    renderTray();
  }

  function commitStickerPlacement() {
    if (!placement) return;
    const { img, x, y, size, rotation } = placement;
    pushUndoSnapshot(captureSnapshot());

    draftCtx.save();
    draftCtx.translate(x, y);
    draftCtx.rotate((rotation * Math.PI) / 180);
    draftCtx.drawImage(img, -size / 2, -size / 2, size, size);
    draftCtx.restore();

    placement = null;
    playStamp();
    syncVisibleCanvases();
    recomputeEmptyAndNotify();
    renderOverlay();
    renderTray();
    onToast?.('Sticker stamped!');
  }

  function attachPlacementGestures(hitLayer) {
    const pointers = new Map();
    let dragStart = null;
    let pinchStart = null;

    function updatePinchOrDragStart() {
      if (!placement) return;
      if (pointers.size === 1) {
        const [pt] = pointers.values();
        dragStart = {
          px: pt.x,
          py: pt.y,
          startX: placement.x,
          startY: placement.y,
        };
        pinchStart = null;
      } else if (pointers.size >= 2) {
        const [p1, p2] = Array.from(pointers.values());
        pinchStart = {
          dist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          angle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
          midX: (p1.x + p2.x) / 2,
          midY: (p1.y + p2.y) / 2,
          startX: placement.x,
          startY: placement.y,
          startSize: placement.size,
          startRot: placement.rotation,
        };
        dragStart = null;
      } else {
        dragStart = null;
        pinchStart = null;
      }
    }

    hitLayer.addEventListener('pointerdown', (e) => {
      if (!placement) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try {
        hitLayer.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }
      pointers.set(e.pointerId, clientToCanvasPoint(canvasEl, e.clientX, e.clientY));
      updatePinchOrDragStart();
    });

    hitLayer.addEventListener('pointermove', (e) => {
      if (!placement || !pointers.has(e.pointerId)) return;
      e.preventDefault();
      pointers.set(e.pointerId, clientToCanvasPoint(canvasEl, e.clientX, e.clientY));

      if (pinchStart && pointers.size >= 2) {
        const [p1, p2] = Array.from(pointers.values());
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        placement.size = pinchStart.startSize * (dist / pinchStart.dist);
        placement.rotation = pinchStart.startRot + ((angle - pinchStart.angle) * 180) / Math.PI;
        placement.x = pinchStart.startX + (midX - pinchStart.midX);
        placement.y = pinchStart.startY + (midY - pinchStart.midY);
        clampPlacement(placement);
        positionPlacementPreviewNode();
      } else if (dragStart && pointers.size === 1) {
        const pt = pointers.get(e.pointerId);
        placement.x = dragStart.startX + (pt.x - dragStart.px);
        placement.y = dragStart.startY + (pt.y - dragStart.py);
        clampPlacement(placement);
        positionPlacementPreviewNode();
      }
    });

    const onUp = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try {
        if (hitLayer.hasPointerCapture?.(e.pointerId)) {
          hitLayer.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      updatePinchOrDragStart();
    };

    hitLayer.addEventListener('pointerup', onUp);
    hitLayer.addEventListener('pointercancel', onUp);
  }

  let placementPreviewBox = null;

  function positionPlacementPreviewNode() {
    if (!placement || !placementPreviewBox) return;
    const m = getPaperMetricsInOverlay();
    const w = placement.size * m.scaleX;
    const h = placement.size * m.scaleY;
    const left = m.offsetX + (placement.x - placement.size / 2) * m.scaleX;
    const top = m.offsetY + (placement.y - placement.size / 2) * m.scaleY;

    placementPreviewBox.style.left = `${left}px`;
    placementPreviewBox.style.top = `${top}px`;
    placementPreviewBox.style.width = `${w}px`;
    placementPreviewBox.style.height = `${h}px`;
    placementPreviewBox.style.transform = `rotate(${placement.rotation}deg)`;
  }

  // =========================================================================
  // Overlay Rendering (NEVER touches exported canvas pixels!)
  // =========================================================================

  function renderOverlay() {
    if (!mounted || !overlayEl) return;
    overlayEl.innerHTML = '';
    placementPreviewBox = null;

    const m = getPaperMetricsInOverlay();

    // 1. Empty paper hint (removed on first mark or while placing sticker)
    if (blank && !placement && !pendingCrop) {
      const emptyWrap = document.createElement('div');
      emptyWrap.className = 'paper__empty';
      if (m.width > 0 && m.height > 0) {
        emptyWrap.style.left = `${m.offsetX}px`;
        emptyWrap.style.top = `${m.offsetY}px`;
        emptyWrap.style.right = 'auto';
        emptyWrap.style.bottom = 'auto';
        emptyWrap.style.width = `${m.width}px`;
        emptyWrap.style.height = `${m.height}px`;
      }
      emptyWrap.innerHTML =
        `<span class="paper__empty-icon" aria-hidden="true">${icon('draw', 48)}</span>` +
        '<p class="paper__empty-text">Draw something fun!</p>';
      overlayEl.appendChild(emptyWrap);
    }

    // 2. Interactive sticker placement preview
    if (placement) {
      const hitLayer = document.createElement('div');
      hitLayer.style.position = 'absolute';
      hitLayer.style.left = `${m.offsetX}px`;
      hitLayer.style.top = `${m.offsetY}px`;
      hitLayer.style.width = `${m.width}px`;
      hitLayer.style.height = `${m.height}px`;
      hitLayer.style.pointerEvents = 'auto';
      hitLayer.style.touchAction = 'none';
      hitLayer.style.cursor = 'grab';
      hitLayer.setAttribute('aria-label', `Position ${placement.sticker.name} sticker`);

      attachPlacementGestures(hitLayer);

      const box = document.createElement('div');
      box.className = 'sticker-selection';
      box.style.transformOrigin = 'center center';
      box.style.display = 'flex';
      box.style.alignItems = 'center';
      box.style.justifyContent = 'center';
      box.innerHTML =
        '<span class="sticker-selection__handle sticker-selection__handle--nw"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--ne"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--sw"></span>' +
        '<span class="sticker-selection__handle sticker-selection__handle--se"></span>';

      const imgEl = document.createElement('img');
      imgEl.src = placement.img.src;
      imgEl.alt = '';
      imgEl.draggable = false;
      imgEl.style.width = '100%';
      imgEl.style.height = '100%';
      imgEl.style.objectFit = 'contain';
      imgEl.style.pointerEvents = 'none';
      box.appendChild(imgEl);

      placementPreviewBox = box;
      overlayEl.append(hitLayer, box);
      positionPlacementPreviewNode();
      return;
    }

    // 3. Gentle inline crop confirmation prompt when shortening over existing ink
    if (pendingCrop) {
      const cropY = m.offsetY + pendingCrop.targetRows * m.scaleY;
      const cropH = Math.max(0, (draftHeight - pendingCrop.targetRows) * m.scaleY);

      if (cropH > 0) {
        const shade = document.createElement('div');
        shade.setAttribute('aria-hidden', 'true');
        shade.style.position = 'absolute';
        shade.style.left = `${m.offsetX}px`;
        shade.style.top = `${cropY}px`;
        shade.style.width = `${m.width}px`;
        shade.style.height = `${cropH}px`;
        shade.style.background = 'repeating-linear-gradient(-45deg, rgba(181,33,54,0.16) 0 8px, rgba(255,229,104,0.24) 8px 16px)';
        shade.style.borderTop = '2px dashed var(--danger, #b52136)';
        shade.style.pointerEvents = 'none';
        overlayEl.appendChild(shade);
      }

      const card = document.createElement('div');
      card.className = 'preview-alert';
      card.setAttribute('role', 'alertdialog');
      card.setAttribute('aria-label', 'Confirm shortening paper');
      card.style.position = 'absolute';
      card.style.left = '12px';
      card.style.right = '12px';
      card.style.bottom = '12px';
      card.style.flexDirection = 'column';
      card.style.gap = '10px';
      card.style.pointerEvents = 'auto';
      card.style.zIndex = '4';
      card.style.boxShadow = '0 6px 20px rgba(48, 41, 57, 0.24)';

      const text = document.createElement('p');
      text.style.font = 'var(--type-body)';
      text.textContent =
        pendingCrop.reason === 'settings'
          ? `Max length changed to ${pendingCrop.label}. Trim bottom of drawing to fit?`
          : `Shortening to ${pendingCrop.label} will trim the bottom part of your drawing.`;

      const actions = document.createElement('div');
      actions.style.display = 'grid';
      actions.style.gridTemplateColumns = '1fr 1fr';
      actions.style.gap = '8px';
      actions.style.width = '100%';

      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'btn';
      keepBtn.dataset.action = 'cancel-crop';
      keepBtn.innerHTML = `<span class="btn__face">${icon('close', 20)}<span class="btn__label">Keep</span></span>`;
      keepBtn.addEventListener('click', () => {
        playPop();
        pendingCrop = null;
        renderOverlay();
      });

      const trimBtn = document.createElement('button');
      trimBtn.type = 'button';
      trimBtn.className = 'btn btn--danger-soft';
      trimBtn.dataset.action = 'confirm-crop';
      trimBtn.innerHTML = `<span class="btn__face">${icon('check', 20)}<span class="btn__label">Trim</span></span>`;
      trimBtn.addEventListener('click', () => {
        const { targetRows, label } = pendingCrop;
        applyLengthChange(targetRows, label);
      });

      actions.append(keepBtn, trimBtn);
      card.append(text, actions);
      overlayEl.appendChild(card);

      requestAnimationFrame(() => {
        if (keepBtn.isConnected) keepBtn.focus();
      });
      return;
    }

    // 4. Stamp Brush Stars / Dots floating picker pill
    if (showStampPicker && activeTool === 'stamp') {
      const picker = document.createElement('div');
      picker.setAttribute('role', 'group');
      picker.setAttribute('aria-label', 'Stamp brush shape');
      picker.style.position = 'absolute';
      picker.style.left = '50%';
      picker.style.bottom = '10px';
      picker.style.transform = 'translateX(-50%)';
      picker.style.display = 'inline-flex';
      picker.style.alignItems = 'center';
      picker.style.gap = '8px';
      picker.style.padding = '6px';
      picker.style.background = 'var(--surface, #fffdf7)';
      picker.style.border = 'var(--stroke, 2px solid #302939)';
      picker.style.borderRadius = 'var(--radius-pill, 999px)';
      picker.style.boxShadow = '0 6px 18px rgba(48, 41, 57, 0.2)';
      picker.style.pointerEvents = 'auto';
      picker.style.zIndex = '4';

      const starsBtn = document.createElement('button');
      starsBtn.type = 'button';
      starsBtn.className = 'btn btn--pill';
      starsBtn.dataset.action = 'stamp-stars';
      starsBtn.setAttribute('aria-pressed', String(stampKind === 'stars'));
      starsBtn.innerHTML = `<span class="btn__face">${icon('star-outline', 22)}<span class="btn__label">Stars</span></span>`;
      starsBtn.addEventListener('click', () => {
        stampKind = 'stars';
        showStampPicker = false;
        playPop();
        renderOverlay();
        renderTray();
        onToast?.('Star stamp brush!');
      });

      const dotsBtn = document.createElement('button');
      dotsBtn.type = 'button';
      dotsBtn.className = 'btn btn--pill';
      dotsBtn.dataset.action = 'stamp-dots';
      dotsBtn.setAttribute('aria-pressed', String(stampKind === 'dots'));
      dotsBtn.innerHTML =
        '<span class="btn__face"><span class="brush-dot brush-dot--chunky" aria-hidden="true"></span><span class="btn__label">Dots</span></span>';
      dotsBtn.addEventListener('click', () => {
        stampKind = 'dots';
        showStampPicker = false;
        playPop();
        renderOverlay();
        renderTray();
        onToast?.('Dots stamp brush!');
      });

      picker.append(starsBtn, dotsBtn);
      overlayEl.appendChild(picker);
    }
  }

  // =========================================================================
  // Hold-to-Clear (1.5s progress ring, cancels on release/leave/cancel/blur)
  // =========================================================================

  function cancelClearHold() {
    if (!clearHold) return;
    const h = clearHold;
    clearHold = null;
    if (h.rafId) cancelAnimationFrame(h.rafId);
    if (h.pointerId !== null) {
      try {
        if (h.btn.hasPointerCapture?.(h.pointerId)) {
          h.btn.releasePointerCapture(h.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    h.btn.classList.remove('is-holding');
    h.btn.removeAttribute('data-holding');
    h.btn.style.setProperty('--hold-progress', '0');
  }

  function wireClearHoldButton(btn) {
    let suppressNextClick = false;
    let suppressTimer = 0;

    function startHold(source, token) {
      if (btn.disabled || clearHold) return;
      btn.classList.add('is-holding');
      btn.dataset.holding = 'true';
      btn.style.setProperty('--hold-progress', '0.02');

      const state = {
        btn,
        source,
        pointerId: source === 'pointer' ? token : null,
        key: source === 'keyboard' ? token : null,
        startMs: performance.now(),
        rafId: 0,
      };
      clearHold = state;

      const tick = (now) => {
        if (clearHold !== state) return;
        const progress = (now - state.startMs) / CLEAR_HOLD_MS;
        if (progress >= 1) {
          btn.style.setProperty('--hold-progress', '1');
          cancelClearHold();
          suppressNextClick = true;
          clearTimeout(suppressTimer);
          suppressTimer = setTimeout(() => {
            suppressNextClick = false;
          }, 450);
          performClear();
          return;
        }
        btn.style.setProperty('--hold-progress', progress.toFixed(4));
        state.rafId = requestAnimationFrame(tick);
      };

      state.rafId = requestAnimationFrame(tick);
    }

    btn.addEventListener('contextmenu', (e) => e.preventDefault());

    btn.addEventListener('pointerdown', (e) => {
      if (btn.disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try {
        btn.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }
      startHold('pointer', e.pointerId);
    });

    btn.addEventListener('pointermove', (e) => {
      if (!clearHold || clearHold.source !== 'pointer' || clearHold.pointerId !== e.pointerId) return;
      const rect = btn.getBoundingClientRect();
      const pad = 16;
      if (
        e.clientX < rect.left - pad ||
        e.clientX > rect.right + pad ||
        e.clientY < rect.top - pad ||
        e.clientY > rect.bottom + pad
      ) {
        cancelClearHold();
      }
    });

    btn.addEventListener('pointerup', (e) => {
      if (clearHold && clearHold.source === 'pointer' && clearHold.pointerId === e.pointerId) {
        cancelClearHold();
      }
    });

    btn.addEventListener('pointerleave', () => {
      if (clearHold && clearHold.source === 'pointer') cancelClearHold();
    });

    btn.addEventListener('pointercancel', () => {
      if (clearHold && clearHold.source === 'pointer') cancelClearHold();
    });

    btn.addEventListener('lostpointercapture', () => {
      if (clearHold && clearHold.source === 'pointer') cancelClearHold();
    });

    btn.addEventListener('keydown', (e) => {
      if (btn.disabled) return;
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (e.repeat) return;
      startHold('keyboard', e.key);
    });

    btn.addEventListener('keyup', (e) => {
      if (clearHold && clearHold.source === 'keyboard' && clearHold.key === e.key) {
        e.preventDefault();
        cancelClearHold();
      }
    });

    btn.addEventListener('blur', () => {
      cancelClearHold();
    });

    btn.addEventListener('click', (e) => {
      if (suppressNextClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClick = false;
        clearTimeout(suppressTimer);
        return;
      }
      if (!btn.disabled) {
        onToast?.('Hold Clear for 1.5 seconds to erase paper');
      }
    });
  }

  // =========================================================================
  // Full-Height Zoomed Strip Editor (zoomDialogEl)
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

  function closeZoomEditor(restoreFocus = true) {
    if (!zoomOpen) return;
    cancelActiveStroke();
    if (zoomStageEl) {
      lastZoomScrollTop = zoomStageEl.scrollTop;
    }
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
    syncVisibleCanvases();
    recomputeEmptyAndNotify();
    renderTray();
    if (restoreFocus && zoomOpenerEl?.isConnected) {
      zoomOpenerEl.focus();
    }
    zoomOpenerEl = null;
  }

  function updateZoomToolbarStates() {
    if (!zoomOpen || !zoomDialogEl) return;
    const undoBtn = zoomDialogEl.querySelector('[data-action="zoom-undo"]');
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  }

  function applyZoomStageLayout() {
    if (!zoomStageEl || !zoomCanvasEl) return;
    const zoomPaper = zoomStageEl.querySelector('.paper');
    if (!zoomPaper) return;

    zoomStageEl.classList.toggle('zoom-stage--fit', zoomMode === 'fit');
    zoomStageEl.classList.toggle('zoom-stage--hand', zoomHandTool);

    if (zoomMode === 'fit') {
      const availW = Math.max(120, zoomStageEl.clientWidth - 32);
      const availH = Math.max(120, zoomStageEl.clientHeight - 40);
      const fitW = Math.min(T02_WIDTH_PX, availW, (availH * T02_WIDTH_PX) / draftHeight);
      zoomPaper.style.width = `${Math.floor(fitW)}px`;
      zoomPaper.style.maxWidth = 'none';
      zoomPaper.style.maxHeight = 'none';
    } else {
      const availW = Math.max(120, zoomStageEl.clientWidth - 32);
      const widthPx = Math.min(T02_WIDTH_PX, availW);
      zoomPaper.style.width = `${Math.floor(widthPx)}px`;
      zoomPaper.style.maxWidth = 'none';
      zoomPaper.style.maxHeight = 'none';
    }
  }

  function renderZoomDialog() {
    if (!zoomOpen || !zoomDialogEl) return;
    teardownZoomListeners();

    zoomDialogEl.innerHTML = '';
    zoomDialogEl.classList.add('sheet', 'sheet--zoom');
    zoomDialogEl.setAttribute('aria-labelledby', 'zoom-draw-title');

    // Header
    const head = document.createElement('header');
    head.className = 'sheet__head';

    const title = document.createElement('h2');
    title.id = 'zoom-draw-title';
    title.className = 'sheet__title';
    title.tabIndex = -1;
    title.textContent = 'Zoom Draw';

    const toolbar = document.createElement('div');
    toolbar.className = 'zoom-toolbar';

    // Fit / Width toggle
    const fitToggleBtn = document.createElement('button');
    fitToggleBtn.type = 'button';
    fitToggleBtn.className = 'btn btn--pill';
    fitToggleBtn.dataset.action = 'zoom-fit-toggle';
    fitToggleBtn.setAttribute('aria-pressed', String(zoomMode === 'width'));
    fitToggleBtn.setAttribute('aria-label', zoomMode === 'width' ? 'Switch to fit whole strip' : 'Switch to full width view');
    fitToggleBtn.innerHTML = `<span class="btn__face">${icon('zoom', 20)}<span class="btn__label">${zoomMode === 'width' ? 'Width' : 'Fit'}</span></span>`;
    fitToggleBtn.addEventListener('click', () => {
      playPop();
      zoomMode = zoomMode === 'width' ? 'fit' : 'width';
      fitToggleBtn.setAttribute('aria-pressed', String(zoomMode === 'width'));
      fitToggleBtn.querySelector('.btn__label').textContent = zoomMode === 'width' ? 'Width' : 'Fit';
      applyZoomStageLayout();
    });

    // Hand pan toggle
    const handBtn = document.createElement('button');
    handBtn.type = 'button';
    handBtn.className = 'btn btn--icon btn--square';
    handBtn.dataset.action = 'zoom-hand';
    handBtn.setAttribute('aria-pressed', String(zoomHandTool));
    handBtn.setAttribute('aria-label', zoomHandTool ? 'Hand pan active — tap to draw' : 'Switch to Hand pan tool');
    handBtn.innerHTML = `<span class="btn__face">${icon('hand', 26)}</span>`;
    handBtn.addEventListener('click', () => {
      playPop();
      zoomHandTool = !zoomHandTool;
      handBtn.setAttribute('aria-pressed', String(zoomHandTool));
      handBtn.setAttribute('aria-label', zoomHandTool ? 'Hand pan active — tap to draw' : 'Switch to Hand pan tool');
      applyZoomStageLayout();
    });

    // Undo button inside zoom
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--icon btn--square';
    undoBtn.dataset.action = 'zoom-undo';
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.setAttribute('aria-label', 'Undo');
    undoBtn.innerHTML = `<span class="btn__face">${icon('undo', 24)}</span>`;
    undoBtn.addEventListener('click', () => {
      performUndo();
    });

    // Done button
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--primary';
    doneBtn.dataset.action = 'zoom-done';
    doneBtn.innerHTML = `<span class="btn__face">${icon('check', 22)}<span class="btn__label">Done</span></span>`;
    doneBtn.addEventListener('click', () => {
      playPop();
      closeZoomEditor(true);
    });

    toolbar.append(fitToggleBtn, handBtn, undoBtn, doneBtn);
    head.append(title, toolbar);

    // Body: zoomable scrollable paper stage
    const stage = document.createElement('div');
    stage.className = 'zoom-stage';
    zoomStageEl = stage;

    const zPaper = document.createElement('div');
    zPaper.className = 'paper';
    zPaper.style.setProperty('--paper-rows', String(draftHeight));
    zPaper.style.margin = 'var(--paper-tear) 0';

    const zCanvas = document.createElement('canvas');
    zCanvas.width = T02_WIDTH_PX;
    zCanvas.height = draftHeight;
    zCanvas.className = 'paper__canvas';
    zoomCanvasEl = zCanvas;

    zPaper.appendChild(zCanvas);
    stage.appendChild(zPaper);

    // Desktop drag-scroll fallback when Hand tool is active
    let panDrag = null;
    const onZPointerDown = (e) => {
      if (zoomHandTool) {
        if (e.pointerType === 'mouse' && e.button === 0) {
          panDrag = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: stage.scrollLeft,
            scrollTop: stage.scrollTop,
          };
          try {
            zCanvas.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignore
          }
        }
        return;
      }
      beginStroke(zCanvas, e);
    };

    const onZPointerMove = (e) => {
      if (zoomHandTool) {
        if (panDrag && panDrag.pointerId === e.pointerId) {
          stage.scrollLeft = panDrag.scrollLeft - (e.clientX - panDrag.startX);
          stage.scrollTop = panDrag.scrollTop - (e.clientY - panDrag.startY);
        }
        return;
      }
      moveStroke(zCanvas, e);
    };

    const onZPointerUp = (e) => {
      if (panDrag && panDrag.pointerId === e.pointerId) {
        panDrag = null;
        try {
          if (zCanvas.hasPointerCapture?.(e.pointerId)) {
            zCanvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        return;
      }
      finishStroke(zCanvas, e);
    };

    zCanvas.addEventListener('pointerdown', onZPointerDown);
    zCanvas.addEventListener('pointermove', onZPointerMove);
    zCanvas.addEventListener('pointerup', onZPointerUp);
    zCanvas.addEventListener('pointercancel', onZPointerUp);

    // Footer: quick brush switcher rail inside zoom editor
    const footer = document.createElement('footer');
    footer.className = 'sheet__actions';
    footer.style.justifyContent = 'center';

    const toolRail = document.createElement('div');
    toolRail.className = 'rail';
    toolRail.style.width = '100%';
    toolRail.style.justifyContent = 'center';

    const zoomTools = [
      { id: 'thin', label: 'Thin brush', content: '<span class="brush-dot brush-dot--thin" aria-hidden="true"></span>' },
      { id: 'chunky', label: 'Chunky brush', content: '<span class="brush-dot brush-dot--chunky" aria-hidden="true"></span>' },
      { id: 'giant', label: 'Giant brush', content: '<span class="brush-dot brush-dot--giant" aria-hidden="true"></span>' },
      {
        id: 'stamp',
        label: `Stamp brush (${stampKind === 'stars' ? 'Stars' : 'Dots'})`,
        content:
          activeTool === 'stamp'
            ? stampKind === 'stars'
              ? icon('star-filled', 26)
              : stampDotsIcon(26)
            : icon('stamp', 26),
      },
      { id: 'eraser', label: 'Eraser', content: icon('eraser', 26) },
    ];

    const zToolBtns = [];
    for (const t of zoomTools) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn--icon btn--square';
      b.dataset.tool = t.id;
      b.setAttribute('aria-label', t.label);
      b.setAttribute('aria-pressed', String(!zoomHandTool && activeTool === t.id));
      b.innerHTML = `<span class="btn__face">${t.content}</span>`;
      b.addEventListener('click', () => {
        playPop();
        if (t.id === 'stamp' && activeTool === 'stamp' && !zoomHandTool) {
          stampKind = stampKind === 'stars' ? 'dots' : 'stars';
          onToast?.(stampKind === 'stars' ? 'Stamp brush: Stars' : 'Stamp brush: Dots');
        }
        activeTool = t.id;
        zoomHandTool = false;
        handBtn.setAttribute('aria-pressed', 'false');
        applyZoomStageLayout();
        for (const other of zToolBtns) {
          const isSel = other.dataset.tool === activeTool;
          other.setAttribute('aria-pressed', String(isSel));
          if (other.dataset.tool === 'stamp') {
            other.querySelector('.btn__face').innerHTML = isSel
              ? stampKind === 'stars'
                ? icon('star-filled', 26)
                : stampDotsIcon(26)
              : icon('stamp', 26);
          }
        }
      });
      zToolBtns.push(b);
      toolRail.appendChild(b);
    }

    footer.appendChild(toolRail);
    zoomDialogEl.append(head, stage, footer);

    const onDialogCancel = (e) => {
      e.preventDefault();
      closeZoomEditor(true);
    };
    const onResize = () => applyZoomStageLayout();

    zoomDialogEl.addEventListener('cancel', onDialogCancel);
    window.addEventListener('resize', onResize);

    zoomCleanupFns.push(() => {
      zCanvas.removeEventListener('pointerdown', onZPointerDown);
      zCanvas.removeEventListener('pointermove', onZPointerMove);
      zCanvas.removeEventListener('pointerup', onZPointerUp);
      zCanvas.removeEventListener('pointercancel', onZPointerUp);
      zoomDialogEl.removeEventListener('cancel', onDialogCancel);
      window.removeEventListener('resize', onResize);
    });

    syncVisibleCanvases();
    requestAnimationFrame(() => {
      applyZoomStageLayout();
      if (zoomStageEl && lastZoomScrollTop > 0) {
        zoomStageEl.scrollTop = lastZoomScrollTop;
      }
      title.focus();
    });
  }

  function openZoomEditor(opener) {
    if (!zoomDialogEl || zoomOpen) return;
    cancelActiveStroke();
    showStampPicker = false;
    renderOverlay();

    zoomOpenerEl = opener || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    zoomOpen = true;
    zoomHandTool = false;
    zoomMode = draftHeight > 400 ? 'width' : 'fit';

    zoomDialogEl.classList.add('sheet', 'sheet--zoom');
    if (!zoomDialogEl.open) {
      zoomDialogEl.showModal();
    }
    renderZoomDialog();
  }

  // =========================================================================
  // Tray Rendering (3 rows matching Astra's exact Draw spec)
  // =========================================================================

  function updateTrayControlStates() {
    if (!mounted) return;
    if (trayRefs.undoBtn) trayRefs.undoBtn.disabled = undoStack.length === 0;
    if (trayRefs.redoBtn) trayRefs.redoBtn.disabled = redoStack.length === 0;
    if (trayRefs.clearBtn) trayRefs.clearBtn.disabled = blank;
  }

  function selectTool(toolId) {
    playPop();
    if (toolId === 'stamp') {
      if (activeTool === 'stamp') {
        stampKind = stampKind === 'stars' ? 'dots' : 'stars';
        showStampPicker = true;
        onToast?.(stampKind === 'stars' ? 'Stamp brush: Stars' : 'Stamp brush: Dots');
      } else {
        activeTool = 'stamp';
        showStampPicker = true;
      }
    } else {
      activeTool = toolId;
      showStampPicker = false;
    }
    renderTray();
    renderOverlay();
  }

  function renderPlacementTray() {
    trayEl.innerHTML = '';
    trayRefs = {};

    // Row 1: Size & Rotate controls for pending sticker
    const row1 = document.createElement('div');
    row1.className = 'tray__row';

    const smallerBtn = document.createElement('button');
    smallerBtn.type = 'button';
    smallerBtn.className = 'btn';
    smallerBtn.dataset.action = 'place-smaller';
    smallerBtn.setAttribute('aria-label', 'Make sticker smaller');
    smallerBtn.innerHTML = `<span class="btn__face">${icon('minus', 24)}<span class="btn__label">Smaller</span></span>`;
    smallerBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.size = Math.round(placement.size * 0.85);
      clampPlacement(placement);
      positionPlacementPreviewNode();
    });

    const biggerBtn = document.createElement('button');
    biggerBtn.type = 'button';
    biggerBtn.className = 'btn';
    biggerBtn.dataset.action = 'place-bigger';
    biggerBtn.setAttribute('aria-label', 'Make sticker bigger');
    biggerBtn.innerHTML = `<span class="btn__face">${icon('plus', 24)}<span class="btn__label">Bigger</span></span>`;
    biggerBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.size = Math.round(placement.size * 1.15);
      clampPlacement(placement);
      positionPlacementPreviewNode();
    });

    const rotateBtn = document.createElement('button');
    rotateBtn.type = 'button';
    rotateBtn.className = 'btn';
    rotateBtn.dataset.action = 'place-rotate';
    rotateBtn.setAttribute('aria-label', 'Rotate sticker 15 degrees');
    rotateBtn.innerHTML = `<span class="btn__face">${icon('rotate', 24)}<span class="btn__label">Rotate</span></span>`;
    rotateBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.rotation = (placement.rotation + 15) % 360;
      positionPlacementPreviewNode();
    });

    row1.append(smallerBtn, biggerBtn, rotateBtn);

    // Row 2: Cancel & Place
    const row2 = document.createElement('div');
    row2.className = 'tray__row';
    row2.style.gridTemplateColumns = 'minmax(0, 1fr) minmax(0, 1.6fr)';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.dataset.action = 'place-cancel';
    cancelBtn.innerHTML = `<span class="btn__face">${icon('close', 24)}<span class="btn__label">Cancel</span></span>`;
    cancelBtn.addEventListener('click', cancelStickerPlacement);

    const placeBtn = document.createElement('button');
    placeBtn.type = 'button';
    placeBtn.className = 'btn btn--primary';
    placeBtn.dataset.action = 'place-confirm';
    placeBtn.innerHTML = `<span class="btn__face">${icon('check', 26)}<span class="btn__label">Place</span></span>`;
    placeBtn.addEventListener('click', commitStickerPlacement);

    row2.append(cancelBtn, placeBtn);

    // Row 3: Friendly placement hint
    const row3 = document.createElement('div');
    row3.className = 'tray__row';
    row3.style.justifyItems = 'center';
    const hint = document.createElement('p');
    hint.style.font = 'var(--type-note)';
    hint.style.color = 'var(--ink-muted)';
    hint.style.textAlign = 'center';
    hint.textContent = 'Drag or pinch sticker, then tap Place!';
    row3.appendChild(hint);

    trayEl.append(row1, row2, row3);
  }

  function renderTray() {
    if (!mounted || !trayEl) return;
    cancelClearHold();

    if (placement) {
      renderPlacementTray();
      return;
    }

    trayEl.innerHTML = '';
    trayRefs = {};

    // --- Row 1: Rail of six 56px square brush/tool buttons (6px gaps) ---
    const row1 = document.createElement('div');
    row1.className = 'tray__row rail';
    row1.setAttribute('role', 'group');
    row1.setAttribute('aria-label', 'Brushes and tools');

    const row1Tools = [
      {
        id: 'thin',
        action: 'tool-thin',
        label: 'Thin brush',
        html: '<span class="brush-dot brush-dot--thin" aria-hidden="true"></span>',
      },
      {
        id: 'chunky',
        action: 'tool-chunky',
        label: 'Chunky brush',
        html: '<span class="brush-dot brush-dot--chunky" aria-hidden="true"></span>',
      },
      {
        id: 'giant',
        action: 'tool-giant',
        label: 'Giant brush',
        html: '<span class="brush-dot brush-dot--giant" aria-hidden="true"></span>',
      },
      {
        id: 'stamp',
        action: 'tool-stamp',
        label: `Stamp brush (${stampKind === 'stars' ? 'Stars' : 'Dots'})`,
        html:
          activeTool === 'stamp'
            ? stampKind === 'stars'
              ? icon('star-filled', 26)
              : stampDotsIcon(26)
            : icon('stamp', 28),
      },
      {
        id: 'eraser',
        action: 'tool-eraser',
        label: 'Eraser',
        html: icon('eraser', 28),
      },
    ];

    for (const tool of row1Tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--icon btn--square';
      btn.dataset.action = tool.action;
      btn.setAttribute('aria-label', tool.label);
      btn.setAttribute('aria-pressed', String(activeTool === tool.id));
      btn.innerHTML = `<span class="btn__face">${tool.html}</span>`;
      btn.addEventListener('click', () => selectTool(tool.id));
      row1.appendChild(btn);
    }

    // 6th button: Magnifier / Zoom editor
    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'btn btn--icon btn--square';
    zoomBtn.dataset.action = 'open-zoom';
    zoomBtn.setAttribute('aria-label', 'Zoom in to draw details');
    zoomBtn.innerHTML = `<span class="btn__face">${icon('zoom', 28)}</span>`;
    zoomBtn.addEventListener('click', () => {
      playPop();
      openZoomEditor(zoomBtn);
    });
    row1.appendChild(zoomBtn);

    // --- Row 2: 4 equal buttons (Undo, Redo, Hold to clear, Add sticker) ---
    const row2 = document.createElement('div');
    row2.className = 'tray__row';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--icon';
    undoBtn.dataset.action = 'undo';
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.setAttribute('aria-label', 'Undo');
    undoBtn.innerHTML = `<span class="btn__face">${icon('undo', 26)}</span>`;
    undoBtn.addEventListener('click', performUndo);

    const redoBtn = document.createElement('button');
    redoBtn.type = 'button';
    redoBtn.className = 'btn btn--icon';
    redoBtn.dataset.action = 'redo';
    redoBtn.disabled = redoStack.length === 0;
    redoBtn.setAttribute('aria-label', 'Redo');
    redoBtn.innerHTML = `<span class="btn__face">${icon('redo', 26)}</span>`;
    redoBtn.addEventListener('click', performRedo);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn--icon btn--danger-soft btn--clear';
    clearBtn.dataset.action = 'clear';
    clearBtn.disabled = blank;
    clearBtn.setAttribute('aria-label', 'Hold to clear paper');
    clearBtn.innerHTML =
      '<span class="btn__face">' +
        '<svg class="hold-ring" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">' +
          '<circle class="hold-ring__track" cx="24" cy="24" r="20"/>' +
          '<circle class="hold-ring__progress" cx="24" cy="24" r="20" pathLength="100"/>' +
        '</svg>' +
        icon('trash', 24) +
      '</span>';
    wireClearHoldButton(clearBtn);

    const addStickerBtn = document.createElement('button');
    addStickerBtn.type = 'button';
    addStickerBtn.className = 'btn';
    addStickerBtn.dataset.action = 'add-sticker';
    addStickerBtn.setAttribute('aria-label', 'Add sticker to drawing');
    addStickerBtn.innerHTML =
      `<span class="btn__face" style="padding:0 6px;gap:4px;font-size:0.875rem;">${icon('stickers', 22)}<span class="btn__label">Sticker</span></span>`;
    addStickerBtn.addEventListener('click', () => {
      playPop();
      showStampPicker = false;
      renderOverlay();
      openStickerLibrary?.((sticker) => {
        enterStickerPlacement(sticker);
      });
    });

    trayRefs = { undoBtn, redoBtn, clearBtn };
    row2.append(undoBtn, redoBtn, clearBtn, addStickerBtn);

    // --- Row 3: Short / Medium / Long paper silhouette chips ---
    const row3 = document.createElement('div');
    row3.className = 'tray__row';
    row3.setAttribute('role', 'group');
    row3.setAttribute('aria-label', 'Paper length');

    const visibleLengths = getVisibleLengths();
    for (const len of visibleLengths) {
      const isSelected = draftHeight === len.rows;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'btn chip';
      chip.dataset.action = `length-${len.id}`;
      chip.setAttribute('aria-pressed', String(isSelected));
      chip.setAttribute('aria-label', `${len.name} paper, ${len.label}`);
      chip.innerHTML =
        '<span class="btn__face">' +
          `<span class="length-chip__paper ${len.paperClass}" aria-hidden="true"></span>` +
          `<span class="btn__label">${len.label}</span>` +
        '</span>';
      chip.addEventListener('click', () => {
        requestLengthChange(len.rows, len.label, 'user');
      });
      row3.appendChild(chip);
    }

    trayEl.append(row1, row2, row3);
  }

  // =========================================================================
  // Global Window / Keyboard Listeners (cleaned up on unmount)
  // =========================================================================

  function onWindowBlur() {
    cancelClearHold();
    cancelActiveStroke();
  }

  function onKeyDown(e) {
    if (!mounted || zoomOpen) return;
    if (e.key === 'Escape') {
      if (placement) {
        e.preventDefault();
        cancelStickerPlacement();
      } else if (pendingCrop) {
        e.preventDefault();
        pendingCrop = null;
        renderOverlay();
      } else if (showStampPicker) {
        e.preventDefault();
        showStampPicker = false;
        renderOverlay();
      }
    } else if (e.key === 'Enter' && placement) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'BUTTON') {
        e.preventDefault();
        commitStickerPlacement();
      }
    }
  }

  // =========================================================================
  // Lifecycle API
  // =========================================================================

  function mount() {
    if (mounted) return;
    mounted = true;

    // Respect maxLengthMm if canvas is empty and currently exceeds cap
    const maxRows = getMaxAllowedRows();
    if (blank && draftHeight > maxRows) {
      const allowed = getVisibleLengths();
      const target = allowed[allowed.length - 1];
      applyDraftSize(target.rows, false);
    }

    syncCanvasDimensions();
    syncVisibleCanvases();

    canvasEl.addEventListener('pointerdown', onStagePointerDown);
    canvasEl.addEventListener('pointermove', onStagePointerMove);
    canvasEl.addEventListener('pointerup', onStagePointerUp);
    canvasEl.addEventListener('pointercancel', onStagePointerUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('keydown', onKeyDown);

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!mounted) return;
        if (placement) {
          positionPlacementPreviewNode();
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
    cancelClearHold();
    cancelActiveStroke();
    if (zoomOpen) {
      closeZoomEditor(false);
    }
    placement = null;
    pendingCrop = null;
    showStampPicker = false;
    mounted = false;

    canvasEl.removeEventListener('pointerdown', onStagePointerDown);
    canvasEl.removeEventListener('pointermove', onStagePointerMove);
    canvasEl.removeEventListener('pointerup', onStagePointerUp);
    canvasEl.removeEventListener('pointercancel', onStagePointerUp);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('keydown', onKeyDown);

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
    trayRefs = {};
  }

  function isEmpty() {
    return blank;
  }

  function getExport() {
    const cleanCopyCanvas = createWhiteCanvas(T02_WIDTH_PX, draftHeight);
    const exportCtx = cleanCopyCanvas.getContext('2d');
    exportCtx.drawImage(draftCanvas, 0, 0);
    return {
      canvas: cleanCopyCanvas,
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
      title: 'Doodle',
    };
  }

  function onSettingsChanged(settings) {
    const maxRows = getMaxAllowedRows(settings);
    const allowed = getVisibleLengths(settings);
    const largestAllowed = allowed[allowed.length - 1];

    if (draftHeight > maxRows) {
      if (blank || !hasDarkInkInRange(draftCanvas, largestAllowed.rows, draftHeight)) {
        applyDraftSize(largestAllowed.rows, true);
        recomputeEmptyAndNotify();
      } else if (mounted) {
        pendingCrop = {
          targetRows: largestAllowed.rows,
          label: largestAllowed.label,
          reason: 'settings',
        };
      }
    }

    if (mounted) {
      renderTray();
      renderOverlay();
    }
  }

  return {
    id: 'doodle',
    mount,
    unmount,
    isEmpty,
    getExport,
    onSettingsChanged,
  };
}
