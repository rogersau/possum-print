/**
 * Possum Print — Procedural B&W Printable Activity Generators
 *
 * Generates crisp 384px-wide pure black-and-white (#000000 on #ffffff)
 * printable mini activities optimized for 203 dpi thermal paper:
 *  1. maze      — Seeded randomized DFS spanning-tree mazes (100% solvable!)
 *  2. tictactoe — Dual stacked 3x3 Tic-Tac-Toe grids + X/O score tally
 *  3. finish-it — 8 hilarious half-drawn creative drawing prompts
 *  4. dots      — 6 numbered dot-to-dot puzzles with outward number placement
 *  5. symmetry  — 4 mirror-draw half-designs with crisp dotted thermal guide grid
 */

export const ACTIVITY_TYPES = [
  {
    id: 'maze',
    label: 'Maze',
    emoji: '🌀',
    hasDifficulty: true,
    variants: [
      'Possum → Apple',
      'Rocket → Star',
      'Mouse → Cheese',
      'Dino → Egg',
    ],
  },
  {
    id: 'tictactoe',
    label: 'Tic-Tac-Toe',
    emoji: '⭕',
    hasDifficulty: false,
    variants: ['Double Game', 'Mini Championship'],
  },
  {
    id: 'finish-it',
    label: 'Finish It!',
    emoji: '✏️',
    hasDifficulty: false,
    variants: [
      'Silly Monster',
      'Dino Hat',
      'Treasure Chest',
      'Super Robot',
      'Rocket Pilot',
      'Possum Snack',
      'Crazy Pizza',
      'Hero Shield',
    ],
  },
  {
    id: 'dots',
    label: 'Dot-to-Dot',
    emoji: '🔢',
    hasDifficulty: false,
    variants: [
      'Star (1–10)',
      'Rocket (1–14)',
      'House (1–11)',
      'Crown (1–11)',
      'Fish (1–14)',
      'Boat (1–12)',
    ],
  },
  {
    id: 'symmetry',
    label: 'Mirror Draw',
    emoji: '🦋',
    hasDifficulty: false,
    variants: ['Butterfly', 'Robot', 'Castle', 'Friendly Bug'],
  },
];

const CANVAS_WIDTH = 384;
const FONT_DISPLAY = '"Fredoka", "Nunito", system-ui, sans-serif';
const FONT_BODY = '"Nunito", system-ui, sans-serif';

// ============================================================================
// Deterministic Seeded PRNG (Mulberry32)
// ============================================================================

function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 1;
  }
  const str = String(seed ?? 'possum');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function createRng(seed) {
  let a = normalizeSeed(seed);
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// Shared Canvas Primitives
// ============================================================================

function traceRoundRect(ctx, x, y, w, h, r) {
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
}

function drawStarIcon(ctx, cx, cy, outerR, innerR, fill = '#ffffff', lineWidth = 3) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lineWidth > 0) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawSparkle(ctx, cx, cy, r, lineWidth = 2.5) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  ctx.restore();
}

function drawHeaderBanner(ctx, text, y = 14, h = 44, fontSize = 21) {
  ctx.save();
  traceRoundRect(ctx, 14, y, CANVAS_WIDTH - 28, h, 12);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${fontSize}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, CANVAS_WIDTH / 2, y + h / 2 + 1);
  ctx.restore();
}

function drawWrappedText(ctx, text, cx, cy, maxWidth, lineHeight, font) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const startY = cy - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });
  ctx.restore();
}

function drawOuterPageFrame(ctx, w, h) {
  ctx.save();
  traceRoundRect(ctx, 10, 10, w - 20, h - 20, 14);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 1. MAZE GENERATOR (Seeded Randomized DFS Spanning Tree — 100% Solvable!)
// ============================================================================

const MAZE_DIFFICULTY_SIZES = {
  easy: { cols: 7, rows: 7, label: 'EASY', wallWidth: 5 },
  medium: { cols: 11, rows: 11, label: 'MEDIUM', wallWidth: 4.2 },
  hard: { cols: 15, rows: 15, label: 'HARD', wallWidth: 3.4 },
};

const MAZE_THEMES = [
  { title: 'HELP THE POSSUM!', startIcon: 'possum', goalIcon: 'apple' },
  { title: 'FLY TO THE STAR!', startIcon: 'rocket', goalIcon: 'star' },
  { title: 'FIND THE CHEESE!', startIcon: 'mouse', goalIcon: 'cheese' },
  { title: 'FIND THE EGG!', startIcon: 'dino', goalIcon: 'egg' },
];

/**
 * Generate a perfect spanning-tree maze using iterative randomized DFS.
 * Every cell has walls { top, right, bottom, left }.
 */
function generateMazeGrid(cols, rows, seed) {
  const rng = createRng(seed);
  const grid = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      top: true,
      right: true,
      bottom: true,
      left: true,
      visited: false,
    }))
  );

  const dirs = [
    { dr: -1, dc: 0, wall: 'top', opp: 'bottom' },
    { dr: 0, dc: 1, wall: 'right', opp: 'left' },
    { dr: 1, dc: 0, wall: 'bottom', opp: 'top' },
    { dr: 0, dc: -1, wall: 'left', opp: 'right' },
  ];

  const stack = [[0, 0]];
  grid[0][0].visited = true;

  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1];
    const neighbors = [];

    for (const d of dirs) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].visited) {
        neighbors.push({ nr, nc, wall: d.wall, opp: d.opp });
      }
    }

    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }

    const pick = neighbors[Math.floor(rng() * neighbors.length)];
    grid[r][c][pick.wall] = false;
    grid[pick.nr][pick.nc][pick.opp] = false;
    grid[pick.nr][pick.nc].visited = true;
    stack.push([pick.nr, pick.nc]);
  }

  // Open top-left entrance and bottom-right exit
  grid[0][0].top = false;
  grid[rows - 1][cols - 1].bottom = false;

  return grid;
}

