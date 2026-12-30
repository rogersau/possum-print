/**
 * Draw (Doodle) Mode for Possum Print (v2 Simplified Studio)
 *
 * Implements Astra's v2 Draw mode spec:
 * - Always 384px wide backing canvas; Short (400 / 5 cm default), Medium (600 / 7.5 cm), Long (800 / 10 cm)
 * - Default first-visit state: Short (5 cm) + Chunky (14px) brush
 * - Smooth continuous pointer strokes with quadratic midpoint interpolation & pointer capture
 * - 8-button, 2-row integrated tray (128px):
 *   - Row 1 (5 equal cells): Thin (6px), Chunky (14px, default), Giant (26px), Eraser (26px), Undo (quiet)
 *   - Row 2 (action row): Left [More (ellipsis, or active stamp icon when stamping), Mirror (Off / Side-by-Side / 4-Way), Hold-to-Clear (1.5s ring)] + Right [shared PRINT hero]
 * - Live Drawing Mirror: Off, Side-by-Side (x = 192), 4-Way Kaleidoscope (x = 192 & y = draftHeight / 2)
 *   with non-printable dashed guide lines strictly in overlayEl & Zoomed Strip Editor
 * - More Drawing Tools bottom sheet (via ctx.openPickerSheet):
 *   - Drawing Mirror (Off / Side-by-Side / 4-Way), Redo, Add Sticker (interactive Place/Cancel overlay),
 *     Stamp Brush (Stars / Dots), Zoom Editor (full-height Fit/Width + Hand pan), Paper Length silhouettes (5 / 7.5 / 10 cm)
 * - Non-printable empty state hint & placement preview strictly inside overlayEl
 * - 30-step undo/redo history & offscreen draft preserved across mode switches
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

const MIRROR_MODES = Object.freeze([
  {
    id: 'off',
    label: 'Off',
    iconName: 'mirror',
    pickerIcon: 'draw',
    ariaLabel: 'Drawing mirror: Off. Tap for side-by-side mirror.',
    toast: 'Mirror Off',
  },
  {
    id: 'vertical',
    label: 'Side-by-Side',
    iconName: 'mirror',
    pickerIcon: 'mirror',
    ariaLabel: 'Drawing mirror: Side-by-Side. Tap for 4-way mirror.',
    toast: 'Mirror On! Draw one side',
  },
  {
    id: 'quad',
    label: '4-Way',
    iconName: 'mirror-4',
    pickerIcon: 'mirror-4',
    ariaLabel: 'Drawing mirror: 4-Way Kaleidoscope. Tap to turn off.',
    toast: '4-Way Mirror! Try a snowflake',
  },
]);

function getMirrorMeta(mode) {
  return MIRROR_MODES.find((item) => item.id === mode) || MIRROR_MODES[0];
}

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

function drawFivePointStar(c2d, cx, cy, outerR, innerR, rotRad, filled, flipX = false, flipY = false) {
  c2d.save();
  c2d.translate(cx, cy);
  if (flipX || flipY) {
    c2d.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  }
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
    `style="width:${size}px;height:${size}px;flex:0 0 ${size}px;" ` +
    'fill="currentColor" stroke="none" aria-hidden="true" focusable="false">' +
    '<circle cx="7" cy="9" r="3.2"/>' +
    '<circle cx="16.5" cy="7.5" r="2.6"/>' +
    '<circle cx="13" cy="16.5" r="3.6"/>' +
    '</svg>'
  );
}

function drawStampMark(c2d, kind, x, y, index, flipX = false, flipY = false) {
  if (kind === 'dots') {
    drawStampDot(c2d, x, y, index);
    return;
  }
  const jitter = ((index * 37) % 31 - 15) * (Math.PI / 180);
  const filled = index % 3 !== 1;
  drawFivePointStar(c2d, x, y, 14.5, 6.5, jitter, filled, flipX, flipY);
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

  // Persistent draft state across mount/unmount cycles
  let draftHeight = PAPER_LENGTHS[0].rows; // Default: Short (400px = 5 cm)
  let draftCanvas = createWhiteCanvas(T02_WIDTH_PX, draftHeight);
  let draftCtx = draftCanvas.getContext('2d', { willReadFrequently: true });
  let blank = true;

  // Tool state — default to Chunky (14px) on first visit
  let activeTool = 'chunky'; // 'thin' | 'chunky' | 'giant' | 'stamp' | 'eraser'
  let stampKind = 'stars'; // 'stars' | 'dots'
  let mirrorMode = 'off'; // 'off' | 'vertical' | 'quad'

  // History stacks (up to 30 edit snapshots)
  const undoStack = [];
  const redoStack = [];

  // Mounted lifecycle & transient UI state
  let mounted = false;
  let resizeObserver = null;
  let pendingCrop = null; // { targetRows, label, reason } | null
  let placement = null; // { sticker, img, x, y, size, rotation } | null
  let renderedTrayMode = null; // 'main' | 'placement' | null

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
  let zoomOverlayEl = null;
  let zoomStageEl = null;
  let zoomOpenerEl = null;
  let zoomCleanupFns = [];

  // Cached tray references for fast in-place syncing without tearing down focus/hold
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
    const width = draftCanvas.width;
    const height = draftCanvas.height;
    const data = draftCtx.getImageData(0, 0, width, height).data;
    const pixelCount = width * height;
    const bits = new Uint8Array(Math.ceil(pixelCount / 8));

    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      // 1 = dark ink pixel (< 128), 0 = white paper
      if (data[idx + 3] > 20 && (data[idx] + data[idx + 1] + data[idx + 2]) < 384) {
        bits[i >> 3] |= 1 << (i & 7);
      }
    }

    return { width, height, bits };
  }

  function unpackSnapshot(snapshot) {
    const { width, height, bits } = snapshot;
    const imageData = draftCtx.createImageData(width, height);
    const data = imageData.data;
    const pixelCount = width * height;

    for (let i = 0; i < pixelCount; i++) {
      const isDark = (bits[i >> 3] & (1 << (i & 7))) !== 0;
      const v = isDark ? 0 : 255;
      const idx = i * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }

    return imageData;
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
    const prevScroll = zoomOpen && zoomStageEl ? zoomStageEl.scrollTop : 0;
    const activeZoomEl =
      zoomOpen && zoomDialogEl && zoomDialogEl.contains(document.activeElement)
        ? document.activeElement
        : null;

    applyDraftSize(snapshot.height, false);
    const unpacked = unpackSnapshot(snapshot);
    draftCtx.putImageData(unpacked, 0, 0);
    recomputeEmptyAndNotify();
    syncVisibleCanvases();
    renderOverlay();
    syncTrayStates();

    if (zoomOpen && zoomDialogEl) {
      const zPaper = zoomStageEl?.querySelector('.paper');
      if (zPaper) {
        zPaper.style.setProperty('--paper-rows', String(draftHeight));
      }
      applyZoomStageLayout();
      syncZoomMirrorGuide();
      updateZoomToolbarStates();
      if (zoomStageEl) {
        zoomStageEl.scrollTop = prevScroll;
      }
      if (activeZoomEl) {
        if (activeZoomEl.disabled) {
          zoomDialogEl.querySelector('[data-action="zoom-done"]')?.focus({ preventScroll: true });
        } else if (document.activeElement !== activeZoomEl && activeZoomEl.isConnected) {
          activeZoomEl.focus({ preventScroll: true });
        }
      }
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
    syncTrayStates();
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
  // Smooth Drawing, Mirror Symmetry & Stamp Trail Engine (stage & zoom)
  // =========================================================================

  function getMirroredPoints(pt, mode = mirrorMode) {
    if (mode === 'vertical') {
      return [pt, { x: T02_WIDTH_PX - pt.x, y: pt.y }];
    }
    if (mode === 'quad') {
      return [
        pt,
        { x: T02_WIDTH_PX - pt.x, y: pt.y },
        { x: pt.x, y: draftHeight - pt.y },
        { x: T02_WIDTH_PX - pt.x, y: draftHeight - pt.y },
      ];
    }
    return [pt];
  }

  function setMirrorMode(nextMode, { announce = true } = {}) {
    const meta = getMirrorMeta(nextMode);
    mirrorMode = meta.id;
    syncTrayStates();
    renderOverlay();
    syncZoomMirrorGuide();
    if (announce) {
      playPop();
      onToast?.(meta.toast);
    }
  }

  function cycleMirrorMode() {
    const idx = MIRROR_MODES.findIndex((item) => item.id === mirrorMode);
    const next = MIRROR_MODES[(idx + 1) % MIRROR_MODES.length];
    setMirrorMode(next.id, { announce: true });
  }

  function paintBrushSegment(fromMid, ctrl, toMid, width, color, mode = mirrorMode) {
    const fromPts = getMirroredPoints(fromMid, mode);
    const ctrlPts = getMirroredPoints(ctrl, mode);
    const toPts = getMirroredPoints(toMid, mode);
    draftCtx.save();
    draftCtx.strokeStyle = color;
    draftCtx.lineWidth = width;
    draftCtx.lineCap = 'round';
    draftCtx.lineJoin = 'round';
    for (let i = 0; i < fromPts.length; i++) {
      draftCtx.beginPath();
      draftCtx.moveTo(fromPts[i].x, fromPts[i].y);
      draftCtx.quadraticCurveTo(ctrlPts[i].x, ctrlPts[i].y, toPts[i].x, toPts[i].y);
      draftCtx.stroke();
    }
    draftCtx.restore();
  }

  function paintBrushLine(fromPt, toPt, width, color, mode = mirrorMode) {
    const fromPts = getMirroredPoints(fromPt, mode);
    const toPts = getMirroredPoints(toPt, mode);
    draftCtx.save();
    draftCtx.strokeStyle = color;
    draftCtx.lineWidth = width;
    draftCtx.lineCap = 'round';
    draftCtx.lineJoin = 'round';
    for (let i = 0; i < fromPts.length; i++) {
      draftCtx.beginPath();
      draftCtx.moveTo(fromPts[i].x, fromPts[i].y);
      draftCtx.lineTo(toPts[i].x, toPts[i].y);
      draftCtx.stroke();
    }
    draftCtx.restore();
  }

  function paintBrushDot(pt, width, color, mode = mirrorMode) {
    const points = getMirroredPoints(pt, mode);
    draftCtx.save();
    draftCtx.fillStyle = color;
    for (const p of points) {
      draftCtx.beginPath();
      draftCtx.arc(p.x, p.y, width / 2, 0, Math.PI * 2);
      draftCtx.fill();
    }
    draftCtx.restore();
  }

  function stampAt(pt, kind = stampKind, index = 0, mode = mirrorMode) {
    const points = getMirroredPoints(pt, mode);
    for (let i = 0; i < points.length; i++) {
      const flipX = i === 1 || i === 3;
      const flipY = i === 2 || i === 3;
      drawStampMark(draftCtx, kind, points[i].x, points[i].y, index, flipX, flipY);
    }
  }

  function beginStroke(targetCanvas, e) {
    if (placement || pendingCrop) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (strokeState) return;
    if (blank && activeTool === 'eraser') return;

    e.preventDefault();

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
      mirrorMode,
      beforeSnapshot,
      lastPt: pt,
      lastMid: pt,
      stampDistAccum: 0,
      stampIndex: 0,
      dirty: true,
    };

    if (activeTool === 'stamp') {
      stampAt(pt, stampKind, 0, strokeState.mirrorMode);
      strokeState.stampIndex = 1;
      playStamp();
    } else {
      const color = activeTool === 'eraser' ? '#ffffff' : '#000000';
      const width = BRUSH_WIDTHS[activeTool] || BRUSH_WIDTHS.chunky;
      paintBrushDot(pt, width, color, strokeState.mirrorMode);
    }

    // Immediately dismiss empty state on first non-eraser mark
    if (blank && activeTool !== 'eraser') {
      blank = false;
      renderOverlay();
      syncTrayStates();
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
          stampAt({ x: sx, y: sy }, strokeState.stampKind, strokeState.stampIndex++, strokeState.mirrorMode);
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
      paintBrushSegment(strokeState.lastMid, strokeState.lastPt, mid, width, color, strokeState.mirrorMode);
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
      paintBrushLine(active.lastMid, active.lastPt, width, color, active.mirrorMode);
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
    const clearHadFocus = trayRefs.clearBtn && document.activeElement === trayRefs.clearBtn;
    pushUndoSnapshot(captureSnapshot());
    draftCtx.fillStyle = '#ffffff';
    draftCtx.fillRect(0, 0, draftCanvas.width, draftCanvas.height);
    pendingCrop = null;
    playUndo();
    syncVisibleCanvases();
    recomputeEmptyAndNotify();
    renderOverlay();
    if (clearHadFocus && trayRefs.undoBtn && !trayRefs.undoBtn.disabled) {
      trayRefs.undoBtn.focus({ preventScroll: true });
    }
    onToast?.('Paper cleared', {
      actionLabel: 'Undo',
      onAction: () => performUndo(),
    });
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
      trayEl.querySelector('[data-action="place-confirm"]')?.focus({ preventScroll: true });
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
    trayRefs.moreBtn?.focus({ preventScroll: true });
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
    trayRefs.moreBtn?.focus({ preventScroll: true });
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

  function createMirrorGuideElement(mode, metrics = null) {
    if (mode !== 'vertical' && mode !== 'quad') return null;

    const guide = document.createElement('div');
    guide.className = 'mirror-guide';
    guide.dataset.mirrorGuide = mode;
    guide.setAttribute('aria-hidden', 'true');
    guide.style.position = 'absolute';
    guide.style.pointerEvents = 'none';
    guide.style.userSelect = 'none';
    guide.style.overflow = 'hidden';

    if (metrics && metrics.width > 0 && metrics.height > 0) {
      guide.style.left = `${metrics.offsetX}px`;
      guide.style.top = `${metrics.offsetY}px`;
      guide.style.width = `${metrics.width}px`;
      guide.style.height = `${metrics.height}px`;
    } else {
      guide.style.inset = '0';
    }

    const vLine = document.createElement('div');
    vLine.style.position = 'absolute';
    vLine.style.top = '0';
    vLine.style.bottom = '0';
    vLine.style.left = '50%';
    vLine.style.width = '0';
    vLine.style.borderLeft = '2px dashed rgba(255, 107, 74, 0.55)';
    vLine.style.transform = 'translateX(-1px)';
    vLine.style.pointerEvents = 'none';
    guide.appendChild(vLine);

    if (mode === 'quad') {
      const hLine = document.createElement('div');
      hLine.style.position = 'absolute';
      hLine.style.left = '0';
      hLine.style.right = '0';
      hLine.style.top = '50%';
      hLine.style.height = '0';
      hLine.style.borderTop = '2px dashed rgba(255, 107, 74, 0.55)';
      hLine.style.transform = 'translateY(-1px)';
      hLine.style.pointerEvents = 'none';

      const dot = document.createElement('div');
      dot.style.position = 'absolute';
      dot.style.left = '50%';
      dot.style.top = '50%';
      dot.style.width = '8px';
      dot.style.height = '8px';
      dot.style.borderRadius = '50%';
      dot.style.background = 'rgba(255, 107, 74, 0.65)';
      dot.style.transform = 'translate(-50%, -50%)';
      dot.style.pointerEvents = 'none';

      guide.append(hLine, dot);
    }

    return guide;
  }

  function syncZoomMirrorGuide() {
    if (!zoomOpen || !zoomOverlayEl) return;
    zoomOverlayEl.innerHTML = '';
    const guide = createMirrorGuideElement(mirrorMode);
    if (guide) {
      zoomOverlayEl.appendChild(guide);
    }
  }

  function renderOverlay() {
    if (!mounted || !overlayEl) return;
    overlayEl.innerHTML = '';
    placementPreviewBox = null;

    const m = getPaperMetricsInOverlay();

    // 0. Non-printable symmetry guide line (never drawn into draftCanvas!)
    if (mirrorMode !== 'off' && !placement && !pendingCrop) {
      const guide = createMirrorGuideElement(mirrorMode, m);
      if (guide) {
        overlayEl.appendChild(guide);
      }
    }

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
        shade.style.background =
          'repeating-linear-gradient(-45deg, rgba(181,33,54,0.16) 0 8px, rgba(255,229,104,0.24) 8px 16px)';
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
      keepBtn.className = 'btn btn--tool';
      keepBtn.dataset.action = 'cancel-crop';
      keepBtn.innerHTML = `<span class="btn__face">${icon('close', 20)}<span class="btn__label">Keep</span></span>`;
      keepBtn.addEventListener('click', () => {
        playPop();
        pendingCrop = null;
        renderOverlay();
      });

      const trimBtn = document.createElement('button');
      trimBtn.type = 'button';
      trimBtn.className = 'btn btn--tool btn--danger-soft';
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
  // More Drawing Tools Bottom Sheet (via ctx.openPickerSheet)
  // =========================================================================

  function openMoreSheet() {
    if (typeof openPickerSheet !== 'function') return;
    cancelClearHold();
    cancelActiveStroke();

    openPickerSheet({
      title: 'More Drawing Tools',
      renderBody(bodyEl, close) {
        // 0. Drawing Mirror (Off, Side-by-Side, 4-Way)
        const mirrorGroup = document.createElement('div');
        mirrorGroup.className = 'picker-group';

        const mirrorLabel = document.createElement('div');
        mirrorLabel.className = 'settings-group__label';
        mirrorLabel.textContent = 'Drawing Mirror';

        const mirrorRow = document.createElement('div');
        mirrorRow.setAttribute('role', 'group');
        mirrorRow.setAttribute('aria-label', 'Drawing mirror mode');
        mirrorRow.style.display = 'grid';
        mirrorRow.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
        mirrorRow.style.gap = '8px';

        for (const opt of MIRROR_MODES) {
          const isSelected = mirrorMode === opt.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--tool picker-tile';
          btn.dataset.action = `mirror-${opt.id}`;
          btn.setAttribute('aria-pressed', String(isSelected));
          btn.setAttribute('aria-label', `Drawing mirror: ${opt.label}`);
          btn.innerHTML =
            '<span class="btn__face" style="padding:6px 4px;gap:3px;">' +
              icon(opt.pickerIcon, 24) +
              `<span class="picker-tile__label">${opt.label}</span>` +
            '</span>';
          btn.addEventListener('click', () => {
            setMirrorMode(opt.id, { announce: true });
            close();
          });
          mirrorRow.appendChild(btn);
        }

        mirrorGroup.append(mirrorLabel, mirrorRow);

        // 1. Quick actions: Redo, Add Sticker, Zoom Editor
        const actionsGroup = document.createElement('div');
        actionsGroup.className = 'picker-group';

        const actionsGrid = document.createElement('div');
        actionsGrid.style.display = 'grid';
        actionsGrid.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
        actionsGrid.style.gap = '8px';

        const redoBtn = document.createElement('button');
        redoBtn.type = 'button';
        redoBtn.className = 'btn btn--tool';
        redoBtn.dataset.action = 'redo';
        redoBtn.disabled = redoStack.length === 0;
        redoBtn.setAttribute('aria-label', 'Redo');
        redoBtn.innerHTML = `<span class="btn__face">${icon('redo', 22)}<span class="btn__label">Redo</span></span>`;
        redoBtn.addEventListener('click', () => {
          performRedo();
          close();
        });

        const stickerBtn = document.createElement('button');
        stickerBtn.type = 'button';
        stickerBtn.className = 'btn btn--tool';
        stickerBtn.dataset.action = 'add-sticker';
        stickerBtn.setAttribute('aria-label', 'Add sticker to drawing');
        stickerBtn.innerHTML = `<span class="btn__face">${icon('stickers', 22)}<span class="btn__label">Sticker</span></span>`;
        stickerBtn.addEventListener('click', () => {
          playPop();
          close();
          openStickerLibrary?.((sticker) => {
            enterStickerPlacement(sticker);
          });
        });

        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'btn btn--tool';
        zoomBtn.dataset.action = 'open-zoom';
        zoomBtn.setAttribute('aria-label', 'Zoom in to draw details');
        zoomBtn.innerHTML = `<span class="btn__face">${icon('zoom', 22)}<span class="btn__label">Zoom</span></span>`;
        zoomBtn.addEventListener('click', () => {
          playPop();
          close();
          openZoomEditor(trayRefs.moreBtn);
        });

        actionsGrid.append(redoBtn, stickerBtn, zoomBtn);
        actionsGroup.appendChild(actionsGrid);

        // 2. Stamp Brush: Stars / Dots
        const stampGroup = document.createElement('div');
        stampGroup.className = 'picker-group';

        const stampLabel = document.createElement('div');
        stampLabel.className = 'settings-group__label';
        stampLabel.textContent = 'Stamp Brush';

        const stampRow = document.createElement('div');
        stampRow.setAttribute('role', 'group');
        stampRow.setAttribute('aria-label', 'Stamp brush shape');
        stampRow.style.display = 'grid';
        stampRow.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
        stampRow.style.gap = '8px';

        const starsBtn = document.createElement('button');
        starsBtn.type = 'button';
        starsBtn.className = 'btn btn--tool';
        starsBtn.dataset.action = 'stamp-stars';
        starsBtn.setAttribute('aria-pressed', String(activeTool === 'stamp' && stampKind === 'stars'));
        starsBtn.innerHTML = `<span class="btn__face">${icon('star-filled', 24)}<span class="btn__label">Stars</span></span>`;
        starsBtn.addEventListener('click', () => {
          activeTool = 'stamp';
          stampKind = 'stars';
          playPop();
          syncTrayStates();
          close();
          onToast?.('Star stamp brush!');
        });

        const dotsBtn = document.createElement('button');
        dotsBtn.type = 'button';
        dotsBtn.className = 'btn btn--tool';
        dotsBtn.dataset.action = 'stamp-dots';
        dotsBtn.setAttribute('aria-pressed', String(activeTool === 'stamp' && stampKind === 'dots'));
        dotsBtn.innerHTML = `<span class="btn__face">${stampDotsIcon(24)}<span class="btn__label">Dots</span></span>`;
        dotsBtn.addEventListener('click', () => {
          activeTool = 'stamp';
          stampKind = 'dots';
          playPop();
          syncTrayStates();
          close();
          onToast?.('Dots stamp brush!');
        });

        stampRow.append(starsBtn, dotsBtn);
        stampGroup.append(stampLabel, stampRow);

        // 3. Paper Length silhouettes (5 / 7.5 / 10 cm, respecting maxLengthMm)
        const lengthGroup = document.createElement('div');
        lengthGroup.className = 'picker-group';

        const lengthLabel = document.createElement('div');
        lengthLabel.className = 'settings-group__label';
        lengthLabel.textContent = 'Paper Length';

        const visibleLengths = getVisibleLengths();
        const lengthRow = document.createElement('div');
        lengthRow.setAttribute('role', 'group');
        lengthRow.setAttribute('aria-label', 'Paper length');
        lengthRow.style.display = 'grid';
        lengthRow.style.gridTemplateColumns = `repeat(${visibleLengths.length}, minmax(0, 1fr))`;
        lengthRow.style.gap = '8px';

        for (const len of visibleLengths) {
          const isSelected = draftHeight === len.rows;
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'btn btn--tool chip';
          chip.dataset.action = `length-${len.id}`;
          chip.setAttribute('aria-pressed', String(isSelected));
          chip.setAttribute('aria-label', `${len.name} paper, ${len.label}`);
          chip.innerHTML =
            '<span class="btn__face" style="padding:6px 6px;gap:6px;">' +
              `<span class="length-chip__paper ${len.paperClass}" aria-hidden="true"></span>` +
              '<span style="display:flex;flex-direction:column;align-items:flex-start;line-height:1.1;min-width:0;">' +
                `<span style="font-size:0.8125rem;">${len.name}</span>` +
                `<span style="font-size:0.75rem;opacity:0.78;">${len.label}</span>` +
              '</span>' +
            '</span>';
          chip.addEventListener('click', () => {
            close();
            requestLengthChange(len.rows, len.label, 'user');
          });
          lengthRow.appendChild(chip);
        }

        lengthGroup.append(lengthLabel, lengthRow);
        bodyEl.append(mirrorGroup, actionsGroup, stampGroup, lengthGroup);
      },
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
    zoomOverlayEl = null;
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
    syncTrayStates();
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
    fitToggleBtn.className = 'btn btn--tool btn--pill';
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
    handBtn.className = 'btn btn--icon btn--tool';
    handBtn.dataset.action = 'zoom-hand';
    handBtn.setAttribute('aria-pressed', String(zoomHandTool));
    handBtn.setAttribute('aria-label', zoomHandTool ? 'Hand pan active — tap to draw' : 'Switch to Hand pan tool');
    handBtn.innerHTML = `<span class="btn__face">${icon('hand', 24)}</span>`;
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
    undoBtn.className = 'btn btn--icon';
    undoBtn.dataset.action = 'zoom-undo';
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.setAttribute('aria-label', 'Undo');
    undoBtn.innerHTML = `<span class="btn__face">${icon('undo', 24)}</span>`;
    undoBtn.addEventListener('click', () => {
      performUndo();
    });

    // Done button (flat fill)
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--fill';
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

    const zOverlay = document.createElement('div');
    zOverlay.className = 'paper__overlay';
    zoomOverlayEl = zOverlay;

    zPaper.append(zCanvas, zOverlay);
    stage.appendChild(zPaper);
    syncZoomMirrorGuide();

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

    // Footer: quick brush switcher row inside zoom editor
    const footer = document.createElement('footer');
    footer.className = 'sheet__actions';
    footer.style.justifyContent = 'center';

    const toolRow = document.createElement('div');
    toolRow.className = 'tray__row tray__row--five';
    toolRow.style.width = '100%';

    const zoomTools = [
      {
        id: 'thin',
        label: 'Thin brush',
        content: '<span class="brush-dot brush-dot--thin" style="width:6px;height:6px;" aria-hidden="true"></span>',
      },
      {
        id: 'chunky',
        label: 'Chunky brush',
        content: '<span class="brush-dot brush-dot--chunky" style="width:14px;height:14px;" aria-hidden="true"></span>',
      },
      {
        id: 'giant',
        label: 'Giant brush',
        content: '<span class="brush-dot brush-dot--giant" style="width:26px;height:26px;" aria-hidden="true"></span>',
      },
      {
        id: 'stamp',
        label: `Stamp brush (${stampKind === 'stars' ? 'Stars' : 'Dots'})`,
        content:
          activeTool === 'stamp'
            ? stampKind === 'stars'
              ? icon('star-filled', 24)
              : stampDotsIcon(24)
            : icon('stamp', 24),
      },
      { id: 'eraser', label: 'Eraser', content: icon('eraser', 24) },
    ];

    const zToolBtns = [];
    for (const t of zoomTools) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn--icon btn--tool';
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
                ? icon('star-filled', 24)
                : stampDotsIcon(24)
              : icon('stamp', 24);
          }
        }
        syncTrayStates();
      });
      zToolBtns.push(b);
      toolRow.appendChild(b);
    }

    footer.appendChild(toolRow);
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
  // Tray Rendering (v2 7-button, 2-row tray — 128px integrated with PRINT)
  // =========================================================================

  function detachSharedPrintBtn() {
    if (printBtn && trayEl && trayEl.contains(printBtn)) {
      printBtn.remove();
    }
  }

  function syncTrayStates() {
    if (!mounted || renderedTrayMode !== 'main') return;

    const toolIds = ['thin', 'chunky', 'giant', 'eraser'];
    for (const id of toolIds) {
      const btn = trayRefs.toolBtns?.[id];
      if (btn) {
        btn.setAttribute('aria-pressed', String(activeTool === id));
      }
    }

    if (trayRefs.undoBtn) {
      trayRefs.undoBtn.disabled = undoStack.length === 0;
    }

    if (trayRefs.clearBtn) {
      trayRefs.clearBtn.disabled = blank;
    }

    if (trayRefs.mirrorBtn) {
      const meta = getMirrorMeta(mirrorMode);
      const isActive = mirrorMode !== 'off';
      trayRefs.mirrorBtn.classList.toggle('btn--tool', isActive);
      trayRefs.mirrorBtn.setAttribute('aria-pressed', String(isActive));
      trayRefs.mirrorBtn.setAttribute('aria-label', meta.ariaLabel);
      const face = trayRefs.mirrorBtn.querySelector('.btn__face');
      if (face) {
        face.innerHTML = icon(meta.iconName, 24);
      }
    }

    if (trayRefs.moreBtn) {
      const isStamp = activeTool === 'stamp';
      trayRefs.moreBtn.classList.toggle('btn--tool', isStamp);
      if (isStamp) {
        trayRefs.moreBtn.setAttribute('aria-pressed', 'true');
        trayRefs.moreBtn.setAttribute(
          'aria-label',
          `More drawing tools (${stampKind === 'stars' ? 'Stars' : 'Dots'} stamp active)`
        );
      } else {
        trayRefs.moreBtn.removeAttribute('aria-pressed');
        trayRefs.moreBtn.setAttribute('aria-label', 'More drawing tools');
      }
      const face = trayRefs.moreBtn.querySelector('.btn__face');
      if (face) {
        face.innerHTML = isStamp
          ? stampKind === 'stars'
            ? icon('star-filled', 26)
            : stampDotsIcon(26)
          : icon('more', 26);
      }
    }
  }

  function selectBrushTool(toolId) {
    playPop();
    activeTool = toolId;
    syncTrayStates();
  }

  function renderPlacementTray() {
    detachSharedPrintBtn();
    trayEl.innerHTML = '';
    trayRefs = {};
    renderedTrayMode = 'placement';

    // Row 1: Size & Rotate adjustments (56px row)
    const row1 = document.createElement('div');
    row1.className = 'tray__row';
    row1.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';

    const smallerBtn = document.createElement('button');
    smallerBtn.type = 'button';
    smallerBtn.className = 'btn btn--tool';
    smallerBtn.dataset.action = 'place-smaller';
    smallerBtn.setAttribute('aria-label', 'Make sticker smaller');
    smallerBtn.innerHTML = `<span class="btn__face">${icon('minus', 22)}<span class="btn__label">Smaller</span></span>`;
    smallerBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.size = Math.round(placement.size * 0.85);
      clampPlacement(placement);
      positionPlacementPreviewNode();
    });

    const biggerBtn = document.createElement('button');
    biggerBtn.type = 'button';
    biggerBtn.className = 'btn btn--tool';
    biggerBtn.dataset.action = 'place-bigger';
    biggerBtn.setAttribute('aria-label', 'Make sticker bigger');
    biggerBtn.innerHTML = `<span class="btn__face">${icon('plus', 22)}<span class="btn__label">Bigger</span></span>`;
    biggerBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.size = Math.round(placement.size * 1.15);
      clampPlacement(placement);
      positionPlacementPreviewNode();
    });

    const rotateBtn = document.createElement('button');
    rotateBtn.type = 'button';
    rotateBtn.className = 'btn btn--tool';
    rotateBtn.dataset.action = 'place-rotate';
    rotateBtn.setAttribute('aria-label', 'Rotate sticker 15 degrees');
    rotateBtn.innerHTML = `<span class="btn__face">${icon('rotate', 22)}<span class="btn__label">Rotate</span></span>`;
    rotateBtn.addEventListener('click', () => {
      if (!placement) return;
      playPop();
      placement.rotation = (placement.rotation + 15) % 360;
      positionPlacementPreviewNode();
    });

    row1.append(smallerBtn, biggerBtn, rotateBtn);

    // Row 2: Clean Cancel (quiet .btn) + Place (.btn--fill)
    const row2 = document.createElement('div');
    row2.className = 'tray__row';
    row2.style.gridTemplateColumns = 'minmax(0, 1fr) minmax(0, 1.5fr)';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.dataset.action = 'place-cancel';
    cancelBtn.innerHTML = `<span class="btn__face">${icon('close', 22)}<span class="btn__label">Cancel</span></span>`;
    cancelBtn.addEventListener('click', cancelStickerPlacement);

    const placeBtn = document.createElement('button');
    placeBtn.type = 'button';
    placeBtn.className = 'btn btn--fill';
    placeBtn.dataset.action = 'place-confirm';
    placeBtn.innerHTML = `<span class="btn__face">${icon('check', 24)}<span class="btn__label">Place</span></span>`;
    placeBtn.addEventListener('click', commitStickerPlacement);

    row2.append(cancelBtn, placeBtn);
    trayEl.append(row1, row2);
  }

  function renderTray() {
    if (!mounted || !trayEl) return;
    cancelClearHold();

    if (placement) {
      renderPlacementTray();
      return;
    }

    detachSharedPrintBtn();
    trayEl.innerHTML = '';
    renderedTrayMode = 'main';

    // --- Row 1: 5 equal cells (Thin, Chunky, Giant, Eraser, Undo) ---
    const row1 = document.createElement('div');
    row1.className = 'tray__row tray__row--five';
    row1.setAttribute('role', 'group');
    row1.setAttribute('aria-label', 'Brushes, eraser, and undo');

    const row1Tools = [
      {
        id: 'thin',
        action: 'tool-thin',
        label: 'Thin brush',
        html: '<span class="brush-dot brush-dot--thin" style="width:6px;height:6px;" aria-hidden="true"></span>',
      },
      {
        id: 'chunky',
        action: 'tool-chunky',
        label: 'Chunky brush',
        html: '<span class="brush-dot brush-dot--chunky" style="width:14px;height:14px;" aria-hidden="true"></span>',
      },
      {
        id: 'giant',
        action: 'tool-giant',
        label: 'Giant brush',
        html: '<span class="brush-dot brush-dot--giant" style="width:26px;height:26px;" aria-hidden="true"></span>',
      },
      {
        id: 'eraser',
        action: 'tool-eraser',
        label: 'Eraser',
        html: icon('eraser', 26),
      },
    ];

    const toolBtns = {};
    for (const tool of row1Tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--icon btn--tool';
      btn.dataset.action = tool.action;
      btn.setAttribute('aria-label', tool.label);
      btn.setAttribute('aria-pressed', String(activeTool === tool.id));
      btn.innerHTML = `<span class="btn__face">${tool.html}</span>`;
      btn.addEventListener('click', () => selectBrushTool(tool.id));
      toolBtns[tool.id] = btn;
      row1.appendChild(btn);
    }

    // 5th cell: quiet Undo (stays in place when disabled)
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'btn btn--icon';
    undoBtn.dataset.action = 'undo';
    undoBtn.disabled = undoStack.length === 0;
    undoBtn.setAttribute('aria-label', 'Undo');
    undoBtn.innerHTML = `<span class="btn__face">${icon('undo', 26)}</span>`;
    undoBtn.addEventListener('click', performUndo);
    row1.appendChild(undoBtn);

    // --- Row 2: Action row (More + Mirror + Hold-to-Clear on left, shared PRINT on right) ---
    const row2 = document.createElement('div');
    row2.className = 'tray__row tray__row--action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left tray__left--badges';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn btn--icon';
    moreBtn.dataset.action = 'open-more';
    moreBtn.setAttribute('aria-haspopup', 'dialog');
    moreBtn.setAttribute('aria-label', 'More drawing tools');
    moreBtn.innerHTML = `<span class="btn__face">${icon('more', 26)}</span>`;
    moreBtn.addEventListener('click', () => {
      playPop();
      openMoreSheet();
    });

    const mirrorMeta = getMirrorMeta(mirrorMode);
    const mirrorBtn = document.createElement('button');
    mirrorBtn.type = 'button';
    mirrorBtn.className = mirrorMode === 'off' ? 'btn btn--icon' : 'btn btn--icon btn--tool';
    mirrorBtn.dataset.action = 'toggle-mirror';
    mirrorBtn.setAttribute('aria-pressed', String(mirrorMode !== 'off'));
    mirrorBtn.setAttribute('aria-label', mirrorMeta.ariaLabel);
    mirrorBtn.innerHTML = `<span class="btn__face">${icon(mirrorMeta.iconName, 24)}</span>`;
    mirrorBtn.addEventListener('click', () => {
      cycleMirrorMode();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn--icon btn--clear';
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

    leftGroup.append(moreBtn, mirrorBtn, clearBtn);
    row2.appendChild(leftGroup);
    if (printBtn) {
      row2.appendChild(printBtn);
    }

    trayRefs = { toolBtns, undoBtn, moreBtn, mirrorBtn, clearBtn };
    trayEl.append(row1, row2);
    syncTrayStates();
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
      }
    } else if (e.key === 'Enter' && placement) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'BUTTON') {
        e.preventDefault();
        commitStickerPlacement();
      }
    } else if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !placement) {
        e.preventDefault();
        if (e.shiftKey) performRedo();
        else performUndo();
      }
    }
  }

  // =========================================================================
  // Lifecycle API
  // =========================================================================

  function mount() {
    if (mounted) return;
    mounted = true;

    setTrayState?.('two');
    setPrintHero?.(true);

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
    closePickerSheet?.();
    if (zoomOpen) {
      closeZoomEditor(false);
    }
    placement = null;
    pendingCrop = null;
    renderedTrayMode = null;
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

    detachSharedPrintBtn();
    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
    trayRefs = {};
  }

  function isEmpty() {
    return blank;
  }

  function handleBack() {
    if (placement) {
      cancelStickerPlacement();
      return true;
    }
    if (pendingCrop) {
      pendingCrop = null;
      renderOverlay();
      return true;
    }
    return false;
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
        closePickerSheet?.();
        pendingCrop = {
          targetRows: largestAllowed.rows,
          label: largestAllowed.label,
          reason: 'settings',
        };
      }
    }

    if (mounted) {
      renderOverlay();
    }
  }

  return {
    id: 'doodle',
    mount,
    unmount,
    isEmpty,
    handleBack,
    getExport,
    onSettingsChanged,
  };
}
