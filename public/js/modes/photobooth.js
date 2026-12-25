/**
 * Photo Booth / Camera Mode for Possum Print
 *
 * Implements Astra's Camera / Photo Booth spec:
 * - Explicit user consent card (never auto-starts camera without user tap)
 * - Local photo upload fallback (<input type="file" accept="image/*">) works everywhere
 * - Real-time thermal-filtered viewfinder (~16fps) using applyLensTwist + ditherToImageData
 * - Filter rail (Atkinson, Comic Ink, Halftone, Woodcut + slim brightness slider)
 * - Twists & Strip rail (Mirror, Big Head, 1/2/3 shot strip selector, Border cycler)
 * - 80px shutter row (Flip Camera, circular Shutter / Retake, Upload Photo)
 * - 3-2-1 countdown with tick sound, 80ms reduced-motion-safe flash veil, multi-shot
 *   mini previews, Cancel button, and strict MediaStream cleanup on unmount / tab hide
 */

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

const BORDER_IDS = Object.freeze([
  'none',
  'stars',
  'possum-ears',
  'dino-chomp',
  'ribbon',
  'cloud',
  'caution',
]);

const BORDER_SHORT_LABELS = Object.freeze({
  none: 'Border',
  stars: 'Stars',
  'possum-ears': 'Possum',
  'dino-chomp': 'Dino',
  ribbon: 'Ribbon',
  cloud: 'Cloud',
  caution: 'Caution',
});

const SEPARATOR_PX = 8;
const LIVE_FRAME_INTERVAL_MS = 60; // ~16.6 fps keeps Android devices cool & responsive
const COUNTDOWN_STEP_MS = 1000;
const INTER_SHOT_PAUSE_MS = 500;
const MAX_UPLOAD_EDGE_PX = 768;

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
 * Center-crop any image/video/canvas source onto an opaque white target canvas.
 */
function drawCenterCropped(source, targetCanvas) {
  const tw = targetCanvas.width;
  const th = targetCanvas.height;
  const sw = source.videoWidth || source.naturalWidth || source.width || tw;
  const sh = source.videoHeight || source.naturalHeight || source.height || th;
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);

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

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sWidth, sHeight, 0, 0, tw, th);
}

/**
 * Downscale a loaded image/video frame into a compact in-memory canvas
 * so multi-shot raw frames can be re-filtered cleanly without high RAM usage.
 */
