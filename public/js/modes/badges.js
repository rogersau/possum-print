/**
 * Name Badges & Signs Mode for Possum Print
 *
 * Implements Astra's Badges spec:
 * - Crisp 384x320 (or 384x384 for shield / possum-ears) thermal badge canvas
 * - Row 1: 80x56 frame sample rail — swaps seamlessly to Kid Preset Rail when text input focuses
 *   (tapping presets inserts at caret without blurring input or closing mobile keyboard!)
 * - Row 2: Full-width 56px 24px-font text input (max 40 chars, no autocorrect/spellcheck)
 *   with `.board--keyboard` mobile keyboard scroll fallback
 * - Row 3: Bundled offline font rail (Fredoka, Bangers, Patrick Hand, Silkscreen) +
 *   Corner Sticker toggle (opens Sticker Library, reserves corner space before text fit)
 * - Smart multi-line auto-fit (64px down to 18px) with crisp B&W symbol artwork & overflow guard
 */

import { FRAMES, getFrameById, drawFrameOnCanvas } from '../content/frames.js';
import { getStickerById, svgToImage } from '../content/stickers.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop, playStamp, playError } from '../sound.js';
import { icon } from '../ui/icons.js';

const MAX_CHARS = 40;
const MIN_FONT_PX = 18;
const MAX_FONT_PX = 64;

const FRAME_ORDER = Object.freeze([
  'stars',
  'cloud',
  'dino-chomp',
  'caution',
  'ribbon',
  'shield',
  'speech',
  'possum-ears',
  'belongs-to',
  'none',
]);

const TALL_FRAMES = new Set(['shield', 'possum-ears']);

const KID_PRESETS = Object.freeze([
  { label: 'KEEP OUT!', value: 'KEEP OUT!', isSymbol: false },
  { label: 'COOL!', value: 'COOL!', isSymbol: false },
  { label: 'SUPERSTAR', value: 'SUPERSTAR', isSymbol: false },
  { label: 'DO NOT TOUCH', value: 'DO NOT TOUCH', isSymbol: false },
  { label: 'MY STUFF', value: 'MY STUFF', isSymbol: false },
  { label: '★', value: '★', isSymbol: true, ariaLabel: 'Star symbol' },
  { label: '♥', value: '♥', isSymbol: true, ariaLabel: 'Heart symbol' },
  { label: '⚡', value: '⚡', isSymbol: true, ariaLabel: 'Lightning bolt symbol' },
]);

const BADGE_FONTS = Object.freeze([
  {
    id: 'fredoka',
    label: 'Fredoka',
    familyName: 'Fredoka',
    cssFamily: "'Fredoka', ui-rounded, 'Trebuchet MS', system-ui, sans-serif",
    weight: 700,
    lineHeightRatio: 1.18,
  },
  {
    id: 'bangers',
    label: 'Bangers',
    familyName: 'Bangers',
    cssFamily: "'Bangers', Impact, fantasy, sans-serif",
    weight: 400,
    lineHeightRatio: 1.15,
  },
  {
    id: 'patrick',
    label: 'Patrick Hand',
    familyName: 'Patrick Hand',
    cssFamily: "'Patrick Hand', 'Segoe Print', cursive, sans-serif",
    weight: 400,
    lineHeightRatio: 1.16,
  },
  {
    id: 'silkscreen',
    label: 'Silkscreen',
    familyName: 'Silkscreen',
    cssFamily: "'Silkscreen', ui-monospace, monospace",
    weight: 400,
    lineHeightRatio: 1.24,
  },
]);

const SYMBOL_CHARS = new Set(['★', '♥', '⚡']);

function getOrderedFrames() {
  const map = new Map(FRAMES.map((f) => [f.id, f]));
  const ordered = [];
  for (const id of FRAME_ORDER) {
    if (map.has(id)) ordered.push(map.get(id));
  }
  for (const f of FRAMES) {
    if (!ordered.includes(f)) ordered.push(f);
  }
  return ordered;
}

function getFontById(id) {
  return BADGE_FONTS.find((f) => f.id === id) || BADGE_FONTS[0];
}

// --- Pure B&W Local Vector Symbols (★, ♥, ⚡) so symbols never turn into color emoji ---

