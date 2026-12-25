/**
 * Play / Printable Mini Activities Mode for Possum Print
 *
 * Implements Astra's Play mode spec:
 * - Row 1: 4 equal icon tabs (Maze, X/O, Finish, Dots)
 * - Row 2: Contextual difficulty / variant pills:
 *     - Maze: Easy (7×7), Medium (11×11), Hard (15×15)
 *     - X/O: 1 Grid (compact), 2 Grids (stacked), Championship (stacked)
 *     - Finish: 8 creative drawing prompts (Monster, Dino Hat, Treasure, Robot, Rocket, Possum, Pizza, Shield)
 *     - Dots: Dot-to-Dot (6 shapes) + Mirror Grid (4 symmetry shapes)
 * - Row 3: Full-width mint "Shuffle New One!" button (dice icon + label)
 * - Freezes `{ type, difficulty, variant, seed }` so Preview, Back, and Print
 *   ALWAYS produce the exact same activity!
 */

import { ACTIVITY_TYPES, renderActivityToCanvas } from '../content/activities.js';
import { T02_WIDTH_PX, mmToPx } from '../imaging/raster.js';
import { playPop } from '../sound.js';
import { icon } from '../ui/icons.js';

const FONT_DISPLAY = '"Fredoka", "Nunito", system-ui, sans-serif';

