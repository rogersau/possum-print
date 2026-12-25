/**
 * Thermal Raster Packing & Calibration Strip Generator
 *
 * Byte-compatible with Phomymo's printer.js ESC/POS raster format:
 * - Bit polarity: 1 = black (burn dot), 0 = white (paper)
 * - Bit order: MSB-first within each byte (leftmost pixel = bit 7 = 0x80)
 * - Layout: row-major top-to-bottom, `widthBytes` bytes per scanline
 */

export const T02_WIDTH_PX = 384;
export const T02_WIDTH_BYTES = 48;
export const T02_DOTS_PER_MM = 8;

/**
 * Convert millimeters to thermal printer dots (203 dpi ≈ 8 dots/mm).
 * @param {number} mm
 * @returns {number}
 */
export function mmToPx(mm) {
  return Math.round(Number(mm) * T02_DOTS_PER_MM);
}

/**
 * Convert thermal printer dots to millimeters (rounded to 0.1 mm).
 * @param {number} px
 * @returns {number}
 */
export function pxToMm(px) {
  return Math.round((Number(px) / T02_DOTS_PER_MM) * 10) / 10;
}

/**
 * Pack RGBA pixels into Phomymo-compatible 1-bit thermal raster bytes.
 * Handles centering/alignment cleanly when target `widthBytes * 8` differs from `width`.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} [widthBytes=48]
 * @param {'left'|'center'|'right'} [alignment='center']
 * @returns {{ data: Uint8Array, widthBytes: number, heightLines: number }}
 */
export function packPixelsToRaster(
  rgba,
  width,
  height,
  widthBytes = T02_WIDTH_BYTES,
  alignment = 'center'
) {
  const outWidthBytes = Math.max(1, Math.round(widthBytes));
  const targetWidthPx = outWidthBytes * 8;
  const heightLines = Math.max(0, Math.round(height));
  const data = new Uint8Array(outWidthBytes * heightLines);

  let offsetPx = 0;
  if (alignment === 'center') {
    offsetPx = Math.floor((targetWidthPx - width) / 2);
  } else if (alignment === 'right') {
    offsetPx = targetWidthPx - width;
  }

  for (let y = 0; y < heightLines; y++) {
    const rowOutBase = y * outWidthBytes;
    const rowInBase = y * width;

    for (let x = 0; x < width; x++) {
      const dstX = x + offsetPx;
      if (dstX < 0 || dstX >= targetWidthPx) continue;

      const pxIdx = (rowInBase + x) * 4;
      const r = rgba[pxIdx];
      const g = rgba[pxIdx + 1];
      const b = rgba[pxIdx + 2];
      const a = rgba[pxIdx + 3];

      let lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (a < 255) {
        const alpha = a / 255;
        lum = lum * alpha + 255 * (1 - alpha);
      }

      if (lum < 128) {
        const byteIdx = rowOutBase + (dstX >> 3);
        const bitMask = 1 << (7 - (dstX & 7));
        data[byteIdx] |= bitMask;
      }
    }
  }

  return {
    data,
    widthBytes: outWidthBytes,
    heightLines,
  };
}

/**
 * Convert a thermal-ready HTMLCanvasElement to Phomymo raster format.
 *
 * @param {HTMLCanvasElement} thermalCanvas
 * @param {number} [widthBytes=48]
 * @param {'left'|'center'|'right'} [alignment='center']
 * @returns {{ data: Uint8Array, widthBytes: number, heightLines: number }}
 */
export function thermalCanvasToRaster(
  thermalCanvas,
  widthBytes = T02_WIDTH_BYTES,
  alignment = 'center'
) {
  const width = thermalCanvas.width;
  const height = thermalCanvas.height;
  const ctx = thermalCanvas.getContext('2d', { willReadFrequently: true });
  const imageData = ctx.getImageData(0, 0, width, height);
  return packPixelsToRaster(imageData.data, width, height, widthBytes, alignment);
}

/**
 * Helper: draw a crisp 5-point star onto a 2D context.
 */
function drawStar(ctx, cx, cy, outerR, innerR, filled = true) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) ctx.fill();
  else ctx.stroke();
}

/**
 * Helper: draw a cute minimal line-art possum face icon for the test strip.
 */