function drawVectorSymbol(ctx, ch, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (ch === '★') {
    const outerR = size * 0.48;
    const innerR = size * 0.21;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (ch === '♥') {
    const s = size * 0.44;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.92);
    ctx.bezierCurveTo(-s * 1.15, s * 0.25, -s * 1.1, -s * 0.78, -s * 0.48, -s * 0.82);
    ctx.bezierCurveTo(-s * 0.14, -s * 0.84, 0, -s * 0.52, 0, -s * 0.36);
    ctx.bezierCurveTo(0, -s * 0.52, s * 0.14, -s * 0.84, s * 0.48, -s * 0.82);
    ctx.bezierCurveTo(s * 1.1, -s * 0.78, s * 1.15, s * 0.25, 0, s * 0.92);
    ctx.closePath();
    ctx.fill();
  } else if (ch === '⚡') {
    const s = size * 0.48;
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s);
    ctx.lineTo(-s * 0.54, s * 0.08);
    ctx.lineTo(-s * 0.04, s * 0.08);
    ctx.lineTo(-s * 0.2, s);
    ctx.lineTo(s * 0.54, -s * 0.12);
    ctx.lineTo(s * 0.04, -s * 0.12);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Split a line into text runs and pure-B&W vector symbol tokens.
 */
function tokenizeLine(line) {
  const tokens = [];
  let buf = '';
  for (const ch of line) {
    if (SYMBOL_CHARS.has(ch)) {
      if (buf) {
        tokens.push({ type: 'text', value: buf });
        buf = '';
      }
      tokens.push({ type: 'symbol', value: ch });
    } else {
      buf += ch;
    }
  }
  if (buf) tokens.push({ type: 'text', value: buf });
  return tokens;
}

function measureTokenizedWidth(ctx, line, fontSize) {
  const tokens = tokenizeLine(line);
  let total = 0;
  for (const tok of tokens) {
    if (tok.type === 'symbol') {
      total += fontSize * 0.92;
    } else {
      const m = ctx.measureText(tok.value);
      const bboxW =
        typeof m.actualBoundingBoxLeft === 'number' && typeof m.actualBoundingBoxRight === 'number'
          ? m.actualBoundingBoxLeft + m.actualBoundingBoxRight
          : 0;
      total += Math.max(m.width, bboxW);
    }
  }
  return total;
}

function drawTokenizedLine(ctx, line, cx, cy, fontSize) {
  const tokens = tokenizeLine(line);
  if (tokens.length === 1 && tokens[0].type === 'text') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line, cx, cy);
    return;
  }

  let advanceTotal = 0;
  const advances = tokens.map((tok) => {
    const w = tok.type === 'symbol' ? fontSize * 0.92 : ctx.measureText(tok.value).width;
    advanceTotal += w;
    return w;
  });

  let cursorX = cx - advanceTotal / 2;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const w = advances[i];
    if (tok.type === 'symbol') {
      drawVectorSymbol(ctx, tok.value, cursorX + w / 2, cy, fontSize);
    } else {
      ctx.fillText(tok.value, cursorX, cy);
    }
    cursorX += w;
  }
}

/**
 * Wrap words cleanly into at most `maxLines` lines, refusing mid-word clipping.
 */
function wrapWords(ctx, words, maxWidth, fontSize, maxLines) {
  const lines = [];
  let current = '';

  for (const word of words) {
    if (measureTokenizedWidth(ctx, word, fontSize) > maxWidth) {
      return null;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (measureTokenizedWidth(ctx, candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) {
        return null;
      }
    }
  }

  if (current) lines.push(current);
  if (lines.length > maxLines) return null;

  // For 2-line layouts, balance the split if a cleaner balanced split fits
  if (lines.length === 2 && words.length >= 2) {
    let bestSplit = null;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const wa = measureTokenizedWidth(ctx, a, fontSize);
      const wb = measureTokenizedWidth(ctx, b, fontSize);
      if (wa <= maxWidth && wb <= maxWidth) {
        const diff = Math.abs(wa - wb);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSplit = [a, b];
        }
      }
    }
    if (bestSplit) return bestSplit;
  }

  return lines;
}

/**
 * Create the Badges (Name Badges & Signs) studio mode.
 *
 * @param {Object} ctx
 * @returns {{ id: string, mount: () => void, unmount: () => void, isEmpty: () => boolean, getExport: () => Object|null, onSettingsChanged: (settings: Object) => void }}
 */