function snapshotRawSource(source) {
  const sw = source.videoWidth || source.naturalWidth || source.width || T02_WIDTH_PX;
  const sh = source.videoHeight || source.naturalHeight || source.height || T02_WIDTH_PX;
  const scale = Math.min(1, MAX_UPLOAD_EDGE_PX / Math.max(sw, sh, 1));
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
  let shotCount = 1; // 1 | 2 | 3
  let borderId = 'none';
  let facingMode = 'user'; // 'user' | 'environment'

  // Captured / uploaded shot storage (kept purely in memory)
  // Each entry: { rawCanvas: HTMLCanvasElement, fromFrontCam: boolean }
  let rawShots = [];
  let completedStripCanvas = null;

  // Live session & async lifecycle state
  let mounted = false;
  let cameraState = 'idle'; // 'idle' | 'starting' | 'live' | 'denied' | 'unsupported'
  let cameraErrorText = '';
  let stream = null;
  let streamRequestId = 0;
  let videoEl = null;
  let previewRafId = 0;
  let lastFrameTime = 0;

  // Countdown capture sequence state
  let isCapturing = false;
  let captureRunId = 0;
  let countdownTimerId = 0;
  let flashTimerId = 0;
  let currentShotIndex = 0;
  let countdownNumber = 0;
  let sequenceThumbs = []; // dithered shot canvases captured so far in current sequence

  // Reusable scratch canvas for live center-crop
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = T02_WIDTH_PX;
  cropCanvas.height = T02_WIDTH_PX;

  // Hidden file input for local gallery photo uploads
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.hidden = true;
  fileInput.setAttribute('aria-hidden', 'true');
  fileInput.tabIndex = -1;

  // --- Dimension helpers (respect maxLengthMm) ---

  function getMaxHeightPx() {
    const settings = getSettings?.() || {};
    const maxMm = Number(settings.maxLengthMm) || 100;
    return Math.max(240, mmToPx(maxMm));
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

  // --- Thermal Processing Pipeline (shared by live viewfinder AND capture!) ---

  function processShotToImageData(rawSource, shotH, fromFrontCam) {
    if (cropCanvas.width !== T02_WIDTH_PX || cropCanvas.height !== shotH) {
      cropCanvas.width = T02_WIDTH_PX;
      cropCanvas.height = shotH;
    }
    drawCenterCropped(rawSource, cropCanvas);

    // Front selfie camera naturally mirrors; Mirror toggle flips either camera or uploads visibly
    const effectiveMirror = fromFrontCam ? !mirror : mirror;
    const twisted = applyLensTwist(cropCanvas, {
      mirror: effectiveMirror,
      bigHead,
    });

    return ditherToImageData(twisted, {
      mode: filterMode,
      targetWidth: T02_WIDTH_PX,
      maxHeightPx: shotH,
      brightness: filterMode === 'threshold' ? woodcutBrightness : 0,
      contrast: 0,
      threshold: 140,
    });
  }

  function processShotToCanvas(rawSource, shotH, fromFrontCam) {
    const imageData = processShotToImageData(rawSource, shotH, fromFrontCam);
    const out = document.createElement('canvas');
    out.width = imageData.width;
    out.height = imageData.height;
    const octx = out.getContext('2d');
    octx.putImageData(imageData, 0, 0);
    return out;
  }

  function assembleCompletedStrip() {
    if (rawShots.length < shotCount) {
      completedStripCanvas = null;
      return null;
    }

    const { shotH, totalH } = getStripMetrics(shotCount);
    const strip = document.createElement('canvas');
    strip.width = T02_WIDTH_PX;
    strip.height = totalH;
    const sctx = strip.getContext('2d');

    sctx.fillStyle = '#ffffff';
    sctx.fillRect(0, 0, T02_WIDTH_PX, totalH);

    for (let i = 0; i < shotCount; i++) {
      const entry = rawShots[i];
      const ditheredShot = processShotToCanvas(entry.rawCanvas, shotH, entry.fromFrontCam);
      const y = i * (shotH + SEPARATOR_PX);
      sctx.drawImage(ditheredShot, 0, y);
    }

    if (borderId && borderId !== 'none') {
      drawFrameOnCanvas(sctx, borderId, T02_WIDTH_PX, totalH);
    }

    completedStripCanvas = strip;
    return strip;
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

    const imageData = processShotToImageData(videoEl, shotH, facingMode === 'user');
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
      cameraErrorText = 'No camera detected on this browser — choose a photo instead!';
      renderOverlay();
      renderTray();
      return;
    }

    stopCameraStream();
    completedStripCanvas = null;
    rawShots = [];
    cameraState = 'starting';
    cameraErrorText = '';
    const reqId = ++streamRequestId;

    renderOverlay();
    renderTray();
    onStateChange?.();

    const constraints = {
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 640 },
        height: { ideal: 640 },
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
    renderOverlay();
    renderTray();
    onStateChange?.();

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
      cameraErrorText = 'No camera found on this device. Choose a photo from your gallery!';
    } else {
      cameraState = 'denied';
      cameraErrorText = 'Could not start the camera right now. Try choosing a photo instead!';
    }
    playError();
    onToast?.(cameraErrorText);
    renderOverlay();
    renderTray();
    onStateChange?.();
  }

  // --- Countdown Capture Sequence ---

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
    if (!mounted || isCapturing) return;

    // If live camera isn't active:
    if (cameraState !== 'live' || !videoEl) {
      if (rawShots.length > 0 && rawShots.length < shotCount) {
        // Upload-only multi-shot flow: open picker for next photo
        playPop();
        fileInput.click();
      }
      return;
    }

    isCapturing = true;
    completedStripCanvas = null;
    rawShots = [];
    sequenceThumbs = [];
    currentShotIndex = 0;
    const runId = ++captureRunId;

    renderTray();
    onStateChange?.();

    runNextShotCountdown(runId);
  }

  function runNextShotCountdown(runId) {
    if (!mounted || !isCapturing || runId !== captureRunId) return;

    let count = 3;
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

      // Capture shot now!
      countdownNumber = 0;
      if (!videoEl || videoEl.readyState < 2) {
        cancelCaptureSequence('Camera paused — tap Shutter to try again!');
        return;
      }

      const { shotH } = getStripMetrics(shotCount);
      const rawSnapshot = snapshotRawSource(videoEl);
      const fromFrontCam = facingMode === 'user';
      const ditheredShot = processShotToCanvas(rawSnapshot, shotH, fromFrontCam);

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
      stopCameraStream();
      paintCompletedStrip();
      renderOverlay();
      renderTray();
      onStateChange?.();
      onToast?.(shotCount > 1 ? `All ${shotCount} shots ready!` : 'Photo ready to print!');
    };

    countdownTimerId = setTimeout(step, COUNTDOWN_STEP_MS);
  }

  function cancelCaptureSequence(message = 'Photo cancelled') {
    cancelCountdownTimers();
    rawShots = [];
    completedStripCanvas = null;
    if (mounted) {
      renderOverlay();
      renderTray();
      onStateChange?.();
      if (message) onToast?.(message);
    }
  }

  function handleRetake() {
    playPop();
    cancelCountdownTimers();
    rawShots = [];
    completedStripCanvas = null;

    if (hasCameraApi() && cameraState !== 'denied' && cameraState !== 'unsupported') {
      startCamera();
    } else {
      const { shotH } = getStripMetrics(shotCount);
      clearCanvasWhite(shotH);
      renderOverlay();
      renderTray();
      onStateChange?.();
    }
  }

  // --- Local Photo Upload Fallback ---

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

      cancelCountdownTimers();
      const rawCanvas = snapshotRawSource(img);

      // If a strip was already complete, start fresh with this uploaded photo
      if (completedStripCanvas || rawShots.length >= shotCount) {
        rawShots = [];
        completedStripCanvas = null;
      }

      rawShots.push({ rawCanvas, fromFrontCam: false });
      playShutter();

      if (rawShots.length >= shotCount) {
        stopCameraStream();
        paintCompletedStrip();
        renderOverlay();
        renderTray();
        onStateChange?.();
        onToast?.(shotCount > 1 ? `All ${shotCount} photos ready!` : 'Photo loaded — try the filters!');
      } else {
        // Multi-shot strip partially filled via upload
        const { shotH } = getStripMetrics(shotCount);
        const previewShot = processShotToCanvas(rawCanvas, shotH, false);
        sequenceThumbs = rawShots.map((entry) =>
          processShotToCanvas(entry.rawCanvas, shotH, entry.fromFrontCam)
        );
        if (cameraState !== 'live') {
          resizePaper(shotH);
          const cctx = canvasEl.getContext('2d');
          cctx?.drawImage(previewShot, 0, 0);
        }
        renderOverlay();
        renderTray();
        onStateChange?.();
        onToast?.(`Photo ${rawShots.length} of ${shotCount} added!`);
      }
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

  // --- Helper: Re-render after filter / twist / border / length edits ---

  function refreshAfterOptionChange() {
    if (completedStripCanvas && rawShots.length >= shotCount) {
      paintCompletedStrip();
    } else if (rawShots.length > 0 && rawShots.length < shotCount) {
      const { shotH } = getStripMetrics(shotCount);
      sequenceThumbs = rawShots.map((entry) =>
        processShotToCanvas(entry.rawCanvas, shotH, entry.fromFrontCam)
      );
      if (cameraState !== 'live') {
        resizePaper(shotH);
        const cctx = canvasEl.getContext('2d');
        const latest = sequenceThumbs[sequenceThumbs.length - 1];
        if (cctx && latest) cctx.drawImage(latest, 0, 0);
      }
      renderOverlay();
    } else if (cameraState === 'live') {
      // Force immediate live frame redraw
      lastFrameTime = 0;
    } else {
      const { shotH } = getStripMetrics(shotCount);
      clearCanvasWhite(shotH);
    }
  }

  // --- Stage Overlay Rendering (Consent Card, Multi-Shot Mini Previews & Countdown) ---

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

    // 1. Active countdown sequence overlay (3, 2, 1 + Shot X of Y + mini previews + Cancel)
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
      cancelBtn.className = 'btn btn--danger-soft';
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

    // 2. Completed strip shown on canvas -> keep overlay completely clear!
    if (completedStripCanvas) {
      return;
    }

    // 3. Multi-shot partial upload progress (when building 2-3 shot strip via gallery uploads)
    if (rawShots.length > 0 && rawShots.length < shotCount) {
      const partialWrap = document.createElement('div');
      partialWrap.style.cssText =
        'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;' +
        'justify-content:space-between;padding:10px;pointer-events:none;';

      const topGroup = document.createElement('div');
      topGroup.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;';
      topGroup.appendChild(buildMiniPreviewsBar(sequenceThumbs, shotCount));

      const pill = document.createElement('div');
      pill.className = 'camera-countdown__shot';
      pill.textContent = `Shot ${rawShots.length + 1} of ${shotCount}!`;
      topGroup.appendChild(pill);
      partialWrap.appendChild(topGroup);

      if (cameraState !== 'live') {
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:8px;pointer-events:auto;';

        const nextUploadBtn = document.createElement('button');
        nextUploadBtn.type = 'button';
        nextUploadBtn.className = 'btn btn--accent';
        nextUploadBtn.innerHTML =
          `<span class="btn__face">${icon('upload', 22)}<span>Add Photo ${rawShots.length + 1}</span></span>`;
        nextUploadBtn.addEventListener('click', () => {
          playPop();
          fileInput.click();
        });
        actions.appendChild(nextUploadBtn);

        if (hasCameraApi() && cameraState !== 'denied' && cameraState !== 'unsupported') {
          const camBtn = document.createElement('button');
          camBtn.type = 'button';
          camBtn.className = 'btn';
          camBtn.innerHTML = `<span class="btn__face">${icon('camera', 22)}<span>Camera</span></span>`;
          camBtn.addEventListener('click', () => {
            playPop();
            startCamera();
          });
          actions.appendChild(camBtn);
        }

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'btn btn--danger-soft';
        clearBtn.innerHTML = `<span class="btn__face">${icon('close', 22)}<span>Clear</span></span>`;
        clearBtn.addEventListener('click', () => {
          playPop();
          cancelCaptureSequence('');
        });
        actions.appendChild(clearBtn);

        partialWrap.appendChild(actions);
      }

      overlayEl.appendChild(partialWrap);
      return;
    }

    // 4. Live camera viewfinder running cleanly -> no overlay obstruction!
    if (cameraState === 'live') {
      return;
    }

    // 5. Camera Consent / Fallback Card (initial idle, starting, denied, or unsupported)
    const consent = document.createElement('div');
    consent.className = 'camera-consent';

    const mascot = document.createElement('img');
    mascot.className = 'camera-consent__mascot';
    mascot.src = './assets/icons/mascot.svg';
    mascot.alt = '';
    mascot.width = 72;
    mascot.height = 72;

    const text = document.createElement('p');
    text.className = 'camera-consent__text';

    if (cameraState === 'starting') {
      text.textContent = 'Starting camera…';
    } else if (cameraErrorText) {
      text.textContent = cameraErrorText;
    } else if (!hasCameraApi()) {
      text.textContent = 'Choose a photo from your device to print in thermal style!';
    } else {
      text.textContent = 'Start your camera for a live thermal photo booth, or pick a photo!';
    }

    const actions = document.createElement('div');
    actions.className = 'camera-consent__actions';

    if (hasCameraApi() && cameraState !== 'unsupported') {
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'btn btn--accent';
      startBtn.dataset.action = 'start-camera';
      startBtn.disabled = cameraState === 'starting';
      const label =
        cameraState === 'starting'
          ? 'Starting…'
          : cameraState === 'denied'
            ? 'Try Camera'
            : 'Start Camera';
      startBtn.innerHTML = `<span class="btn__face">${icon('camera', 26)}<span>${label}</span></span>`;
      startBtn.addEventListener('click', () => {
        playPop();
        startCamera();
      });
      actions.appendChild(startBtn);
    }

    const chooseBtn = document.createElement('button');
    chooseBtn.type = 'button';
    chooseBtn.className = hasCameraApi() && cameraState !== 'unsupported' ? 'btn' : 'btn btn--accent';
    chooseBtn.dataset.action = 'choose-photo';
    chooseBtn.disabled = cameraState === 'starting';
    chooseBtn.innerHTML = `<span class="btn__face">${icon('upload', 26)}<span>Choose Photo</span></span>`;
    chooseBtn.addEventListener('click', () => {
      playPop();
      fileInput.click();
    });
    actions.appendChild(chooseBtn);

    consent.append(mascot, text, actions);
    overlayEl.appendChild(consent);
  }

  // --- Tool Tray Rendering (3 Rows + Conditional Woodcut Brightness Slider) ---

  function renderTray() {
    if (!trayEl || !mounted) return;
    trayEl.innerHTML = '';

    const locked = isCapturing || cameraState === 'starting';
    const hasCompletedStrip = Boolean(completedStripCanvas);

    // --- Row 1: Filter Rail ---
    const filterRow = document.createElement('div');
    filterRow.className = 'tray__row rail';
    filterRow.setAttribute('role', 'group');
    filterRow.setAttribute('aria-label', 'Photo filters');

    for (const f of FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn chip';
      btn.dataset.action = 'set-filter';
      btn.dataset.filter = f.id;
      btn.disabled = locked;
      btn.setAttribute('aria-pressed', String(filterMode === f.id));
      btn.innerHTML =
        `<span class="btn__face">` +
          `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
          `<span>${f.label}</span>` +
        `</span>`;
      btn.addEventListener('click', () => {
        if (locked) return;
        playPop();
        filterMode = f.id;
        refreshAfterOptionChange();
        renderTray();
      });
      filterRow.appendChild(btn);
    }
    trayEl.appendChild(filterRow);

    // --- Optional Slim Brightness Slider Row when Woodcut is active ---
    if (filterMode === 'threshold') {
      const sliderRow = document.createElement('div');
      sliderRow.className = 'tray__row tray__row--slider';

      const labelEl = document.createElement('label');
      labelEl.htmlFor = 'photobooth-woodcut-brightness';
      labelEl.textContent = 'Ink';
      labelEl.style.font = 'var(--type-tab)';

      const slider = document.createElement('input');
      slider.id = 'photobooth-woodcut-brightness';
      slider.type = 'range';
      slider.className = 'slider';
      slider.min = '-60';
      slider.max = '60';
      slider.step = '5';
      slider.value = String(woodcutBrightness);
      slider.disabled = locked;
      slider.setAttribute('aria-label', 'Woodcut brightness');

      const valEl = document.createElement('span');
      valEl.className = 'slider-value';
      valEl.textContent = woodcutBrightness > 0 ? `+${woodcutBrightness}` : String(woodcutBrightness);

      slider.addEventListener('input', () => {
        woodcutBrightness = Number(slider.value) || 0;
        valEl.textContent = woodcutBrightness > 0 ? `+${woodcutBrightness}` : String(woodcutBrightness);
        refreshAfterOptionChange();
      });

      sliderRow.append(labelEl, slider, valEl);
      trayEl.appendChild(sliderRow);
    }

    // --- Row 2: Twists, Strip Count (1/2/3), and Border Cycler ---
    const twistRow = document.createElement('div');
    twistRow.className = 'tray__row rail';
    twistRow.setAttribute('role', 'group');
    twistRow.setAttribute('aria-label', 'Photo twists and strip options');

    // Mirror toggle
    const mirrorBtn = document.createElement('button');
    mirrorBtn.type = 'button';
    mirrorBtn.className = 'btn chip';
    mirrorBtn.dataset.action = 'toggle-mirror';
    mirrorBtn.disabled = locked;
    mirrorBtn.setAttribute('aria-pressed', String(mirror));
    mirrorBtn.innerHTML =
      `<span class="btn__face">` +
        `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
        `<span>Mirror</span>` +
      `</span>`;
    mirrorBtn.addEventListener('click', () => {
      if (locked) return;
      playPop();
      mirror = !mirror;
      refreshAfterOptionChange();
      renderTray();
    });
    twistRow.appendChild(mirrorBtn);

    // Big Head toggle
    const bigHeadBtn = document.createElement('button');
    bigHeadBtn.type = 'button';
    bigHeadBtn.className = 'btn chip';
    bigHeadBtn.dataset.action = 'toggle-big-head';
    bigHeadBtn.disabled = locked;
    bigHeadBtn.setAttribute('aria-pressed', String(bigHead));
    bigHeadBtn.innerHTML =
      `<span class="btn__face">` +
        `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
        `<span>Big Head</span>` +
      `</span>`;
    bigHeadBtn.addEventListener('click', () => {
      if (locked) return;
      playPop();
      bigHead = !bigHead;
      refreshAfterOptionChange();
      renderTray();
    });
    twistRow.appendChild(bigHeadBtn);

    // Segmented 1 / 2 / 3 Shot Strip Selector
    const seg = document.createElement('div');
    seg.className = 'segmented';
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Number of shots');

    for (const count of [1, 2, 3]) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'segmented__btn';
      sBtn.dataset.action = 'set-shots';
      sBtn.dataset.shots = String(count);
      sBtn.disabled = locked;
      sBtn.setAttribute('aria-pressed', String(shotCount === count));
      sBtn.setAttribute('aria-label', count === 1 ? '1 shot' : `${count}-shot strip`);
      sBtn.textContent = String(count);
      sBtn.addEventListener('click', () => {
        if (locked || shotCount === count) return;
        playPop();
        shotCount = count;

        if (rawShots.length >= shotCount) {
          paintCompletedStrip();
        } else {
          completedStripCanvas = null;
          if (rawShots.length > 0) {
            const { shotH } = getStripMetrics(shotCount);
            sequenceThumbs = rawShots.map((entry) =>
              processShotToCanvas(entry.rawCanvas, shotH, entry.fromFrontCam)
            );
          } else {
            refreshAfterOptionChange();
          }
        }
        renderOverlay();
        renderTray();
        onStateChange?.();
      });
      seg.appendChild(sBtn);
    }
    twistRow.appendChild(seg);

    // Border Frame Cycler
    const borderBtn = document.createElement('button');
    borderBtn.type = 'button';
    borderBtn.className = 'btn chip';
    borderBtn.dataset.action = 'cycle-border';
    borderBtn.disabled = locked;
    borderBtn.setAttribute('aria-pressed', String(borderId !== 'none'));
    const frameDef = getFrameById(borderId);
    borderBtn.setAttribute('aria-label', `Photo border: ${frameDef.name}. Tap to change.`);
    borderBtn.innerHTML =
      `<span class="btn__face">` +
        `${icon('frame', 22)}` +
        `<span>${BORDER_SHORT_LABELS[borderId] || 'Border'}</span>` +
      `</span>`;
    borderBtn.addEventListener('click', () => {
      if (locked) return;
      playPop();
      const idx = BORDER_IDS.indexOf(borderId);
      borderId = BORDER_IDS[(idx + 1) % BORDER_IDS.length];
      refreshAfterOptionChange();
      renderTray();
    });
    twistRow.appendChild(borderBtn);

    trayEl.appendChild(twistRow);

    // --- Row 3: 80px Shutter Row (Flip Camera | Giant Shutter / Retake | Upload Photo) ---
    const shutterRow = document.createElement('div');
    shutterRow.className = 'tray__row tray__row--shutter';

    // Left: Flip Camera
    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'btn';
    flipBtn.dataset.action = 'flip-camera';
    flipBtn.disabled = locked || cameraState !== 'live';
    flipBtn.setAttribute(
      'aria-label',
      facingMode === 'user' ? 'Flip to back camera' : 'Flip to front camera'
    );
    flipBtn.innerHTML =
      `<span class="btn__face">${icon('camera-flip', 26)}<span class="btn__label">Flip</span></span>`;
    flipBtn.addEventListener('click', () => {
      if (locked || cameraState !== 'live') return;
      playPop();
      facingMode = facingMode === 'user' ? 'environment' : 'user';
      startCamera();
    });

    // Center: Giant 80px circular Shutter button (or Retake once strip is complete!)
    const shutterBtn = document.createElement('button');
    shutterBtn.type = 'button';
    shutterBtn.className = 'btn btn--shutter';

    if (hasCompletedStrip) {
      shutterBtn.dataset.action = 'retake-photo';
      shutterBtn.dataset.state = 'retake';
      shutterBtn.disabled = locked;
      shutterBtn.setAttribute('aria-label', 'Retake photo');
      shutterBtn.innerHTML =
        `<span class="btn__face">${icon('refresh', 26)}<span>Retake</span></span>`;
      shutterBtn.addEventListener('click', handleRetake);
    } else {
      shutterBtn.dataset.action = 'shutter';
      shutterBtn.dataset.state = 'capture';
      const canUseShutter =
        cameraState === 'live' || (rawShots.length > 0 && rawShots.length < shotCount);
      shutterBtn.disabled = locked || !canUseShutter;
      shutterBtn.setAttribute('aria-label', shotCount > 1 ? `Take ${shotCount}-shot strip` : 'Take photo');
      shutterBtn.innerHTML =
        `<span class="btn__face"><span class="shutter-ring">${icon('camera', 30)}</span></span>`;
      shutterBtn.addEventListener('click', beginCaptureSequence);
    }

    // Right: Upload Photo
    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'btn';
    uploadBtn.dataset.action = 'upload-photo';
    uploadBtn.disabled = locked;
    uploadBtn.setAttribute('aria-label', 'Upload photo from device');
    uploadBtn.innerHTML =
      `<span class="btn__face">${icon('upload', 26)}<span class="btn__label">Upload</span></span>`;
    uploadBtn.addEventListener('click', () => {
      if (locked) return;
      playPop();
      fileInput.click();
    });

    shutterRow.append(flipBtn, shutterBtn, uploadBtn);
    trayEl.appendChild(shutterRow);
  }

  // --- Tab Visibility Guard (CRITICAL: stop camera immediately when hidden!) ---

  function handleVisibilityChange() {
    if (!mounted) return;
    if (document.hidden) {
      const wasActive = cameraState === 'live' || cameraState === 'starting' || isCapturing;
      cancelCountdownTimers();
      stopCameraStream();
      if (wasActive && !completedStripCanvas) {
        renderOverlay();
        renderTray();
        onStateChange?.();
      }
    }
  }

  // --- Public Mode Contract ---

  function mount() {
    mounted = true;
    paperEl?.classList.add('paper--pixelated');
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (completedStripCanvas && rawShots.length >= shotCount) {
      paintCompletedStrip();
    } else {
      const { shotH } = getStripMetrics(shotCount);
      clearCanvasWhite(shotH);
    }

    renderOverlay();
    renderTray();
    onStateChange?.();
  }

  function unmount() {
    mounted = false;
    document.removeEventListener('visibilitychange', handleVisibilityChange);

    // CRITICAL: immediately stop all MediaStream tracks, rAF loops & countdown timers!
    cancelCountdownTimers();
    stopCameraStream();

    paperEl?.classList.remove('paper--pixelated');
    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
  }

  function isEmpty() {
    return !completedStripCanvas || isCapturing;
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

  function onSettingsChanged() {
    if (!mounted) return;
    refreshAfterOptionChange();
  }

  return {
    id: 'photobooth',
    mount,
    unmount,
    isEmpty,
    getExport,
    onSettingsChanged,
  };
}
