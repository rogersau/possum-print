/**
 * Name Badges & Signs Mode for Possum Print (v2)
 *
 * Implements Astra's v2 3-button, 2-row Badges spec:
 * - Row 1: Full-width 56px white `.badge-input` (24px type, 12px inset, no autocorrect/spellcheck)
 * - Row 2 (idle — `.tray__row--action`):
 *     Left group (`.tray__left--badges`): 3 crisp 56px `.btn.btn--tool` buttons:
 *       1. Frame (live mini SVG preview -> opens Pick a Frame picker sheet)
 *       2. Font (live `Aa` in selected font -> opens Pick a Font picker sheet)
 *       3. Sticker (star-outline or active mini sticker thumb -> opens Sticker Library with None/clear)
 *     Right slot: shared `ctx.printBtn` (raised hero)
 * - Row 2 (while typing — input focused):
 *     Horizontal `.rail` of kid preset chips (`KEEP OUT!`, `COOL!`, `SUPERSTAR`,
 *     `DO NOT TOUCH`, `MY STUFF`, `★`, `♥`, `⚡`) + quiet Done button.
 *     Tapping presets preserves focus and inserts at caret; Done or blur restores Row 2.
 * - Preserves smart 64px→18px auto-fit, 2–3 line wrapping, crisp B&W vector symbols,
 *   corner-space reservation, font-loading guard, and overflow print blocker.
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
    sampleSize: '1.3125rem',
  },
  {
    id: 'bangers',
    label: 'Bangers',
    familyName: 'Bangers',
    cssFamily: "'Bangers', Impact, fantasy, sans-serif",
    weight: 400,
    lineHeightRatio: 1.15,
    sampleSize: '1.5rem',
  },
  {
    id: 'patrick',
    label: 'Patrick Hand',
    familyName: 'Patrick Hand',
    cssFamily: "'Patrick Hand', 'Segoe Print', cursive, sans-serif",
    weight: 400,
    lineHeightRatio: 1.16,
    sampleSize: '1.4375rem',
  },
  {
    id: 'silkscreen',
    label: 'Silkscreen',
    familyName: 'Silkscreen',
    cssFamily: "'Silkscreen', ui-monospace, monospace",
    weight: 400,
    lineHeightRatio: 1.24,
    sampleSize: '1rem',
  },
]);

const SYMBOL_MAP = Object.freeze({
  '★': '★',
  '♥': '♥',
  '\u2764': '♥', // ❤ Heavy Black Heart -> crisp vector heart
  '⚡': '⚡',
});

const VARIATION_SELECTOR_16 = '\uFE0F';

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

/**
 * Constrain inline frame or sticker SVG markup cleanly inside small button thumbs.
 */
function resizeSvgMarkup(svgMarkup, sizePx) {
  if (!svgMarkup) return '';
  return svgMarkup.replace(/<svg\b([^>]*)>/, (_, attrs) => {
    const cleaned = attrs
      .replace(/\bwidth="[^"]*"/g, '')
      .replace(/\bheight="[^"]*"/g, '')
      .replace(/\bstyle="[^"]*"/g, '');
    return (
      `<svg${cleaned} width="${sizePx}" height="${sizePx}" ` +
      `style="width:${sizePx}px;height:${sizePx}px;flex:0 0 auto;pointer-events:none;" ` +
      `aria-hidden="true" focusable="false">`
    );
  });
}

// --- Pure B&W Local Vector Symbols (★, ♥, ⚡) so symbols never turn into color emoji ---

