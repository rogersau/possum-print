/**
 * Thermal Imaging & Dithering Pipeline for Possum Print
 *
 * Converts arbitrary canvases (doodles, SVGs, camera frames, badges, mazes)
 * into crisp 1-bit monochrome ImageData / HTMLCanvasElement tuned for
 * 203 dpi thermal paper (Phomemo T02: 384 px wide).
 */

export const DITHER_MODES = Object.freeze([
  'threshold',
  'atkinson',
  'floyd',
  'halftone',
  'comic',
]);

export const DITHER_LABELS = Object.freeze({
  threshold: 'Crisp Ink',
  atkinson: 'Atkinson Photo',
  floyd: 'Smooth Dither',
  halftone: 'Halftone Dots',
  comic: 'Comic Ink',
});

// Classic 8x8 45-degree clustered-dot halftone screen (values 0..63, each used once).
// Produces authentic retro newspaper / pop-art dots that stay crisp on 203 dpi thermal paper.
const CLUSTERED_HALFTONE_8X8 = new Uint8Array([
  24, 10, 12, 26, 35, 47, 49, 37,
   8,  0,  2, 14, 45, 59, 61, 51,
  22,  6,  4, 16, 43, 57, 63, 53,
  30, 20, 18, 28, 33, 41, 55, 39,
  34, 46, 48, 36, 25, 11, 13, 27,
  44, 58, 60, 50,  9,  1,  3, 15,
  42, 56, 62, 52, 23,  7,  5, 17,
  32, 40, 54, 38, 31, 21, 19, 29,
]);

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Convert RGBA pixel buffer to adjusted perceptual luminance (Float32Array 0..255).
 * Transparent pixels are composited over opaque white (255) so they print as blank paper.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} brightness - -100 to +100
 * @param {number} contrast - -100 to +100
 * @returns {Float32Array}
 */
export function rgbaToLuminance(rgba, width, height, brightness = 0, contrast = 0) {
  const count = width * height;
  const lum = new Float32Array(count);

  const bOffset = clamp(Number(brightness) || 0, -100, 100) * 1.28;
  const cVal = clamp(Number(contrast) || 0, -100, 100) * 2.0;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const needsAdjust = bOffset !== 0 || cVal !== 0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const a = rgba[idx + 3];

    // ITU-R BT.601 perceptual luminance
    let gray = 0.299 * r + 0.587 * g + 0.114 * b;

    // Composite alpha over white paper
    if (a < 255) {
      const alpha = a / 255;
      gray = gray * alpha + 255 * (1 - alpha);
    }

    if (needsAdjust) {
      gray = clamp((gray - 128) * cFactor + 128 + bOffset, 0, 255);
    }

    lum[i] = gray;
  }

  return lum;
}

function runThreshold(lum, width, height, threshold = 140) {
  const count = width * height;
  const bits = new Uint8Array(count);
  const cutoff = clamp(Number(threshold) || 140, 1, 254);

  for (let i = 0; i < count; i++) {
    bits[i] = lum[i] < cutoff ? 1 : 0;
  }
  return bits;
}

function runAtkinson(lum, width, height) {
  const buf = new Float32Array(lum);
  const bits = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const oldVal = buf[idx];
      const isBlack = oldVal < 128;
      bits[idx] = isBlack ? 1 : 0;

      // Atkinson diffuses 6/8 of quantization error (1/8 to 6 neighbors)
      const err = (oldVal - (isBlack ? 0 : 255)) * 0.125;

      if (x + 1 < width) buf[idx + 1] += err;
      if (x + 2 < width) buf[idx + 2] += err;

      if (y + 1 < height) {
        const nextRow = rowOffset + width;
        if (x > 0) buf[nextRow + x - 1] += err;
        buf[nextRow + x] += err;
        if (x + 1 < width) buf[nextRow + x + 1] += err;
      }

      if (y + 2 < height) {
        buf[rowOffset + width * 2 + x] += err;
      }
    }
  }

  return bits;
}

function runFloydSteinberg(lum, width, height) {
  const buf = new Float32Array(lum);
  const bits = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const oldVal = buf[idx];
      const isBlack = oldVal < 128;
      bits[idx] = isBlack ? 1 : 0;

      const err = oldVal - (isBlack ? 0 : 255);

      if (x + 1 < width) {
        buf[idx + 1] += err * (7 / 16);
      }
      if (y + 1 < height) {
        const nextRow = rowOffset + width;
        if (x > 0) buf[nextRow + x - 1] += err * (3 / 16);
        buf[nextRow + x] += err * (5 / 16);
        if (x + 1 < width) buf[nextRow + x + 1] += err * (1 / 16);
      }
    }
  }

  return bits;
}

function runHalftone(lum, width, height) {
  const bits = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    const my = (y & 7) * 8;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const rank = CLUSTERED_HALFTONE_8X8[my + (x & 7)];
      const cutoff = ((rank + 0.5) / 64) * 255;
      bits[idx] = lum[idx] < cutoff ? 1 : 0;
    }
  }

  return bits;
}

