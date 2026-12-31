/**
 * Photo Booth / Camera Mode for Possum Print (v2)
 *
 * Implements Astra's v2 state-driven Camera / Photo Booth spec:
 * - State A (Before consent): 0px tray (`setTrayState('none')`), centered consent card
 *   over white paper with 112px possum, "Ready for a photo?", flat sky-blue Start Camera,
 *   and quiet Pick Photo (no filters, no shutter, no disabled PRINT).
 * - State B (Live viewfinder): 144px 2-row tray (`setTrayState('live')`):
 *     Row 1 (`.tray__row--four`): 4 filter sample pills (Atkinson, Comic Ink, Halftone, Woodcut)
 *     Row 2 (`.tray__row--live`): Flip camera | 72px raised circular Shutter hero | Effects sheet
 * - State C (Countdown): locked tray choices, large 3-2-1 overlay + 80ms reduced-motion-safe
 *   flash veil + captured mini thumbnails for 2-3 shot strips + quiet Cancel button.
 * - State D (Completed strip / imported photo): stops camera tracks immediately, 68px 1-row tray
 *   (`setTrayState('one')`, `setPrintHero(true)`) with Retake / Replace + Effects + PRINT.
 */

import { BRAND, storageKey } from '../brand.js';
import { isNativeApp, saveImageToCameraRoll } from '../native/platform.js';
import { getFrameById, drawFrameOnCanvas } from '../content/frames.js';
import { applyLensTwist, ditherToImageData } from '../imaging/dither.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop, playTick, playShutter, playError } from '../sound.js';
import { icon } from '../ui/icons.js';

const FILTERS = Object.freeze([
  { id: 'atkinson', label: 'Atkinson' },
  { id: 'comic', label: 'Comic Ink' },
  { id: 'halftone', label: 'Halftone' },
  { id: 'threshold', label: 'Woodcut' },
]);

const BORDER_OPTIONS = Object.freeze([
  { id: 'none', label: 'None' },
  { id: 'stars', label: 'Stars' },
  { id: 'possum-ears', label: 'Possum Ears' },
  { id: 'dino-chomp', label: 'Dino Chomp' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'caution', label: 'Caution' },
]);

const SEPARATOR_PX = 8;
const CONSENT_PAPER_HEIGHT_PX = 440;
const LIVE_FRAME_INTERVAL_MS = 60; // ~16.6 fps keeps Android devices cool & responsive
const COUNTDOWN_STEP_MS = 1000;
const INTER_SHOT_PAUSE_MS = 500;
const MAX_UPLOAD_EDGE_PX = 768;
const MAX_CAMERA_CAPTURE_EDGE_PX = 1280;
const REAL_STRIP_WIDTH_PX = 768;
const REAL_STRIP_SEPARATOR_PX = 12;
const TIMER_STORAGE_KEY = storageKey('camera_timer');

function loadSavedTimerSeconds() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(TIMER_STORAGE_KEY) : null;
    if (raw === '0') return 0;
    if (raw === '3') return 3;
  } catch {
    // Ignore storage errors
  }
  return 3;
}

function saveTimerSeconds(sec) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TIMER_STORAGE_KEY, String(sec));
    }
  } catch {
    // Ignore storage errors
  }
}

function prefersReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function hasCameraApi() {
  return Boolean(
    typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

/**
 * Tiny 32x20 B&W thermal sample SVG thumbnails for the 4 photo filter pills
 * so filter choices never rely on reading alone.
 */
function filterSampleSvg(filterId) {
  let inner = '';
  switch (filterId) {
    case 'atkinson':
      inner =
        '<rect x="1" y="1" width="30" height="18" rx="4" fill="#fff" stroke="#302939" stroke-width="1.6"/>' +
        '<circle cx="7" cy="6" r="1.1" fill="#000"/><circle cx="11" cy="5.5" r="1" fill="#000"/>' +
        '<circle cx="9" cy="9" r="1.2" fill="#000"/><circle cx="6.5" cy="12.5" r="1.1" fill="#000"/>' +
        '<circle cx="12.5" cy="11" r="1" fill="#000"/><circle cx="10" cy="14.5" r="1.2" fill="#000"/>' +
        '<circle cx="16" cy="7.5" r="1.1" fill="#000"/><circle cx="15.5" cy="12" r="1" fill="#000"/>' +
        '<circle cx="20" cy="9.5" r="0.9" fill="#000"/><circle cx="19" cy="14" r="0.9" fill="#000"/>' +
        '<circle cx="24" cy="11.5" r="0.8" fill="#000"/>';
      break;
    case 'comic':
      inner =
        '<rect x="1" y="1" width="30" height="18" rx="4" fill="#fff" stroke="#302939" stroke-width="1.6"/>' +
        '<circle cx="16" cy="10" r="6" fill="#fff" stroke="#000" stroke-width="2"/>' +
        '<circle cx="13.8" cy="8.8" r="1" fill="#000"/><circle cx="18.2" cy="8.8" r="1" fill="#000"/>' +
        '<path d="M13.3 11.8Q16 14 18.7 11.8" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round"/>';
      break;
    case 'halftone':
      inner =
        '<rect x="1" y="1" width="30" height="18" rx="4" fill="#fff" stroke="#302939" stroke-width="1.6"/>' +
        '<circle cx="7.5" cy="6.5" r="2.1" fill="#000"/><circle cx="7.5" cy="13.5" r="2.1" fill="#000"/>' +
        '<circle cx="14" cy="6.5" r="1.6" fill="#000"/><circle cx="14" cy="13.5" r="1.6" fill="#000"/>' +
        '<circle cx="20" cy="6.5" r="1.2" fill="#000"/><circle cx="20" cy="13.5" r="1.2" fill="#000"/>' +
        '<circle cx="25.5" cy="6.5" r="0.8" fill="#000"/><circle cx="25.5" cy="13.5" r="0.8" fill="#000"/>';
      break;
    case 'threshold':
    default:
      inner =
        '<rect x="1" y="1" width="30" height="18" rx="4" fill="#fff" stroke="#302939" stroke-width="1.6"/>' +
        '<path d="M5 1.8H17V18.2H5A3.2 3.2 0 0 1 1.8 15V5A3.2 3.2 0 0 1 5 1.8Z" fill="#000"/>' +
        '<circle cx="17" cy="10" r="4.2" fill="#fff"/>' +
        '<path d="M17 5.8A4.2 4.2 0 0 1 17 14.2Z" fill="#000"/>';
      break;
  }
  return (
    `<svg class="filter-sample" viewBox="0 0 32 20" width="32" height="20" ` +
    `style="width:32px;height:20px;flex:0 0 auto;pointer-events:none;" aria-hidden="true" focusable="false">${inner}</svg>`
  );
}

/**
 * Center-crop any image/video/canvas source onto an opaque white target canvas.
 */
function drawCenterCropped(source, targetCanvas) {
  const tw = targetCanvas.width;
  const th = targetCanvas.height;
  const sw = source.videoWidth || source.naturalWidth || source.width || tw;
  const sh = source.videoHeight || source.naturalHeight || source.height || th;
  const cctx = targetCanvas.getContext('2d', { willReadFrequently: true });

  cctx.fillStyle = '#ffffff';
  cctx.fillRect(0, 0, tw, th);

  if (sw <= 0 || sh <= 0) return;

  const srcAspect = sw / sh;
  const dstAspect = tw / th;
  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (srcAspect > dstAspect) {
    sWidth = sh * dstAspect;
    sx = (sw - sWidth) / 2;
  } else if (srcAspect < dstAspect) {
    sHeight = sw / dstAspect;
    sy = (sh - sHeight) / 2;
  }

  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(source, sx, sy, sWidth, sHeight, 0, 0, tw, th);
}

/**
 * Draw an imported photo onto an opaque white target canvas preserving natural aspect ratio:
 * - Proportional fit for standard / ultra-wide photos (no cropping)
 * - Clean vertical center-crop only when the natural aspect height exceeded maxHeightPx
 */
function drawImportFitted(source, targetCanvas) {
  const tw = targetCanvas.width;
  const th = targetCanvas.height;
  const sw = source.videoWidth || source.naturalWidth || source.width || tw;
  const sh = source.videoHeight || source.naturalHeight || source.height || th;
  const cctx = targetCanvas.getContext('2d', { willReadFrequently: true });

  cctx.fillStyle = '#ffffff';
  cctx.fillRect(0, 0, tw, th);

  if (sw <= 0 || sh <= 0) return;

  const proportionalH = Math.round((sh / sw) * tw);
  if (proportionalH > th) {
    // Only center-crop when height was clamped at getMaxHeightPx()
    drawCenterCropped(source, targetCanvas);
    return;
  }

  const drawW = tw;
  const drawH = Math.max(1, Math.min(th, proportionalH));
  const drawY = Math.floor((th - drawH) / 2);

  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(source, 0, 0, sw, sh, 0, drawY, drawW, drawH);
}

/**
 * Downscale a loaded image/video frame into a compact in-memory canvas
 * so captured or imported raw frames can be re-filtered cleanly without high RAM usage.
 */
function snapshotRawSource(source, maxEdge = MAX_UPLOAD_EDGE_PX) {
  const sw = source.videoWidth || source.naturalWidth || source.width || T02_WIDTH_PX;
  const sh = source.videoHeight || source.naturalHeight || source.height || T02_WIDTH_PX;
  const scale = Math.min(1, maxEdge / Math.max(sw, sh, 1));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cctx = c.getContext('2d');
  cctx.fillStyle = '#ffffff';
  cctx.fillRect(0, 0, w, h);
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(source, 0, 0, w, h);
  return c;
}

/**
 * Create the Photo Booth / Camera studio mode.
 *
 * @param {Object} ctx
 * @returns {{ id: string, mount: () => void, unmount: () => void, isEmpty: () => boolean, getExport: () => Object|null, onSettingsChanged: (settings: Object) => void }}
 */
export function createPhotoboothMode(ctx) {
  const {
    paperEl,
    canvasEl,
    overlayEl,
    trayEl,
    printBtn,
    setTrayState,
    setPrintHero,
    openPickerSheet,
    closePickerSheet,
    getSettings,
    onStateChange,
    onToast,
    fitPaper,
  } = ctx;

  // Persistent draft state across mode switches
  let filterMode = 'atkinson';
  let woodcutBrightness = 0; // -60..+60
  let mirror = false;
  let bigHead = false;
  let shotCount = 1; // 1 | 2 | 3 (camera capture strip length)
  let timerSeconds = loadSavedTimerSeconds(); // 0 (instant) | 3 (3-second countdown)
  let borderId = 'none';
  let facingMode = 'user'; // 'user' | 'environment'

  // Captured / imported shot storage (kept purely in memory unless explicitly saved)
  // Each entry: { rawCanvas: HTMLCanvasElement, fromFrontCam: boolean }
  let rawShots = [];
  let sourceKind = 'none'; // 'none' | 'camera' | 'import'
  let completedStripCanvas = null;
  let captureSessionSeq = 0;
  let lastSavedPrintSignature = '';

  // Live session & async lifecycle state
  let mounted = false;
  let cameraState = 'idle'; // 'idle' | 'starting' | 'live' | 'denied' | 'unsupported'
  let cameraErrorText = '';
  let stream = null;
  let streamRequestId = 0;
  let videoEl = null;
  let previewRafId = 0;
  let lastFrameTime = 0;
  let effectsSheetOpen = false;

  // Countdown capture sequence state
  let isCapturing = false;
  let captureRunId = 0;
  let countdownTimerId = 0;
  let flashTimerId = 0;
  let currentShotIndex = 0;
  let countdownNumber = 0;
  let sequenceThumbs = [];

  // Track currently rendered tray UI mode so in-place updates preserve focus!
  let renderedTrayMode = null; // 'none' | 'live' | 'complete-camera' | 'complete-import'

  // Reusable scratch canvases for live center-crop, lens twist, and dithering
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = T02_WIDTH_PX;
  cropCanvas.height = T02_WIDTH_PX;
  const twistScratchCanvas = document.createElement('canvas');
  twistScratchCanvas.width = T02_WIDTH_PX;
  twistScratchCanvas.height = T02_WIDTH_PX;
  const ditherScratchCanvas = document.createElement('canvas');
  ditherScratchCanvas.width = T02_WIDTH_PX;
  ditherScratchCanvas.height = T02_WIDTH_PX;

  // Visually-hidden file input attached to document.body while mounted (iOS Safari / WKWebView safe)
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.className = 'sr-only';
  fileInput.setAttribute('aria-hidden', 'true');
  fileInput.tabIndex = -1;

  // --- Dimension helpers (respect maxLengthMm) ---

  function getMaxHeightPx() {
    const settings = getSettings?.() || {};
    const maxMm = Number(settings.maxLengthMm) || 100;
    return Math.max(240, mmToPx(maxMm));
  }

  function getEffectiveShotCount() {
    if (sourceKind === 'import') return 1;
    if (sourceKind === 'camera' && rawShots.length > 0) return rawShots.length;
    return shotCount;
  }

  function getStripMetrics(count = shotCount) {
    const maxH = getMaxHeightPx();
    const separators = Math.max(0, count - 1) * SEPARATOR_PX;
    const defaultPerShot = count === 1 ? 384 : count === 2 ? 288 : 256;
    const maxPerShot = Math.max(100, Math.floor((maxH - separators) / count));
    const shotH = Math.min(defaultPerShot, maxPerShot);
    const totalH = shotH * count + separators;
    return { shotH, totalH };
  }

  function getImportHeight(rawCanvas) {
    const rw = Math.max(1, rawCanvas?.width || T02_WIDTH_PX);
    const rh = Math.max(1, rawCanvas?.height || T02_WIDTH_PX);
    const proportionalH = Math.round((rh / rw) * T02_WIDTH_PX);
    return Math.max(160, Math.min(getMaxHeightPx(), proportionalH));
  }

  function resizePaper(heightPx) {
    const h = Math.max(100, Math.round(heightPx));
    if (canvasEl.width !== T02_WIDTH_PX || canvasEl.height !== h) {
      canvasEl.width = T02_WIDTH_PX;
      canvasEl.height = h;
    }
    paperEl?.style.setProperty('--paper-rows', String(h));
    fitPaper?.(h);
  }

  function clearCanvasWhite(heightPx) {
    resizePaper(heightPx);
    const cctx = canvasEl.getContext('2d');
    if (!cctx) return;
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
  }

  function detachPrintBtn() {
    if (printBtn && trayEl && trayEl.contains(printBtn)) {
      printBtn.remove();
    }
  }

  // --- Thermal Processing Pipeline (shared by live viewfinder AND capture/import!) ---

  function processShotToImageData(rawSource, shotH, fromFrontCam, allowMirror, preserveImportAspect = false) {
    if (cropCanvas.width !== T02_WIDTH_PX || cropCanvas.height !== shotH) {
      cropCanvas.width = T02_WIDTH_PX;
      cropCanvas.height = shotH;
    }
    if (preserveImportAspect) {
      drawImportFitted(rawSource, cropCanvas);
    } else {
      drawCenterCropped(rawSource, cropCanvas);
    }

    // Front selfie camera naturally mirrors; Mirror toggle flips camera capture visibly
    // Imported photos hide capture-only Mirror toggle so they never mirror unexpectedly
    const effectiveMirror = allowMirror
      ? (fromFrontCam ? !mirror : mirror)
      : false;

    const twisted = applyLensTwist(cropCanvas, {
      mirror: effectiveMirror,
      bigHead,
      scratchCanvas: twistScratchCanvas,
    });

    return ditherToImageData(twisted, {
      mode: filterMode,
      targetWidth: T02_WIDTH_PX,
      maxHeightPx: shotH,
      brightness: filterMode === 'threshold' ? woodcutBrightness : 0,
      contrast: 0,
      threshold: 140,
      scratchCanvas: ditherScratchCanvas,
    });
  }

  function processShotToCanvas(rawSource, shotH, fromFrontCam, allowMirror, preserveImportAspect = false) {
    const imageData = processShotToImageData(rawSource, shotH, fromFrontCam, allowMirror, preserveImportAspect);
    const out = document.createElement('canvas');
    out.width = imageData.width;
    out.height = imageData.height;
    const octx = out.getContext('2d');
    octx.putImageData(imageData, 0, 0);
    return out;
  }

  function assembleCompletedStrip() {
    if (sourceKind === 'none' || rawShots.length === 0) {
      completedStripCanvas = null;
      return null;
    }
    const count = getEffectiveShotCount();
    if (rawShots.length < count) {
      completedStripCanvas = null;
      return null;
    }

    const isImport = sourceKind === 'import';
    const allowMirror = !isImport;
    let shotH;
    let totalH;
    if (isImport) {
      shotH = getImportHeight(rawShots[0].rawCanvas);
      totalH = shotH;
    } else {
      ({ shotH, totalH } = getStripMetrics(count));
    }

    const strip = document.createElement('canvas');
    strip.width = T02_WIDTH_PX;
    strip.height = totalH;
    const sctx = strip.getContext('2d');

    sctx.fillStyle = '#ffffff';
    sctx.fillRect(0, 0, T02_WIDTH_PX, totalH);

    for (let i = 0; i < count; i++) {
      const entry = rawShots[i];
      const ditheredShot = processShotToCanvas(
        entry.rawCanvas,
        shotH,
        entry.fromFrontCam,
        allowMirror,
        isImport
      );
      const y = i * (shotH + SEPARATOR_PX);
      sctx.drawImage(ditheredShot, 0, y);
    }

    if (borderId && borderId !== 'none') {
      drawFrameOnCanvas(sctx, borderId, T02_WIDTH_PX, totalH);
    }

    completedStripCanvas = strip;
    return strip;
  }

  function buildPrintCopySignature() {
    const h = completedStripCanvas?.height || 0;
    return `${captureSessionSeq}:${filterMode}:${woodcutBrightness}:${mirror}:${bigHead}:${borderId}:${h}`;
  }

  function buildCameraRollStamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  /**
   * Assemble a crisp full-color copy of the captured camera photo(s) for Camera Roll:
   * - Single shot: full-resolution natural-aspect color photo (oriented as seen on screen)
   * - Multi-shot strip: stacked color strip matching the photo booth layout
   */
  function assembleRealColorCanvas() {
    if (sourceKind !== 'camera' || rawShots.length === 0) return null;

    if (rawShots.length === 1) {
      const entry = rawShots[0];
      const src = entry.rawCanvas;
      const out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      const octx = out.getContext('2d');
      if (!octx) return null;

      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, out.width, out.height);
      const effectiveMirror = entry.fromFrontCam ? !mirror : mirror;
      octx.save();
      if (effectiveMirror) {
        octx.translate(out.width, 0);
        octx.scale(-1, 1);
      }
      octx.drawImage(src, 0, 0, out.width, out.height);
      octx.restore();
      return out;
    }

    const count = rawShots.length;
    const { shotH } = getStripMetrics(count);
    const shotAspect = shotH / T02_WIDTH_PX;
    const cellW = REAL_STRIP_WIDTH_PX;
    const cellH = Math.max(200, Math.round(cellW * shotAspect));
    const sep = REAL_STRIP_SEPARATOR_PX;
    const totalH = cellH * count + Math.max(0, count - 1) * sep;

    const out = document.createElement('canvas');
    out.width = cellW;
    out.height = totalH;
    const octx = out.getContext('2d');
    if (!octx) return null;

    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, cellW, totalH);

    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = cellW;
    cellCanvas.height = cellH;

    for (let i = 0; i < count; i++) {
      const entry = rawShots[i];
      drawCenterCropped(entry.rawCanvas, cellCanvas);
      const effectiveMirror = entry.fromFrontCam ? !mirror : mirror;
      const y = i * (cellH + sep);
      octx.save();
      if (effectiveMirror) {
        octx.translate(cellW, y);
        octx.scale(-1, 1);
        octx.drawImage(cellCanvas, 0, 0, cellW, cellH);
      } else {
        octx.drawImage(cellCanvas, 0, y, cellW, cellH);
      }
      octx.restore();
    }

    return out;
  }

  async function autoSaveCapturedPhotosToCameraRoll(captureSeq, shotTotal) {
    const settings = getSettings?.() || {};
    if (settings.savePhotosToCameraRoll === false) return;
    if (!isNativeApp()) return;
    if (sourceKind !== 'camera' || !completedStripCanvas) return;

    const realCanvas = assembleRealColorCanvas();
    const printCanvas = completedStripCanvas;
    if (!realCanvas || !printCanvas) return;

    const stamp = buildCameraRollStamp();
    const printSig = buildPrintCopySignature();
    let realDataUrl = '';
    let printDataUrl = '';

    try {
      realDataUrl = realCanvas.toDataURL('image/jpeg', 0.92);
      printDataUrl = printCanvas.toDataURL('image/png');
    } catch (err) {
      console.warn('Could not serialize photo copies for Camera Roll:', err?.message || err);
      return;
    }

    // Save sequentially so OS permission prompts fire once and photos appear in deterministic order
    const realRes = await saveImageToCameraRoll(realDataUrl, {
      filename: `${BRAND.slug}-photo-${stamp}-real.jpg`,
      album: BRAND.name,
    });

    const printRes =
      realRes?.reason === 'permission-denied'
        ? { saved: false, reason: 'permission-denied' }
        : await saveImageToCameraRoll(printDataUrl, {
            filename: `${BRAND.slug}-photo-${stamp}-print.png`,
            album: BRAND.name,
          });

    if (printRes?.saved) {
      lastSavedPrintSignature = printSig;
    }

    if (!mounted || captureSeq !== captureSessionSeq) return;

    if (realRes?.saved && printRes?.saved) {
      onToast?.(
        shotTotal > 1
          ? `All ${shotTotal} shots saved to Camera Roll (color + print)!`
          : 'Saved real photo + print copy to Camera Roll!'
      );
    } else if (realRes?.reason === 'permission-denied' || printRes?.reason === 'permission-denied') {
      onToast?.('Photo ready! Allow Photos permission in settings to auto-save to Camera Roll.');
    }
  }

  function paintCompletedStrip() {
    const strip = assembleCompletedStrip();
    if (!strip) return;
    resizePaper(strip.height);
    const cctx = canvasEl.getContext('2d');
    if (!cctx) return;
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
    cctx.drawImage(strip, 0, 0);
  }

  // --- Camera Hardware Stream Lifecycle ---

  function stopPreviewLoop() {
    if (previewRafId) {
      cancelAnimationFrame(previewRafId);
      previewRafId = 0;
    }
  }

  function cancelCountdownTimers() {
    captureRunId += 1;
    if (countdownTimerId) {
      clearTimeout(countdownTimerId);
      countdownTimerId = 0;
    }
    if (flashTimerId) {
      clearTimeout(flashTimerId);
      flashTimerId = 0;
    }
    isCapturing = false;
    countdownNumber = 0;
    currentShotIndex = 0;
    sequenceThumbs = [];
  }

  function stopCameraStream() {
    streamRequestId += 1;
    stopPreviewLoop();
    if (stream) {
      try {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      } catch {
        // Ignore stop errors
      }
      stream = null;
    }
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.srcObject = null;
      } catch {
        // Ignore video cleanup errors
      }
      videoEl = null;
    }
    if (cameraState === 'live' || cameraState === 'starting') {
      cameraState = 'idle';
    }
  }

  function renderLiveFrame(now) {
    if (!mounted || cameraState !== 'live' || !videoEl || completedStripCanvas) {
      previewRafId = 0;
      return;
    }

    previewRafId = requestAnimationFrame(renderLiveFrame);

    if (now - lastFrameTime < LIVE_FRAME_INTERVAL_MS) {
      return;
    }
    if (videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) {
      return;
    }
    lastFrameTime = now;

    const { shotH } = getStripMetrics(shotCount);
    resizePaper(shotH);

    const imageData = processShotToImageData(videoEl, shotH, facingMode === 'user', true);
    const cctx = canvasEl.getContext('2d');
    if (!cctx) return;

    cctx.putImageData(imageData, 0, 0);

    // Live WYSIWYG border preview for single shots
    if (shotCount === 1 && borderId && borderId !== 'none') {
      drawFrameOnCanvas(cctx, borderId, T02_WIDTH_PX, shotH);
    }
  }

  async function startCamera() {
    if (!mounted) return;
    if (!hasCameraApi()) {
      cameraState = 'unsupported';
      cameraErrorText = 'No camera detected on this browser — pick a photo instead!';
      renderAll();
      return;
    }

    stopCameraStream();
    cancelCountdownTimers();
    completedStripCanvas = null;
    rawShots = [];
    sourceKind = 'none';
    cameraState = 'starting';
    cameraErrorText = '';
    const reqId = ++streamRequestId;

    renderAll();

    const constraints = {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
      audio: false,
    };

    let mediaStream = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (firstErr) {
      // Fallback for single-camera devices where facingMode constraint is rejected
      if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'ConstraintNotSatisfiedError') {
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (fallbackErr) {
          handleCameraError(fallbackErr, reqId);
          return;
        }
      } else {
        handleCameraError(firstErr, reqId);
        return;
      }
    }

    // Abort safely if mode unmounted or another request superseded while waiting for permission
    if (!mounted || reqId !== streamRequestId || document.hidden) {
      for (const track of mediaStream.getTracks()) {
        track.stop();
      }
      return;
    }

    const vid = document.createElement('video');
    vid.playsInline = true;
    vid.muted = true;
    vid.autoplay = true;
    vid.setAttribute('playsinline', '');
    vid.setAttribute('muted', '');
    vid.srcObject = mediaStream;

    try {
      await vid.play();
    } catch {
      // Some browsers resolve play on loadedmetadata
    }

    if (!mounted || reqId !== streamRequestId || document.hidden) {
      for (const track of mediaStream.getTracks()) {
        track.stop();
      }
      vid.srcObject = null;
      return;
    }

    stream = mediaStream;
    videoEl = vid;
    cameraState = 'live';
    lastFrameTime = 0;

    const { shotH } = getStripMetrics(shotCount);
    clearCanvasWhite(shotH);
    renderAll();

    previewRafId = requestAnimationFrame(renderLiveFrame);
  }

  function handleCameraError(err, reqId) {
    if (!mounted || reqId !== streamRequestId) return;
    const name = err?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      cameraState = 'denied';
      cameraErrorText = 'Camera permission was blocked. You can still pick any photo from your device!';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      cameraState = 'unsupported';
      cameraErrorText = 'No camera found on this device. Pick a photo from your gallery!';
    } else {
      cameraState = 'denied';
      cameraErrorText = 'Could not start the camera right now. Try picking a photo instead!';
    }
    playError();
    onToast?.(cameraErrorText);
    renderAll();
  }

  // --- Countdown Capture Sequence (State C) ---

  function triggerFlashVeil() {
    if (prefersReducedMotion() || !overlayEl) return;
    const flash = document.createElement('div');
    flash.className = 'camera-flash camera-flash--active';
    overlayEl.appendChild(flash);
    clearTimeout(flashTimerId);
    flashTimerId = setTimeout(() => {
      flash.remove();
    }, 100);
  }

  function beginCaptureSequence() {
    if (!mounted || isCapturing || cameraState !== 'live' || !videoEl) return;

    if (effectsSheetOpen) {
      closePickerSheet?.();
      effectsSheetOpen = false;
    }

    isCapturing = true;
    completedStripCanvas = null;
    rawShots = [];
    sourceKind = 'none';
    sequenceThumbs = [];
    currentShotIndex = 0;
    const runId = ++captureRunId;

    syncLiveTrayControls();
    onStateChange?.();

    runNextShotCountdown(runId);
  }

  function captureCurrentShot(runId) {
    if (!mounted || !isCapturing || runId !== captureRunId) return;

    countdownNumber = 0;
    if (!videoEl || videoEl.readyState < 2) {
      cancelCaptureSequence('Camera paused — tap Shutter to try again!');
      return;
    }

    const { shotH } = getStripMetrics(shotCount);
    const rawSnapshot = snapshotRawSource(videoEl, MAX_CAMERA_CAPTURE_EDGE_PX);
    const fromFrontCam = facingMode === 'user';
    const ditheredShot = processShotToCanvas(rawSnapshot, shotH, fromFrontCam, true);

    rawShots.push({ rawCanvas: rawSnapshot, fromFrontCam });
    sequenceThumbs.push(ditheredShot);

    playShutter();

    if (rawShots.length < shotCount) {
      currentShotIndex = rawShots.length;
      renderOverlay();
      triggerFlashVeil();
      countdownTimerId = setTimeout(() => {
        runNextShotCountdown(runId);
      }, INTER_SHOT_PAUSE_MS);
      return;
    }

    // All shots captured! Assemble final strip & release camera hardware cleanly
    triggerFlashVeil();
    isCapturing = false;
    countdownNumber = 0;
    sequenceThumbs = [];
    sourceKind = 'camera';
    const currentSeq = ++captureSessionSeq;
    lastSavedPrintSignature = '';
    stopCameraStream();
    paintCompletedStrip();
    renderAll();

    const shouldAutoSave = isNativeApp() && getSettings?.().savePhotosToCameraRoll !== false;
    if (shouldAutoSave) {
      autoSaveCapturedPhotosToCameraRoll(currentSeq, shotCount).catch((err) => {
        console.warn('Auto-save to Camera Roll failed:', err?.message || err);
      });
    } else {
      onToast?.(shotCount > 1 ? `All ${shotCount} shots ready!` : 'Photo ready to print!');
    }
  }

  function runNextShotCountdown(runId) {
    if (!mounted || !isCapturing || runId !== captureRunId) return;

    // Instant snap when timer is Off
    if (timerSeconds <= 0) {
      captureCurrentShot(runId);
      return;
    }

    let count = timerSeconds;
    countdownNumber = count;
    playTick();
    renderOverlay();

    const step = () => {
      if (!mounted || !isCapturing || runId !== captureRunId) return;
      count -= 1;
      if (count >= 1) {
        countdownNumber = count;
        playTick();
        renderOverlay();
        countdownTimerId = setTimeout(step, COUNTDOWN_STEP_MS);
        return;
      }

      captureCurrentShot(runId);
    };

    countdownTimerId = setTimeout(step, COUNTDOWN_STEP_MS);
  }

  function cancelCaptureSequence(message = 'Photo cancelled') {
    cancelCountdownTimers();
    rawShots = [];
    sourceKind = 'none';
    completedStripCanvas = null;
    if (mounted) {
      renderAll();
      if (message) onToast?.(message);
    }
  }

  function handleRetake() {
    playPop();
    cancelCountdownTimers();
    rawShots = [];
    sourceKind = 'none';
    completedStripCanvas = null;

    if (hasCameraApi() && cameraState !== 'denied' && cameraState !== 'unsupported') {
      startCamera();
    } else {
      clearCanvasWhite(Math.min(CONSENT_PAPER_HEIGHT_PX, getMaxHeightPx()));
      renderAll();
    }
  }

  // --- Local Photo Import Fallback ---

  function handleFileSelected(e) {
    const file = e.target.files?.[0];
    fileInput.value = '';
    if (!file || !mounted) return;

    if (file.type && !file.type.startsWith('image/')) {
      playError();
      onToast?.('Please pick an image file!');
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      URL.revokeObjectURL(url);
      if (!mounted) return;

      if (effectsSheetOpen) {
        closePickerSheet?.();
        effectsSheetOpen = false;
      }

      cancelCountdownTimers();
      stopCameraStream();

      const rawCanvas = snapshotRawSource(img);
      rawShots = [{ rawCanvas, fromFrontCam: false }];
      sourceKind = 'import';
      completedStripCanvas = null;

      playShutter();
      paintCompletedStrip();
      renderAll();
      onToast?.('Photo ready — tap Effects to try filters!');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (!mounted) return;
      playError();
      onToast?.('Could not open that photo. Try another image!');
    };

    img.src = url;
  }

  fileInput.addEventListener('change', handleFileSelected);

  // --- Helper: Re-render after filter / twist / border / brightness edits ---

  function refreshAfterOptionChange() {
    if (completedStripCanvas && rawShots.length > 0) {
      paintCompletedStrip();
    } else if (cameraState === 'live') {
      // Force immediate live viewfinder redraw
      lastFrameTime = 0;
    } else {
      clearCanvasWhite(Math.min(CONSENT_PAPER_HEIGHT_PX, getMaxHeightPx()));
    }
  }

  // --- Photo Effects Bottom Sheet (shared across Live State B & Completed State D) ---

  function openEffectsSheet() {
    if (!mounted || isCapturing || typeof openPickerSheet !== 'function') return;
    playPop();

    const isCompleted = Boolean(completedStripCanvas);
    const isImport = isCompleted && sourceKind === 'import';
    effectsSheetOpen = true;

    openPickerSheet({
      title: 'Photo Effects',
      renderBody(bodyEl, close) {
        bodyEl.innerHTML = '';

        let brightnessGroup = null;
        let filterButtons = [];

        // 1. Filters section (in State D where Row 1 filter pills are hidden)
        if (isCompleted) {
          const filterGroup = document.createElement('div');
          filterGroup.className = 'picker-section';

          const label = document.createElement('div');
          label.className = 'picker-section__label';
          label.textContent = 'Filter';
          filterGroup.appendChild(label);

          const wrap = document.createElement('div');
          wrap.className = 'picker-row';
          wrap.setAttribute('role', 'group');
          wrap.setAttribute('aria-label', 'Photo filter');

          filterButtons = FILTERS.map((f) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn btn--tool chip';
            btn.dataset.action = 'set-filter';
            btn.dataset.filter = f.id;
            btn.setAttribute('aria-pressed', String(filterMode === f.id));
            btn.innerHTML =
              `<span class="btn__face">` +
                `${filterSampleSvg(f.id)}` +
                `<span>${f.label}</span>` +
              `</span>`;
            btn.addEventListener('click', () => {
              playPop();
              filterMode = f.id;
              for (const fb of filterButtons) {
                fb.setAttribute('aria-pressed', String(fb.dataset.filter === filterMode));
              }
              if (brightnessGroup) {
                brightnessGroup.hidden = filterMode !== 'threshold';
              }
              refreshAfterOptionChange();
            });
            wrap.appendChild(btn);
            return btn;
          });

          filterGroup.appendChild(wrap);
          bodyEl.appendChild(filterGroup);
        }

        // 2. Woodcut Brightness slider (shown whenever Woodcut filter is active)
        brightnessGroup = document.createElement('div');
        brightnessGroup.className = 'picker-section';
        brightnessGroup.hidden = filterMode !== 'threshold';

        const brightLabel = document.createElement('label');
        brightLabel.className = 'picker-section__label';
        brightLabel.htmlFor = 'photobooth-woodcut-brightness';
        brightLabel.textContent = 'Woodcut Brightness';

        const sliderRow = document.createElement('div');
        sliderRow.className = 'tray__row--slider';

        const slider = document.createElement('input');
        slider.id = 'photobooth-woodcut-brightness';
        slider.type = 'range';
        slider.className = 'slider';
        slider.min = '-60';
        slider.max = '60';
        slider.step = '5';
        slider.value = String(woodcutBrightness);
        slider.setAttribute('aria-label', 'Woodcut brightness');

        const valEl = document.createElement('span');
        valEl.className = 'slider-value';
        valEl.textContent = woodcutBrightness > 0 ? `+${woodcutBrightness}` : String(woodcutBrightness);

        slider.addEventListener('input', () => {
          woodcutBrightness = Number(slider.value) || 0;
          valEl.textContent = woodcutBrightness > 0 ? `+${woodcutBrightness}` : String(woodcutBrightness);
          refreshAfterOptionChange();
        });

        sliderRow.append(slider, valEl);
        brightnessGroup.append(brightLabel, sliderRow);
        bodyEl.appendChild(brightnessGroup);

        // 3. Fun Twists: Mirror (camera only!) + Big Head
        const twistGroup = document.createElement('div');
        twistGroup.className = 'picker-section';

        const twistLabel = document.createElement('div');
        twistLabel.className = 'picker-section__label';
        twistLabel.textContent = isImport ? 'Lens Twist' : 'Fun Twists';
        twistGroup.appendChild(twistLabel);

        const twistWrap = document.createElement('div');
        twistWrap.className = 'picker-row';
        twistWrap.setAttribute('role', 'group');
        twistWrap.setAttribute('aria-label', 'Photo twists');

        if (!isImport) {
          const mirrorBtn = document.createElement('button');
          mirrorBtn.type = 'button';
          mirrorBtn.className = 'btn btn--tool chip';
          mirrorBtn.dataset.action = 'toggle-mirror';
          mirrorBtn.setAttribute('aria-pressed', String(mirror));
          mirrorBtn.innerHTML =
            `<span class="btn__face">` +
              `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
              `<span>Mirror</span>` +
            `</span>`;
          mirrorBtn.addEventListener('click', () => {
            playPop();
            mirror = !mirror;
            mirrorBtn.setAttribute('aria-pressed', String(mirror));
            refreshAfterOptionChange();
          });
          twistWrap.appendChild(mirrorBtn);
        }

        const bigHeadBtn = document.createElement('button');
        bigHeadBtn.type = 'button';
        bigHeadBtn.className = 'btn btn--tool chip';
        bigHeadBtn.dataset.action = 'toggle-big-head';
        bigHeadBtn.setAttribute('aria-pressed', String(bigHead));
        bigHeadBtn.innerHTML =
          `<span class="btn__face">` +
            `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
            `<span>Big Head</span>` +
          `</span>`;
        bigHeadBtn.addEventListener('click', () => {
          playPop();
          bigHead = !bigHead;
          bigHeadBtn.setAttribute('aria-pressed', String(bigHead));
          refreshAfterOptionChange();
        });
        twistWrap.appendChild(bigHeadBtn);

        twistGroup.appendChild(twistWrap);
        bodyEl.appendChild(twistGroup);

        // 4. Timer (Off / 3s) & Strip Length (1 / 2 / 3 shots) — live camera capture settings only!
        if (!isCompleted && !isImport) {
          const timerGroup = document.createElement('div');
          timerGroup.className = 'picker-section';

          const timerLabel = document.createElement('div');
          timerLabel.className = 'picker-section__label';
          timerLabel.textContent = 'Timer';
          timerGroup.appendChild(timerLabel);

          const timerSeg = document.createElement('div');
          timerSeg.className = 'segmented';
          timerSeg.setAttribute('role', 'group');
          timerSeg.setAttribute('aria-label', 'Camera countdown timer');

          const timerChoices = [
            { value: 0, label: 'Off', aria: 'No timer, take photo immediately' },
            { value: 3, label: '3s', aria: '3 second countdown timer' },
          ];

          const timerBtns = timerChoices.map((choice) => {
            const tBtn = document.createElement('button');
            tBtn.type = 'button';
            tBtn.className = 'segmented__btn';
            tBtn.dataset.action = 'set-timer';
            tBtn.dataset.timer = String(choice.value);
            tBtn.setAttribute('aria-pressed', String(timerSeconds === choice.value));
            tBtn.setAttribute('aria-label', choice.aria);
            tBtn.textContent = choice.label;
            tBtn.addEventListener('click', () => {
              if (timerSeconds === choice.value) return;
              playPop();
              timerSeconds = choice.value;
              saveTimerSeconds(timerSeconds);
              for (const b of timerBtns) {
                b.setAttribute('aria-pressed', String(Number(b.dataset.timer) === timerSeconds));
              }
              syncLiveTrayControls();
            });
            timerSeg.appendChild(tBtn);
            return tBtn;
          });

          timerGroup.appendChild(timerSeg);
          bodyEl.appendChild(timerGroup);

          const stripGroup = document.createElement('div');
          stripGroup.className = 'picker-section';

          const stripLabel = document.createElement('div');
          stripLabel.className = 'picker-section__label';
          stripLabel.textContent = 'Strip';
          stripGroup.appendChild(stripLabel);

          const seg = document.createElement('div');
          seg.className = 'segmented';
          seg.setAttribute('role', 'group');
          seg.setAttribute('aria-label', 'Number of shots');

          const segBtns = [1, 2, 3].map((count) => {
            const sBtn = document.createElement('button');
            sBtn.type = 'button';
            sBtn.className = 'segmented__btn';
            sBtn.dataset.action = 'set-shots';
            sBtn.dataset.shots = String(count);
            sBtn.setAttribute('aria-pressed', String(shotCount === count));
            sBtn.setAttribute('aria-label', count === 1 ? '1 shot' : `${count}-shot strip`);
            sBtn.textContent = String(count);
            sBtn.addEventListener('click', () => {
              if (shotCount === count) return;
              playPop();
              shotCount = count;
              for (const b of segBtns) {
                b.setAttribute('aria-pressed', String(Number(b.dataset.shots) === shotCount));
              }
              syncLiveTrayControls();
              refreshAfterOptionChange();
            });
            seg.appendChild(sBtn);
            return sBtn;
          });

          stripGroup.appendChild(seg);
          bodyEl.appendChild(stripGroup);
        }

        // 5. Border Frame Selector
        const borderGroup = document.createElement('div');
        borderGroup.className = 'picker-section';

        const borderLabel = document.createElement('div');
        borderLabel.className = 'picker-section__label';
        borderLabel.textContent = 'Border';
        borderGroup.appendChild(borderLabel);

        const borderWrap = document.createElement('div');
        borderWrap.className = 'picker-row';
        borderWrap.setAttribute('role', 'group');
        borderWrap.setAttribute('aria-label', 'Photo border');

        const borderBtns = BORDER_OPTIONS.map((opt) => {
          const frameDef = getFrameById(opt.id);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--tool chip';
          btn.dataset.action = 'select-border';
          btn.dataset.border = opt.id;
          btn.setAttribute('aria-pressed', String(borderId === opt.id));
          btn.setAttribute('aria-label', frameDef?.name || opt.label);
          btn.innerHTML =
            `<span class="btn__face">` +
              `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
              `<span>${opt.label}</span>` +
            `</span>`;
          btn.addEventListener('click', () => {
            playPop();
            borderId = opt.id;
            for (const b of borderBtns) {
              b.setAttribute('aria-pressed', String(b.dataset.border === borderId));
            }
            refreshAfterOptionChange();
          });
          borderWrap.appendChild(btn);
          return btn;
        });

        borderGroup.appendChild(borderWrap);
        bodyEl.appendChild(borderGroup);

        // 6. Pick Photo (or Start Camera when viewing an imported photo)
        const sourceGroup = document.createElement('div');
        sourceGroup.className = 'picker-section';

        if (!isImport) {
          const pickBtn = document.createElement('button');
          pickBtn.type = 'button';
          pickBtn.className = 'btn btn--full';
          pickBtn.dataset.action = 'upload-photo';
          pickBtn.innerHTML =
            `<span class="btn__face">${icon('image', 22)}<span>Pick Photo from Device</span></span>`;
          pickBtn.addEventListener('click', () => {
            playPop();
            close();
            fileInput.click();
          });
          sourceGroup.appendChild(pickBtn);
        } else if (hasCameraApi() && cameraState !== 'unsupported') {
          const camBtn = document.createElement('button');
          camBtn.type = 'button';
          camBtn.className = 'btn btn--full';
          camBtn.dataset.action = 'start-camera';
          camBtn.innerHTML =
            `<span class="btn__face">${icon('camera', 22)}<span>Switch to Camera</span></span>`;
          camBtn.addEventListener('click', () => {
            playPop();
            close();
            startCamera();
          });
          sourceGroup.appendChild(camBtn);
        }

        if (sourceGroup.childElementCount > 0) {
          bodyEl.appendChild(sourceGroup);
        }
      },
      onClose() {
        effectsSheetOpen = false;
      },
    });
  }

  // --- Stage Overlay Rendering (State A Consent Card & State C Countdown) ---

  function buildMiniPreviewsBar(thumbs, totalSlots) {
    const bar = document.createElement('div');
    bar.className = 'camera-thumbs';
    bar.setAttribute('aria-label', `${thumbs.length} of ${totalSlots} shots captured`);
    bar.style.cssText =
      'flex-direction:row;align-items:center;justify-content:center;gap:6px;padding:6px 8px;' +
      'border:var(--stroke);border-radius:var(--radius-sm);background:var(--surface);' +
      'box-shadow:0 3px 10px rgb(48 41 57 / 20%);pointer-events:none;';

    for (let i = 0; i < totalSlots; i++) {
      const slot = document.createElement('div');
      slot.style.cssText =
        'position:relative;width:48px;height:36px;border:2px solid var(--ink);border-radius:6px;' +
        'background:var(--paper);overflow:hidden;display:flex;align-items:center;justify-content:center;';

      if (thumbs[i]) {
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.className = 'camera-thumb';
        thumbCanvas.width = thumbs[i].width;
        thumbCanvas.height = thumbs[i].height;
        thumbCanvas.style.cssText = 'width:100%;height:100%;object-fit:cover;border-bottom:0;';
        thumbCanvas.getContext('2d')?.drawImage(thumbs[i], 0, 0);
        slot.appendChild(thumbCanvas);
      } else {
        const num = document.createElement('span');
        num.textContent = String(i + 1);
        num.style.cssText = 'font:700 0.875rem/1 var(--font-display);color:var(--ink-muted);';
        slot.appendChild(num);
      }
      bar.appendChild(slot);
    }
    return bar;
  }

  function renderOverlay() {
    if (!overlayEl || !mounted) return;
    overlayEl.innerHTML = '';

    // State C: Active countdown overlay (3, 2, 1 + Shot X of Y + mini previews + quiet Cancel)
    if (isCapturing) {
      const cd = document.createElement('div');
      cd.className = 'camera-countdown';
      cd.setAttribute('role', 'status');
      cd.setAttribute('aria-live', 'assertive');

      if (shotCount > 1) {
        cd.appendChild(buildMiniPreviewsBar(sequenceThumbs, shotCount));
        const shotBadge = document.createElement('div');
        shotBadge.className = 'camera-countdown__shot';
        shotBadge.textContent = `Shot ${currentShotIndex + 1} of ${shotCount}!`;
        cd.appendChild(shotBadge);
      }

      if (countdownNumber > 0) {
        const numEl = document.createElement('div');
        numEl.className = 'camera-countdown__num';
        numEl.textContent = String(countdownNumber);
        cd.appendChild(numEl);
      }

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn';
      cancelBtn.dataset.action = 'cancel-capture';
      cancelBtn.innerHTML = `<span class="btn__face">${icon('close', 22)}<span>Cancel</span></span>`;
      cancelBtn.addEventListener('click', () => {
        playPop();
        cancelCaptureSequence('Cancelled!');
      });
      cd.appendChild(cancelBtn);

      overlayEl.appendChild(cd);
      return;
    }

    // State D (Completed strip / import) or State B (Live viewfinder) -> keep overlay clear!
    if (completedStripCanvas || cameraState === 'live') {
      return;
    }

    // State A: Centered Consent Card over clean white .paper
    const consent = document.createElement('div');
    consent.className = 'camera-consent';

    const mascot = document.createElement('img');
    mascot.className = 'camera-consent__mascot';
    mascot.src = './assets/icons/mascot.svg';
    mascot.alt = '';
    mascot.width = 112;
    mascot.height = 112;
    consent.appendChild(mascot);

    const heading = document.createElement('h2');
    heading.className = 'camera-consent__title';
    heading.textContent = cameraState === 'starting' ? 'Starting camera…' : 'Ready for a photo?';
    consent.appendChild(heading);

    const cameraBlockedOrUnavailable =
      cameraState === 'denied' || cameraState === 'unsupported' || !hasCameraApi();

    if (cameraBlockedOrUnavailable) {
      const note = document.createElement('p');
      note.className = 'camera-consent__text';
      note.setAttribute('role', 'status');
      note.textContent =
        cameraErrorText ||
        'No camera found on this device — pick any photo to print!';
      consent.appendChild(note);
    }

    const actions = document.createElement('div');
    actions.className = 'camera-consent__actions';

    const canAttemptCamera = hasCameraApi() && cameraState !== 'unsupported';

    const buildStartBtn = (isPrimary) => {
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = isPrimary ? 'btn btn--fill btn--camera-start' : 'btn';
      startBtn.dataset.action = 'start-camera';
      startBtn.disabled = cameraState === 'starting';
      const label =
        cameraState === 'starting'
          ? 'Starting…'
          : cameraState === 'denied'
            ? 'Try Camera'
            : 'Start Camera';
      startBtn.innerHTML = `<span class="btn__face">${icon('camera', 24)}<span>${label}</span></span>`;
      startBtn.addEventListener('click', () => {
        playPop();
        startCamera();
      });
      return startBtn;
    };

    const buildPickBtn = (isPrimary) => {
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = isPrimary ? 'btn btn--fill btn--camera-start' : 'btn';
      pickBtn.dataset.action = 'choose-photo';
      pickBtn.innerHTML = `<span class="btn__face">${icon('image', 24)}<span>Pick Photo</span></span>`;
      pickBtn.addEventListener('click', () => {
        playPop();
        fileInput.click();
      });
      return pickBtn;
    };

    if (cameraBlockedOrUnavailable) {
      // Keep Pick Photo front-and-center when permission is denied or camera unavailable
      actions.appendChild(buildPickBtn(true));
      if (canAttemptCamera) {
        actions.appendChild(buildStartBtn(false));
      }
    } else {
      actions.appendChild(buildStartBtn(true));
      actions.appendChild(buildPickBtn(false));
    }

    consent.appendChild(actions);
    overlayEl.appendChild(consent);
  }

  // --- State-Driven Tray Rendering ---

  function syncLiveTrayControls() {
    if (!trayEl || renderedTrayMode !== 'live') return;
    const locked = isCapturing;

    trayEl.querySelectorAll('[data-action="set-filter"]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === filterMode));
      btn.disabled = locked;
    });

    const flipBtn = trayEl.querySelector('[data-action="flip-camera"]');
    if (flipBtn) {
      flipBtn.disabled = locked;
      flipBtn.setAttribute(
        'aria-label',
        facingMode === 'user' ? 'Flip to back camera' : 'Flip to front camera'
      );
    }

    const shutterBtn = trayEl.querySelector('[data-action="shutter"]');
    if (shutterBtn) {
      shutterBtn.disabled = locked;
      const timerSuffix = timerSeconds > 0 ? ` (${timerSeconds}s timer)` : ' now';
      shutterBtn.setAttribute(
        'aria-label',
        shotCount > 1 ? `Take ${shotCount}-shot strip${timerSuffix}` : `Take photo${timerSuffix}`
      );
    }

    const effectsBtn = trayEl.querySelector('[data-action="photo-effects"]');
    if (effectsBtn) {
      effectsBtn.disabled = locked;
    }
  }

  function renderTray() {
    if (!trayEl || !mounted) return;

    // Determine target state: 'none' | 'live' | 'complete-camera' | 'complete-import'
    let targetMode = 'none';
    if (completedStripCanvas) {
      targetMode = sourceKind === 'import' ? 'complete-import' : 'complete-camera';
    } else if (cameraState === 'live') {
      targetMode = 'live';
    }

    // If staying in live mode, update controls in-place so focus is never disturbed
    if (targetMode === 'live' && renderedTrayMode === 'live') {
      setTrayState?.('live');
      syncLiveTrayControls();
      return;
    }

    // If staying in the same completed state, keep DOM stable (preserves opener focus!)
    if (
      (targetMode === 'complete-camera' || targetMode === 'complete-import') &&
      renderedTrayMode === targetMode
    ) {
      setTrayState?.('one');
      setPrintHero?.(true);
      if (printBtn) {
        printBtn.hidden = false;
        const actionRow = trayEl.querySelector('.tray__row--action');
        if (actionRow && printBtn.parentNode !== actionRow) {
          actionRow.appendChild(printBtn);
        }
      }
      return;
    }

    // State A: Before consent -> 0px empty tray, no PRINT, no dead buttons
    if (targetMode === 'none') {
      detachPrintBtn();
      trayEl.innerHTML = '';
      renderedTrayMode = 'none';
      setTrayState?.('none');
      return;
    }

    // State B / C: Live Camera Viewfinder -> 144px 2-row tray
    if (targetMode === 'live') {
      detachPrintBtn();
      trayEl.innerHTML = '';
      renderedTrayMode = 'live';
      setTrayState?.('live');

      const locked = isCapturing;

      // Row 1: 4 equal filter sample pills
      const filterRow = document.createElement('div');
      filterRow.className = 'tray__row tray__row--four';
      filterRow.setAttribute('role', 'group');
      filterRow.setAttribute('aria-label', 'Photo filters');

      for (const f of FILTERS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--tool filter-chip';
        btn.dataset.action = 'set-filter';
        btn.dataset.filter = f.id;
        btn.disabled = locked;
        btn.setAttribute('aria-pressed', String(filterMode === f.id));
        btn.innerHTML =
          `<span class="btn__face" style="flex-direction:column;gap:2px;padding:4px 3px;">` +
            `${filterSampleSvg(f.id)}` +
            `<span class="btn__label" style="font-size:0.75rem;line-height:1.1;">${f.label}</span>` +
          `</span>`;
        btn.addEventListener('click', () => {
          if (isCapturing) return;
          playPop();
          filterMode = f.id;
          syncLiveTrayControls();
          refreshAfterOptionChange();
        });
        filterRow.appendChild(btn);
      }

      // Row 2: Flip | 72px raised circular Shutter hero | Effects
      const liveRow = document.createElement('div');
      liveRow.className = 'tray__row tray__row--live';

      const flipBtn = document.createElement('button');
      flipBtn.type = 'button';
      flipBtn.className = 'btn btn--icon';
      flipBtn.dataset.action = 'flip-camera';
      flipBtn.disabled = locked;
      flipBtn.setAttribute(
        'aria-label',
        facingMode === 'user' ? 'Flip to back camera' : 'Flip to front camera'
      );
      flipBtn.innerHTML = `<span class="btn__face">${icon('camera-flip', 24)}</span>`;
      flipBtn.addEventListener('click', () => {
        if (isCapturing || cameraState !== 'live') return;
        playPop();
        facingMode = facingMode === 'user' ? 'environment' : 'user';
        startCamera();
      });

      const shutterBtn = document.createElement('button');
      shutterBtn.type = 'button';
      shutterBtn.className = 'btn btn--shutter btn--hero';
      shutterBtn.dataset.action = 'shutter';
      shutterBtn.dataset.state = 'capture';
      shutterBtn.disabled = locked;
      shutterBtn.setAttribute(
        'aria-label',
        shotCount > 1 ? `Take ${shotCount}-shot strip` : 'Take photo'
      );
      shutterBtn.innerHTML =
        `<span class="btn__face"><span class="shutter-ring">${icon('camera', 28)}</span></span>`;
      shutterBtn.addEventListener('click', beginCaptureSequence);

      const effectsBtn = document.createElement('button');
      effectsBtn.type = 'button';
      effectsBtn.className = 'btn btn--tool';
      effectsBtn.dataset.action = 'photo-effects';
      effectsBtn.disabled = locked;
      effectsBtn.setAttribute('aria-haspopup', 'dialog');
      effectsBtn.setAttribute('aria-label', 'Photo effects');
      effectsBtn.innerHTML =
        `<span class="btn__face">${icon('sliders', 22)}<span class="btn__label">Effects</span></span>`;
      effectsBtn.addEventListener('click', openEffectsSheet);

      liveRow.append(flipBtn, shutterBtn, effectsBtn);
      trayEl.append(filterRow, liveRow);
      return;
    }

    // State D: Completed Strip or Imported Photo -> 68px single row (Retake/Replace + Effects | PRINT)
    detachPrintBtn();
    trayEl.innerHTML = '';
    renderedTrayMode = targetMode;
    setTrayState?.('one');
    setPrintHero?.(true);

    const isImport = targetMode === 'complete-import';

    const actionRow = document.createElement('div');
    actionRow.className = 'tray__row tray__row--action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left';

    const retakeBtn = document.createElement('button');
    retakeBtn.type = 'button';
    retakeBtn.className = 'btn';
    retakeBtn.dataset.action = isImport ? 'replace-photo' : 'retake-photo';
    retakeBtn.setAttribute('aria-label', isImport ? 'Replace photo' : 'Retake photo');
    retakeBtn.innerHTML =
      `<span class="btn__face">${icon('refresh', 22)}<span class="btn__label">${isImport ? 'Replace' : 'Retake'}</span></span>`;
    retakeBtn.addEventListener('click', () => {
      if (isImport) {
        playPop();
        fileInput.click();
      } else {
        handleRetake();
      }
    });

    const effectsBtn = document.createElement('button');
    effectsBtn.type = 'button';
    effectsBtn.className = 'btn btn--tool';
    effectsBtn.dataset.action = 'photo-effects';
    effectsBtn.setAttribute('aria-haspopup', 'dialog');
    effectsBtn.setAttribute('aria-label', 'Photo effects and filters');
    effectsBtn.innerHTML =
      `<span class="btn__face">${icon('sliders', 22)}<span class="btn__label">Effects</span></span>`;
    effectsBtn.addEventListener('click', openEffectsSheet);

    leftGroup.append(retakeBtn, effectsBtn);
    actionRow.appendChild(leftGroup);

    if (printBtn) {
      printBtn.hidden = false;
      actionRow.appendChild(printBtn);
    }

    trayEl.appendChild(actionRow);
  }

  function renderAll() {
    if (!mounted) return;
    renderOverlay();
    renderTray();
    onStateChange?.();
  }

  // --- Tab Visibility Guard (CRITICAL: stop camera immediately when hidden!) ---

  function handleVisibilityChange() {
    if (!mounted) return;
    if (document.hidden) {
      const wasActive = cameraState === 'live' || cameraState === 'starting' || isCapturing;
      cancelCountdownTimers();
      stopCameraStream();
      if (wasActive && !completedStripCanvas) {
        clearCanvasWhite(Math.min(CONSENT_PAPER_HEIGHT_PX, getMaxHeightPx()));
        renderAll();
      }
    }
  }

  // --- Public Mode Contract ---

  function mount() {
    mounted = true;
    renderedTrayMode = null;
    paperEl?.classList.add('paper--pixelated');
    if (!fileInput.isConnected && document.body) {
      document.body.appendChild(fileInput);
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (completedStripCanvas && rawShots.length > 0 && sourceKind !== 'none') {
      paintCompletedStrip();
    } else {
      completedStripCanvas = null;
      clearCanvasWhite(Math.min(CONSENT_PAPER_HEIGHT_PX, getMaxHeightPx()));
    }

    renderAll();
  }

  function unmount() {
    mounted = false;
    renderedTrayMode = null;
    document.removeEventListener('visibilitychange', handleVisibilityChange);

    if (fileInput.isConnected) {
      fileInput.remove();
    }

    if (effectsSheetOpen) {
      closePickerSheet?.();
      effectsSheetOpen = false;
    }

    // CRITICAL: immediately stop all MediaStream tracks, rAF loops & countdown timers!
    cancelCountdownTimers();
    stopCameraStream();

    detachPrintBtn();
    paperEl?.classList.remove('paper--pixelated');
    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
  }

  function isEmpty() {
    return !completedStripCanvas || isCapturing;
  }

  function handleBack() {
    if (isCapturing) {
      cancelCaptureSequence('Cancelled!');
      return true;
    }
    if (effectsSheetOpen) {
      closePickerSheet?.();
      effectsSheetOpen = false;
      return true;
    }
    return false;
  }

  function getExport() {
    if (isEmpty()) return null;
    const strip = assembleCompletedStrip();
    if (!strip) return null;

    // Return a clean independent opaque white copy
    const out = document.createElement('canvas');
    out.width = strip.width;
    out.height = strip.height;
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(strip, 0, 0);

    return {
      canvas: out,
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
      title: 'Photo Strip',
    };
  }

  function onPrinted(printedCanvas) {
    if (!printedCanvas || sourceKind !== 'camera') return;
    const settings = getSettings?.() || {};
    if (settings.savePhotosToCameraRoll === false || !isNativeApp()) return;

    const sig = buildPrintCopySignature();
    if (sig === lastSavedPrintSignature) return;

    try {
      const dataUrl = printedCanvas.toDataURL('image/png');
      const stamp = buildCameraRollStamp();
      saveImageToCameraRoll(dataUrl, {
        filename: `${BRAND.slug}-photo-${stamp}-printed.png`,
        album: BRAND.name,
      })
        .then((res) => {
          if (res?.saved) {
            lastSavedPrintSignature = sig;
          }
        })
        .catch(() => {});
    } catch {
      // Ignore export errors cleanly
    }
  }

  function onSettingsChanged() {
    if (!mounted) return;
    refreshAfterOptionChange();
  }

  return {
    id: 'photobooth',
    mount,
    unmount,
    isEmpty,
    handleBack,
    getExport,
    onPrinted,
    onSettingsChanged,
  };
}