function drawPossumBadge(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Round ears (outer black, inner white)
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.72, cy - r * 0.62, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.72, cy - r * 0.62, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  // Head silhouette (pointed friendly snout)
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.85);
  ctx.quadraticCurveTo(cx - r * 0.98, cy + r * 0.35, cx - r * 0.88, cy - r * 0.25);
  ctx.quadraticCurveTo(cx - r * 0.75, cy - r * 0.92, cx, cy - r * 0.85);
  ctx.quadraticCurveTo(cx + r * 0.75, cy - r * 0.92, cx + r * 0.88, cy - r * 0.25);
  ctx.quadraticCurveTo(cx + r * 0.98, cy + r * 0.35, cx, cy + r * 0.85);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();

  // Bright button eyes
  ctx.fillStyle = '#000000';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.34, cy - r * 0.14, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.34 - 1.5, cy - r * 0.14 - 1.5, r * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
  }

  // Cute snout button nose
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.64, r * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * r * 0.45, cy + r * 0.36);
    ctx.lineTo(cx + side * r * 1.15, cy + r * 0.24);
    ctx.moveTo(cx + side * r * 0.42, cy + r * 0.52);
    ctx.lineTo(cx + side * r * 1.12, cy + r * 0.58);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Create a crisp 384x240 thermal calibration test strip canvas.
 * Includes brand header, cute possum + star graphic, checkerboard resolution strip,
 * pre-dithered gradient strip, and density readout.
 *
 * @param {string} [brandName='Possum Print']
 * @param {number} [density=6]
 * @returns {HTMLCanvasElement}
 */
export function createTestStripCanvas(brandName = 'Possum Print', density = 6) {
  const width = T02_WIDTH_PX; // 384
  const height = 240;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Solid white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer crisp border
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  // Header: possum icon + title + stars
  drawPossumBadge(ctx, 52, 50, 24);
  ctx.fillStyle = '#000000';
  drawStar(ctx, 336, 40, 13, 5.5, true);
  drawStar(ctx, 354, 62, 7, 3, true);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(brandName || 'Possum Print'), 198, 40);

  ctx.font = 'bold 13px monospace';
  ctx.fillText('THERMAL CALIBRATION STRIP', 198, 66);

  // Divider line
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 86);
  ctx.lineTo(width - 18, 86);
  ctx.stroke();

  // Strip 1: Multi-pitch checkerboard resolution test (2px, 4px, 8px blocks)
  const stripX = 20;
  const stripW = width - 40; // 344 px
  const checkerY = 98;
  const checkerH = 32;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(stripX - 1, checkerY - 1, stripW + 2, checkerH + 2);

  const pitches = [2, 4, 8];
  const segW = Math.floor(stripW / pitches.length);
  ctx.fillStyle = '#000000';
  for (let s = 0; s < pitches.length; s++) {
    const pitch = pitches[s];
    const startX = stripX + s * segW;
    const endX = s === pitches.length - 1 ? stripX + stripW : startX + segW;
    for (let py = 0; py < checkerH; py += pitch) {
      for (let px = startX; px < endX; px += pitch) {
        const cellX = Math.floor((px - startX) / pitch);
        const cellY = Math.floor(py / pitch);
        if (((cellX + cellY) & 1) === 0) {
          ctx.fillRect(px, checkerY + py, Math.min(pitch, endX - px), Math.min(pitch, checkerH - py));
        }
      }
    }
  }

  // Strip 2: 1-bit Bayer-dithered gradient ramp (0% white -> 100% black)
  // Pre-dithered directly into pure black/white pixels so it calibrates cleanly even in threshold mode.
  const gradY = 142;
  const gradH = 34;
  ctx.strokeRect(stripX - 1, gradY - 1, stripW + 2, gradH + 2);

  const bayer4 = [
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5,
  ];
  const gradImg = ctx.createImageData(stripW, gradH);
  const gData = gradImg.data;
  for (let y = 0; y < gradH; y++) {
    for (let x = 0; x < stripW; x++) {
      const darkness = x / (stripW - 1); // 0.0 (white) -> 1.0 (black)
      const threshold = (bayer4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      const v = darkness > threshold ? 0 : 255;
      const idx = (y * stripW + x) * 4;
      gData[idx] = v;
      gData[idx + 1] = v;
      gData[idx + 2] = v;
      gData[idx + 3] = 255;
    }
  }
  ctx.putImageData(gradImg, stripX, gradY);

  // Footer readout: Density + printer spec
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`Density: ${density}/8`, 22, 206);

  ctx.textAlign = 'right';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('384px · 48mm · 203dpi', width - 22, 206);

  return canvas;
}