function runComic(lum, width, height, threshold = 140) {
  const count = width * height;
  const smooth = new Float32Array(count);
  const bits = new Uint8Array(count);

  // Light 3x3 Gaussian blur to suppress camera grain before edge detection
  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y + 1 < height ? y + 1 : height - 1;
    const r0 = ym1 * width;
    const r1 = y * width;
    const r2 = yp1 * width;

    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x + 1 < width ? x + 1 : width - 1;

      smooth[r1 + x] = (
        lum[r0 + xm1] + 2 * lum[r0 + x] + lum[r0 + xp1] +
        2 * lum[r1 + xm1] + 4 * lum[r1 + x] + 2 * lum[r1 + xp1] +
        lum[r2 + xm1] + 2 * lum[r2 + x] + lum[r2 + xp1]
      ) * 0.0625;
    }
  }

  // Sobel edge magnitude + high-contrast deep shadow fill
  const edgeCutoff = 68;
  const shadowCutoff = clamp(Math.round((Number(threshold) || 140) * 0.45), 24, 96);

  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y + 1 < height ? y + 1 : height - 1;
    const r0 = ym1 * width;
    const r1 = y * width;
    const r2 = yp1 * width;

    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x + 1 < width ? x + 1 : width - 1;

      const tl = smooth[r0 + xm1];
      const tc = smooth[r0 + x];
      const tr = smooth[r0 + xp1];
      const ml = smooth[r1 + xm1];
      const mc = smooth[r1 + x];
      const mr = smooth[r1 + xp1];
      const bl = smooth[r2 + xm1];
      const bc = smooth[r2 + x];
      const br = smooth[r2 + xp1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy);

      bits[r1 + x] = (mag >= edgeCutoff || mc < shadowCutoff) ? 1 : 0;
    }
  }

  return bits;
}

/**
 * Pure RGBA-to-1-bit-RGBA dithering function (usable in browser or Node tests).
 * Returned Uint8ClampedArray strictly contains (0,0,0,255) or (255,255,255,255).
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {Object} [options]
 * @returns {Uint8ClampedArray}
 */
export function ditherPixels(rgba, width, height, options = {}) {
  const {
    mode = 'atkinson',
    brightness = 0,
    contrast = 0,
    threshold = 140,
    out: providedOut = null,
  } = options;

  const lum = rgbaToLuminance(rgba, width, height, brightness, contrast);

  let bits;
  switch (mode) {
    case 'threshold':
      bits = runThreshold(lum, width, height, threshold);
      break;
    case 'floyd':
      bits = runFloydSteinberg(lum, width, height);
      break;
    case 'halftone':
      bits = runHalftone(lum, width, height);
      break;
    case 'comic':
      bits = runComic(lum, width, height, threshold);
      break;
    case 'atkinson':
    default:
      bits = runAtkinson(lum, width, height);
      break;
  }

  const expectedLen = width * height * 4;
  const out =
    providedOut && providedOut.length === expectedLen
      ? providedOut
      : new Uint8ClampedArray(expectedLen);
  for (let i = 0; i < bits.length; i++) {
    const v = bits[i] ? 0 : 255;
    const idx = i * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
    out[idx + 3] = 255;
  }
  return out;
}

/**
 * Apply fun photo-booth lens twists (horizontal mirror and/or playful "Big Head" center bulge).
 *
 * @param {HTMLCanvasElement|HTMLVideoElement|HTMLImageElement} sourceCanvas
 * @param {{ mirror?: boolean, bigHead?: boolean, scratchCanvas?: HTMLCanvasElement|null }} [options]
 * @returns {HTMLCanvasElement}
 */
