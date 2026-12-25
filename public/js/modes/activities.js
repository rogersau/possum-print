/**
 * Play / Printable Mini Activities Mode for Possum Print (v2)
 *
 * Implements Astra's v2 6-button, 2-row Play mode spec:
 * - On mount: `setTrayState('two')` and `setPrintHero(false)` — mint Shuffle is the
 *   sole raised `.btn--hero`, and PRINT is a calm flat green button.
 * - Row 1 (`.tray__row--four`): 4 equal `.play-tab.btn.btn--tool` buttons:
 *     Maze, X/O, Finish, Dots (only active tab gets mint selected accent).
 * - Row 2 (`.tray__row--action.tray__row--play-action`):
 *     Left group: Current Option pill (`.btn.btn--tool.btn--option`, compact label + chevron-down,
 *       opens picker sheet with ONLY the active activity's choices) +
 *       raised mint Shuffle hero (`.btn.btn--hero.btn--shuffle`, dice icon + label).
 *     Right slot: shared `ctx.printBtn` (calm flat green).
 * - Freezes `{ type, mazeStyle, difficulty, variant, seed }` across preview, Back, and Print,
 *   and respects `maxLengthMm`.
 */

import { ACTIVITY_TYPES, MAZE_STYLES, renderActivityToCanvas } from '../content/activities.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop } from '../sound.js';
import { icon } from '../ui/icons.js';

const FONT_DISPLAY = '"Fredoka", "Nunito", system-ui, sans-serif';

const MAZE_DIFFICULTIES = Object.freeze([
  { id: 'easy', shortLabel: 'Easy', label: 'Easy', ariaLabel: 'Easy difficulty' },
  { id: 'medium', shortLabel: 'Med', label: 'Medium', ariaLabel: 'Medium difficulty' },
  { id: 'hard', shortLabel: 'Hard', label: 'Hard', ariaLabel: 'Hard difficulty' },
]);

const TICTACTOE_OPTIONS = Object.freeze([
  { id: '1grid', shortLabel: '1 Grid', label: '1 Grid', ariaLabel: '1 compact grid' },
  { id: '2grid', shortLabel: '2 Grids', label: '2 Grids', ariaLabel: '2 stacked grids' },
  { id: 'champ', shortLabel: 'Champ', label: 'Championship', ariaLabel: '2 grids championship tally' },
]);

const FINISH_SHORT_LABELS = Object.freeze([
  'Monster',
  'Dino Hat',
  'Treasure',
  'Robot',
  'Rocket',
  'Possum',
  'Pizza',
  'Shield',
]);

const DOTS_SHORT_LABELS = Object.freeze([
  'Star',
  'Rocket',
  'House',
  'Crown',
  'Fish',
  'Boat',
]);

const SYMMETRY_SHORT_LABELS = Object.freeze([
  'Butterfly',
  'Robot',
  'Castle',
  'Bug',
]);

const PLAY_TABS = Object.freeze([
  { id: 'maze', label: 'Maze', ariaLabel: 'Maze puzzles' },
  { id: 'tictactoe', label: 'X/O', ariaLabel: 'Tic-Tac-Toe grids' },
  { id: 'finish-it', label: 'Finish', ariaLabel: 'Finish the drawing prompts' },
  { id: 'dots', label: 'Dots', ariaLabel: 'Dot-to-Dot and Mirror Grid' },
]);