export function createBadgesMode(ctx) {
  const {
    paperEl,
    canvasEl,
    overlayEl,
    trayEl,
    getSettings,
    onStateChange,
    onToast,
    openStickerLibrary,
    fitPaper,
  } = ctx;

  // Persistent draft state across mode switches
  let frameId = 'stars';
  let fontId = 'fredoka';
  let text = '';
  let cornerStickerId = null;
  let cornerStickerImg = null;
  let hasOverflow = false;

  // UI lifecycle state
  let mounted = false;
  let inputFocused = false;
  let blurTimerId = 0;
  let stickerLoadId = 0;
  let savedScrollTop = 0;

  // DOM refs kept stable while mounted so typing NEVER loses focus or caret!
  let row1El = null;
  let inputEl = null;
  let row3El = null;

  function getBadgeHeight() {
    const settings = getSettings?.() || {};
    const maxH = Math.max(220, mmToPx(Number(settings.maxLengthMm) || 100));
    const preferred = TALL_FRAMES.has(frameId) ? 384 : 320;
    return Math.min(preferred, maxH);
  }

  function resizePaper(heightPx) {
    const h = Math.max(200, Math.round(heightPx));
    if (canvasEl.width !== T02_WIDTH_PX || canvasEl.height !== h) {
      canvasEl.width = T02_WIDTH_PX;
      canvasEl.height = h;
    }
    paperEl?.style.setProperty('--paper-rows', String(h));
    fitPaper?.(h);
  }

  /**
   * Compute safe inner text rectangle + optional corner sticker rectangle,
   * reserving corner space BEFORE measuring/fitting text.
   */
  function computeBadgeRegions(width, height) {
    const frame = getFrameById(frameId);
    const pad = frame?.padding || { top: 20, right: 20, bottom: 20, left: 20 };

    // Extra side/bottom taper margin for the curved Hero Shield crest
    const extraX = frameId === 'shield' ? 10 : 0;
    const extraBottom = frameId === 'shield' ? 10 : 0;

    const safeLeft = pad.left + 8 + extraX;
    const safeRight = width - pad.right - 8 - extraX;
    const safeTop = pad.top + 6;
    const safeBottom = height - pad.bottom - 6 - extraBottom;

    const textRect = {
      x: safeLeft,
      y: safeTop,
      w: Math.max(80, safeRight - safeLeft),
      h: Math.max(60, safeBottom - safeTop),
    };

    let stickerRect = null;

    if (cornerStickerId && cornerStickerImg) {
      const stickerSize = Math.round(Math.min(68, Math.max(48, textRect.h * 0.36)));

      if (frameId === 'shield') {
        // Shield tapers toward bottom apex: place sticker cleanly centered at bottom
        stickerRect = {
          x: Math.round((width - stickerSize) / 2),
          y: Math.round(safeBottom - stickerSize + 10),
          size: stickerSize,
        };
        textRect.h = Math.max(48, stickerRect.y - textRect.y - 6);
      } else {
        // Rectangular / cloud / dino-chomp / speech / possum-ears / belongs-to:
        // tuck crisp corner sticker cleanly in bottom-right & reserve right column
        const sx = Math.round(safeRight - stickerSize + 2);
        const sy = Math.round(safeBottom - stickerSize + 2);
        stickerRect = { x: sx, y: sy, size: stickerSize };
        textRect.w = Math.max(80, sx - textRect.x - 10);
      }
    }

    return { textRect, stickerRect };
  }

  /**
   * Measure & find the largest font size (64px down to 18px) that fits within `textRect`.
   */
  function fitBadgeText(cctx, rawText, textRect) {
    const normalized = rawText.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      return { lines: [], fontSize: MAX_FONT_PX, lineHeight: MAX_FONT_PX, overflow: false };
    }

    cctx.textAlign = 'left';
    cctx.textBaseline = 'middle';

    const fontDef = getFontById(fontId);
    const words = normalized.split(' ');

    // Try 1..3 lines from MAX_FONT_PX down to MIN_FONT_PX
    for (let size = MAX_FONT_PX; size >= MIN_FONT_PX; size -= 1) {
      cctx.font = `${fontDef.weight} ${size}px ${fontDef.cssFamily}`;
      const lineHeight = Math.round(size * fontDef.lineHeightRatio);
      const maxLinesByHeight = Math.min(3, Math.floor(textRect.h / lineHeight));
      if (maxLinesByHeight < 1) continue;

      const wrapped = wrapWords(cctx, words, textRect.w, size, maxLinesByHeight);
      if (wrapped && wrapped.length > 0 && wrapped.length * lineHeight <= textRect.h) {
        return {
          lines: wrapped,
          fontSize: size,
          lineHeight,
          overflow: false,
        };
      }
    }

    // Overflow even at MIN_FONT_PX (18px): produce best-effort preview lines and flag overflow!
    cctx.font = `${fontDef.weight} ${MIN_FONT_PX}px ${fontDef.cssFamily}`;
    const fallbackLineH = Math.round(MIN_FONT_PX * fontDef.lineHeightRatio);
    const previewLines = [];
    let current = '';
    for (const w of words) {
      const cand = current ? `${current} ${w}` : w;
      if (measureTokenizedWidth(cctx, cand, MIN_FONT_PX) <= textRect.w || !current) {
        current = cand;
      } else {
        previewLines.push(current);
        current = w;
      }
    }
    if (current) previewLines.push(current);

    return {
      lines: previewLines.slice(0, 3),
      fontSize: MIN_FONT_PX,
      lineHeight: fallbackLineH,
      overflow: true,
    };
  }

  /**
   * Render the badge cleanly onto any target 2D canvas (stage or export).
   */
  function drawBadgeToCanvas(targetCanvas) {
    const height = getBadgeHeight();
    if (targetCanvas.width !== T02_WIDTH_PX || targetCanvas.height !== height) {
      targetCanvas.width = T02_WIDTH_PX;
      targetCanvas.height = height;
    }

    const cctx = targetCanvas.getContext('2d');
    if (!cctx) return { overflow: false };

    // 1. Opaque pure-white thermal paper background
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(0, 0, T02_WIDTH_PX, height);

    // 2. Crisp B&W frame
    if (frameId && frameId !== 'none') {
      drawFrameOnCanvas(cctx, frameId, T02_WIDTH_PX, height);
    }

    // 3. Safe regions (reserving corner sticker area first!)
    const { textRect, stickerRect } = computeBadgeRegions(T02_WIDTH_PX, height);

    // 4. Optional crisp corner sticker
    if (stickerRect && cornerStickerImg) {
      cctx.save();
      cctx.imageSmoothingEnabled = true;
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(
        cornerStickerImg,
        stickerRect.x,
        stickerRect.y,
        stickerRect.size,
        stickerRect.size
      );
      cctx.restore();
    }

    // 5. Auto-fitted crisp black badge lettering
    const layout = fitBadgeText(cctx, text, textRect);

    if (layout.lines.length > 0) {
      const fontDef = getFontById(fontId);
      cctx.save();
      cctx.beginPath();
      cctx.rect(textRect.x - 2, textRect.y - 2, textRect.w + 4, textRect.h + 4);
      cctx.clip();

      cctx.fillStyle = '#000000';
      cctx.font = `${fontDef.weight} ${layout.fontSize}px ${fontDef.cssFamily}`;

      const totalBlockH = layout.lines.length * layout.lineHeight;
      const startY = textRect.y + (textRect.h - totalBlockH) / 2 + layout.lineHeight / 2;
      const centerX = textRect.x + textRect.w / 2;

      for (let i = 0; i < layout.lines.length; i++) {
        drawTokenizedLine(cctx, layout.lines[i], centerX, startY + i * layout.lineHeight, layout.fontSize);
      }

      cctx.restore();
    }

    return layout;
  }

  function renderStage() {
    if (!mounted) return;
    const height = getBadgeHeight();
    resizePaper(height);

    const layout = drawBadgeToCanvas(canvasEl);
    hasOverflow = Boolean(layout.overflow);

    if (inputEl) {
      inputEl.classList.toggle('badge-input--overflow', hasOverflow);
      inputEl.setAttribute('aria-invalid', String(hasOverflow));
    }

    renderOverlay();
    onStateChange?.();
  }

  function renderOverlay() {
    if (!overlayEl || !mounted) return;
    overlayEl.innerHTML = '';

    const trimmed = text.trim();

    if (hasOverflow) {
      const warn = document.createElement('div');
      warn.className = 'badge-warning';
      warn.setAttribute('role', 'alert');
      warn.innerHTML = `${icon('warning', 20)}<span>Too many letters — make it shorter!</span>`;
      overlayEl.appendChild(warn);
      return;
    }

    if (!trimmed) {
      const empty = document.createElement('div');
      empty.className = 'paper__empty';
      empty.innerHTML =
        `<span class="paper__empty-icon" aria-hidden="true">${icon('badges', 48)}</span>` +
        `<span class="paper__empty-text">Type a name or tap a sign!</span>`;
      overlayEl.appendChild(empty);
    }
  }

  // --- Corner Sticker Loading ---

  function applyCornerSticker(picked) {
    const sticker =
      typeof picked === 'string'
        ? getStickerById(picked)
        : picked?.svg
          ? picked
          : picked?.id
            ? getStickerById(picked.id)
            : null;

    if (!sticker || !sticker.svg) return;

    const reqId = ++stickerLoadId;
    cornerStickerId = sticker.id;

    svgToImage(sticker.svg)
      .then((img) => {
        if (reqId !== stickerLoadId) return;
        cornerStickerImg = img;
        playStamp();
        if (mounted) {
          renderStage();
          renderRow3();
        }
      })
      .catch(() => {
        if (reqId !== stickerLoadId) return;
        cornerStickerId = null;
        cornerStickerImg = null;
        playError();
        onToast?.('Could not load that sticker.');
        if (mounted) {
          renderStage();
          renderRow3();
        }
      });
  }

  function clearCornerSticker() {
    stickerLoadId += 1;
    cornerStickerId = null;
    cornerStickerImg = null;
    playPop();
    renderStage();
    renderRow3();
  }

  function handleOpenCornerSticker() {
    playPop();
    if (typeof openStickerLibrary !== 'function') {
      onToast?.('Sticker library is not available right now.');
      return;
    }

    let handled = false;
    const onPick = (picked) => {
      if (handled || !picked) return;
      handled = true;
      applyCornerSticker(picked);
    };

    try {
      const maybePromise = openStickerLibrary(onPick);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(onPick).catch(() => {});
      }
    } catch {
      // Fallback if caller expects an options object `{ onSelect }`
      try {
        openStickerLibrary({ onSelect: onPick });
      } catch {
        onToast?.('Could not open sticker library.');
      }
    }
  }

  // --- Preset Insertion at Caret (Preserves Focus & Keyboard!) ---

  function insertPresetAtCaret(preset) {
    if (!inputEl) return;

    const current = inputEl.value;
    const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : current.length;
    const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : current.length;

    const before = current.slice(0, start);
    const after = current.slice(end);

    let insertion = preset.value;
    if (!preset.isSymbol) {
      const needLeadingSpace = before.length > 0 && !/\s$/.test(before);
      const needTrailingSpace = after.length > 0 && !/^\s/.test(after);
      insertion = `${needLeadingSpace ? ' ' : ''}${preset.value}${needTrailingSpace ? ' ' : ''}`;
    }

    const nextFull = (before + insertion + after).slice(0, MAX_CHARS);
    const nextCaret = Math.min(nextFull.length, before.length + insertion.length);

    inputEl.value = nextFull;
    text = nextFull;

    try {
      inputEl.focus({ preventScroll: true });
      inputEl.setSelectionRange(nextCaret, nextCaret);
    } catch {
      inputEl.focus();
    }

    playPop();
    renderStage();
  }

  // --- Mobile Software Keyboard Layout Helpers ---

  function setKeyboardMode(active) {
    const board = document.querySelector('.board');
    const viewport = document.querySelector('.viewport');

    if (active) {
      if (viewport) savedScrollTop = viewport.scrollTop;
      board?.classList.add('board--keyboard');
      viewport?.classList.add('viewport--keyboard');
    } else {
      board?.classList.remove('board--keyboard');
      viewport?.classList.remove('viewport--keyboard');
      if (viewport) viewport.scrollTop = savedScrollTop;
      if (board) board.scrollTop = 0;
    }
  }

  // --- Tray Row Renderers (Keep Row 2 Input Mounted so Caret Never Drops!) ---

  function renderRow1() {
    if (!row1El || !mounted) return;
    row1El.innerHTML = '';

    if (inputFocused) {
      // Kid Preset Rail while typing!
      row1El.className = 'tray__row rail';
      row1El.setAttribute('aria-label', 'Quick sign presets');

      for (const preset of KID_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn chip preset-chip';
        btn.dataset.action = 'insert-preset';
        if (preset.ariaLabel) {
          btn.setAttribute('aria-label', `Insert ${preset.ariaLabel}`);
        }
        btn.innerHTML = `<span class="btn__face"><span>${preset.label}</span></span>`;

        // Prevent mouse blur without blocking native touch horizontal rail scrolling!
        btn.addEventListener('pointerdown', (e) => {
          if (e.pointerType !== 'touch') e.preventDefault();
        });
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
        });
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          clearTimeout(blurTimerId);
          insertPresetAtCaret(preset);
        });

        row1El.appendChild(btn);
      }
      return;
    }

    // Standard Frame Rail (80x56 SVG frame previews)
    row1El.className = 'tray__row rail rail--frames';
    row1El.setAttribute('aria-label', 'Badge frames');

    for (const frame of getOrderedFrames()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn frame-chip';
      btn.dataset.action = 'select-frame';
      btn.dataset.frame = frame.id;
      btn.setAttribute('aria-pressed', String(frameId === frame.id));
      btn.setAttribute('aria-label', frame.name);
      btn.title = frame.name;
      btn.innerHTML = `<span class="btn__face">${frame.previewSvg}</span>`;

      btn.addEventListener('click', () => {
        playPop();
        frameId = frame.id;
        renderRow1();
        renderStage();
      });

      row1El.appendChild(btn);
    }
  }

  function renderRow3() {
    if (!row3El || !mounted) return;
    row3El.innerHTML = '';

    // 4 Offline Font Chips (Fredoka, Bangers, Patrick Hand, Silkscreen)
    for (const f of BADGE_FONTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn chip font-chip';
      btn.dataset.action = 'select-font';
      btn.dataset.font = f.id;
      btn.setAttribute('aria-pressed', String(fontId === f.id));
      btn.setAttribute('aria-label', `${f.label} font`);
      btn.innerHTML =
        `<span class="btn__face">` +
          `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
          `<span>Aa</span>` +
        `</span>`;

      btn.addEventListener('click', () => {
        playPop();
        fontId = f.id;
        renderRow3();
        renderStage();
        // Ensure font face finishes loading if still warming up
        ensureFontsLoaded();
      });

      row3El.appendChild(btn);
    }

    // Corner Sticker Toggle Button (star icon -> opens Sticker Library)
    const hasSticker = Boolean(cornerStickerId);
    const stickerBtn = document.createElement('button');
    stickerBtn.type = 'button';
    stickerBtn.className = 'btn chip';
    stickerBtn.dataset.action = 'corner-sticker';
    stickerBtn.setAttribute('aria-pressed', String(hasSticker));
    stickerBtn.setAttribute(
      'aria-label',
      hasSticker ? 'Change corner sticker' : 'Add corner sticker'
    );
    stickerBtn.innerHTML =
      `<span class="btn__face">` +
        `${icon(hasSticker ? 'star-filled' : 'star-outline', 22)}` +
        `<span>Sticker</span>` +
      `</span>`;
    stickerBtn.addEventListener('click', handleOpenCornerSticker);
    row3El.appendChild(stickerBtn);

    // Quick Clear button when a corner sticker is attached
    if (hasSticker) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn--icon btn--square btn--danger-soft';
      clearBtn.dataset.action = 'remove-corner-sticker';
      clearBtn.setAttribute('aria-label', 'Remove corner sticker');
      clearBtn.innerHTML = `<span class="btn__face">${icon('close', 22)}</span>`;
      clearBtn.addEventListener('click', clearCornerSticker);
      row3El.appendChild(clearBtn);
    }
  }

  function buildTray() {
    if (!trayEl || !mounted) return;
    trayEl.innerHTML = '';

    // Row 1: Frame Rail (swaps to Kid Preset Rail on input focus)
    row1El = document.createElement('div');
    row1El.setAttribute('role', 'group');
    // Prevent desktop rail clicks from blurring input without blocking touch scroll
    row1El.addEventListener('mousedown', (e) => {
      if (inputFocused && e.target === row1El) {
        e.preventDefault();
      }
    });

    // Row 2: Full-width 56px Text Input
    const row2El = document.createElement('div');
    row2El.className = 'tray__row';

    inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'badge-input';
    inputEl.maxLength = MAX_CHARS;
    inputEl.value = text;
    inputEl.placeholder = 'Type a name or sign...';
    inputEl.autocomplete = 'off';
    inputEl.setAttribute('autocorrect', 'off');
    inputEl.setAttribute('autocapitalize', 'words');
    inputEl.spellcheck = false;
    inputEl.setAttribute('aria-label', 'Badge text');

    inputEl.addEventListener('focus', () => {
      clearTimeout(blurTimerId);
      if (!inputFocused) {
        inputFocused = true;
        setKeyboardMode(true);
        renderRow1();
      }
      setTimeout(() => {
        if (mounted && inputEl && document.activeElement === inputEl) {
          inputEl.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        }
      }, 120);
    });

    inputEl.addEventListener('blur', () => {
      clearTimeout(blurTimerId);
      // Short delay lets preset chip taps register cleanly before restoring frames
      blurTimerId = setTimeout(() => {
        if (!mounted) return;
        if (document.activeElement === inputEl) return;
        inputFocused = false;
        setKeyboardMode(false);
        renderRow1();
      }, 200);
    });

    inputEl.addEventListener('input', () => {
      text = inputEl.value.slice(0, MAX_CHARS);
      if (inputEl.value !== text) {
        inputEl.value = text;
      }
      renderStage();
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        inputEl.blur();
      }
    });

    row2El.appendChild(inputEl);

    // Row 3: Font Rail + Corner Sticker Toggle
    row3El = document.createElement('div');
    row3El.className = 'tray__row rail';
    row3El.setAttribute('role', 'group');
    row3El.setAttribute('aria-label', 'Badge fonts and corner sticker');

    trayEl.append(row1El, row2El, row3El);

    renderRow1();
    renderRow3();
  }

  // --- Offline Font Loading Guard ---

  function ensureFontsLoaded() {
    if (typeof document === 'undefined' || !document.fonts) return;

    const loads = BADGE_FONTS.map((f) =>
      document.fonts.load(`${f.weight} 32px "${f.familyName}"`).catch(() => {})
    );

    Promise.all([...loads, document.fonts.ready.catch(() => {})]).then(() => {
      if (mounted) {
        renderStage();
      }
    });
  }

  function handleFontsLoadingDone() {
    if (mounted) {
      renderStage();
    }
  }

  // --- Public Mode Contract ---

  function mount() {
    mounted = true;
    inputFocused = false;
    clearTimeout(blurTimerId);

    // Rehydrate corner sticker image if preserved across mode switches
    if (cornerStickerId && !cornerStickerImg) {
      const s = getStickerById(cornerStickerId);
      if (s?.svg) {
        svgToImage(s.svg)
          .then((img) => {
            cornerStickerImg = img;
            if (mounted) renderStage();
          })
          .catch(() => {});
      }
    }

    buildTray();
    renderStage();
    ensureFontsLoaded();

    document.fonts?.addEventListener?.('loadingdone', handleFontsLoadingDone);
  }

  function unmount() {
    mounted = false;
    inputFocused = false;
    clearTimeout(blurTimerId);
    setKeyboardMode(false);
    document.fonts?.removeEventListener?.('loadingdone', handleFontsLoadingDone);

    row1El = null;
    inputEl = null;
    row3El = null;

    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
  }

  function isEmpty() {
    return text.trim().length === 0 || hasOverflow;
  }

  function getExport() {
    if (isEmpty()) return null;

    const out = document.createElement('canvas');
    const layout = drawBadgeToCanvas(out);
    if (layout.overflow) {
      hasOverflow = true;
      if (mounted) {
        renderOverlay();
        onStateChange?.();
      }
      return null;
    }

    return {
      canvas: out,
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
      title: text.trim() || 'Name Badge',
    };
  }

  function onSettingsChanged() {
    if (!mounted) return;
    renderStage();
  }

  return {
    id: 'badges',
    mount,
    unmount,
    isEmpty,
    getExport,
    onSettingsChanged,
  };
}