function drawMiniMazeIcon(ctx, kind, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'possum': {
      // Cute mini possum head
      ctx.beginPath();
      ctx.ellipse(-r * 0.65, -r * 0.62, r * 0.34, r * 0.42, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.65, -r * 0.62, r * 0.34, r * 0.42, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0.05 * r, r * 0.85, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.08, r * 0.14, 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.08, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'apple': {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6);
      ctx.bezierCurveTo(r * 0.75, -r * 0.9, r * 1.05, r * 0.2, r * 0.4, r * 0.82);
      ctx.quadraticCurveTo(0, r * 0.95, -r * 0.4, r * 0.82);
      ctx.bezierCurveTo(-r * 1.05, r * 0.2, -r * 0.75, -r * 0.9, 0, -r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stem + leaf
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.05, r * 0.3, -r * 1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.42, -r * 0.82, r * 0.28, r * 0.14, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'rocket': {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.65, -r * 0.3, r * 0.48, r * 0.65);
      ctx.lineTo(-r * 0.48, r * 0.65);
      ctx.quadraticCurveTo(-r * 0.65, -r * 0.3, 0, -r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Fins
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, r * 0.25);
      ctx.lineTo(-r * 0.88, r * 0.75);
      ctx.lineTo(-r * 0.44, r * 0.62);
      ctx.moveTo(r * 0.48, r * 0.25);
      ctx.lineTo(r * 0.88, r * 0.75);
      ctx.lineTo(r * 0.44, r * 0.62);
      ctx.stroke();
      // Window
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'star': {
      drawStarIcon(ctx, 0, 0, r, r * 0.46, '#ffffff', 3);
      break;
    }
    case 'mouse': {
      // Big round mouse ears
      ctx.beginPath();
      ctx.arc(-r * 0.62, -r * 0.55, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.62, -r * 0.55, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointy face
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.15);
      ctx.quadraticCurveTo(0, -r * 0.65, r * 0.72, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.5, r * 0.75, 0, r * 0.88);
      ctx.quadraticCurveTo(-r * 0.5, r * 0.75, -r * 0.72, -r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-r * 0.26, -r * 0.05, r * 0.12, 0, Math.PI * 2);
      ctx.arc(r * 0.26, -r * 0.05, r * 0.12, 0, Math.PI * 2);
      ctx.arc(0, r * 0.78, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cheese': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, r * 0.65);
      ctx.lineTo(r * 0.88, r * 0.65);
      ctx.lineTo(r * 0.88, -r * 0.15);
      ctx.lineTo(-r * 0.35, -r * 0.78);
      ctx.lineTo(-r * 0.88, -r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -r * 0.1);
      ctx.lineTo(r * 0.88, -r * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.25, r * 0.26, r * 0.18, 0, Math.PI * 2);
      ctx.arc(r * 0.35, r * 0.34, r * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'dino': {
      ctx.beginPath();
      ctx.arc(-r * 0.1, 0, r * 0.72, Math.PI * 0.2, Math.PI * 1.85);
      ctx.lineTo(r * 0.85, -r * 0.22);
      ctx.quadraticCurveTo(r * 0.92, r * 0.4, r * 0.22, r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(r * 0.12, -r * 0.24, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.28, r * 0.16);
      ctx.lineTo(r * 0.78, r * 0.12);
      ctx.stroke();
      break;
    }
    case 'egg': {
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.68, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute crack zigzag & spot
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.04);
      ctx.lineTo(-r * 0.2, -r * 0.24);
      ctx.lineTo(r * 0.12, r * 0.04);
      ctx.lineTo(r * 0.64, -r * 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.15, r * 0.42, r * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  ctx.restore();
}

function drawDownArrow(ctx, cx, yTop, yBot) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, yTop);
  ctx.lineTo(cx, yBot - 5);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, yBot);
  ctx.lineTo(cx - 7, yBot - 10);
  ctx.lineTo(cx + 7, yBot - 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderMaze(ctx, width, height, { difficulty, variant, seed }) {
  const cfg = MAZE_DIFFICULTY_SIZES[difficulty] || MAZE_DIFFICULTY_SIZES.medium;
  const theme = MAZE_THEMES[((variant % MAZE_THEMES.length) + MAZE_THEMES.length) % MAZE_THEMES.length];
  const grid = generateMazeGrid(cfg.cols, cfg.rows, seed);

  // Header bar + difficulty badge
  const headerY = 12;
  const headerH = 42;
  drawHeaderBanner(ctx, theme.title, headerY, headerH, 19);

  // Difficulty pill just below header on right
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LEVEL: ${cfg.label}`, width - 20, headerY + headerH + 22);
  ctx.restore();

  // Compute generous square maze area that respects height cleanly
  const topZoneH = headerY + headerH + 56;
  const botZoneH = 62;
  const maxMazeSize = Math.min(width - 36, height - topZoneH - botZoneH);
  const cellSize = Math.floor(maxMazeSize / cfg.cols);
  const mazeW = cellSize * cfg.cols;
  const mazeH = cellSize * cfg.rows;
  const offsetX = Math.floor((width - mazeW) / 2);
  const offsetY = Math.floor(topZoneH + (height - topZoneH - botZoneH - mazeH) / 2);

  // START icon + arrow aligned directly over entrance cell (0, 0)
  const startCenterX = offsetX + cellSize * 0.5;
  const startIconX = Math.max(40, startCenterX);
  drawMiniMazeIcon(ctx, theme.startIcon, startIconX, offsetY - 36, 17);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', startIconX + 24, offsetY - 36);
  ctx.restore();
  drawDownArrow(ctx, startCenterX, offsetY - 17, offsetY - 3);

  // Draw crisp maze walls
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = cfg.wallWidth;
  ctx.lineCap = 'square';
  ctx.beginPath();

  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      const cell = grid[r][c];
      const x = offsetX + c * cellSize;
      const y = offsetY + r * cellSize;

      if (cell.top) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cellSize, y);
      }
      if (cell.left) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cellSize);
      }
      // Always draw right/bottom outer boundary walls (except exit)
      if (c === cfg.cols - 1 && cell.right) {
        ctx.moveTo(x + cellSize, y);
        ctx.lineTo(x + cellSize, y + cellSize);
      }
      if (r === cfg.rows - 1 && cell.bottom) {
        ctx.moveTo(x, y + cellSize);
        ctx.lineTo(x + cellSize, y + cellSize);
      }
    }
  }
  ctx.stroke();
  ctx.restore();

  // Exit arrow + GOAL icon aligned cleanly below bottom-right cell
  const endCenterX = offsetX + (cfg.cols - 0.5) * cellSize;
  const goalIconX = Math.min(width - 42, endCenterX);
  drawDownArrow(ctx, endCenterX, offsetY + mazeH + 3, offsetY + mazeH + 17);
  drawMiniMazeIcon(ctx, theme.goalIcon, goalIconX, offsetY + mazeH + 38, 17);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', goalIconX - 24, offsetY + mazeH + 38);
  ctx.restore();

  return theme.title;
}

// ============================================================================
// 2. TIC-TAC-TOE SHEET (Header + 2 Stacked 3x3 Grids + X/O Score Tally)
// ============================================================================

function drawTicTacToeGrid(ctx, cx, topY, size, gameLabel) {
  const x0 = cx - size / 2;
  const third = size / 3;

  ctx.save();
  // Subtle crisp game number pill to left of grid if space allows
  if (x0 > 58) {
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gameLabel, x0 / 2 + 6, topY + size / 2);
  }

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Vertical lines
  ctx.moveTo(x0 + third, topY);
  ctx.lineTo(x0 + third, topY + size);
  ctx.moveTo(x0 + third * 2, topY);
  ctx.lineTo(x0 + third * 2, topY + size);
  // Horizontal lines
  ctx.moveTo(x0, topY + third);
  ctx.lineTo(x0 + size, topY + third);
  ctx.moveTo(x0, topY + third * 2);
  ctx.lineTo(x0 + size, topY + third * 2);
  ctx.stroke();
  ctx.restore();
}

function renderTicTacToe(ctx, width, height, { variant }) {
  drawOuterPageFrame(ctx, width, height);

  // Header banner
  const headerY = 20;
  const headerH = 44;
  drawHeaderBanner(ctx, 'TIC-TAC-TOE', headerY, headerH, 23);

  // Cute decorative X & O inside banner ends
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  // Left X
  ctx.beginPath();
  ctx.moveTo(32, headerY + 13);
  ctx.lineTo(50, headerY + 31);
  ctx.moveTo(50, headerY + 13);
  ctx.lineTo(32, headerY + 31);
  ctx.stroke();
  // Right O
  ctx.beginPath();
  ctx.arc(width - 41, headerY + 22, 9.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Compute responsive grid sizes so 2 generous 3x3 grids + score tally always fit
  const scoreBoxH = 66;
  const availH = height - (headerY + headerH) - scoreBoxH - 44;
  const gridSize = Math.max(114, Math.min(186, Math.floor((availH - 28) / 2)));
  const gap = Math.max(18, Math.floor((availH - gridSize * 2) / 3));

  const grid1Y = headerY + headerH + gap + 4;
  const grid2Y = grid1Y + gridSize + gap + 8;

  drawTicTacToeGrid(ctx, width / 2, grid1Y, gridSize, 'GAME 1');

  // Crisp dashed divider between the two stacked games
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 7]);
  const divY = grid1Y + gridSize + (grid2Y - (grid1Y + gridSize)) / 2;
  ctx.beginPath();
  ctx.moveTo(38, divY);
  ctx.lineTo(width - 38, divY);
  ctx.stroke();
  ctx.restore();

  drawTicTacToeGrid(ctx, width / 2, grid2Y, gridSize, 'GAME 2');

  // Score tally box at bottom
  const scoreY = height - scoreBoxH - 22;
  const scoreW = width - 48;
  const scoreX = 24;

  ctx.save();
  traceRoundRect(ctx, scoreX, scoreY, scoreW, scoreBoxH, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top label strip inside score box
  ctx.beginPath();
  ctx.moveTo(scoreX, scoreY + 24);
  ctx.lineTo(scoreX + scoreW, scoreY + 24);
  ctx.moveTo(width / 2, scoreY + 24);
  ctx.lineTo(width / 2, scoreY + scoreBoxH);
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(variant % 2 === 1 ? 'CHAMPIONSHIP SCORE' : 'SCORE TALLY', width / 2, scoreY + 13);

  ctx.font = `800 20px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.fillText('X :', scoreX + 18, scoreY + 46);
  ctx.fillText('O :', width / 2 + 18, scoreY + 46);

  // Small tally check circles
  const drawCircles = (startX) => {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(startX + i * 28, scoreY + 45, 9, 0, Math.PI * 2);
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }
  };
  drawCircles(scoreX + 68);
  drawCircles(width / 2 + 68);
  ctx.restore();

  return 'TIC-TAC-TOE';
}

// ============================================================================
// 3. FINISH-THE-DRAWING PROMPTS (8 Creative Half-Drawn Prompts)
// ============================================================================

const FINISH_IT_PROMPTS = [
  {
    title: 'GIVE THIS MONSTER A SILLY FACE!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Curved horns
      ctx.beginPath();
      ctx.moveTo(114, 152);
      ctx.bezierCurveTo(84, 114, 102, 88, 124, 102);
      ctx.quadraticCurveTo(136, 114, 144, 138);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(270, 152);
      ctx.bezierCurveTo(300, 114, 282, 88, 260, 102);
      ctx.quadraticCurveTo(248, 114, 240, 138);
      ctx.fill();
      ctx.stroke();

      // Waving goofy arms
      ctx.beginPath();
      ctx.moveTo(76, 268);
      ctx.bezierCurveTo(34, 250, 28, 210, 48, 194);
      ctx.moveTo(38, 192);
      ctx.lineTo(54, 206);
      ctx.moveTo(308, 268);
      ctx.bezierCurveTo(350, 250, 356, 210, 336, 194);
      ctx.moveTo(346, 192);
      ctx.lineTo(330, 206);
      ctx.stroke();

      // Sturdy clawed legs
      ctx.beginPath();
      ctx.moveTo(136, 396);
      ctx.lineTo(136, 444);
      ctx.lineTo(108, 444);
      ctx.moveTo(136, 444);
      ctx.lineTo(158, 444);
      ctx.moveTo(248, 396);
      ctx.lineTo(248, 444);
      ctx.lineTo(226, 444);
      ctx.moveTo(248, 444);
      ctx.lineTo(276, 444);
      ctx.stroke();

      // Big fuzzy monster silhouette with giant BLANK center face!
      ctx.beginPath();
      ctx.moveTo(90, 178);
      ctx.lineTo(78, 158);
      ctx.lineTo(106, 154);
      ctx.lineTo(118, 132);
      ctx.lineTo(148, 140);
      ctx.lineTo(172, 118);
      ctx.lineTo(192, 136);
      ctx.lineTo(212, 118);
      ctx.lineTo(236, 140);
      ctx.lineTo(266, 132);
      ctx.lineTo(278, 154);
      ctx.lineTo(306, 158);
      ctx.lineTo(294, 178);
      ctx.bezierCurveTo(324, 232, 322, 344, 282, 386);
      ctx.quadraticCurveTo(192, 424, 102, 386);
      ctx.bezierCurveTo(62, 344, 60, 232, 90, 178);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    },
  },
  {
    title: 'DRAW A HAT ON THIS DINO!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Sparkles & subtle arrows hinting at big empty hat space above dino!
      drawSparkle(ctx, 76, 156, 11);
      drawSparkle(ctx, 308, 156, 11);
      drawSparkle(ctx, 192, 118, 9);

      // Cute dino neck & smiling head peeking up from bottom third
      ctx.beginPath();
      ctx.moveTo(94, 466);
      ctx.bezierCurveTo(92, 404, 100, 340, 118, 308);
      ctx.bezierCurveTo(132, 282, 174, 272, 226, 278);
      ctx.bezierCurveTo(284, 284, 316, 310, 312, 348);
      ctx.bezierCurveTo(308, 382, 266, 396, 214, 392);
      ctx.bezierCurveTo(212, 420, 218, 444, 226, 466);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Back spines along neck
      ctx.beginPath();
      ctx.moveTo(110, 336);
      ctx.lineTo(86, 340);
      ctx.lineTo(104, 360);
      ctx.moveTo(102, 376);
      ctx.lineTo(78, 382);
      ctx.lineTo(96, 400);
      ctx.moveTo(96, 416);
      ctx.lineTo(74, 424);
      ctx.lineTo(94, 440);
      ctx.stroke();

      // Friendly eye, nostril & big smile
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(204, 318, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(201, 314.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(286, 316, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(222, 358);
      ctx.quadraticCurveTo(268, 372, 306, 348);
      ctx.stroke();

      // Cute spots on neck
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(146, 404, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(174, 434, 8, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  {
    title: "WHAT'S IN THE TREASURE CHEST?",
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Sparkles framing empty treasure burst area above
      drawSparkle(ctx, 64, 152, 12);
      drawSparkle(ctx, 322, 148, 12);
      drawSparkle(ctx, 192, 120, 10);
      drawSparkle(ctx, 118, 186, 8);
      drawSparkle(ctx, 272, 184, 8);

      // Open arched treasure chest lid tilted back behind rim
      ctx.beginPath();
      ctx.moveTo(54, 322);
      ctx.lineTo(74, 248);
      ctx.quadraticCurveTo(192, 224, 310, 248);
      ctx.lineTo(330, 322);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lid inner rim shadow depth (hollow opening for treasure!)
      ctx.beginPath();
      ctx.moveTo(64, 322);
      ctx.lineTo(84, 268);
      ctx.quadraticCurveTo(192, 250, 300, 268);
      ctx.lineTo(320, 322);
      ctx.stroke();

      // Main sturdy wooden chest bottom box
      ctx.beginPath();
      ctx.rect(54, 322, 276, 134);
      ctx.fill();
      ctx.stroke();

      // Plank lines & vertical iron straps
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(54, 366);
      ctx.lineTo(330, 366);
      ctx.moveTo(54, 410);
      ctx.lineTo(330, 410);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.fillRect(92, 322, 26, 134);
      ctx.strokeRect(92, 322, 26, 134);
      ctx.fillRect(266, 322, 26, 134);
      ctx.strokeRect(266, 322, 26, 134);

      // Center padlock clasp
      traceRoundRect(ctx, 168, 310, 48, 52, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(192, 332, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(192, 334);
      ctx.lineTo(187, 350);
      ctx.lineTo(197, 350);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    title: 'DESIGN A SUPER ROBOT!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Antenna
      ctx.beginPath();
      ctx.moveTo(192, 132);
      ctx.lineTo(192, 108);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(192, 102, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cute retro robot head
      traceRoundRect(ctx, 130, 132, 124, 68, 16);
      ctx.fill();
      ctx.stroke();
      // Ear bolts
      ctx.fillRect(114, 154, 16, 24);
      ctx.strokeRect(114, 154, 16, 24);
      ctx.fillRect(254, 154, 16, 24);
      ctx.strokeRect(254, 154, 16, 24);
      // Eyes & happy smile
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(166, 160, 8, 0, Math.PI * 2);
      ctx.arc(218, 160, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(192, 174, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Mechanical arms with claws
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(78, 250);
      ctx.lineTo(42, 250);
      ctx.lineTo(42, 304);
      ctx.moveTo(28, 322);
      ctx.arc(42, 322, 14, Math.PI, 0, false);
      ctx.moveTo(306, 250);
      ctx.lineTo(342, 250);
      ctx.lineTo(342, 304);
      ctx.moveTo(328, 322);
      ctx.arc(342, 322, 14, Math.PI, 0, false);
      ctx.stroke();

      // Sturdy legs & boots
      ctx.fillRect(118, 396, 38, 44);
      ctx.strokeRect(118, 396, 38, 44);
      ctx.fillRect(228, 396, 38, 44);
      ctx.strokeRect(228, 396, 38, 44);
      traceRoundRect(ctx, 102, 434, 62, 26, 10);
      ctx.fill();
      ctx.stroke();
      traceRoundRect(ctx, 220, 434, 62, 26, 10);
      ctx.fill();
      ctx.stroke();

      // Giant BLANK TV-screen torso with 4 corner screws!
      traceRoundRect(ctx, 78, 212, 228, 188, 22);
      ctx.fill();
      ctx.stroke();

      traceRoundRect(ctx, 96, 230, 192, 152, 14);
      ctx.lineWidth = 4;
      ctx.stroke();

      // Corner screws
      ctx.fillStyle = '#000000';
      for (const [sx, sy] of [
        [88, 222],
        [296, 222],
        [88, 390],
        [296, 390],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  {
    title: 'WHO IS FLYING THE ROCKET?',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Space stars around rocket
      drawStarIcon(ctx, 64, 158, 14, 6, '#ffffff', 3.5);
      drawStarIcon(ctx, 322, 174, 12, 5, '#ffffff', 3.5);
      drawSparkle(ctx, 56, 266, 9);
      drawSparkle(ctx, 330, 290, 9);

      // Exhaust flames at bottom
      ctx.beginPath();
      ctx.moveTo(148, 410);
      ctx.quadraticCurveTo(136, 448, 192, 468);
      ctx.quadraticCurveTo(248, 448, 236, 410);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Swept rocket fins
      ctx.beginPath();
      ctx.moveTo(116, 314);
      ctx.quadraticCurveTo(60, 344, 58, 418);
      ctx.lineTo(128, 390);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(268, 314);
      ctx.quadraticCurveTo(324, 344, 326, 418);
      ctx.lineTo(256, 390);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Big chunky rocket hull
      ctx.beginPath();
      ctx.moveTo(192, 102);
      ctx.bezierCurveTo(270, 154, 292, 268, 266, 404);
      ctx.lineTo(118, 404);
      ctx.bezierCurveTo(92, 268, 114, 154, 192, 102);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Nose stripe
      ctx.beginPath();
      ctx.moveTo(134, 176);
      ctx.quadraticCurveTo(192, 192, 250, 176);
      ctx.stroke();

      // Engine nozzle bar
      traceRoundRect(ctx, 134, 396, 116, 20, 6);
      ctx.fill();
      ctx.stroke();

      // GIANT BLANK circular porthole window for pilot portrait!
      ctx.beginPath();
      ctx.arc(192, 286, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(192, 286, 66, 0, Math.PI * 2);
      ctx.stroke();

      // Rivet dots around porthole ring
      ctx.fillStyle = '#000000';
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        ctx.beginPath();
        ctx.arc(192 + Math.cos(a) * 72, 286 + Math.sin(a) * 72, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  {
    title: 'GIVE THE POSSUM A SNACK!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Cute possum peeking eagerly on the left!
      // Ears
      ctx.beginPath();
      ctx.ellipse(66, 150, 20, 26, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(142, 150, 20, 26, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Body behind table
      ctx.beginPath();
      ctx.ellipse(104, 288, 56, 62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.ellipse(104, 198, 54, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sparkly eyes looking happily toward plate!
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(88, 194, 7.5, 0, Math.PI * 2);
      ctx.arc(124, 194, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(86, 191.5, 2.5, 0, Math.PI * 2);
      ctx.arc(122, 191.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Nose & excited open smile
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(106, 208, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(106, 218, 12, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();

      // Table horizon line
      ctx.beginPath();
      ctx.moveTo(22, 320);
      ctx.lineTo(362, 320);
      ctx.stroke();

      // Outstretched little possum paws resting eagerly on table edge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(80, 318, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(134, 318, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Big generous BLANK dinner plate on table!
      ctx.beginPath();
      ctx.ellipse(214, 396, 126, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(214, 396, 98, 38, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Fork on left & spoon on right of plate
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(56, 356);
      ctx.lineTo(56, 444);
      ctx.moveTo(46, 356);
      ctx.lineTo(46, 382);
      ctx.lineTo(66, 382);
      ctx.lineTo(66, 356);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(352, 384);
      ctx.lineTo(352, 444);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(352, 366, 10, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    },
  },
  {
    title: 'MAKE A CRAZY PIZZA!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const cx = 192;
      const cy = 290;
      const outerR = 144;
      const innerR = 118;

      // Chunky outer puffy pizza crust
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner crust rim line
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();

      // Cute crust blister marks around crust ring
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + 0.2;
        const bx = cx + Math.cos(a) * ((outerR + innerR) / 2);
        const by = cy + Math.sin(a) * ((outerR + innerR) / 2);
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Faint subtle slice marks along very edge (leaves middle completely clean!)
      ctx.setLineDash([5, 8]);
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI * i) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * (innerR - 18), cy + Math.sin(a) * (innerR - 18));
        ctx.moveTo(cx - Math.cos(a) * innerR, cy - Math.sin(a) * innerR);
        ctx.lineTo(cx - Math.cos(a) * (innerR - 18), cy - Math.sin(a) * (innerR - 18));
        ctx.stroke();
      }
      ctx.setLineDash([]);
    },
  },
  {
    title: 'DESIGN YOUR HERO SHIELD!',
    draw(ctx) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const traceHeroShield = (inset) => {
        const x0 = 54 + inset;
        const x1 = 330 - inset;
        const topY = 128 + inset;
        const sideEnd = 286 - inset * 0.2;
        const botY = 440 - inset * 1.1;
        ctx.beginPath();
        ctx.moveTo(x0, topY);
        ctx.quadraticCurveTo(192, topY - 22, x1, topY);
        ctx.lineTo(x1, sideEnd);
        ctx.bezierCurveTo(x1, 368, 260, 412, 192, botY);
        ctx.bezierCurveTo(124, 412, x0, 368, x0, sideEnd);
        ctx.closePath();
      };

      // Giant blank heraldic shield
      traceHeroShield(0);
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 3.5;
      traceHeroShield(14);
      ctx.stroke();

      // Sparkles flanking shield
      drawSparkle(ctx, 36, 178, 9);
      drawSparkle(ctx, 348, 178, 9);
      drawStarIcon(ctx, 192, 118, 13, 5.5, '#ffffff', 3.5);
    },
  },
];

function renderFinishIt(ctx, width, height, { variant }) {
  const idx = ((variant % FINISH_IT_PROMPTS.length) + FINISH_IT_PROMPTS.length) % FINISH_IT_PROMPTS.length;
  const prompt = FINISH_IT_PROMPTS[idx];

  const designW = 384;
  const designH = 492;

  ctx.save();
  if (height < designH) {
    const scale = height / designH;
    const dx = (width - designW * scale) / 2;
    ctx.translate(dx, 0);
    ctx.scale(scale, scale);
  } else {
    const dy = Math.floor((height - designH) / 2);
    ctx.translate(0, dy);
  }

  // Outer bold frame
  drawOuterPageFrame(ctx, designW, designH);

  // Prompt title banner at top (2 lines supported comfortably)
  traceRoundRect(ctx, 20, 20, designW - 40, 68, 12);
  ctx.fillStyle = '#000000';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  drawWrappedText(
    ctx,
    prompt.title,
    designW / 2,
    55,
    designW - 64,
    24,
    `700 19px ${FONT_DISPLAY}`
  );

  // Prompt half-drawn illustration
  ctx.save();
  prompt.draw(ctx);
  ctx.restore();

  ctx.restore();
  return prompt.title;
}

// ============================================================================
// 4. DOT-TO-DOT PUZZLES (6 Accurate Numbered Shapes with Outward Labels)
// ============================================================================

const DOT_PUZZLES = [
  {
    name: 'STAR',
    // 10-point classic 5-pointed star (clockwise from top apex)
    points: (() => {
      const pts = [];
      const cx = 192;
      const cy = 276;
      const outerR = 134;
      const innerR = 56;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (Math.PI * i) / 5 - Math.PI / 2;
        pts.push([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]);
      }
      return pts;
    })(),
    drawHint(ctx) {
      drawSparkle(ctx, 56, 124, 9);
      drawSparkle(ctx, 328, 124, 9);
      drawSparkle(ctx, 192, 276, 12);
    },
  },
  {
    name: 'ROCKET',
    // 14 crisp points (clockwise from nose tip)
    points: [
      [192, 110], // 1 nose tip
      [234, 162], // 2 right nose shoulder
      [244, 240], // 3 right mid hull
      [244, 304], // 4 right lower hull
      [298, 366], // 5 right fin tip
      [246, 362], // 6 right fin inner
      [226, 404], // 7 right engine
      [192, 434], // 8 flame tip
      [158, 404], // 9 left engine
      [138, 362], // 10 left fin inner
      [86, 366],  // 11 left fin tip
      [140, 304], // 12 left lower hull
      [140, 240], // 13 left mid hull
      [150, 162], // 14 left nose shoulder
    ],
    drawHint(ctx) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(192, 236, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(192, 236, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
  },
  {
    name: 'HOUSE',
    // 11 crisp points (clockwise from left roof eave)
    points: [
      [68, 238],  // 1 left roof eave
      [192, 118], // 2 roof peak
      [244, 168], // 3 chimney base left
      [244, 124], // 4 chimney top left
      [284, 124], // 5 chimney top right
      [284, 206], // 6 chimney base right
      [316, 238], // 7 right roof eave
      [282, 238], // 8 right wall top
      [282, 412], // 9 bottom right
      [102, 412], // 10 bottom left
      [102, 238], // 11 left wall top
    ],
    drawHint(ctx) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      // Cute door & window inside walls
      traceRoundRect(ctx, 164, 326, 56, 84, 10);
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(208, 372, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeRect(126, 266, 36, 36);
      ctx.strokeRect(222, 266, 36, 36);
      ctx.restore();
    },
  },
  {
    name: 'CROWN',
    // 11 crisp points (clockwise from bottom-left base)
    points: [
      [76, 380],  // 1 bottom-left
      [60, 202],  // 2 left outer peak
      [114, 268], // 3 valley 1
      [140, 168], // 4 mid-left peak
      [168, 254], // 5 valley 2
      [192, 134], // 6 center tall peak
      [216, 254], // 7 valley 3
      [244, 168], // 8 mid-right peak
      [270, 268], // 9 valley 4
      [324, 202], // 10 right outer peak
      [308, 380], // 11 bottom-right
    ],
    drawHint(ctx) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3.5;
      // Little crown jewels along base band
      ctx.beginPath();
      ctx.arc(134, 344, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(250, 344, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(192, 328);
      ctx.lineTo(206, 344);
      ctx.lineTo(192, 360);
      ctx.lineTo(178, 344);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    },
  },
  {
    name: 'FISH',
    // 14 crisp points (counter/clockwise around fish facing right)
    points: [
      [328, 276], // 1 nose tip
      [294, 214], // 2 upper head
      [238, 184], // 3 upper back
      [196, 136], // 4 top fin tip
      [162, 190], // 5 rear back
      [114, 236], // 6 upper tail base
      [58, 180],  // 7 top tail tip
      [80, 276],  // 8 tail notch
      [58, 372],  // 9 bottom tail tip
      [114, 316], // 10 lower tail base
      [164, 360], // 11 lower belly
      [228, 372], // 12 mid belly
      [286, 340], // 13 jaw
      [310, 304], // 14 mouth corner
    ],
    drawHint(ctx) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 3.5;
      // Cute fish eye & water bubbles
      ctx.beginPath();
      ctx.arc(272, 254, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(275, 254, 5, 0, Math.PI * 2);
      ctx.fill();
      // Gill curve
      ctx.beginPath();
      ctx.arc(240, 276, 22, -0.7, 0.7);
      ctx.stroke();
      // Bubbles
      ctx.beginPath();
      ctx.arc(334, 182, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(348, 152, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
  },
  {
    name: 'BOAT',
    // 12 crisp sailboat points (clockwise from hull left bow)
    points: [
      [64, 330],  // 1 bow left
      [104, 402], // 2 hull bottom-left
      [280, 402], // 3 hull bottom-right
      [320, 330], // 4 stern right
      [216, 330], // 5 right deck
      [304, 290], // 6 main sail corner
      [264, 198], // 7 main sail curve
      [204, 114], // 8 mast top
      [152, 134], // 9 flag tip
      [184, 162], // 10 mast under flag
      [100, 290], // 11 front sail corner
      [164, 330], // 12 left deck
    ],
    drawHint(ctx) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3.5;
      // Portholes on hull & gentle wave beneath
      ctx.beginPath();
      ctx.arc(146, 368, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(192, 368, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(238, 368, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(52, 434);
      ctx.quadraticCurveTo(88, 422, 124, 434);
      ctx.quadraticCurveTo(160, 446, 196, 434);
      ctx.quadraticCurveTo(232, 422, 268, 434);
      ctx.quadraticCurveTo(304, 446, 334, 434);
      ctx.stroke();
      ctx.restore();
    },
  },
];

/**
 * Compute polygon signed area in canvas Y-down space to determine winding.
 * Positive signed area = clockwise in Y-down coordinates.
 */
function polygonSignedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

/**
 * Compute outward unit offset vector for vertex `i` of a simple polygon
 * so numbered labels sit cleanly outside the shape without colliding with segments.
 */
function computeOutwardNormal(points, i, isClockwise) {
  const n = points.length;
  const prev = points[(i - 1 + n) % n];
  const curr = points[i];
  const next = points[(i + 1) % n];

  const v1x = curr[0] - prev[0];
  const v1y = curr[1] - prev[1];
  const l1 = Math.hypot(v1x, v1y) || 1;
  const u1x = v1x / l1;
  const u1y = v1y / l1;

  const v2x = next[0] - curr[0];
  const v2y = next[1] - curr[1];
  const l2 = Math.hypot(v2x, v2y) || 1;
  const u2x = v2x / l2;
  const u2y = v2y / l2;

  // Outward normal for an edge (ux, uy):
  // In Y-down canvas coords, clockwise polygon's OUTSIDE is to the LEFT = (uy, -ux).
  const sign = isClockwise ? 1 : -1;
  const n1x = sign * u1y;
  const n1y = sign * -u1x;
  const n2x = sign * u2y;
  const n2y = sign * -u2x;

  let bx = n1x + n2x;
  let by = n1y + n2y;
  const bl = Math.hypot(bx, by);
  if (bl < 0.05) {
    return [n1x, n1y];
  }
  bx /= bl;
  by /= bl;
  return [bx, by];
}

function renderDots(ctx, width, height, { variant }) {
  const idx = ((variant % DOT_PUZZLES.length) + DOT_PUZZLES.length) % DOT_PUZZLES.length;
  const puzzle = DOT_PUZZLES[idx];
  const designW = 384;
  const designH = 492;

  ctx.save();
  if (height < designH) {
    const scale = height / designH;
    const dx = (width - designW * scale) / 2;
    ctx.translate(dx, 0);
    ctx.scale(scale, scale);
  } else {
    const dy = Math.floor((height - designH) / 2);
    ctx.translate(0, dy);
  }

  drawOuterPageFrame(ctx, designW, designH);
  drawHeaderBanner(ctx, `DOT-TO-DOT (1–${puzzle.points.length})`, 20, 44, 20);

  // Subtle helper subtitle
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`CONNECT 1 TO ${puzzle.points.length}, THEN BACK TO 1!`, designW / 2, 80);
  ctx.restore();

  // Draw optional cute interior hint art
  if (puzzle.drawHint) {
    puzzle.drawHint(ctx);
  }

  const pts = puzzle.points;
  const isClockwise = polygonSignedArea(pts) > 0;

  // Subtle dashed starter hint from 1 -> 2
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  ctx.lineTo(pts[1][0], pts[1][1]);
  ctx.stroke();
  ctx.restore();

  // Draw dots & outward-positioned crisp bold numbers
  ctx.save();
  ctx.font = `800 16px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];

    // Special ring around dot #1 so kids immediately spot START
    if (i === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Crisp 5px filled black dot
    ctx.beginPath();
    ctx.arc(x, y, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();

    // Outward number offset (clamped inside frame padding)
    const [nx, ny] = computeOutwardNormal(pts, i, isClockwise);
    const dist = i === 0 ? 23 : 20;
    const lx = Math.max(30, Math.min(designW - 30, Math.round(x + nx * dist)));
    const ly = Math.max(100, Math.min(designH - 26, Math.round(y + ny * dist)));

    // Crisp white halo behind number so it never blurs into any nearby detail
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(String(i + 1), lx, ly);
    ctx.fillStyle = '#000000';
    ctx.fillText(String(i + 1), lx, ly);
  }
  ctx.restore();

  ctx.restore();
  return `DOT-TO-DOT: ${puzzle.name}`;
}

// ============================================================================
// 5. SYMMETRY MIRROR DRAW ("FINISH THE OTHER HALF!")
// ============================================================================

const SYMMETRY_DESIGNS = [
  {
    name: 'BUTTERFLY',
    // Grid helper: col in [0..7] left of mirror (0 = mirror line, 7 = far left edge), row in [0..13]
    drawLeft(ctx, gx, gy) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Half head & slender butterfly body along mirror line
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(2.2));
      ctx.bezierCurveTo(gx(1.1), gy(2.2), gx(1.1), gy(3.8), gx(0.5), gy(4));
      ctx.bezierCurveTo(gx(1), gy(5.6), gx(1), gy(9.4), gx(0), gy(11.4));
      ctx.stroke();

      // Curly antenna
      ctx.beginPath();
      ctx.moveTo(gx(0.4), gy(2.3));
      ctx.quadraticCurveTo(gx(1.4), gy(0.8), gx(2.2), gy(1.2));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx(2.3), gy(1.2), 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Cute eye
      ctx.beginPath();
      ctx.arc(gx(0.45), gy(3), 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Big upper butterfly wing
      ctx.beginPath();
      ctx.moveTo(gx(0.8), gy(4.5));
      ctx.bezierCurveTo(gx(3.8), gy(2.2), gx(6.6), gy(3.2), gx(6.2), gy(5.8));
      ctx.bezierCurveTo(gx(6), gy(7.4), gx(3.5), gy(7.8), gx(0.8), gy(7.5));
      ctx.stroke();

      // Decorative circle spot in upper wing
      ctx.beginPath();
      ctx.arc(gx(3.8), gy(5.4), 19, 0, Math.PI * 2);
      ctx.stroke();

      // Rounded lower butterfly wing
      ctx.beginPath();
      ctx.moveTo(gx(0.8), gy(7.5));
      ctx.bezierCurveTo(gx(4.4), gy(7.6), gx(5.6), gy(9.8), gx(4.2), gy(11.4));
      ctx.bezierCurveTo(gx(3), gy(12.4), gx(1.4), gy(11.4), gx(0.6), gy(9.8));
      ctx.stroke();

      // Small spot in lower wing
      ctx.beginPath();
      ctx.arc(gx(3), gy(9.8), 11, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  {
    name: 'ROBOT',
    drawLeft(ctx, gx, gy) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Half antenna on mirror line
      ctx.beginPath();
      ctx.arc(gx(0), gy(1.3), 8, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();

      // Half boxy robot head
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(2));
      ctx.lineTo(gx(3), gy(2));
      ctx.lineTo(gx(3), gy(5));
      ctx.lineTo(gx(0), gy(5));
      ctx.stroke();

      // Side ear bolt
      ctx.strokeRect(gx(3.8), gy(3), gx(3) - gx(3.8), gy(4) - gy(3));

      // Square eye & half mouth
      ctx.strokeRect(gx(2.2), gy(2.7), gx(1.1) - gx(2.2), gy(3.7) - gy(2.7));
      ctx.beginPath();
      ctx.arc(gx(1.65), gy(3.2), 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(4.3));
      ctx.lineTo(gx(1.8), gy(4.3));
      ctx.stroke();

      // Neck + boxy torso
      ctx.beginPath();
      ctx.moveTo(gx(1), gy(5));
      ctx.lineTo(gx(1), gy(5.7));
      ctx.moveTo(gx(0), gy(5.7));
      ctx.lineTo(gx(3.6), gy(5.7));
      ctx.lineTo(gx(3.6), gy(10));
      ctx.lineTo(gx(0), gy(10));
      ctx.stroke();

      // Chest screen half
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(6.6));
      ctx.lineTo(gx(2.4), gy(6.6));
      ctx.lineTo(gx(2.4), gy(8.8));
      ctx.lineTo(gx(0), gy(8.8));
      ctx.stroke();

      // Robot arm + clamp hand
      ctx.beginPath();
      ctx.moveTo(gx(3.6), gy(6.4));
      ctx.lineTo(gx(5.6), gy(6.4));
      ctx.lineTo(gx(5.6), gy(8.8));
      ctx.moveTo(gx(5), gy(9.5));
      ctx.lineTo(gx(5), gy(8.8));
      ctx.lineTo(gx(6.2), gy(8.8));
      ctx.lineTo(gx(6.2), gy(9.5));
      ctx.stroke();

      // Robot leg & boot
      ctx.beginPath();
      ctx.moveTo(gx(1), gy(10));
      ctx.lineTo(gx(1), gy(12.2));
      ctx.lineTo(gx(3.6), gy(12.2));
      ctx.lineTo(gx(3.6), gy(11.4));
      ctx.lineTo(gx(2.4), gy(11.4));
      ctx.lineTo(gx(2.4), gy(10));
      ctx.stroke();
    },
  },
  {
    name: 'CASTLE',
    drawLeft(ctx, gx, gy) {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Central tall spire roof (left slope from mirror peak)
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(1));
      ctx.lineTo(gx(2), gy(3.5));
      ctx.lineTo(gx(0), gy(3.5));
      ctx.moveTo(gx(1.6), gy(3.5));
      ctx.lineTo(gx(1.6), gy(6));
      ctx.stroke();

      // Crenellated curtain wall
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(6));
      ctx.lineTo(gx(1), gy(6));
      ctx.lineTo(gx(1), gy(6.8));
      ctx.lineTo(gx(2.2), gy(6.8));
      ctx.lineTo(gx(2.2), gy(6));
      ctx.lineTo(gx(3.8), gy(6));
      ctx.stroke();

      // Outer side tower + pointed roof + little flag
      ctx.beginPath();
      ctx.moveTo(gx(5), gy(2.2));
      ctx.lineTo(gx(5), gy(3.4));
      ctx.moveTo(gx(5), gy(2.2));
      ctx.lineTo(gx(6.2), gy(2.6));
      ctx.lineTo(gx(5), gy(3));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(gx(5), gy(3.4));
      ctx.lineTo(gx(6.4), gy(5.4));
      ctx.lineTo(gx(3.6), gy(5.4));
      ctx.closePath();
      ctx.stroke();

      // Outer tower walls down to ground
      ctx.beginPath();
      ctx.moveTo(gx(6), gy(5.4));
      ctx.lineTo(gx(6), gy(12));
      ctx.lineTo(gx(0), gy(12));
      ctx.moveTo(gx(4), gy(5.4));
      ctx.lineTo(gx(4), gy(12));
      ctx.stroke();

      // Tower arched window
      ctx.beginPath();
      ctx.moveTo(gx(5.4), gy(9));
      ctx.lineTo(gx(5.4), gy(7.6));
      ctx.arc(gx(5), gy(7.6), (gx(4.6) - gx(5.4)) / 2, Math.PI, 0, false);
      ctx.lineTo(gx(4.6), gy(9));
      ctx.closePath();
      ctx.stroke();

      // Half castle gate archway on mirror line
      ctx.beginPath();
      ctx.moveTo(gx(1.8), gy(12));
      ctx.lineTo(gx(1.8), gy(9.8));
      ctx.quadraticCurveTo(gx(1.8), gy(8.3), gx(0), gy(8.3));
      ctx.stroke();
    },
  },
  {
    name: 'FRIENDLY BUG',
    drawLeft(ctx, gx, gy) {
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Curly antenna
      ctx.beginPath();
      ctx.moveTo(gx(1.1), gy(2.2));
      ctx.quadraticCurveTo(gx(2.2), gy(0.8), gx(3.2), gy(1.4));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx(3.3), gy(1.4), 5, 0, Math.PI * 2);
      ctx.fill();

      // Half smiling ladybug head
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(2));
      ctx.bezierCurveTo(gx(2.4), gy(2), gx(2.8), gy(4.2), gx(2.2), gy(4.8));
      ctx.lineTo(gx(0), gy(4.8));
      ctx.stroke();

      // Cute eye
      ctx.beginPath();
      ctx.arc(gx(1.1), gy(3.2), 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Big domed ladybug shell half
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(4.8));
      ctx.bezierCurveTo(gx(4.8), gy(4.8), gx(5.2), gy(10.8), gx(0), gy(11.8));
      ctx.stroke();

      // 3 bold ladybug polka-dot spots
      ctx.beginPath();
      ctx.arc(gx(2), gy(6.6), 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx(3.1), gy(8.8), 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx(1.4), gy(10.2), 9, 0, Math.PI * 2);
      ctx.stroke();

      // 3 bent bug legs on left side
      ctx.beginPath();
      ctx.moveTo(gx(3.8), gy(6.2));
      ctx.lineTo(gx(5.6), gy(5.4));
      ctx.lineTo(gx(6.2), gy(6.4));

      ctx.moveTo(gx(4.4), gy(8.2));
      ctx.lineTo(gx(6.2), gy(8.2));
      ctx.lineTo(gx(6.6), gy(9.2));

      ctx.moveTo(gx(3.4), gy(10.2));
      ctx.lineTo(gx(5.2), gy(11.2));
      ctx.lineTo(gx(5.4), gy(12.2));
      ctx.stroke();
    },
  },
];

function renderSymmetry(ctx, width, height, { variant }) {
  const idx = ((variant % SYMMETRY_DESIGNS.length) + SYMMETRY_DESIGNS.length) % SYMMETRY_DESIGNS.length;
  const design = SYMMETRY_DESIGNS[idx];
  const designW = 384;
  const designH = 480;

  ctx.save();
  if (height < designH) {
    const scale = height / designH;
    const dx = (width - designW * scale) / 2;
    ctx.translate(dx, 0);
    ctx.scale(scale, scale);
  } else {
    const dy = Math.floor((height - designH) / 2);
    ctx.translate(0, dy);
  }

  drawOuterPageFrame(ctx, designW, designH);
  drawHeaderBanner(ctx, 'FINISH THE OTHER HALF!', 20, 44, 19);

  // Subtitle with design name
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`MIRROR DRAW: ${design.name}`, designW / 2, 79);
  ctx.restore();

  // Dotted thermal-safe guide grid (14 cols × 13 rows @ 24px spacing)
  const cell = 24;
  const colsHalf = 7;
  const rows = 13;
  const mirrorX = designW / 2; // 192
  const gridLeft = mirrorX - colsHalf * cell; // 24
  const gridTop = 98;
  const gridW = colsHalf * 2 * cell; // 336
  const gridH = rows * cell; // 312

  // Crisp subtle grid border
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(gridLeft, gridTop, gridW, gridH);

  // Pure-black 2.5px guide dots at intersections (100% crisp under 1-bit thresholding!)
  ctx.fillStyle = '#000000';
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < colsHalf * 2; c++) {
      if (c === colsHalf) continue; // Mirror axis has dashed line
      ctx.fillRect(gridLeft + c * cell - 1, gridTop + r * cell - 1, 2.5, 2.5);
    }
  }

  // Bold vertical dashed mirror axis
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(mirrorX, gridTop - 6);
  ctx.lineTo(mirrorX, gridTop + gridH + 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Left-half design snapped cleanly to grid units
  const gx = (colFromMirror) => mirrorX - colFromMirror * cell;
  const gy = (rowFromTop) => gridTop + rowFromTop * cell;
  ctx.save();
  design.drawLeft(ctx, gx, gy);
  ctx.restore();

  // Cute bottom instruction prompt
  ctx.save();
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('← COPY THIS SIDE', mirrorX - 84, gridTop + gridH + 28);
  ctx.fillText('DRAW HERE! →', mirrorX + 84, gridTop + gridH + 28);
  ctx.restore();

  ctx.restore();
  return `MIRROR DRAW: ${design.name}`;
}

// ============================================================================
// Main Public Renderer
// ============================================================================

const DEFAULT_HEIGHTS = {
  maze: 548,
  tictactoe: 564,
  'finish-it': 492,
  dots: 492,
  symmetry: 480,
};

/**
 * Render a procedural B&W printable activity cleanly to a 384px-wide canvas.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} [options]
 * @param {'maze'|'tictactoe'|'finish-it'|'dots'|'symmetry'} [options.type='maze']
 * @param {'easy'|'medium'|'hard'} [options.difficulty='medium']
 * @param {number} [options.variant=0]
 * @param {number|string} [options.seed=Date.now()]
 * @param {number} [options.maxHeightPx]
 * @returns {{ width: number, height: number, type: string, difficulty: string, variant: number, seed: number|string, title: string }}
 */
export function renderActivityToCanvas(
  canvas,
  {
    type = 'maze',
    difficulty = 'medium',
    variant = 0,
    seed = Date.now(),
    maxHeightPx,
  } = {}
) {
  if (!canvas) {
    throw new Error('renderActivityToCanvas requires a valid canvas element');
  }

  const normalizedType = DEFAULT_HEIGHTS[type] ? type : 'maze';
  const baseH = DEFAULT_HEIGHTS[normalizedType];
  const clampedH =
    typeof maxHeightPx === 'number' && Number.isFinite(maxHeightPx) && maxHeightPx >= 320
      ? Math.min(baseH, Math.round(maxHeightPx))
      : baseH;

  canvas.width = CANVAS_WIDTH;
  canvas.height = clampedH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D context on activity canvas');
  }

  // Opaque white thermal paper background
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_WIDTH, clampedH);
  ctx.restore();

  const safeVariant = Number.isFinite(Number(variant)) ? Math.floor(Number(variant)) : 0;
  let title = '';

  switch (normalizedType) {
    case 'maze':
      title = renderMaze(ctx, CANVAS_WIDTH, clampedH, { difficulty, variant: safeVariant, seed });
      break;
    case 'tictactoe':
      title = renderTicTacToe(ctx, CANVAS_WIDTH, clampedH, { variant: safeVariant });
      break;
    case 'finish-it':
      title = renderFinishIt(ctx, CANVAS_WIDTH, clampedH, { variant: safeVariant });
      break;
    case 'dots':
      title = renderDots(ctx, CANVAS_WIDTH, clampedH, { variant: safeVariant });
      break;
    case 'symmetry':
      title = renderSymmetry(ctx, CANVAS_WIDTH, clampedH, { variant: safeVariant });
      break;
    default:
      title = renderMaze(ctx, CANVAS_WIDTH, clampedH, { difficulty, variant: safeVariant, seed });
      break;
  }

  return {
    width: CANVAS_WIDTH,
    height: clampedH,
    type: normalizedType,
    difficulty,
    variant: safeVariant,
    seed,
    title,
  };
}