function generateSeed(excludeSeed = 0) {
  let next = (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;
  if (next === 0 || next === excludeSeed) {
    next = ((excludeSeed + 2654435761) >>> 0) || 1;
  }
  return next;
}

function getActivityMeta(typeId) {
  return ACTIVITY_TYPES.find((t) => t.id === typeId) || ACTIVITY_TYPES[0];
}

/**
 * Local 24x24 Astra-style 2.25px round-stroke SVG icons for Play mode tabs.
 */
function tabIcon(tabId) {
  switch (tabId) {
    case 'maze':
      return (
        '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" ' +
        'stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" ' +
        'fill="none" aria-hidden="true" focusable="false">' +
        '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/>' +
        '<path d="M9 3.5V12h6V8.5"/>' +
        '<path d="M3.5 15.5H12V20.5"/>' +
        '<path d="M15 15.5h5.5"/>' +
        '</svg>'
      );
    case 'tictactoe':
      return (
        '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" ' +
        'stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" ' +
        'fill="none" aria-hidden="true" focusable="false">' +
        '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>' +
        '</svg>'
      );
    case 'finish-it':
      return icon('draw', 24);
    case 'dots':
      return (
        '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" ' +
        'stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" ' +
        'fill="none" aria-hidden="true" focusable="false">' +
        '<path d="M6 17L10 7l8 4-5 7" stroke-dasharray="2.5 3"/>' +
        '<circle cx="6" cy="17" r="2" fill="currentColor" stroke="none"/>' +
        '<circle cx="10" cy="7" r="2" fill="currentColor" stroke="none"/>' +
        '<circle cx="18" cy="11" r="2" fill="currentColor" stroke="none"/>' +
        '<circle cx="13" cy="18" r="2" fill="currentColor" stroke="none"/>' +
        '</svg>'
      );
    default:
      return icon('play', 24);
  }
}

/**
 * Compact 1-Grid Tic-Tac-Toe renderer (384x392 max) matching activities.js visual style.
 * Used when the child selects the "1 Grid" compact X/O option.
 */
function renderCompactSingleTicTacToe(canvas, maxHeightPx) {
  const width = T02_WIDTH_PX;
  const height =
    typeof maxHeightPx === 'number' && Number.isFinite(maxHeightPx) && maxHeightPx >= 320
      ? Math.min(392, Math.round(maxHeightPx))
      : 392;

  canvas.width = width;
  canvas.height = height;

  const cctx = canvas.getContext('2d');
  if (!cctx) {
    return { width, height, title: 'Tic-Tac-Toe (1 Grid)' };
  }

  const traceRoundRect = (x, y, w, h, r) => {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    cctx.beginPath();
    cctx.moveTo(x + rad, y);
    cctx.lineTo(x + w - rad, y);
    cctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    cctx.lineTo(x + w, y + h - rad);
    cctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    cctx.lineTo(x + rad, y + h);
    cctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    cctx.lineTo(x, y + rad);
    cctx.quadraticCurveTo(x, y, x + rad, y);
    cctx.closePath();
  };

  // Opaque white paper background
  cctx.fillStyle = '#ffffff';
  cctx.fillRect(0, 0, width, height);

  // Outer crisp border
  traceRoundRect(10, 10, width - 20, height - 20, 14);
  cctx.strokeStyle = '#000000';
  cctx.lineWidth = 4;
  cctx.stroke();

  // Header banner
  const headerY = 20;
  const headerH = 44;
  traceRoundRect(14, headerY, width - 28, headerH, 12);
  cctx.fillStyle = '#000000';
  cctx.fill();

  cctx.fillStyle = '#ffffff';
  cctx.font = `700 23px ${FONT_DISPLAY}`;
  cctx.textAlign = 'center';
  cctx.textBaseline = 'middle';
  cctx.fillText('TIC-TAC-TOE', width / 2, headerY + headerH / 2 + 1);

  // White decorative X & O inside banner ends
  cctx.strokeStyle = '#ffffff';
  cctx.lineWidth = 3.5;
  cctx.lineCap = 'round';
  cctx.beginPath();
  cctx.moveTo(32, headerY + 13);
  cctx.lineTo(50, headerY + 31);
  cctx.moveTo(50, headerY + 13);
  cctx.lineTo(32, headerY + 31);
  cctx.stroke();
  cctx.beginPath();
  cctx.arc(width - 41, headerY + 22, 9.5, 0, Math.PI * 2);
  cctx.stroke();

  // Generous centered single 3x3 grid
  const scoreH = 54;
  const availH = height - (headerY + headerH) - scoreH - 42;
  const gridSize = Math.max(150, Math.min(222, Math.floor(availH)));
  const gridX = Math.floor((width - gridSize) / 2);
  const gridY = Math.floor(headerY + headerH + 14 + (availH - gridSize) / 2);
  const third = gridSize / 3;

  cctx.strokeStyle = '#000000';
  cctx.lineWidth = 6;
  cctx.lineCap = 'round';
  cctx.beginPath();
  cctx.moveTo(gridX + third, gridY);
  cctx.lineTo(gridX + third, gridY + gridSize);
  cctx.moveTo(gridX + third * 2, gridY);
  cctx.lineTo(gridX + third * 2, gridY + gridSize);
  cctx.moveTo(gridX, gridY + third);
  cctx.lineTo(gridX + gridSize, gridY + third);
  cctx.moveTo(gridX, gridY + third * 2);
  cctx.lineTo(gridX + gridSize, gridY + third * 2);
  cctx.stroke();

  // Compact X / O winner tally bar at bottom
  const scoreY = height - scoreH - 20;
  const scoreX = 24;
  const scoreW = width - 48;

  traceRoundRect(scoreX, scoreY, scoreW, scoreH, 12);
  cctx.fillStyle = '#ffffff';
  cctx.fill();
  cctx.lineWidth = 4;
  cctx.stroke();

  cctx.beginPath();
  cctx.moveTo(width / 2, scoreY);
  cctx.lineTo(width / 2, scoreY + scoreH);
  cctx.lineWidth = 3;
  cctx.stroke();

  cctx.fillStyle = '#000000';
  cctx.font = `800 20px ${FONT_DISPLAY}`;
  cctx.textAlign = 'left';
  cctx.textBaseline = 'middle';
  cctx.fillText('X :', scoreX + 18, scoreY + scoreH / 2 + 1);
  cctx.fillText('O :', width / 2 + 18, scoreY + scoreH / 2 + 1);

  for (let i = 0; i < 3; i++) {
    cctx.beginPath();
    cctx.arc(scoreX + 68 + i * 28, scoreY + scoreH / 2, 9, 0, Math.PI * 2);
    cctx.lineWidth = 2.8;
    cctx.stroke();
    cctx.beginPath();
    cctx.arc(width / 2 + 68 + i * 28, scoreY + scoreH / 2, 9, 0, Math.PI * 2);
    cctx.stroke();
  }

  return { width, height, title: 'Tic-Tac-Toe (1 Grid)' };
}

/**
 * Create the Play / Printable Mini Activities studio mode.
 *
 * @param {Object} ctx
 * @returns {{ id: string, mount: () => void, unmount: () => void, isEmpty: () => boolean, getExport: () => Object, onSettingsChanged: (settings: Object) => void }}
 */
export function createActivitiesMode(ctx) {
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
    fitPaper,
  } = ctx;

  // Frozen activity state — preserved across mode switches, Preview, Back, and Print!
  // Only changes on explicit user taps.
  let activeTab = 'maze'; // 'maze' | 'tictactoe' | 'finish-it' | 'dots'
  let activityType = 'maze'; // 'maze' | 'tictactoe' | 'finish-it' | 'dots' | 'symmetry'
  let mazeStyle = 'classic'; // 'classic' | 'circle' | 'hex' | 'long' | 'treasure'
  let difficulty = 'medium'; // 'easy' | 'medium' | 'hard'
  let tictactoeMode = '2grid'; // '1grid' | '2grid' | 'champ'
  let dotsSubMode = 'dots'; // 'dots' | 'symmetry'

  // Remember each activity's chosen variant cleanly when hopping between tabs
  const variantByType = {
    maze: 0,
    tictactoe: 0,
    'finish-it': 0,
    dots: 0,
    symmetry: 0,
  };

  // Seed generated ONCE on creation and frozen until user explicitly shuffles
  let seed = generateSeed();
  let lastRenderedTitle = 'Maze';
  let mounted = false;
  let optionsSheetOpen = false;

  // Stable DOM refs kept mounted so picker sheet focus restoration always hits the opener!
  let tabBtnMap = new Map();
  let optionBtnEl = null;

  function getMaxHeightPx() {
    const settings = getSettings?.() || {};
    const maxMm = Number(settings.maxLengthMm) || 100;
    return Math.max(320, mmToPx(maxMm));
  }

  function getCurrentVariant() {
    if (activityType === 'tictactoe') {
      return tictactoeMode === 'champ' ? 1 : 0;
    }
    return variantByType[activityType] || 0;
  }

  function detachPrintBtn() {
    if (printBtn && trayEl && trayEl.contains(printBtn)) {
      printBtn.remove();
    }
  }

  function renderToTargetCanvas(targetCanvas) {
    const maxHeightPx = getMaxHeightPx();

    if (activityType === 'tictactoe' && tictactoeMode === '1grid') {
      return renderCompactSingleTicTacToe(targetCanvas, maxHeightPx);
    }

    return renderActivityToCanvas(targetCanvas, {
      type: activityType,
      difficulty,
      variant: getCurrentVariant(),
      seed,
      mazeStyle,
      maxHeightPx,
    });
  }

  function renderStage() {
    if (!mounted) return;

    const result = renderToTargetCanvas(canvasEl);
    lastRenderedTitle = result?.title || getActivityMeta(activityType).label;

    paperEl?.style.setProperty('--paper-rows', String(canvasEl.height));
    fitPaper?.(canvasEl.height);
    onStateChange?.();
  }

  // --- Option Pill Label Helpers ---

  function getOptionSummary() {
    if (activeTab === 'maze') {
      const style = MAZE_STYLES.find((s) => s.id === mazeStyle) || MAZE_STYLES[0];
      const diff = MAZE_DIFFICULTIES.find((d) => d.id === difficulty) || MAZE_DIFFICULTIES[1];
      return {
        label: style.shortLabel,
        ariaLabel: `Maze style: ${style.label}, ${diff.label}. Tap to change.`,
      };
    }

    if (activeTab === 'tictactoe') {
      const opt = TICTACTOE_OPTIONS.find((o) => o.id === tictactoeMode) || TICTACTOE_OPTIONS[1];
      return {
        label: opt.shortLabel,
        ariaLabel: `Tic-Tac-Toe layout: ${opt.label}. Tap to change.`,
      };
    }

    if (activeTab === 'finish-it') {
      const idx = variantByType['finish-it'] || 0;
      const metaVariants = getActivityMeta('finish-it').variants || FINISH_SHORT_LABELS;
      const shortLabel = FINISH_SHORT_LABELS[idx] || FINISH_SHORT_LABELS[0];
      const fullLabel = metaVariants[idx] || shortLabel;
      return {
        label: shortLabel,
        ariaLabel: `Finish the drawing prompt: ${fullLabel}. Tap to change.`,
      };
    }

    if (dotsSubMode === 'symmetry') {
      const idx = variantByType.symmetry || 0;
      const metaVariants = getActivityMeta('symmetry').variants || SYMMETRY_SHORT_LABELS;
      const fullLabel = metaVariants[idx] || SYMMETRY_SHORT_LABELS[idx] || 'Mirror';
      return {
        label: 'Mirror',
        ariaLabel: `Mirror Symmetry: ${fullLabel}. Tap to change.`,
      };
    }

    const idx = variantByType.dots || 0;
    const metaVariants = getActivityMeta('dots').variants || DOTS_SHORT_LABELS;
    const shortLabel = DOTS_SHORT_LABELS[idx] || DOTS_SHORT_LABELS[0];
    const fullLabel = metaVariants[idx] || shortLabel;
    return {
      label: shortLabel,
      ariaLabel: `Dot-to-Dot puzzle: ${fullLabel}. Tap to change.`,
    };
  }

  // --- Shuffle Handler (Explicit User Action Only) ---

  function handleShuffle() {
    playPop();

    if (activityType === 'maze') {
      seed = generateSeed(seed);
      const count = getActivityMeta('maze').variants?.length || 10;
      variantByType.maze = (variantByType.maze + 1) % count;
    } else if (activityType === 'tictactoe') {
      const cycle = ['1grid', '2grid', 'champ'];
      const idx = cycle.indexOf(tictactoeMode);
      tictactoeMode = cycle[(idx + 1) % cycle.length];
      variantByType.tictactoe = tictactoeMode === 'champ' ? 1 : 0;
      seed = generateSeed(seed);
    } else if (activityType === 'finish-it') {
      const count = getActivityMeta('finish-it').variants?.length || FINISH_SHORT_LABELS.length;
      variantByType['finish-it'] = (variantByType['finish-it'] + 1) % count;
      seed = generateSeed(seed);
    } else if (activityType === 'dots') {
      const count = getActivityMeta('dots').variants?.length || DOTS_SHORT_LABELS.length;
      variantByType.dots = (variantByType.dots + 1) % count;
      seed = generateSeed(seed);
    } else if (activityType === 'symmetry') {
      const count = getActivityMeta('symmetry').variants?.length || SYMMETRY_SHORT_LABELS.length;
      variantByType.symmetry = (variantByType.symmetry + 1) % count;
      seed = generateSeed(seed);
    }

    syncTrayControls();
    renderStage();
  }

  // --- Contextual Activity Options Picker Sheet (ONLY active activity's choices!) ---

  function createPickerChip({ label, ariaLabel, pressed, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--tool chip';
    btn.setAttribute('aria-pressed', String(Boolean(pressed)));
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    btn.innerHTML =
      `<span class="btn__face">` +
        `<span class="chip__check" aria-hidden="true">${icon('check', 18)}</span>` +
        `<span>${label}</span>` +
      `</span>`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function openOptionsSheet() {
    if (!mounted || typeof openPickerSheet !== 'function') return;
    playPop();
    optionsSheetOpen = true;

    let sheetTitle = 'Activity Options';
    if (activeTab === 'maze') sheetTitle = 'Maze Options';
    else if (activeTab === 'tictactoe') sheetTitle = 'Tic-Tac-Toe';
    else if (activeTab === 'finish-it') sheetTitle = 'Finish the Drawing';
    else if (activeTab === 'dots') sheetTitle = 'Dots & Mirror';

    openPickerSheet({
      title: sheetTitle,
      renderBody(bodyEl, close) {
        bodyEl.innerHTML = '';

        if (activeTab === 'maze') {
          const styleChipMap = new Map();
          const diffChipMap = new Map();

          const styleGroup = document.createElement('div');
          styleGroup.className = 'picker-section';

          const styleHeading = document.createElement('div');
          styleHeading.className = 'picker-section__label';
          styleHeading.textContent = 'Maze Style';
          styleGroup.appendChild(styleHeading);

          const styleWrap = document.createElement('div');
          styleWrap.className = 'picker-row';
          styleWrap.setAttribute('role', 'group');
          styleWrap.setAttribute('aria-label', 'Maze style');

          for (const style of MAZE_STYLES) {
            const chip = createPickerChip({
              label: style.label,
              ariaLabel: `${style.label} maze style`,
              pressed: mazeStyle === style.id,
              onClick: () => {
                playPop();
                mazeStyle = style.id;
                for (const [id, el] of styleChipMap.entries()) {
                  el.setAttribute('aria-pressed', String(id === mazeStyle));
                }
                syncTrayControls();
                renderStage();
              },
            });
            styleChipMap.set(style.id, chip);
            styleWrap.appendChild(chip);
          }

          styleGroup.appendChild(styleWrap);
          bodyEl.appendChild(styleGroup);

          const diffGroup = document.createElement('div');
          diffGroup.className = 'picker-section';

          const diffHeading = document.createElement('div');
          diffHeading.className = 'picker-section__label';
          diffHeading.textContent = 'Difficulty';
          diffGroup.appendChild(diffHeading);

          const diffWrap = document.createElement('div');
          diffWrap.className = 'picker-row';
          diffWrap.setAttribute('role', 'group');
          diffWrap.setAttribute('aria-label', 'Maze difficulty');

          for (const diff of MAZE_DIFFICULTIES) {
            const chip = createPickerChip({
              label: diff.label,
              ariaLabel: diff.ariaLabel,
              pressed: difficulty === diff.id,
              onClick: () => {
                playPop();
                difficulty = diff.id;
                for (const [id, el] of diffChipMap.entries()) {
                  el.setAttribute('aria-pressed', String(id === difficulty));
                }
                syncTrayControls();
                renderStage();
              },
            });
            diffChipMap.set(diff.id, chip);
            diffWrap.appendChild(chip);
          }

          diffGroup.appendChild(diffWrap);
          bodyEl.appendChild(diffGroup);
          return;
        }

        if (activeTab === 'tictactoe') {
          const group = document.createElement('div');
          group.className = 'picker-section';

          const wrap = document.createElement('div');
          wrap.className = 'picker-row';
          wrap.setAttribute('role', 'group');
          wrap.setAttribute('aria-label', 'Tic-Tac-Toe layout');

          for (const opt of TICTACTOE_OPTIONS) {
            wrap.appendChild(
              createPickerChip({
                label: opt.label,
                ariaLabel: opt.ariaLabel,
                pressed: tictactoeMode === opt.id,
                onClick: () => {
                  playPop();
                  tictactoeMode = opt.id;
                  variantByType.tictactoe = opt.id === 'champ' ? 1 : 0;
                  syncTrayControls();
                  renderStage();
                  close();
                },
              })
            );
          }

          group.appendChild(wrap);
          bodyEl.appendChild(group);
          return;
        }

        if (activeTab === 'finish-it') {
          const group = document.createElement('div');
          group.className = 'picker-section';

          const wrap = document.createElement('div');
          wrap.className = 'picker-row';
          wrap.setAttribute('role', 'group');
          wrap.setAttribute('aria-label', 'Finish It drawing prompts');

          const metaVariants = getActivityMeta('finish-it').variants || FINISH_SHORT_LABELS;
          const count = Math.min(FINISH_SHORT_LABELS.length, metaVariants.length);

          for (let i = 0; i < count; i++) {
            wrap.appendChild(
              createPickerChip({
                label: metaVariants[i] || FINISH_SHORT_LABELS[i],
                ariaLabel: metaVariants[i] || FINISH_SHORT_LABELS[i],
                pressed: variantByType['finish-it'] === i,
                onClick: () => {
                  playPop();
                  variantByType['finish-it'] = i;
                  syncTrayControls();
                  renderStage();
                  close();
                },
              })
            );
          }

          group.appendChild(wrap);
          bodyEl.appendChild(group);
          return;
        }

        // Active tab === 'dots': 6 Dot-to-Dot shapes + 4 Mirror Symmetry shapes
        const dotsGroup = document.createElement('div');
        dotsGroup.className = 'picker-section';

        const dotsHeading = document.createElement('div');
        dotsHeading.className = 'picker-section__label';
        dotsHeading.textContent = 'Dot-to-Dot';
        dotsGroup.appendChild(dotsHeading);

        const dotsWrap = document.createElement('div');
        dotsWrap.className = 'picker-row';
        dotsWrap.setAttribute('role', 'group');
        dotsWrap.setAttribute('aria-label', 'Dot-to-Dot shapes');

        const dotMetaVariants = getActivityMeta('dots').variants || DOTS_SHORT_LABELS;
        const dotCount = Math.min(DOTS_SHORT_LABELS.length, dotMetaVariants.length);

        for (let i = 0; i < dotCount; i++) {
          dotsWrap.appendChild(
            createPickerChip({
              label: dotMetaVariants[i] || DOTS_SHORT_LABELS[i],
              ariaLabel: `Dot-to-Dot ${dotMetaVariants[i] || DOTS_SHORT_LABELS[i]}`,
              pressed: dotsSubMode === 'dots' && variantByType.dots === i,
              onClick: () => {
                playPop();
                dotsSubMode = 'dots';
                activityType = 'dots';
                variantByType.dots = i;
                syncTrayControls();
                renderStage();
                close();
              },
            })
          );
        }
        dotsGroup.appendChild(dotsWrap);
        bodyEl.appendChild(dotsGroup);

        const mirrorGroup = document.createElement('div');
        mirrorGroup.className = 'picker-section';

        const mirrorHeading = document.createElement('div');
        mirrorHeading.className = 'picker-section__label';
        mirrorHeading.textContent = 'Mirror Symmetry';
        mirrorGroup.appendChild(mirrorHeading);

        const mirrorWrap = document.createElement('div');
        mirrorWrap.className = 'picker-row';
        mirrorWrap.setAttribute('role', 'group');
        mirrorWrap.setAttribute('aria-label', 'Mirror symmetry shapes');

        const symMetaVariants = getActivityMeta('symmetry').variants || SYMMETRY_SHORT_LABELS;
        const symCount = Math.min(SYMMETRY_SHORT_LABELS.length, symMetaVariants.length);

        for (let i = 0; i < symCount; i++) {
          mirrorWrap.appendChild(
            createPickerChip({
              label: symMetaVariants[i] || SYMMETRY_SHORT_LABELS[i],
              ariaLabel: `Mirror Symmetry ${symMetaVariants[i] || SYMMETRY_SHORT_LABELS[i]}`,
              pressed: dotsSubMode === 'symmetry' && variantByType.symmetry === i,
              onClick: () => {
                playPop();
                dotsSubMode = 'symmetry';
                activityType = 'symmetry';
                variantByType.symmetry = i;
                syncTrayControls();
                renderStage();
                close();
              },
            })
          );
        }
        mirrorGroup.appendChild(mirrorWrap);
        bodyEl.appendChild(mirrorGroup);
      },
      onClose() {
        optionsSheetOpen = false;
      },
    });
  }

  // --- Tray Rendering (6-Button, 2-Row Layout with In-Place Updates) ---

  function syncTrayControls() {
    for (const [tabId, btn] of tabBtnMap.entries()) {
      btn.setAttribute('aria-selected', String(activeTab === tabId));
    }

    if (optionBtnEl) {
      const summary = getOptionSummary();
      optionBtnEl.setAttribute('aria-label', summary.ariaLabel);
      optionBtnEl.innerHTML =
        `<span class="btn__face">` +
          `<span class="btn__label">${summary.label}</span>` +
          `${icon('chevron-down', 18)}` +
        `</span>`;
    }
  }

  function buildTray() {
    if (!trayEl || !mounted) return;
    detachPrintBtn();
    trayEl.innerHTML = '';
    tabBtnMap.clear();

    // --- Row 1: 4 Equal Activity Tabs (Maze, X/O, Finish, Dots) ---
    const tabRow = document.createElement('div');
    tabRow.className = 'tray__row tray__row--four';
    tabRow.setAttribute('role', 'tablist');
    tabRow.setAttribute('aria-label', 'Activity type');

    for (const tab of PLAY_TABS) {
      const isSelected = activeTab === tab.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--tool play-tab';
      btn.dataset.action = 'select-activity-tab';
      btn.dataset.tab = tab.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(isSelected));
      btn.setAttribute('aria-label', tab.ariaLabel);
      btn.innerHTML =
        `<span class="btn__face">${tabIcon(tab.id)}<span class="btn__label">${tab.label}</span></span>`;

      btn.addEventListener('click', () => {
        if (activeTab === tab.id) return;
        playPop();
        activeTab = tab.id;
        activityType = tab.id === 'dots' ? dotsSubMode : tab.id;
        syncTrayControls();
        renderStage();
      });

      tabBtnMap.set(tab.id, btn);
      tabRow.appendChild(btn);
    }

    // --- Row 2: [ Current Option Pill | Raised Mint Shuffle Hero ] + Flat Green PRINT ---
    const actionRow = document.createElement('div');
    actionRow.className = 'tray__row tray__row--action tray__row--play-action';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'tray__left tray__left--play';

    optionBtnEl = document.createElement('button');
    optionBtnEl.type = 'button';
    optionBtnEl.className = 'btn btn--tool btn--option';
    optionBtnEl.dataset.action = 'open-activity-options';
    optionBtnEl.setAttribute('aria-haspopup', 'dialog');
    optionBtnEl.addEventListener('click', openOptionsSheet);

    const shuffleBtn = document.createElement('button');
    shuffleBtn.type = 'button';
    shuffleBtn.className = 'btn btn--hero btn--shuffle';
    shuffleBtn.dataset.action = 'shuffle-activity';
    shuffleBtn.setAttribute('aria-label', 'Shuffle New One!');
    shuffleBtn.innerHTML =
      `<span class="btn__face">${icon('play', 24)}<span class="btn__label btn--shuffle__label">New</span></span>`;
    shuffleBtn.addEventListener('click', handleShuffle);

    leftGroup.append(optionBtnEl, shuffleBtn);
    actionRow.appendChild(leftGroup);

    if (printBtn) {
      printBtn.hidden = false;
      actionRow.appendChild(printBtn);
    }

    trayEl.append(tabRow, actionRow);
    syncTrayControls();
  }

  // --- Public Mode Contract ---

  function mount() {
    mounted = true;
    optionsSheetOpen = false;
    if (overlayEl) overlayEl.innerHTML = '';

    setTrayState?.('two');
    setPrintHero?.(false);

    buildTray();
    renderStage();

    // Re-render once with the same frozen seed when local fonts finish loading
    document.fonts?.ready?.then(() => {
      if (mounted) renderStage();
    }).catch(() => {});
  }

  function unmount() {
    mounted = false;
    if (optionsSheetOpen) {
      closePickerSheet?.();
      optionsSheetOpen = false;
    }

    detachPrintBtn();
    setPrintHero?.(true);
    tabBtnMap.clear();
    optionBtnEl = null;

    if (overlayEl) overlayEl.innerHTML = '';
    if (trayEl) trayEl.innerHTML = '';
  }

  function isEmpty() {
    return false;
  }

  function getExport() {
    const out = document.createElement('canvas');
    const result = renderToTargetCanvas(out);
    const title = result?.title || lastRenderedTitle || 'Mini Activity';

    return {
      canvas: out,
      ditherMode: 'threshold',
      brightness: 0,
      contrast: 0,
      title,
    };
  }

  function onSettingsChanged() {
    if (!mounted) return;
    renderStage();
  }

  return {
    id: 'activities',
    mount,
    unmount,
    isEmpty,
    getExport,
    onSettingsChanged,
  };
}