export function applyLensTwist(
  sourceCanvas,
  { mirror = false, bigHead = false, scratchCanvas = null } = {}
) {
  const w = Math.max(1, Math.round(sourceCanvas.width || sourceCanvas.videoWidth || 384));
  const h = Math.max(1, Math.round(sourceCanvas.height || sourceCanvas.videoHeight || 384));

  const outCanvas = scratchCanvas || document.createElement('canvas');
  if (outCanvas.width !== w) outCanvas.width = w;
  if (outCanvas.height !== h) outCanvas.height = h;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });

  if (scratchCanvas) {
    ctx.clearRect(0, 0, w, h);
  }

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  ctx.restore();

  if (!bigHead) {
    return outCanvas;
  }

  const srcImage = ctx.getImageData(0, 0, w, h);
  const src = srcImage.data;
  let dstImage;
  if (scratchCanvas) {
    if (
      !scratchCanvas._twistImageData ||
      scratchCanvas._twistImageData.width !== w ||
      scratchCanvas._twistImageData.height !== h
    ) {
      scratchCanvas._twistImageData = ctx.createImageData(w, h);
    }
    dstImage = scratchCanvas._twistImageData;
  } else {
    dstImage = ctx.createImageData(w, h);
  }
  const dst = dstImage.data;
  dst.set(src);

  // Playful radial bulge centered slightly above middle where a kid's face sits
  const cx = w * 0.5;
  const cy = h * 0.46;
  const radius = Math.min(w, h) * 0.48;
  const radiusSq = radius * radius;
  const strength = 1.65;

  const yMin = Math.max(0, Math.floor(cy - radius));
  const yMax = Math.min(h - 1, Math.ceil(cy + radius));
  const xMin = Math.max(0, Math.floor(cx - radius));
  const xMax = Math.min(w - 1, Math.ceil(cx + radius));

  for (let y = yMin; y <= yMax; y++) {
    const dy = y - cy;
    const dySq = dy * dy;
    for (let x = xMin; x <= xMax; x++) {
      const dx = x - cx;
      const distSq = dx * dx + dySq;
      if (distSq >= radiusSq || distSq === 0) continue;

      const dist = Math.sqrt(distSq);
      const rn = dist / radius;
      const rSrc = radius * Math.pow(rn, strength);
      const scale = rSrc / dist;

      const sx = clamp(cx + dx * scale, 0, w - 1);
      const sy = clamp(cy + dy * scale, 0, h - 1);

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 + 1 < w ? x0 + 1 : x0;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const fx = sx - x0;
      const fy = sy - y0;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * w + x0) * 4;
      const i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4;
      const i11 = (y1 * w + x1) * 4;
      const dstIdx = (y * w + x) * 4;

      dst[dstIdx]     = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
      dst[dstIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
      dst[dstIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
      dst[dstIdx + 3] = Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11);
    }
  }

  ctx.putImageData(dstImage, 0, 0);
  return outCanvas;
}

/**
 * Scale, white-composite, and dither a source canvas into strict 1-bit B&W ImageData.
 *
 * @param {HTMLCanvasElement|HTMLVideoElement|HTMLImageElement} sourceCanvas
 * @param {Object} [options]
 * @param {'threshold'|'atkinson'|'floyd'|'halftone'|'comic'} [options.mode='atkinson']
 * @param {number} [options.targetWidth=384]
 * @param {number} [options.maxHeightPx=1040]
 * @param {number} [options.brightness=0]
 * @param {number} [options.contrast=0]
 * @param {number} [options.threshold=140]
 * @param {HTMLCanvasElement|null} [options.scratchCanvas=null]
 * @param {ImageData|null} [options.outImageData=null]
 * @returns {ImageData}
 */
export function ditherToImageData(sourceCanvas, options = {}) {
  const {
    mode = 'atkinson',
    targetWidth = 384,
    maxHeightPx = 1040,
    brightness = 0,
    contrast = 0,
    threshold = 140,
    scratchCanvas = null,
    outImageData = null,
  } = options;

  const srcW = Math.max(1, sourceCanvas.width || sourceCanvas.videoWidth || targetWidth);
  const srcH = Math.max(1, sourceCanvas.height || sourceCanvas.videoHeight || targetWidth);

  const w = Math.max(1, Math.round(targetWidth));
  const capH = Math.max(1, Math.round(maxHeightPx));
  const proportionalH = Math.max(1, Math.round((srcH / srcW) * w));

  let h;
  let drawW;
  let drawH;
  let drawX;
  let drawY = 0;

  if (proportionalH <= capH) {
    h = proportionalH;
    drawW = w;
    drawH = h;
    drawX = 0;
  } else {
    // Clamp height cleanly while preserving aspect ratio (centered on white paper)
    h = capH;
    drawH = capH;
    drawW = Math.max(1, Math.min(w, Math.round((srcW / srcH) * drawH)));
    drawX = Math.floor((w - drawW) / 2);
  }

  const workCanvas = scratchCanvas || document.createElement('canvas');
  if (workCanvas.width !== w) workCanvas.width = w;
  if (workCanvas.height !== h) workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });

  // Composite onto opaque white so transparent PNG/SVG pixels print as white paper
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, drawX, drawY, drawW, drawH);

  const srcData = ctx.getImageData(0, 0, w, h);
  const targetImageData =
    outImageData && outImageData.width === w && outImageData.height === h
      ? outImageData
      : srcData;

  ditherPixels(srcData.data, w, h, {
    mode,
    brightness,
    contrast,
    threshold,
    out: targetImageData.data,
  });

  return targetImageData;
}

/**
 * Convert any source canvas into a crisp 1-bit thermal-ready HTMLCanvasElement.
 *
 * @param {HTMLCanvasElement|HTMLVideoElement|HTMLImageElement} sourceCanvas
 * @param {Object} [options]
 * @returns {HTMLCanvasElement}
 */
export function canvasToThermalCanvas(sourceCanvas, options = {}) {
  const imageData = ditherToImageData(sourceCanvas, options);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = imageData.width;
  outCanvas.height = imageData.height;
  const ctx = outCanvas.getContext('2d');
  ctx.putImageData(imageData, 0, 0);
  return outCanvas;
}