function drawVectorSymbol(cctx, ch, cx, cy, size) {
  cctx.save();
  cctx.translate(cx, cy);
  cctx.fillStyle = '#000000';
  cctx.strokeStyle = '#000000';
  cctx.lineJoin = 'round';
  cctx.lineCap = 'round';

  if (ch === '★') {
    const outerR = size * 0.48;
    const innerR = size * 0.21;
    cctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) cctx.moveTo(x, y);
      else cctx.lineTo(x, y);
    }
    cctx.closePath();
    cctx.fill();
  } else if (ch === '♥') {
    const s = size * 0.44;
    cctx.beginPath();
    cctx.moveTo(0, s * 0.92);
    cctx.bezierCurveTo(-s * 1.15, s * 0.25, -s * 1.1, -s * 0.78, -s * 0.48, -s * 0.82);
    cctx.bezierCurveTo(-s * 0.14, -s * 0.84, 0, -s * 0.52, 0, -s * 0.36);
    cctx.bezierCurveTo(0, -s * 0.52, s * 0.14, -s * 0.84, s * 0.48, -s * 0.82);
    cctx.bezierCurveTo(s * 1.1, -s * 0.78, s * 1.15, s * 0.25, 0, s * 0.92);
    cctx.closePath();
    cctx.fill();
  } else if (ch === '⚡') {
    const s = size * 0.48;
    cctx.beginPath();
    cctx.moveTo(s * 0.16, -s);
    cctx.lineTo(-s * 0.54, s * 0.08);
    cctx.lineTo(-s * 0.04, s * 0.08);
    cctx.lineTo(-s * 0.2, s);
    cctx.lineTo(s * 0.54, -s * 0.12);
    cctx.lineTo(s * 0.04, -s * 0.12);
    cctx.closePath();
    cctx.fill();
  }

  cctx.restore();
}

/**
 * Split a line into text runs and pure-B&W vector symbol tokens.
 * Maps ❤ (\u2764) to ♥ and skips Variation Selector-16 (\uFE0F) after symbols.
 */
function tokenizeLine(line) {
  const tokens = [];
  let buf = '';
  let prevWasSymbol = false;
  for (const ch of line) {
    if (ch === VARIATION_SELECTOR_16 && prevWasSymbol) {
      prevWasSymbol = false;
      continue;
    }
    const mapped = SYMBOL_MAP[ch];
    if (mapped) {
      if (buf) {
        tokens.push({ type: 'text', value: buf });
        buf = '';
      }
      tokens.push({ type: 'symbol', value: mapped });
      prevWasSymbol = true;
    } else {
      buf += ch;
      prevWasSymbol = false;
    }
  }
  if (buf) tokens.push({ type: 'text', value: buf });
  return tokens;
}

function measureTokenizedWidth(cctx, line, fontSize) {
  const tokens = tokenizeLine(line);
  let total = 0;
  for (const tok of tokens) {
    if (tok.type === 'symbol') {
      total += fontSize * 0.92;
    } else {
      const m = cctx.measureText(tok.value);
      const bboxW =
        typeof m.actualBoundingBoxLeft === 'number' && typeof m.actualBoundingBoxRight === 'number'
          ? m.actualBoundingBoxLeft + m.actualBoundingBoxRight
          : 0;
      total += Math.max(m.width, bboxW);
    }
  }
  return total;
}

function drawTokenizedLine(cctx, line, cx, cy, fontSize) {
  const tokens = tokenizeLine(line);
  if (tokens.length === 1 && tokens[0].type === 'text') {
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    cctx.fillText(line, cx, cy);
    return;
  }

  let advanceTotal = 0;
  const advances = tokens.map((tok) => {
    const w = tok.type === 'symbol' ? fontSize * 0.92 : cctx.measureText(tok.value).width;
    advanceTotal += w;
    return w;
  });

  let cursorX = cx - advanceTotal / 2;

  cctx.textAlign = 'left';
  cctx.textBaseline = 'middle';

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const w = advances[i];
    if (tok.type === 'symbol') {
      drawVectorSymbol(cctx, tok.value, cursorX + w / 2, cy, fontSize);
    } else {
      cctx.fillText(tok.value, cursorX, cy);
    }
    cursorX += w;
  }
}

/**
 * Wrap words cleanly into at most `maxLines` lines, refusing mid-word clipping.
 */