const MAZE_DIFFICULTIES = Object.freeze([
  { id: 'easy', label: 'Easy (7×7)', ariaLabel: 'Easy 7 by 7 maze' },
  { id: 'medium', label: 'Medium (11×11)', ariaLabel: 'Medium 11 by 11 maze' },
  { id: 'hard', label: 'Hard (15×15)', ariaLabel: 'Hard 15 by 15 maze' },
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
 * Used when the child selects the "1 Grid" compact X/O pill.
 */
function renderCompactSingleTicTacToe(canvas, maxHeightPx) {
  const width = T02_WIDTH_PX;
  const height =
    typeof maxHeightPx === 'number' && Number.isFinite(maxHeightPx) && maxHeightPx >= 320
      ? Math.min(392, Math.round(maxHeightPx))
      : 392;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width, height, title: 'Tic-Tac-Toe (1 Grid)' };
  }

  const traceRoundRect = (x, y, w, h, r) => {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  };

  // Opaque white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer crisp border
  traceRoundRect(10, 10, width - 20, height - 20, 14);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Header banner
  const headerY = 20;
  const headerH = 44;
  traceRoundRect(14, headerY, width - 28, headerH, 12);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 23px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TIC-TAC-TOE', width / 2, headerY + headerH / 2 + 1);

  // White decorative X & O inside banner ends
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(32, headerY + 13);
  ctx.lineTo(50, headerY + 31);
  ctx.moveTo(50, headerY + 13);
  ctx.lineTo(32, headerY + 31);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width - 41, headerY + 22, 9.5, 0, Math.PI * 2);
  ctx.stroke();

  // Generous centered single 3x3 grid
  const scoreH = 54;
  const availH = height - (headerY + headerH) - scoreH - 42;
  const gridSize = Math.max(150, Math.min(222, Math.floor(availH)));
  const gridX = Math.floor((width - gridSize) / 2);
  const gridY = Math.floor(headerY + headerH + 14 + (availH - gridSize) / 2);
  const third = gridSize / 3;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gridX + third, gridY);
  ctx.lineTo(gridX + third, gridY + gridSize);
  ctx.moveTo(gridX + third * 2, gridY);
  ctx.lineTo(gridX + third * 2, gridY + gridSize);
  ctx.moveTo(gridX, gridY + third);
  ctx.lineTo(gridX + gridSize, gridY + third);
  ctx.moveTo(gridX, gridY + third * 2);
  ctx.lineTo(gridX + gridSize, gridY + third * 2);
  ctx.stroke();

  // Compact X / O winner tally bar at bottom
  const scoreY = height - scoreH - 20;
  const scoreX = 24;
  const scoreW = width - 48;

  traceRoundRect(scoreX, scoreY, scoreW, scoreH, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width / 2, scoreY);
  ctx.lineTo(width / 2, scoreY + scoreH);
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.font = `800 20px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('X :', scoreX + 18, scoreY + scoreH / 2 + 1);
  ctx.fillText('O :', width / 2 + 18, scoreY + scoreH / 2 + 1);

  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(scoreX + 68 + i * 28, scoreY + scoreH / 2, 9, 0, Math.PI * 2);
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2 + 68 + i * 28, scoreY + scoreH / 2, 9, 0, Math.PI * 2);
    ctx.stroke();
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
    getSettings,
    onStateChange,
    fitPaper,
  } = ctx;

  // Frozen activity state — preserved across mode switches, Preview, Back, and Print!
  // Only changes on explicit user taps.
  let activeTab = 'maze'; // 'maze' | 'tictactoe' | 'finish-it' | 'dots'
  let activityType = 'maze'; // 'maze' | 'tictactoe' | 'finish-it' | 'dots' | 'symmetry'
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

  function scrollActiveChipIntoView(railEl) {
    const active =
      railEl?.querySelector('[data-role="variant"][aria-pressed="true"]') ||
      railEl?.querySelector('[aria-pressed="true"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  // --- Shuffle Handler (Explicit User Action Only) ---

  function handleShuffle() {
    playPop();

    if (activityType === 'maze') {
      seed = generateSeed(seed);
      const count = getActivityMeta('maze').variants?.length || 4;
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

    renderTray();
    renderStage();
  }

  // --- Tray Rendering (3 Rows) ---

  function createChip({ label, ariaLabel, pressed, role, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn chip';
    if (role) btn.dataset.role = role;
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

  function renderTray() {
    if (!trayEl || !mounted) return;
    trayEl.innerHTML = '';

    // --- Row 1: 4 Equal Icon Tabs (Maze, X/O, Finish, Dots) ---
    const tabRow = document.createElement('div');
    tabRow.className = 'tray__row';
    tabRow.setAttribute('role', 'tablist');
    tabRow.setAttribute('aria-label', 'Activity type');

    for (const tab of PLAY_TABS) {
      const isSelected = activeTab === tab.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn play-tab';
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
        renderTray();
        renderStage();
      });

      tabRow.appendChild(btn);
    }
    trayEl.appendChild(tabRow);

    // --- Row 2: Contextual Difficulty / Variant Pills ---
    const subRow = document.createElement('div');
    subRow.className = 'tray__row rail';
    subRow.setAttribute('role', 'group');

    if (activeTab === 'maze') {
      subRow.setAttribute('aria-label', 'Maze difficulty');
      for (const diff of MAZE_DIFFICULTIES) {
        subRow.appendChild(
          createChip({
            label: diff.label,
            ariaLabel: diff.ariaLabel,
            pressed: difficulty === diff.id,
            onClick: () => {
              if (difficulty === diff.id) return;
              playPop();
              difficulty = diff.id;
              renderTray();
              renderStage();
            },
          })
        );
      }
    } else if (activeTab === 'tictactoe') {
      subRow.setAttribute('aria-label', 'Tic-Tac-Toe layout');
      const xoOptions = [
        { id: '1grid', label: '1 Grid', ariaLabel: '1 compact grid' },
        { id: '2grid', label: '2 Grids', ariaLabel: '2 stacked grids' },
        { id: 'champ', label: 'Championship', ariaLabel: '2 grids championship tally' },
      ];
      for (const opt of xoOptions) {
        subRow.appendChild(
          createChip({
            label: opt.label,
            ariaLabel: opt.ariaLabel,
            pressed: tictactoeMode === opt.id,
            onClick: () => {
              if (tictactoeMode === opt.id) return;
              playPop();
              tictactoeMode = opt.id;
              variantByType.tictactoe = opt.id === 'champ' ? 1 : 0;
              renderTray();
              renderStage();
            },
          })
        );
      }
    } else if (activeTab === 'finish-it') {
      subRow.setAttribute('aria-label', 'Finish It drawing prompt');
      const metaVariants = getActivityMeta('finish-it').variants || FINISH_SHORT_LABELS;
      const count = Math.min(FINISH_SHORT_LABELS.length, metaVariants.length);

      for (let i = 0; i < count; i++) {
        subRow.appendChild(
          createChip({
            label: FINISH_SHORT_LABELS[i],
            ariaLabel: metaVariants[i] || FINISH_SHORT_LABELS[i],
            pressed: variantByType['finish-it'] === i,
            onClick: () => {
              if (variantByType['finish-it'] === i) return;
              playPop();
              variantByType['finish-it'] = i;
              renderTray();
              renderStage();
            },
          })
        );
      }
    } else if (activeTab === 'dots') {
      subRow.setAttribute('aria-label', 'Dot-to-Dot and Mirror Grid options');

      // Sub-mode selector: Dot-to-Dot vs Mirror Grid
      subRow.appendChild(
        createChip({
          label: 'Dot-to-Dot',
          ariaLabel: 'Dot-to-Dot puzzles',
          pressed: dotsSubMode === 'dots',
          onClick: () => {
            if (dotsSubMode === 'dots') return;
            playPop();
            dotsSubMode = 'dots';
            activityType = 'dots';
            renderTray();
            renderStage();
          },
        })
      );

      subRow.appendChild(
        createChip({
          label: 'Mirror Grid',
          ariaLabel: 'Mirror draw symmetry grid',
          pressed: dotsSubMode === 'symmetry',
          onClick: () => {
            if (dotsSubMode === 'symmetry') return;
            playPop();
            dotsSubMode = 'symmetry';
            activityType = 'symmetry';
            renderTray();
            renderStage();
          },
        })
      );

      // Shape variant pills for whichever sub-mode is active
      if (dotsSubMode === 'dots') {
        const metaVariants = getActivityMeta('dots').variants || DOTS_SHORT_LABELS;
        const count = Math.min(DOTS_SHORT_LABELS.length, metaVariants.length);
        for (let i = 0; i < count; i++) {
          subRow.appendChild(
            createChip({
              label: DOTS_SHORT_LABELS[i],
              ariaLabel: `Dot-to-Dot ${metaVariants[i] || DOTS_SHORT_LABELS[i]}`,
              pressed: variantByType.dots === i,
              role: 'variant',
              onClick: () => {
                if (variantByType.dots === i) return;
                playPop();
                variantByType.dots = i;
                renderTray();
                renderStage();
              },
            })
          );
        }
      } else {
        const metaVariants = getActivityMeta('symmetry').variants || SYMMETRY_SHORT_LABELS;
        const count = Math.min(SYMMETRY_SHORT_LABELS.length, metaVariants.length);
        for (let i = 0; i < count; i++) {
          subRow.appendChild(
            createChip({
              label: SYMMETRY_SHORT_LABELS[i],
              ariaLabel: `Mirror Grid ${metaVariants[i] || SYMMETRY_SHORT_LABELS[i]}`,
              pressed: variantByType.symmetry === i,
              role: 'variant',
              onClick: () => {
                if (variantByType.symmetry === i) return;
                playPop();
                variantByType.symmetry = i;
                renderTray();
                renderStage();
              },
            })
          );
        }
      }
    }

    trayEl.appendChild(subRow);

    // --- Row 3: Full-Width Mint "Shuffle New One!" Button (Dice Icon + Label) ---
    const shuffleRow = document.createElement('div');
    shuffleRow.className = 'tray__row';

    const shuffleBtn = document.createElement('button');
    shuffleBtn.type = 'button';
    shuffleBtn.className = 'btn btn--shuffle btn--full';
    shuffleBtn.dataset.action = 'shuffle-activity';
    shuffleBtn.innerHTML =
      `<span class="btn__face">${icon('play', 26)}<span>Shuffle New One!</span></span>`;
    shuffleBtn.addEventListener('click', handleShuffle);

    shuffleRow.appendChild(shuffleBtn);
    trayEl.appendChild(shuffleRow);

    // Keep active variant pill visible inside scrollable rail
    requestAnimationFrame(() => scrollActiveChipIntoView(subRow));
  }

  // --- Public Mode Contract ---

  function mount() {
    mounted = true;
    if (overlayEl) overlayEl.innerHTML = '';
    renderTray();
    renderStage();
    // Re-render once with the same frozen seed when local fonts finish loading
    document.fonts?.ready?.then(() => {
      if (mounted) renderStage();
    }).catch(() => {});
  }

  function unmount() {
    mounted = false;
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