function wrapWords(cctx, words, maxWidth, fontSize, maxLines) {
  const lines = [];
  let current = '';

  for (const word of words) {
    if (measureTokenizedWidth(cctx, word, fontSize) > maxWidth) {
      return null;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (measureTokenizedWidth(cctx, candidate, fontSize) <= maxWidth) {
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
      const wa = measureTokenizedWidth(cctx, a, fontSize);
      const wb = measureTokenizedWidth(cctx, b, fontSize);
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

  // Persistent draft state across mode switches
  let frameId = 'stars';
  let fontId = 'fredoka';
  let text = '';
  let cornerStickerId = null;
  let cornerStickerImg = null;
  let hasOverflow = false;

  // Font availability tracking (disable missing faces per spec)
  const fontAvailability = {
    fredoka: true,
    bangers: true,
    patrick: true,
    silkscreen: true,
  };

  // UI lifecycle state
  let mounted = false;
  let inputFocused = false;
  let blurTimerId = 0;
  let interactingWithPresets = false;
  let presetInteractResetTimer = 0;
  let stickerLoadId = 0;
  let savedScrollTop = 0;
  let activeSheet = null; // 'frame' | 'font' | null
  let renderedRow2Mode = null; // 'idle' | 'typing' | null

  // DOM refs kept stable while mounted so typing NEVER drops caret and sheets restore focus!
  let inputEl = null;
  let row2El = null;
  let frameBtnEl = null;
  let fontBtnEl = null;
  let stickerBtnEl = null;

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

  function detachPrintBtn() {
    if (printBtn && trayEl && trayEl.contains(printBtn)) {
      printBtn.remove();
    }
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
        // Tuck crisp corner sticker cleanly in bottom-right & reserve right column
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
        drawTokenizedLine(
          cctx,
          layout.lines[i],
          centerX,
          startY + i * layout.lineHeight,
          layout.fontSize
        );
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
          syncIdleToolButtons();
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
          syncIdleToolButtons();
        }
      });
  }

  function clearCornerSticker() {
    stickerLoadId += 1;
    cornerStickerId = null;
    cornerStickerImg = null;
    playPop();
    renderStage();
    syncIdleToolButtons();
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

    const libOpts = {
      title: 'Corner Sticker',
      allowNone: Boolean(cornerStickerId),
      onClear: () => clearCornerSticker(),
    };

    try {
      const maybePromise = openStickerLibrary(onPick, libOpts);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(onPick).catch(() => {});
      }
    } catch {
      try {
        openStickerLibrary({ onSelect: onPick, ...libOpts });
      } catch {
        onToast?.('Could not open sticker library.');
      }
    }
  }

  // --- Frame & Font Picker Bottom Sheets ---

  function openFramePicker() {
    if (!mounted || typeof openPickerSheet !== 'function') return;
    playPop();
    activeSheet = 'frame';

    openPickerSheet({
      title: 'Pick a Frame',
      renderBody(bodyEl, close) {
        bodyEl.innerHTML = '';

        const grid = document.createElement('div');
        grid.className = 'picker-grid picker-grid--3';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', 'Badge frames');

        for (const frame of getOrderedFrames()) {
          const selected = frameId === frame.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--tool frame-chip';
          btn.dataset.action = 'select-frame';
          btn.dataset.frame = frame.id;
          btn.setAttribute('aria-pressed', String(selected));
          btn.setAttribute('aria-label', frame.name);
          btn.innerHTML =
            `<span class="btn__face">` +
              `${resizeSvgMarkup(frame.previewSvg, 44)}` +
              `<span class="frame-chip__name">${frame.name}</span>` +
            `</span>`;
          btn.addEventListener('click', () => {
            playPop();
            frameId = frame.id;
            syncIdleToolButtons();
            renderStage();
            close();
          });
          grid.appendChild(btn);
        }

        bodyEl.appendChild(grid);
      },
      onClose() {
        activeSheet = null;
      },
    });
  }

  function openFontPicker() {
    if (!mounted || typeof openPickerSheet !== 'function') return;
    playPop();
    activeSheet = 'font';

    openPickerSheet({
      title: 'Pick a Font',
      renderBody(bodyEl, close) {
        bodyEl.innerHTML = '';

        const grid = document.createElement('div');
        grid.className = 'picker-grid picker-grid--2';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', 'Badge fonts');

        for (const f of BADGE_FONTS) {
          const selected = fontId === f.id;
          const available = fontAvailability[f.id] !== false;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn--tool font-chip';
          btn.dataset.action = 'select-font';
          btn.dataset.font = f.id;
          btn.disabled = !available;
          btn.setAttribute('aria-pressed', String(selected));
          btn.setAttribute(
            'aria-label',
            available ? `${f.label} font` : `${f.label} font (unavailable)`
          );
          btn.innerHTML =
            `<span class="btn__face" style="flex-direction:column;gap:4px;padding:12px 8px;">` +
              `<span style="font-family:${f.cssFamily};font-weight:${f.weight};font-size:${f.sampleSize};line-height:1.15;">Aa</span>` +
              `<span style="font:var(--type-tab);display:inline-flex;align-items:center;gap:4px;">` +
                `<span class="chip__check" aria-hidden="true">${icon('check', 16)}</span>` +
                `<span>${f.label}</span>` +
              `</span>` +
            `</span>`;
          btn.addEventListener('click', () => {
            if (!available) return;
            playPop();
            fontId = f.id;
            syncIdleToolButtons();
            renderStage();
            ensureFontsLoaded();
            close();
          });
          grid.appendChild(btn);
        }

        bodyEl.appendChild(grid);
      },
      onClose() {
        activeSheet = null;
      },
    });
  }

  // --- Preset Insertion at Caret (Preserves Focus & Keyboard!) ---

  function beginPresetInteraction() {
    interactingWithPresets = true;
    clearTimeout(blurTimerId);
    clearTimeout(presetInteractResetTimer);
  }

  function scheduleEndPresetInteraction() {
    clearTimeout(presetInteractResetTimer);
    presetInteractResetTimer = setTimeout(() => {
      interactingWithPresets = false;
    }, 300);
  }

  function insertPresetAtCaret(preset) {
    if (!inputEl) return;

    clearTimeout(blurTimerId);
    clearTimeout(presetInteractResetTimer);
    interactingWithPresets = false;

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
    inputFocused = true;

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

  // --- Row 2 Renderers (Keep Row 1 Input Mounted & Preserve Button Identity for Focus!) ---

  function syncIdleToolButtons() {
    if (renderedRow2Mode !== 'idle') return;

    if (frameBtnEl) {
      const frame = getFrameById(frameId);
      frameBtnEl.setAttribute('aria-label', `Frame: ${frame.name}`);
      frameBtnEl.title = `Frame: ${frame.name}`;
      frameBtnEl.innerHTML =
        `<span class="btn__face">` +
          `<span class="badge-tool__preview" style="width:34px;height:34px;" aria-hidden="true">` +
            `${resizeSvgMarkup(frame.previewSvg, 34)}` +
          `</span>` +
        `</span>`;
    }

    if (fontBtnEl) {
      const fontDef = getFontById(fontId);
      fontBtnEl.dataset.font = fontDef.id;
      fontBtnEl.setAttribute('aria-label', `Font: ${fontDef.label}`);
      fontBtnEl.title = `Font: ${fontDef.label}`;
      fontBtnEl.innerHTML =
        `<span class="btn__face">` +
          `<span style="font-family:${fontDef.cssFamily};font-weight:${fontDef.weight};font-size:${fontDef.sampleSize};line-height:1;">Aa</span>` +
        `</span>`;
    }

    if (stickerBtnEl) {
      const activeSticker = cornerStickerId ? getStickerById(cornerStickerId) : null;
      const hasSticker = Boolean(activeSticker);
      stickerBtnEl.setAttribute('aria-pressed', String(hasSticker));
      stickerBtnEl.setAttribute(
        'aria-label',
        hasSticker
          ? `Corner sticker: ${activeSticker.name} (tap to change or remove)`
          : 'Add corner sticker'
      );
      stickerBtnEl.title = hasSticker ? `Sticker: ${activeSticker.name}` : 'Add corner sticker';
      stickerBtnEl.innerHTML = hasSticker
        ? `<span class="btn__face"><span class="badge-tool__preview" style="width:34px;height:34px;" aria-hidden="true">${resizeSvgMarkup(activeSticker.svg, 34)}</span></span>`
        : `<span class="btn__face">${icon('star-outline', 24)}</span>`;
    }
  }

  function renderRow2() {
    if (!row2El || !mounted) return;

    const targetMode = inputFocused ? 'typing' : 'idle';
    if (targetMode === renderedRow2Mode) {
      if (targetMode === 'idle') syncIdleToolButtons();
      return;
    }

    detachPrintBtn();
    row2El.innerHTML = '';
    row2El.style.cssText = '';
    frameBtnEl = null;
    fontBtnEl = null;
    stickerBtnEl = null;
    renderedRow2Mode = targetMode;

    if (targetMode === 'typing') {
      // Typing Row 2: Horizontal Preset Rail + quiet Done button pinned right
      row2El.className = 'tray__row tray__row--presets';

      const railEl = document.createElement('div');
      railEl.className = 'rail rail--presets';
      railEl.setAttribute('role', 'group');
      railEl.setAttribute('aria-label', 'Quick sign presets');

      railEl.addEventListener('mousedown', (e) => {
        if (e.target === railEl) e.preventDefault();
      });
      railEl.addEventListener('scroll', () => {
        clearTimeout(blurTimerId);
      }, { passive: true });

      for (const preset of KID_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--tool chip preset-chip';
        btn.dataset.action = 'insert-preset';
        if (preset.ariaLabel) {
          btn.setAttribute('aria-label', `Insert ${preset.ariaLabel}`);
        }
        btn.innerHTML = `<span class="btn__face"><span>${preset.label}</span></span>`;

        // Prevent desktop focus blur without blocking native touch rail scrolling
        btn.addEventListener('pointerdown', (e) => {
          beginPresetInteraction();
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

        railEl.appendChild(btn);
      }

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'btn btn--done';
      doneBtn.dataset.action = 'badge-done';
      doneBtn.innerHTML = '<span class="btn__face"><span>Done</span></span>';
      doneBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      doneBtn.addEventListener('click', () => {
        playPop();
        clearTimeout(blurTimerId);
        clearTimeout(presetInteractResetTimer);
        interactingWithPresets = false;
        inputFocused = false;
        setKeyboardMode(false);
        inputEl?.blur();
        renderRow2();
      });

      row2El.append(railEl, doneBtn);
      return;
    }

    // Idle Row 2: [ Frame | Font | Sticker ] + PRINT
    row2El.className = 'tray__row tray__row--action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left tray__left--badges';
    leftGroup.setAttribute('role', 'group');
    leftGroup.setAttribute('aria-label', 'Badge style');

    frameBtnEl = document.createElement('button');
    frameBtnEl.type = 'button';
    frameBtnEl.className = 'btn btn--tool btn--icon badge-tool';
    frameBtnEl.dataset.action = 'pick-frame';
    frameBtnEl.setAttribute('aria-haspopup', 'dialog');
    frameBtnEl.addEventListener('click', openFramePicker);

    fontBtnEl = document.createElement('button');
    fontBtnEl.type = 'button';
    fontBtnEl.className = 'btn btn--tool btn--icon badge-tool font-chip';
    fontBtnEl.dataset.action = 'pick-font';
    fontBtnEl.setAttribute('aria-haspopup', 'dialog');
    fontBtnEl.addEventListener('click', openFontPicker);

    stickerBtnEl = document.createElement('button');
    stickerBtnEl.type = 'button';
    stickerBtnEl.className = 'btn btn--tool btn--icon badge-tool';
    stickerBtnEl.dataset.action = 'corner-sticker';
    stickerBtnEl.setAttribute('aria-haspopup', 'dialog');
    stickerBtnEl.addEventListener('click', handleOpenCornerSticker);

    leftGroup.append(frameBtnEl, fontBtnEl, stickerBtnEl);
    row2El.appendChild(leftGroup);

    if (printBtn) {
      printBtn.hidden = false;
      row2El.appendChild(printBtn);
    }

    syncIdleToolButtons();
  }

  function buildTray() {
    if (!trayEl || !mounted) return;
    detachPrintBtn();
    trayEl.innerHTML = '';
    renderedRow2Mode = null;

    // Row 1: Full-width 56px White Text Input
    const row1El = document.createElement('div');
    row1El.className = 'tray__row';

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
        renderRow2();
      }
      setTimeout(() => {
        if (mounted && inputEl && document.activeElement === inputEl) {
          inputEl.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        }
      }, 120);
    });

    inputEl.addEventListener('blur', (e) => {
      clearTimeout(blurTimerId);
      const nextTarget = e.relatedTarget;
      // Do not exit typing mode while user is touching/scrolling presets or focus moved into row2El
      if (
        interactingWithPresets ||
        (nextTarget &&
          row2El?.contains(nextTarget) &&
          !nextTarget.closest?.('[data-action="badge-done"]'))
      ) {
        return;
      }
      // Short delay lets preset chip taps register cleanly before restoring idle Row 2
      blurTimerId = setTimeout(() => {
        if (!mounted) return;
        if (document.activeElement === inputEl) return;
        if (interactingWithPresets) return;
        if (row2El && row2El.contains(document.activeElement)) return;
        inputFocused = false;
        setKeyboardMode(false);
        renderRow2();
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
        clearTimeout(blurTimerId);
        clearTimeout(presetInteractResetTimer);
        interactingWithPresets = false;
        inputFocused = false;
        setKeyboardMode(false);
        inputEl.blur();
        renderRow2();
      }
    });

    row1El.appendChild(inputEl);

    // Row 2: Idle [Frame, Font, Sticker | PRINT] <-> Typing [Preset Rail | Done]
    row2El = document.createElement('div');

    const onRow2InteractStart = (e) => {
      if (renderedRow2Mode !== 'typing') return;
      if (e.target?.closest?.('[data-action="badge-done"]')) return;
      beginPresetInteraction();
    };
    const onRow2InteractEnd = () => {
      if (!interactingWithPresets) return;
      scheduleEndPresetInteraction();
    };
    row2El.addEventListener('pointerdown', onRow2InteractStart);
    row2El.addEventListener('touchstart', onRow2InteractStart, { passive: true });
    row2El.addEventListener('pointerup', onRow2InteractEnd);
    row2El.addEventListener('pointercancel', onRow2InteractEnd);
    row2El.addEventListener('touchend', onRow2InteractEnd, { passive: true });
    row2El.addEventListener('touchcancel', onRow2InteractEnd, { passive: true });
    row2El.addEventListener('focusout', () => {
      if (renderedRow2Mode !== 'typing') return;
      clearTimeout(blurTimerId);
      blurTimerId = setTimeout(() => {
        if (!mounted || renderedRow2Mode !== 'typing') return;
        if (interactingWithPresets) return;
        if (document.activeElement === inputEl) return;
        if (row2El && row2El.contains(document.activeElement)) return;
        inputFocused = false;
        setKeyboardMode(false);
        renderRow2();
      }, 200);
    });

    trayEl.append(row1El, row2El);
    renderRow2();
  }

  // --- Offline Font Loading Guard (wait before rasterizing; disable missing faces) ---

  function ensureFontsLoaded() {
    if (typeof document === 'undefined' || !document.fonts) return;

    const loads = BADGE_FONTS.map((f) =>
      document.fonts
        .load(`${f.weight} 32px "${f.familyName}"`)
        .then((faces) => {
          if (Array.isArray(faces) && faces.length > 0) {
            fontAvailability[f.id] = faces.some((face) => face.status === 'loaded');
          } else if (document.fonts.size > 0 && f.id !== 'fredoka') {
            fontAvailability[f.id] = false;
          }
        })
        .catch(() => {
          if (f.id !== 'fredoka') {
            fontAvailability[f.id] = false;
          }
        })
    );

    Promise.all([...loads, document.fonts.ready.catch(() => {})]).then(() => {
      if (!mounted) return;
      if (fontAvailability[fontId] === false) {
        fontId = 'fredoka';
        syncIdleToolButtons();
      }
      renderStage();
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
    interactingWithPresets = false;
    activeSheet = null;
    renderedRow2Mode = null;
    clearTimeout(blurTimerId);
    clearTimeout(presetInteractResetTimer);

    setTrayState?.('two');
    setPrintHero?.(true);

    // Rehydrate corner sticker image if preserved across mode switches
    if (cornerStickerId && !cornerStickerImg) {
      const s = getStickerById(cornerStickerId);
      if (s?.svg) {
        svgToImage(s.svg)
          .then((img) => {
            cornerStickerImg = img;
            if (mounted) {
              renderStage();
              syncIdleToolButtons();
            }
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
    interactingWithPresets = false;
    renderedRow2Mode = null;
    clearTimeout(blurTimerId);
    clearTimeout(presetInteractResetTimer);
    setKeyboardMode(false);
    document.fonts?.removeEventListener?.('loadingdone', handleFontsLoadingDone);

    if (activeSheet) {
      closePickerSheet?.();
      activeSheet = null;
    }

    detachPrintBtn();
    inputEl = null;
    row2El = null;
    frameBtnEl = null;
    fontBtnEl = null;
    stickerBtnEl = null;

    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
  }

  function isEmpty() {
    return text.trim().length === 0 || hasOverflow;
  }

  function getDisabledPrintReason() {
    return hasOverflow ? 'Too many letters — make it shorter!' : null;
  }

  function handleBack() {
    if (inputFocused) {
      clearTimeout(blurTimerId);
      clearTimeout(presetInteractResetTimer);
      interactingWithPresets = false;
      inputFocused = false;
      setKeyboardMode(false);
      inputEl?.blur();
      renderRow2();
      return true;
    }
    return false;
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
    getDisabledPrintReason,
    handleBack,
    getExport,
    onSettingsChanged,
  };
}
