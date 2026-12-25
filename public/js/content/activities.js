/**
 * Possum Print — Procedural B&W Printable Activity Generators
 *
 * Generates crisp 384px-wide pure black-and-white (#000000 on #ffffff)
 * printable mini activities optimized for 203 dpi thermal paper:
 *  1. maze      — 5 procedural maze styles (Classic, Circle Ring, Honeycomb, Long Strip, Treasure Hunt)
 *  2. tictactoe — Dual stacked 3x3 Tic-Tac-Toe grids + X/O score tally
 *  3. finish-it — 8 hilarious half-drawn creative drawing prompts
 *  4. dots      — 6 numbered dot-to-dot puzzles with outward number placement
 *  5. symmetry  — 4 mirror-draw half-designs with crisp dotted thermal guide grid
 */

export const MAZE_STYLES = [
  { id: 'classic', label: 'Classic', shortLabel: 'Classic' },
  { id: 'circle', label: 'Circle Ring', shortLabel: 'Circle' },
  { id: 'hex', label: 'Honeycomb', shortLabel: 'Hex' },
  { id: 'long', label: 'Long Strip', shortLabel: 'Long' },
  { id: 'treasure', label: 'Treasure Hunt', shortLabel: 'Treasure' },
];

export const ACTIVITY_TYPES = [
  {
    id: 'maze',
    label: 'Maze',
    emoji: '🌀',
    hasDifficulty: true,
    variants: [
      'Possum → Apple',
      'Rocket → Planet',
      'Mouse → Cheese',
      'Dino → Egg',
      'Bee → Flower',
      'Pirate → Chest',
      'Puppy → Bone',
      'Koala → Leaf',
      'Cat → Fish',
      'Frog → Lilypad',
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
// 1. MAZE GENERATORS (5 Distinct 100% Mathematically Solvable Thermal Mazes!)
// ============================================================================

const MAZE_STYLE_IDS = new Set(MAZE_STYLES.map((s) => s.id));

const MAZE_DIFFICULTY_SIZES = {
  easy: { cols: 7, rows: 7, label: 'EASY', shortLabel: 'EASY', wallWidth: 5 },
  medium: { cols: 11, rows: 11, label: 'MEDIUM', shortLabel: 'MED', wallWidth: 4.2 },
  hard: { cols: 15, rows: 15, label: 'HARD', shortLabel: 'HARD', wallWidth: 3.4 },
};

const MAZE_CIRCLE_CONFIGS = {
  easy: { rings: 4, centerFactor: 1.45, label: 'EASY', wallWidth: 4.4 },
  medium: { rings: 6, centerFactor: 1.65, label: 'MEDIUM', wallWidth: 3.8 },
  hard: { rings: 8, centerFactor: 1.9, label: 'HARD', wallWidth: 3.2 },
};

const MAZE_HEX_CONFIGS = {
  easy: { cols: 6, rows: 6, label: 'EASY', wallWidth: 4.5 },
  medium: { cols: 9, rows: 9, label: 'MEDIUM', wallWidth: 3.8 },
  hard: { cols: 12, rows: 12, label: 'HARD', wallWidth: 3.2 },
};

const MAZE_LONG_CONFIGS = {
  easy: { cols: 7, rows: 11, label: 'EASY', wallWidth: 4.8, defaultHeight: 720 },
  medium: { cols: 9, rows: 15, label: 'MEDIUM', wallWidth: 4.2, defaultHeight: 752 },
  hard: { cols: 11, rows: 19, label: 'HARD', wallWidth: 3.6, defaultHeight: 776 },
};

const MAZE_TREASURE_CONFIGS = {
  easy: { cols: 7, rows: 7, treasures: 3, label: 'EASY', shortLabel: 'EASY', wallWidth: 5 },
  medium: { cols: 11, rows: 11, treasures: 4, label: 'MEDIUM', shortLabel: 'MED', wallWidth: 4.2 },
  hard: { cols: 15, rows: 15, treasures: 5, label: 'HARD', shortLabel: 'HARD', wallWidth: 3.4 },
};

const MAZE_THEMES = [
  { title: 'HELP THE POSSUM!', startIcon: 'possum', goalIcon: 'apple' },
  { title: 'FLY TO THE PLANET!', startIcon: 'rocket', goalIcon: 'planet' },
  { title: 'FIND THE CHEESE!', startIcon: 'mouse', goalIcon: 'cheese' },
  { title: 'FIND THE DINO EGG!', startIcon: 'dino', goalIcon: 'egg' },
  { title: 'BUZZ TO THE FLOWER!', startIcon: 'bee', goalIcon: 'flower' },
  { title: 'FIND THE TREASURE!', startIcon: 'pirate', goalIcon: 'chest' },
  { title: 'FETCH THE BONE!', startIcon: 'puppy', goalIcon: 'bone' },
  { title: 'FEED THE KOALA!', startIcon: 'koala', goalIcon: 'leaf' },
  { title: 'CATCH THE FISH!', startIcon: 'cat', goalIcon: 'fish' },
  { title: 'HOP TO THE POND!', startIcon: 'frog', goalIcon: 'lilypad' },
];

function normalizeMazeStyle(style) {
  return MAZE_STYLE_IDS.has(style) ? style : 'classic';
}

function normalizeDifficulty(difficulty) {
  return MAZE_DIFFICULTY_SIZES[difficulty] ? difficulty : 'medium';
}

function resolveMazeBaseHeight(mazeStyle, difficulty) {
  const style = normalizeMazeStyle(mazeStyle);
  const diff = normalizeDifficulty(difficulty);
  if (style === 'long') {
    return MAZE_LONG_CONFIGS[diff].defaultHeight;
  }
  if (style === 'treasure') {
    return 580;
  }
  return 548;
}

function resolveLongMazeRows(difficulty, height) {
  const cfg = MAZE_LONG_CONFIGS[normalizeDifficulty(difficulty)];
  const compact = height < 420;
  const topZoneH = compact ? 90 : 110;
  const botZoneH = compact ? 52 : 62;
  const availH = Math.max(96, height - topZoneH - botZoneH);
  const cellW = Math.floor((CANVAS_WIDTH - 36) / cfg.cols);
  const minComfortCell = Math.max(18, Math.floor(cellW * 0.78));
  const maxRows = Math.max(4, Math.floor(availH / minComfortCell));
  return Math.min(cfg.rows, maxRows);
}

/**
 * Generate a perfect spanning-tree square maze using iterative randomized DFS.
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

/**
 * Build adjacency map for a square maze grid (interior passages only).
 */
function buildSquareAdjacency(grid, rows, cols) {
  const adj = new Map();
  const key = (r, c) => `${r},${c}`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const list = [];
      const cell = grid[r][c];
      if (!cell.top && r > 0) list.push(key(r - 1, c));
      if (!cell.right && c < cols - 1) list.push(key(r, c + 1));
      if (!cell.bottom && r < rows - 1) list.push(key(r + 1, c));
      if (!cell.left && c > 0) list.push(key(r, c - 1));
      adj.set(key(r, c), list);
    }
  }
  return adj;
}

/**
 * Select `count` well-separated dead-end cells for Treasure Hunt mode using
 * deterministic farthest-point sampling away from start (0,0) and goal (rows-1,cols-1).
 */
function selectTreasureCells(grid, rows, cols, count, seed) {
  const rng = createRng(normalizeSeed(seed) ^ 0x9e3779b9);
  const start = { r: 0, c: 0 };
  const goal = { r: rows - 1, c: cols - 1 };

  const deadEndsFar = [];
  const deadEndsAll = [];
  const fallbackCells = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r === 0 && c === 0) || (r === rows - 1 && c === cols - 1)) continue;
      const cell = grid[r][c];
      let degree = 0;
      if (!cell.top && r > 0) degree++;
      if (!cell.right && c < cols - 1) degree++;
      if (!cell.bottom && r < rows - 1) degree++;
      if (!cell.left && c > 0) degree++;

      const distStart = r + c;
      const distGoal = (rows - 1 - r) + (cols - 1 - c);
      const entry = { r, c, degree, tie: rng() };

      if (degree === 1) {
        deadEndsAll.push(entry);
        if (distStart >= 2 && distGoal >= 2) {
          deadEndsFar.push(entry);
        }
      } else {
        fallbackCells.push(entry);
      }
    }
  }

  let pool = deadEndsFar.length >= count ? deadEndsFar.slice() : deadEndsAll.slice();
  if (pool.length < count) {
    fallbackCells.sort((a, b) => a.degree - b.degree || a.tie - b.tie);
    pool = pool.concat(fallbackCells);
  }

  const anchors = [start, goal];
  const selected = [];
  const used = new Set();

  for (let k = 0; k < count && pool.length > 0; k++) {
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      const id = `${cand.r},${cand.c}`;
      if (used.has(id)) continue;

      let minMan = Infinity;
      let minEuc = Infinity;
      for (const a of anchors) {
        const man = Math.abs(cand.r - a.r) + Math.abs(cand.c - a.c);
        const euc = Math.hypot(cand.r - a.r, cand.c - a.c);
        if (man < minMan) minMan = man;
        if (euc < minEuc) minEuc = euc;
      }

      const score = minMan * 10 + minEuc + cand.tie * 0.01;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) break;
    const pick = pool[bestIdx];
    used.add(`${pick.r},${pick.c}`);
    anchors.push({ r: pick.r, c: pick.c });
    selected.push({
      r: pick.r,
      c: pick.c,
      kind: k % 2 === 0 ? 'star' : 'gem',
    });
  }

  return selected;
}

/**
 * Generate a polar concentric ring maze with power-of-2 angular subdivision so
 * corridor widths stay uniform across radii.
 *
 * Ring 0 is the open circular GOAL center room (1 sector).
 * Rings 1..numRings form a spanning tree starting from outer entrance (numRings, 0),
 * with exactly ONE doorway carved into the center room from the farthest ring-1 cell.
 */
function generatePolarMaze(numRings, centerFactor, seed) {
  const rng = createRng(seed);
  const sectors = [1];

  // Ring 1 starts at 8 sectors; double whenever inner arc width exceeds 1.8 * dr
  for (let r = 1; r <= numRings; r++) {
    if (r === 1) {
      sectors.push(8);
    } else {
      const prevN = sectors[r - 1];
      const rInUnits = centerFactor + (r - 1);
      const arcUnits = (2 * Math.PI * rInUnits) / prevN;
      sectors.push(arcUnits >= 1.8 ? prevN * 2 : prevN);
    }
  }

  // Create cells for rings 0..numRings
  const rings = sectors.map((count, r) =>
    Array.from({ length: count }, (_, s) => ({
      r,
      s,
      inwardWall: r > 0, // wall separating (r, s) from its inner parent on ring r-1
      cwWall: r > 0,     // radial spoke separating (r, s) from (r, (s+1)%count)
      visited: false,
    }))
  );

  // Align outer entrance sector (numRings, 0) cleanly centered at 12 o'clock (-PI/2)
  const outerN = sectors[numRings];
  const baseAngle = -Math.PI / 2 - Math.PI / outerN;

  // Build graph neighbors for rings 1..numRings (excluding center room 0 during DFS)
  function getRingNeighbors(r, s) {
    const n = sectors[r];
    const list = [];
    // CW and CCW neighbors in same ring
    list.push({ nr: r, ns: (s + 1) % n, type: 'cw' });
    list.push({ nr: r, ns: (s - 1 + n) % n, type: 'ccw' });

    // Inward neighbor on ring r - 1 (only when r > 1; center room 0 connected after DFS)
    if (r > 1) {
      const ratio = sectors[r] / sectors[r - 1];
      list.push({ nr: r - 1, ns: Math.floor(s / ratio), type: 'in' });
    }

    // Outward neighbor(s) on ring r + 1
    if (r < numRings) {
      const ratio = sectors[r + 1] / sectors[r];
      for (let k = 0; k < ratio; k++) {
        list.push({ nr: r + 1, ns: s * ratio + k, type: 'out' });
      }
    }
    return list;
  }

  // Iterative randomized DFS spanning tree over rings 1..numRings from outer entrance (numRings, 0)
  const startCell = [numRings, 0];
  const stack = [startCell];
  rings[numRings][0].visited = true;

  const adj = new Map();
  const key = (r, s) => `${r}:${s}`;
  for (let r = 0; r <= numRings; r++) {
    for (let s = 0; s < sectors[r]; s++) {
      adj.set(key(r, s), []);
    }
  }

  while (stack.length > 0) {
    const [r, s] = stack[stack.length - 1];
    const unvisited = getRingNeighbors(r, s).filter((nb) => !rings[nb.nr][nb.ns].visited);

    if (unvisited.length === 0) {
      stack.pop();
      continue;
    }

    const pick = unvisited[Math.floor(rng() * unvisited.length)];
    if (pick.type === 'cw') {
      rings[r][s].cwWall = false;
    } else if (pick.type === 'ccw') {
      rings[pick.nr][pick.ns].cwWall = false;
    } else if (pick.type === 'in') {
      rings[r][s].inwardWall = false;
    } else if (pick.type === 'out') {
      rings[pick.nr][pick.ns].inwardWall = false;
    }

    adj.get(key(r, s)).push(key(pick.nr, pick.ns));
    adj.get(key(pick.nr, pick.ns)).push(key(r, s));
    rings[pick.nr][pick.ns].visited = true;
    stack.push([pick.nr, pick.ns]);
  }

  // BFS from outer entrance (numRings, 0) to pick the farthest ring-1 sector for the
  // single doorway into center GOAL room (0, 0) so solution is always rewarding!
  const dist = new Map();
  const queue = [key(numRings, 0)];
  dist.set(key(numRings, 0), 0);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cur);
    for (const nxt of adj.get(cur)) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }

  let bestSector = 0;
  let bestDist = -1;
  for (let s = 0; s < sectors[1]; s++) {
    const d = dist.get(key(1, s)) ?? 0;
    if (d > bestDist) {
      bestDist = d;
      bestSector = s;
    }
  }

  rings[1][bestSector].inwardWall = false;
  rings[0][0].visited = true;
  adj.get(key(1, bestSector)).push(key(0, 0));
  adj.get(key(0, 0)).push(key(1, bestSector));

  return {
    numRings,
    centerFactor,
    sectors,
    rings,
    baseAngle,
    entranceSector: 0,
    goalDoorSector: bestSector,
    adjacency: adj,
    startId: key(numRings, 0),
    goalId: key(0, 0),
  };
}

/**
 * Odd-r pointy-top hexagon neighbor offsets for edges 0..5 (clockwise from top vertex):
 *   0: NE (v0->v1), 1: E (v1->v2), 2: SE (v2->v3),
 *   3: SW (v3->v4), 4: W (v4->v5), 5: NW (v5->v0)
 */
const HEX_DIRS_EVEN = [
  { dr: -1, dc: 0, opp: 3 },  // 0: NE
  { dr: 0, dc: 1, opp: 4 },   // 1: E
  { dr: 1, dc: 0, opp: 5 },   // 2: SE
  { dr: 1, dc: -1, opp: 0 },  // 3: SW
  { dr: 0, dc: -1, opp: 1 },  // 4: W
  { dr: -1, dc: -1, opp: 2 }, // 5: NW
];

const HEX_DIRS_ODD = [
  { dr: -1, dc: 1, opp: 3 },  // 0: NE
  { dr: 0, dc: 1, opp: 4 },   // 1: E
  { dr: 1, dc: 1, opp: 5 },   // 2: SE
  { dr: 1, dc: 0, opp: 0 },   // 3: SW
  { dr: 0, dc: -1, opp: 1 },  // 4: W
  { dr: -1, dc: 0, opp: 2 },  // 5: NW
];

function getHexDirs(row) {
  return row % 2 === 0 ? HEX_DIRS_EVEN : HEX_DIRS_ODD;
}

/**
 * Generate a 6-neighbor odd-r hexagonal honeycomb spanning-tree maze via iterative DFS.
 * Entrance opens Edge 5 (NW) on top-left hex (0, 0).
 * Exit opens Edge 2 (SE) on bottom-right hex (rows - 1, cols - 1).
 */
function generateHexMaze(cols, rows, seed) {
  const rng = createRng(seed);
  const grid = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      walls: [true, true, true, true, true, true],
      visited: false,
    }))
  );

  const adj = new Map();
  const key = (r, c) => `${r},${c}`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      adj.set(key(r, c), []);
    }
  }

  const stack = [[0, 0]];
  grid[0][0].visited = true;

  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1];
    const dirs = getHexDirs(r);
    const neighbors = [];

    for (let edge = 0; edge < 6; edge++) {
      const d = dirs[edge];
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].visited) {
        neighbors.push({ nr, nc, edge, opp: d.opp });
      }
    }

    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }

    const pick = neighbors[Math.floor(rng() * neighbors.length)];
    grid[r][c].walls[pick.edge] = false;
    grid[pick.nr][pick.nc].walls[pick.opp] = false;
    grid[pick.nr][pick.nc].visited = true;

    adj.get(key(r, c)).push(key(pick.nr, pick.nc));
    adj.get(key(pick.nr, pick.nc)).push(key(r, c));
    stack.push([pick.nr, pick.nc]);
  }

  // Open top-left entrance (NW edge 5) and bottom-right exit (SE edge 2)
  grid[0][0].walls[5] = false;
  grid[rows - 1][cols - 1].walls[2] = false;

  return {
    cols,
    rows,
    grid,
    adjacency: adj,
    startId: key(0, 0),
    goalId: key(rows - 1, cols - 1),
  };
}

/**
 * Pure graph builder used by both the renderer and verification checks so every
 * maze style's exact graph topology can be inspected and BFS-verified.
 */
export function generateMazeGraph({
  style = 'classic',
  difficulty = 'medium',
  seed = 1,
  maxHeightPx,
} = {}) {
  const normStyle = normalizeMazeStyle(style);
  const normDiff = normalizeDifficulty(difficulty);
  const baseH = resolveMazeBaseHeight(normStyle, normDiff);
  const height =
    typeof maxHeightPx === 'number' && Number.isFinite(maxHeightPx) && maxHeightPx >= 320
      ? Math.min(baseH, Math.round(maxHeightPx))
      : baseH;

  if (normStyle === 'circle') {
    const cfg = MAZE_CIRCLE_CONFIGS[normDiff];
    const polar = generatePolarMaze(cfg.rings, cfg.centerFactor, seed);
    return {
      style: 'circle',
      difficulty: normDiff,
      height,
      ...polar,
    };
  }

  if (normStyle === 'hex') {
    const cfg = MAZE_HEX_CONFIGS[normDiff];
    const hex = generateHexMaze(cfg.cols, cfg.rows, seed);
    return {
      style: 'hex',
      difficulty: normDiff,
      height,
      ...hex,
    };
  }

  if (normStyle === 'long') {
    const cfg = MAZE_LONG_CONFIGS[normDiff];
    const rows = resolveLongMazeRows(normDiff, height);
    const grid = generateMazeGrid(cfg.cols, rows, seed);
    return {
      style: 'long',
      difficulty: normDiff,
      height,
      cols: cfg.cols,
      rows,
      grid,
      adjacency: buildSquareAdjacency(grid, rows, cfg.cols),
      startId: '0,0',
      goalId: `${rows - 1},${cfg.cols - 1}`,
    };
  }

  if (normStyle === 'treasure') {
    const cfg = MAZE_TREASURE_CONFIGS[normDiff];
    const grid = generateMazeGrid(cfg.cols, cfg.rows, seed);
    const treasures = selectTreasureCells(grid, cfg.rows, cfg.cols, cfg.treasures, seed);
    return {
      style: 'treasure',
      difficulty: normDiff,
      height,
      cols: cfg.cols,
      rows: cfg.rows,
      grid,
      treasures,
      adjacency: buildSquareAdjacency(grid, cfg.rows, cfg.cols),
      startId: '0,0',
      goalId: `${cfg.rows - 1},${cfg.cols - 1}`,
    };
  }

  const cfg = MAZE_DIFFICULTY_SIZES[normDiff];
  const grid = generateMazeGrid(cfg.cols, cfg.rows, seed);
  return {
    style: 'classic',
    difficulty: normDiff,
    height,
    cols: cfg.cols,
    rows: cfg.rows,
    grid,
    adjacency: buildSquareAdjacency(grid, cfg.rows, cfg.cols),
    startId: '0,0',
    goalId: `${cfg.rows - 1},${cfg.cols - 1}`,
  };
}

function drawCollectibleGem(ctx, cx, cy, r, lineWidth = 2.2) {
  const rad = Math.max(4, r);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Classic faceted diamond gem silhouette
  ctx.beginPath();
  ctx.moveTo(-rad * 0.56, -rad * 0.78);
  ctx.lineTo(rad * 0.56, -rad * 0.78);
  ctx.lineTo(rad * 0.96, -rad * 0.16);
  ctx.lineTo(0, rad * 0.96);
  ctx.lineTo(-rad * 0.96, -rad * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp facet line across crown + central sparkle facet
  ctx.lineWidth = Math.max(1.5, lineWidth * 0.72);
  ctx.beginPath();
  ctx.moveTo(-rad * 0.92, -rad * 0.16);
  ctx.lineTo(rad * 0.92, -rad * 0.16);
  ctx.moveTo(-rad * 0.36, -rad * 0.78);
  ctx.lineTo(-rad * 0.32, -rad * 0.16);
  ctx.lineTo(0, rad * 0.92);
  ctx.moveTo(rad * 0.36, -rad * 0.78);
  ctx.lineTo(rad * 0.32, -rad * 0.16);
  ctx.lineTo(0, rad * 0.92);
  ctx.stroke();
  ctx.restore();
}

function drawCollectibleToken(ctx, kind, cx, cy, r, lineWidth) {
  const rad = Math.max(4.5, r);
  const lw = lineWidth ?? Math.max(1.8, Math.min(2.6, rad * 0.24));
  if (kind === 'gem') {
    drawCollectibleGem(ctx, cx, cy, rad, lw);
  } else {
    drawStarIcon(ctx, cx, cy, rad, rad * 0.46, '#ffffff', lw);
  }
}

function drawMiniMazeIcon(ctx, kind, cx, cy, r) {
  const rad = Math.max(6, Number(r) || 14);
  const lw = Math.max(2, Math.min(3, rad * 0.18));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'possum': {
      // Cute mini possum head
      ctx.beginPath();
      ctx.ellipse(-rad * 0.65, -rad * 0.62, rad * 0.34, rad * 0.42, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rad * 0.65, -rad * 0.62, rad * 0.34, rad * 0.42, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0.05 * rad, rad * 0.85, rad * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.32, -rad * 0.08, rad * 0.14, 0, Math.PI * 2);
      ctx.arc(rad * 0.32, -rad * 0.08, rad * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, rad * 0.2, rad * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'apple': {
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.6);
      ctx.bezierCurveTo(rad * 0.75, -rad * 0.9, rad * 1.05, rad * 0.2, rad * 0.4, rad * 0.82);
      ctx.quadraticCurveTo(0, rad * 0.95, -rad * 0.4, rad * 0.82);
      ctx.bezierCurveTo(-rad * 1.05, rad * 0.2, -rad * 0.75, -rad * 0.9, 0, -rad * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stem + leaf
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.6);
      ctx.quadraticCurveTo(rad * 0.08, -rad * 1.05, rad * 0.3, -rad * 1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rad * 0.42, -rad * 0.82, rad * 0.28, rad * 0.14, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'rocket': {
      ctx.beginPath();
      ctx.moveTo(0, -rad);
      ctx.quadraticCurveTo(rad * 0.65, -rad * 0.3, rad * 0.48, rad * 0.65);
      ctx.lineTo(-rad * 0.48, rad * 0.65);
      ctx.quadraticCurveTo(-rad * 0.65, -rad * 0.3, 0, -rad);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Fins
      ctx.beginPath();
      ctx.moveTo(-rad * 0.48, rad * 0.25);
      ctx.lineTo(-rad * 0.88, rad * 0.75);
      ctx.lineTo(-rad * 0.44, rad * 0.62);
      ctx.moveTo(rad * 0.48, rad * 0.25);
      ctx.lineTo(rad * 0.88, rad * 0.75);
      ctx.lineTo(rad * 0.44, rad * 0.62);
      ctx.stroke();
      // Window
      ctx.beginPath();
      ctx.arc(0, -rad * 0.05, rad * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'planet': {
      // Back half of Saturn ring
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.96, rad * 0.28, -0.35, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Planet sphere
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle crater & band
      ctx.beginPath();
      ctx.arc(-rad * 0.16, -rad * 0.18, rad * 0.13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rad * 0.22, rad * 0.22, rad * 0.09, 0, Math.PI * 2);
      ctx.stroke();
      // Front half of Saturn ring crossing across sphere
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.96, rad * 0.28, -0.35, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'star': {
      drawStarIcon(ctx, 0, 0, rad, rad * 0.46, '#ffffff', lw);
      break;
    }
    case 'mouse': {
      // Big round mouse ears
      ctx.beginPath();
      ctx.arc(-rad * 0.62, -rad * 0.55, rad * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rad * 0.62, -rad * 0.55, rad * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointy face
      ctx.beginPath();
      ctx.moveTo(-rad * 0.72, -rad * 0.15);
      ctx.quadraticCurveTo(0, -rad * 0.65, rad * 0.72, -rad * 0.15);
      ctx.quadraticCurveTo(rad * 0.5, rad * 0.75, 0, rad * 0.88);
      ctx.quadraticCurveTo(-rad * 0.5, rad * 0.75, -rad * 0.72, -rad * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.26, -rad * 0.05, rad * 0.12, 0, Math.PI * 2);
      ctx.arc(rad * 0.26, -rad * 0.05, rad * 0.12, 0, Math.PI * 2);
      ctx.arc(0, rad * 0.78, rad * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cheese': {
      ctx.beginPath();
      ctx.moveTo(-rad * 0.88, rad * 0.65);
      ctx.lineTo(rad * 0.88, rad * 0.65);
      ctx.lineTo(rad * 0.88, -rad * 0.15);
      ctx.lineTo(-rad * 0.35, -rad * 0.78);
      ctx.lineTo(-rad * 0.88, -rad * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rad * 0.88, -rad * 0.1);
      ctx.lineTo(rad * 0.88, -rad * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-rad * 0.25, rad * 0.26, rad * 0.18, 0, Math.PI * 2);
      ctx.arc(rad * 0.35, rad * 0.34, rad * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'dino': {
      ctx.beginPath();
      ctx.arc(-rad * 0.1, 0, rad * 0.72, Math.PI * 0.2, Math.PI * 1.85);
      ctx.lineTo(rad * 0.85, -rad * 0.22);
      ctx.quadraticCurveTo(rad * 0.92, rad * 0.4, rad * 0.22, rad * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(rad * 0.12, -rad * 0.24, rad * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(rad * 0.28, rad * 0.16);
      ctx.lineTo(rad * 0.78, rad * 0.12);
      ctx.stroke();
      break;
    }
    case 'egg': {
      ctx.beginPath();
      ctx.ellipse(0, rad * 0.08, rad * 0.68, rad * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute crack zigzag & spot
      ctx.beginPath();
      ctx.moveTo(-rad * 0.62, -rad * 0.04);
      ctx.lineTo(-rad * 0.2, -rad * 0.24);
      ctx.lineTo(rad * 0.12, rad * 0.04);
      ctx.lineTo(rad * 0.64, -rad * 0.16);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-rad * 0.15, rad * 0.42, rad * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'bee': {
      // Cute top wings
      ctx.beginPath();
      ctx.ellipse(-rad * 0.22, -rad * 0.54, rad * 0.28, rad * 0.36, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rad * 0.18, -rad * 0.54, rad * 0.26, rad * 0.34, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tiny stinger on left
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(-rad * 0.68, rad * 0.02);
      ctx.lineTo(-rad * 0.96, rad * 0.12);
      ctx.lineTo(-rad * 0.68, rad * 0.24);
      ctx.closePath();
      ctx.fill();
      // Plump striped bee body
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(rad * 0.04, rad * 0.12, rad * 0.74, rad * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Bold vertical stripes clipped mathematically inside body oval
      ctx.lineWidth = Math.max(2.4, lw * 1.15);
      ctx.beginPath();
      ctx.moveTo(-rad * 0.26, -rad * 0.34);
      ctx.lineTo(-rad * 0.26, rad * 0.58);
      ctx.moveTo(rad * 0.08, -rad * 0.39);
      ctx.lineTo(rad * 0.08, rad * 0.63);
      ctx.stroke();
      // Happy eye + little antenna
      ctx.lineWidth = lw;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(rad * 0.46, rad * 0.02, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(rad * 0.52, -rad * 0.26);
      ctx.quadraticCurveTo(rad * 0.72, -rad * 0.64, rad * 0.88, -rad * 0.56);
      ctx.stroke();
      break;
    }
    case 'flower': {
      // 6 plump petals around center
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rad * 0.52, Math.sin(a) * rad * 0.52, rad * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Crisp white center + happy center dot
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pirate': {
      // Round pirate face
      ctx.beginPath();
      ctx.arc(0, rad * 0.18, rad * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Classic dark tricorn pirate hat
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(-rad * 0.92, -rad * 0.18);
      ctx.quadraticCurveTo(-rad * 0.62, -rad * 0.92, 0, -rad * 0.88);
      ctx.quadraticCurveTo(rad * 0.62, -rad * 0.92, rad * 0.92, -rad * 0.18);
      ctx.quadraticCurveTo(0, -rad * 0.36, -rad * 0.92, -rad * 0.18);
      ctx.closePath();
      ctx.fill();
      // Crisp white X badge on hat
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, lw * 0.72);
      ctx.beginPath();
      ctx.moveTo(-rad * 0.16, -rad * 0.66);
      ctx.lineTo(rad * 0.16, -rad * 0.42);
      ctx.moveTo(rad * 0.16, -rad * 0.66);
      ctx.lineTo(-rad * 0.16, -rad * 0.42);
      ctx.stroke();
      // Eye + eyepatch + diagonal strap + pirate grin
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.56, -rad * 0.08);
      ctx.lineTo(rad * 0.52, rad * 0.24);
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.26, rad * 0.12, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rad * 0.24, rad * 0.14, rad * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, rad * 0.36, rad * 0.26, 0.2, Math.PI - 0.2);
      ctx.stroke();
      break;
    }
    case 'chest': {
      // Domed lid + sturdy box
      ctx.beginPath();
      ctx.moveTo(-rad * 0.84, -rad * 0.08);
      ctx.quadraticCurveTo(-rad * 0.84, -rad * 0.78, 0, -rad * 0.78);
      ctx.quadraticCurveTo(rad * 0.84, -rad * 0.78, rad * 0.84, -rad * 0.08);
      ctx.lineTo(rad * 0.84, rad * 0.72);
      ctx.lineTo(-rad * 0.84, rad * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Horizontal seam + vertical iron straps
      ctx.beginPath();
      ctx.moveTo(-rad * 0.84, -rad * 0.08);
      ctx.lineTo(rad * 0.84, -rad * 0.08);
      ctx.moveTo(-rad * 0.44, -rad * 0.64);
      ctx.lineTo(-rad * 0.44, rad * 0.72);
      ctx.moveTo(rad * 0.44, -rad * 0.64);
      ctx.lineTo(rad * 0.44, rad * 0.72);
      ctx.stroke();
      // Center lock clasp
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-rad * 0.18, -rad * 0.24, rad * 0.36, rad * 0.38);
      ctx.strokeRect(-rad * 0.18, -rad * 0.24, rad * 0.36, rad * 0.38);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(0, -rad * 0.04, rad * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'puppy': {
      // Floppy puppy ears on left & right
      ctx.beginPath();
      ctx.ellipse(-rad * 0.72, rad * 0.04, rad * 0.26, rad * 0.54, 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rad * 0.72, rad * 0.04, rad * 0.26, rad * 0.54, -0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round puppy head
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes + big cute nose + smile
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.26, -rad * 0.14, rad * 0.12, 0, Math.PI * 2);
      ctx.arc(rad * 0.26, -rad * 0.14, rad * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, rad * 0.14, rad * 0.2, rad * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, rad * 0.26);
      ctx.lineTo(0, rad * 0.4);
      ctx.moveTo(-rad * 0.22, rad * 0.38);
      ctx.quadraticCurveTo(0, rad * 0.56, rad * 0.22, rad * 0.38);
      ctx.stroke();
      break;
    }
    case 'bone': {
      // Single continuous crisp dog bone silhouette (zero internal seams)
      const kr = rad * 0.27;
      const ky = rad * 0.22;
      const sx = rad * 0.56;
      const sy = rad * 0.15;
      const aIn = Math.asin((ky - sy) / kr);
      const aOut = Math.asin(ky / kr);
      ctx.beginPath();
      ctx.arc(sx, -ky, kr, Math.PI - aIn, aOut, false);
      ctx.arc(sx, ky, kr, -aOut, Math.PI + aIn, false);
      ctx.arc(-sx, ky, kr, -aIn, Math.PI + aOut, false);
      ctx.arc(-sx, -ky, kr, Math.PI - aOut, aIn, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'koala': {
      // Big fluffy round koala ears
      ctx.beginPath();
      ctx.arc(-rad * 0.68, -rad * 0.28, rad * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rad * 0.68, -rad * 0.28, rad * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round koala face
      ctx.beginPath();
      ctx.arc(0, rad * 0.08, rad * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Wide-set dot eyes + iconic big oval koala nose
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.34, -rad * 0.04, rad * 0.11, 0, Math.PI * 2);
      ctx.arc(rad * 0.34, -rad * 0.04, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, rad * 0.18, rad * 0.21, rad * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'leaf': {
      // Eucalyptus leaf tilted gently
      ctx.rotate(-0.42);
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.92);
      ctx.quadraticCurveTo(rad * 0.72, -rad * 0.15, 0, rad * 0.68);
      ctx.quadraticCurveTo(-rad * 0.72, -rad * 0.15, 0, -rad * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stem + midrib + side veins
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.58);
      ctx.lineTo(0, rad * 0.96);
      ctx.moveTo(0, -rad * 0.18);
      ctx.lineTo(rad * 0.28, -rad * 0.36);
      ctx.moveTo(0, -rad * 0.18);
      ctx.lineTo(-rad * 0.28, -rad * 0.36);
      ctx.moveTo(0, rad * 0.18);
      ctx.lineTo(rad * 0.32, 0);
      ctx.moveTo(0, rad * 0.18);
      ctx.lineTo(-rad * 0.32, 0);
      ctx.stroke();
      break;
    }
    case 'cat': {
      // Pointy cat ears + round head
      ctx.beginPath();
      ctx.moveTo(-rad * 0.66, -rad * 0.18);
      ctx.lineTo(-rad * 0.62, -rad * 0.88);
      ctx.lineTo(-rad * 0.16, -rad * 0.56);
      ctx.quadraticCurveTo(0, -rad * 0.64, rad * 0.16, -rad * 0.56);
      ctx.lineTo(rad * 0.62, -rad * 0.88);
      ctx.lineTo(rad * 0.66, -rad * 0.18);
      ctx.quadraticCurveTo(rad * 0.76, rad * 0.72, 0, rad * 0.76);
      ctx.quadraticCurveTo(-rad * 0.76, rad * 0.72, -rad * 0.66, -rad * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Eyes + tiny triangle nose + whiskers
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.28, -rad * 0.04, rad * 0.11, 0, Math.PI * 2);
      ctx.arc(rad * 0.28, -rad * 0.04, rad * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-rad * 0.12, rad * 0.16);
      ctx.lineTo(rad * 0.12, rad * 0.16);
      ctx.lineTo(0, rad * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, lw * 0.75);
      ctx.beginPath();
      ctx.moveTo(-rad * 0.44, rad * 0.18);
      ctx.lineTo(-rad * 0.92, rad * 0.1);
      ctx.moveTo(-rad * 0.44, rad * 0.32);
      ctx.lineTo(-rad * 0.9, rad * 0.42);
      ctx.moveTo(rad * 0.44, rad * 0.18);
      ctx.lineTo(rad * 0.92, rad * 0.1);
      ctx.moveTo(rad * 0.44, rad * 0.32);
      ctx.lineTo(rad * 0.9, rad * 0.42);
      ctx.stroke();
      break;
    }
    case 'fish': {
      // Forked tail fin
      ctx.beginPath();
      ctx.moveTo(-rad * 0.34, 0);
      ctx.lineTo(-rad * 0.92, -rad * 0.48);
      ctx.lineTo(-rad * 0.76, 0);
      ctx.lineTo(-rad * 0.92, rad * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Plump swimming fish body
      ctx.beginPath();
      ctx.ellipse(rad * 0.18, 0, rad * 0.7, rad * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Gill arc + dot eye
      ctx.beginPath();
      ctx.arc(rad * 0.26, 0, rad * 0.28, Math.PI * 0.72, Math.PI * 1.28);
      ctx.stroke();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(rad * 0.52, -rad * 0.1, rad * 0.12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'frog': {
      // Two big raised frog eyes on top
      ctx.beginPath();
      ctx.arc(-rad * 0.42, -rad * 0.48, rad * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rad * 0.42, -rad * 0.48, rad * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Wide friendly oval frog head
      ctx.beginPath();
      ctx.ellipse(0, rad * 0.14, rad * 0.84, rad * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eye pupils + big wide cheerful grin
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-rad * 0.42, -rad * 0.48, rad * 0.13, 0, Math.PI * 2);
      ctx.arc(rad * 0.42, -rad * 0.48, rad * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, rad * 0.08, rad * 0.48, 0.25, Math.PI - 0.25);
      ctx.stroke();
      break;
    }
    case 'lilypad': {
      // Classic notched round lilypad
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad * 0.86, 0.34, Math.PI * 2 - 0.34, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Radial veins
      ctx.lineWidth = Math.max(1.8, lw * 0.72);
      ctx.beginPath();
      for (const a of [1.15, 2.15, 3.14, 4.13, 5.13]) {
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * rad * 0.62, Math.sin(a) * rad * 0.62);
      }
      ctx.stroke();
      break;
    }
    default:
      drawStarIcon(ctx, 0, 0, rad, rad * 0.46, '#ffffff', lw);
      break;
  }

  ctx.restore();
}

function drawDownArrow(ctx, cx, yTop, yBot) {
  const safeBot = Math.max(yTop + 8, yBot);
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, yTop);
  ctx.lineTo(cx, safeBot - 5);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, safeBot);
  ctx.lineTo(cx - 7, safeBot - 10);
  ctx.lineTo(cx + 7, safeBot - 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSquareMazeWalls(ctx, grid, rows, cols, offsetX, offsetY, cellSize, wallWidth) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = wallWidth;
  ctx.lineCap = 'square';
  ctx.beginPath();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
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
      if (c === cols - 1 && cell.right) {
        ctx.moveTo(x + cellSize, y);
        ctx.lineTo(x + cellSize, y + cellSize);
      }
      if (r === rows - 1 && cell.bottom) {
        ctx.moveTo(x, y + cellSize);
        ctx.lineTo(x + cellSize, y + cellSize);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

function renderClassicOrLongMaze(ctx, width, height, { style, difficulty, theme, seed }) {
  const isLong = style === 'long';
  const cfg = isLong
    ? MAZE_LONG_CONFIGS[difficulty] || MAZE_LONG_CONFIGS.medium
    : MAZE_DIFFICULTY_SIZES[difficulty] || MAZE_DIFFICULTY_SIZES.medium;

  const compact = height < 420;
  const headerY = compact ? 8 : 12;
  const headerH = compact ? 36 : 42;
  drawHeaderBanner(ctx, theme.title, headerY, headerH, compact ? 17 : 18);

  // Level badge just below header on right
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const levelText = isLong ? `LONG · ${cfg.label}` : `LEVEL: ${cfg.label}`;
  ctx.fillText(levelText, width - 20, headerY + headerH + (compact ? 16 : 22));
  ctx.restore();

  const graph = generateMazeGraph({ style, difficulty, seed, maxHeightPx: height });
  const { grid, rows, cols } = graph;

  const topZoneH = headerY + headerH + (compact ? 46 : 56);
  const botZoneH = compact ? 52 : 62;
  const availW = width - 36;
  const availH = Math.max(80, height - topZoneH - botZoneH);
  const cellSize = Math.max(8, Math.floor(Math.min(availW / cols, availH / rows)));
  const mazeW = cellSize * cols;
  const mazeH = cellSize * rows;
  const offsetX = Math.floor((width - mazeW) / 2);
  const offsetY = Math.floor(topZoneH + (availH - mazeH) / 2);

  // START icon + arrow aligned directly over entrance cell (0, 0)
  const iconR = compact ? 14 : 17;
  const startCenterX = offsetX + cellSize * 0.5;
  const startIconX = Math.max(40, startCenterX);
  const startIconY = offsetY - (compact ? 30 : 36);
  drawMiniMazeIcon(ctx, theme.startIcon, startIconX, startIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', startIconX + iconR + 7, startIconY);
  ctx.restore();
  drawDownArrow(ctx, startCenterX, offsetY - (compact ? 15 : 17), offsetY - 3);

  // Draw crisp maze walls
  drawSquareMazeWalls(ctx, grid, rows, cols, offsetX, offsetY, cellSize, cfg.wallWidth);

  // Exit arrow + GOAL icon aligned cleanly below bottom-right cell
  const endCenterX = offsetX + (cols - 0.5) * cellSize;
  const goalIconX = Math.min(width - 42, endCenterX);
  const goalIconY = offsetY + mazeH + (compact ? 31 : 38);
  drawDownArrow(ctx, endCenterX, offsetY + mazeH + 3, offsetY + mazeH + (compact ? 15 : 17));
  drawMiniMazeIcon(ctx, theme.goalIcon, goalIconX, goalIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', goalIconX - iconR - 7, goalIconY);
  ctx.restore();

  return theme.title;
}

function renderTreasureMaze(ctx, width, height, { difficulty, theme, seed }) {
  const cfg = MAZE_TREASURE_CONFIGS[difficulty] || MAZE_TREASURE_CONFIGS.medium;
  const compact = height < 440;
  const headerY = compact ? 8 : 12;
  const headerH = compact ? 36 : 42;
  drawHeaderBanner(ctx, theme.title, headerY, headerH, compact ? 17 : 18);

  const graph = generateMazeGraph({ style: 'treasure', difficulty, seed, maxHeightPx: height });
  const { grid, rows, cols, treasures } = graph;

  // Crisp "COLLECT: ☆ ◇ ☆ ◇" tracker strip directly below the banner
  const stripY = headerY + headerH + (compact ? 5 : 8);
  const stripH = compact ? 26 : 30;
  const stripX = 18;
  const stripW = width - 36;
  const stripMidY = stripY + stripH / 2;

  ctx.save();
  traceRoundRect(ctx, stripX, stripY, stripW, stripH, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('COLLECT:', stripX + 11, stripMidY + 0.5);

  const tokenSpacing = treasures.length >= 5 ? 25 : 28;
  const tokenStartX = stripX + 94;
  const tokenR = compact ? 7.5 : 8.8;
  treasures.forEach((item, idx) => {
    drawCollectibleToken(ctx, item.kind, tokenStartX + idx * tokenSpacing, stripMidY, tokenR, 2.2);
  });

  ctx.font = `700 12px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LVL: ${cfg.shortLabel}`, stripX + stripW - 10, stripMidY + 0.5);
  ctx.restore();

  // Compute generous square maze area
  const topZoneH = stripY + stripH + (compact ? 40 : 50);
  const botZoneH = compact ? 50 : 60;
  const availW = width - 36;
  const availH = Math.max(80, height - topZoneH - botZoneH);
  const cellSize = Math.max(8, Math.floor(Math.min(availW / cols, availH / rows)));
  const mazeW = cellSize * cols;
  const mazeH = cellSize * rows;
  const offsetX = Math.floor((width - mazeW) / 2);
  const offsetY = Math.floor(topZoneH + (availH - mazeH) / 2);

  // START icon + arrow aligned over entrance (0, 0)
  const iconR = compact ? 13 : 16;
  const startCenterX = offsetX + cellSize * 0.5;
  const startIconX = Math.max(40, startCenterX);
  const startIconY = offsetY - (compact ? 27 : 33);
  drawMiniMazeIcon(ctx, theme.startIcon, startIconX, startIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', startIconX + iconR + 7, startIconY);
  ctx.restore();
  drawDownArrow(ctx, startCenterX, offsetY - (compact ? 14 : 16), offsetY - 3);

  // Draw crisp maze walls
  drawSquareMazeWalls(ctx, grid, rows, cols, offsetX, offsetY, cellSize, cfg.wallWidth);

  // Draw collectible stars & gems centered inside their dead-end alcoves
  const cellTokenR = Math.max(4.8, Math.min(13, (cellSize - cfg.wallWidth) * 0.34));
  const cellTokenLW = Math.max(1.7, Math.min(2.6, cellTokenR * 0.25));
  for (const item of treasures) {
    const tx = offsetX + (item.c + 0.5) * cellSize;
    const ty = offsetY + (item.r + 0.5) * cellSize;
    drawCollectibleToken(ctx, item.kind, tx, ty, cellTokenR, cellTokenLW);
  }

  // Exit arrow + GOAL icon aligned cleanly below bottom-right cell
  const endCenterX = offsetX + (cols - 0.5) * cellSize;
  const goalIconX = Math.min(width - 42, endCenterX);
  const goalIconY = offsetY + mazeH + (compact ? 30 : 37);
  drawDownArrow(ctx, endCenterX, offsetY + mazeH + 3, offsetY + mazeH + (compact ? 14 : 16));
  drawMiniMazeIcon(ctx, theme.goalIcon, goalIconX, goalIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', goalIconX - iconR - 7, goalIconY);
  ctx.restore();

  return theme.title;
}

function renderCircleMaze(ctx, width, height, { difficulty, theme, seed }) {
  const cfg = MAZE_CIRCLE_CONFIGS[difficulty] || MAZE_CIRCLE_CONFIGS.medium;
  const compact = height < 420;
  const headerY = compact ? 8 : 12;
  const headerH = compact ? 36 : 42;
  drawHeaderBanner(ctx, theme.title, headerY, headerH, compact ? 17 : 18);

  const graph = generateMazeGraph({ style: 'circle', difficulty, seed, maxHeightPx: height });
  const { numRings, centerFactor, sectors, rings, baseAngle, entranceSector } = graph;

  // Level badge just below header on right
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LEVEL: ${cfg.label}`, width - 20, headerY + headerH + (compact ? 14 : 19));
  ctx.restore();

  // Circle geometry guaranteed positive and nicely proportioned
  const topZoneH = headerY + headerH + (compact ? 48 : 70);
  const botZoneH = compact ? 28 : 42;
  const availH = Math.max(120, height - topZoneH - botZoneH);
  const outerR = Math.max(54, Math.min(170, Math.floor((width - 36) / 2), Math.floor(availH / 2)));
  const cx = Math.floor(width / 2);
  const cy = Math.floor(topZoneH + availH / 2);

  const dr = outerR / (centerFactor + numRings);
  const rCenter = centerFactor * dr;

  // START label + mini icon + down arrow pointing straight into 12 o'clock entrance
  const topEdgeY = cy - outerR;
  const iconR = compact ? 13 : 16;
  const iconY = Math.max(headerY + headerH + iconR + 3, topEdgeY - (compact ? 26 : 36));
  drawMiniMazeIcon(ctx, theme.startIcon, cx, iconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', cx - iconR - 7, iconY);
  ctx.restore();
  drawDownArrow(ctx, cx, iconY + iconR + 2, topEdgeY - 2);

  // Draw crisp concentric arcs and radial spokes
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = cfg.wallWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let r = 1; r <= numRings; r++) {
    const n = sectors[r];
    const step = (Math.PI * 2) / n;
    const rIn = rCenter + (r - 1) * dr;
    const rOut = rCenter + r * dr;

    for (let s = 0; s < n; s++) {
      const cell = rings[r][s];
      const theta0 = baseAngle + s * step;
      const theta1 = baseAngle + (s + 1) * step;

      if (cell.inwardWall) {
        ctx.beginPath();
        ctx.arc(cx, cy, rIn, theta0, theta1);
        ctx.stroke();
      }

      if (cell.cwWall) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(theta1) * rIn, cy + Math.sin(theta1) * rIn);
        ctx.lineTo(cx + Math.cos(theta1) * rOut, cy + Math.sin(theta1) * rOut);
        ctx.stroke();
      }

      // Outer perimeter circle with entrance sector cleanly open at 12 o'clock
      if (r === numRings && s !== entranceSector) {
        ctx.beginPath();
        ctx.arc(cx, cy, rOut, theta0, theta1);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Cute GOAL icon right in the open circular center room!
  const goalR = Math.max(10, Math.min(22, rCenter * 0.56));
  drawMiniMazeIcon(ctx, theme.goalIcon, cx, cy, goalR);

  // Crisp bottom caption
  const footerY = Math.min(height - 14, cy + outerR + (compact ? 16 : 24));
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL: REACH THE CENTER!', cx, footerY);
  drawSparkle(ctx, cx - 104, footerY, 5, 2.2);
  drawSparkle(ctx, cx + 104, footerY, 5, 2.2);
  ctx.restore();

  return theme.title;
}

function renderHexMaze(ctx, width, height, { difficulty, theme, seed }) {
  const cfg = MAZE_HEX_CONFIGS[difficulty] || MAZE_HEX_CONFIGS.medium;
  const compact = height < 420;
  const headerY = compact ? 8 : 12;
  const headerH = compact ? 36 : 42;
  drawHeaderBanner(ctx, theme.title, headerY, headerH, compact ? 17 : 18);

  // Level badge just below header on right
  ctx.save();
  ctx.font = `700 13px ${FONT_BODY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LEVEL: ${cfg.label}`, width - 20, headerY + headerH + (compact ? 16 : 22));
  ctx.restore();

  const graph = generateMazeGraph({ style: 'hex', difficulty, seed, maxHeightPx: height });
  const { cols, rows, grid } = graph;

  const topZoneH = headerY + headerH + (compact ? 46 : 56);
  const botZoneH = compact ? 52 : 62;
  const availW = width - 36;
  const availH = Math.max(80, height - topZoneH - botZoneH);

  const sqrt3 = Math.sqrt(3);
  const totalWRatio = (cols + 0.5) * sqrt3;
  const totalHRatio = 1.5 * rows + 0.5;
  const hexR = Math.max(6, Math.min(availW / totalWRatio, availH / totalHRatio));
  const hexW = sqrt3 * hexR;
  const totalW = totalWRatio * hexR;
  const totalH = totalHRatio * hexR;

  const gridLeft = (width - totalW) / 2;
  const gridTop = topZoneH + (availH - totalH) / 2;
  const originX = gridLeft + hexW / 2;
  const originY = gridTop + hexR;

  function hexCenter(r, c) {
    return {
      x: originX + c * hexW + (r % 2 === 1 ? hexW / 2 : 0),
      y: originY + r * 1.5 * hexR,
    };
  }

  function hexVertices(cx, cy) {
    const verts = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      verts.push({ x: cx + Math.cos(a) * hexR, y: cy + Math.sin(a) * hexR });
    }
    return verts;
  }

  // START icon + arrow pointing directly into open NW edge (Edge 5) of hex (0, 0)
  const startHex = hexCenter(0, 0);
  const startEntryX = startHex.x - hexW * 0.25;
  const startEntryY = startHex.y - hexR * 0.75;
  const iconR = compact ? 14 : 17;
  const startIconX = Math.max(40, startEntryX + 6);
  const startIconY = gridTop - (compact ? 28 : 34);
  drawMiniMazeIcon(ctx, theme.startIcon, startIconX, startIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', startIconX + iconR + 7, startIconY);
  ctx.restore();
  drawDownArrow(ctx, startEntryX, gridTop - (compact ? 14 : 16), startEntryY - 2);

  // Draw crisp rounded honeycomb wall segments (each shared wall drawn exactly once)
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = cfg.wallWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();

  for (let r = 0; r < rows; r++) {
    const dirs = getHexDirs(r);
    for (let c = 0; c < cols; c++) {
      const cell = grid[r][c];
      const { x, y } = hexCenter(r, c);
      const verts = hexVertices(x, y);

      for (let e = 0; e < 6; e++) {
        if (!cell.walls[e]) continue;
        const d = dirs[e];
        const nr = r + d.dr;
        const nc = c + d.dc;
        const inBounds = nr >= 0 && nr < rows && nc >= 0 && nc < cols;
        // Draw interior walls once (edges 0, 1, 2) and all outer boundary walls
        if (inBounds && e >= 3) continue;

        const vA = verts[e];
        const vB = verts[(e + 1) % 6];
        ctx.moveTo(vA.x, vA.y);
        ctx.lineTo(vB.x, vB.y);
      }
    }
  }
  ctx.stroke();
  ctx.restore();

  // Exit arrow + GOAL icon directly below open SE edge (Edge 2) of hex (rows-1, cols-1)
  const endHex = hexCenter(rows - 1, cols - 1);
  const endExitX = endHex.x + hexW * 0.25;
  const endExitY = endHex.y + hexR * 0.75;
  const gridBottom = gridTop + totalH;
  const goalIconX = Math.min(width - 42, endExitX - 4);
  const goalIconY = gridBottom + (compact ? 30 : 37);
  drawDownArrow(ctx, endExitX, endExitY + 2, gridBottom + (compact ? 14 : 16));
  drawMiniMazeIcon(ctx, theme.goalIcon, goalIconX, goalIconY, iconR);
  ctx.save();
  ctx.font = `800 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', goalIconX - iconR - 7, goalIconY);
  ctx.restore();

  return theme.title;
}

function renderMaze(ctx, width, height, { difficulty, variant, seed, mazeStyle = 'classic' }) {
  const style = normalizeMazeStyle(mazeStyle);
  const normDiff = normalizeDifficulty(difficulty);
  const theme = MAZE_THEMES[((variant % MAZE_THEMES.length) + MAZE_THEMES.length) % MAZE_THEMES.length];

  switch (style) {
    case 'circle':
      return renderCircleMaze(ctx, width, height, { difficulty: normDiff, theme, seed });
    case 'hex':
      return renderHexMaze(ctx, width, height, { difficulty: normDiff, theme, seed });
    case 'long':
      return renderClassicOrLongMaze(ctx, width, height, { style: 'long', difficulty: normDiff, theme, seed });
    case 'treasure':
      return renderTreasureMaze(ctx, width, height, { difficulty: normDiff, theme, seed });
    case 'classic':
    default:
      return renderClassicOrLongMaze(ctx, width, height, { style: 'classic', difficulty: normDiff, theme, seed });
  }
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
 * @param {'classic'|'circle'|'hex'|'long'|'treasure'} [options.mazeStyle='classic']
 * @param {number} [options.maxHeightPx]
 * @returns {{ width: number, height: number, type: string, difficulty: string, variant: number, seed: number|string, mazeStyle: string, title: string }}
 */
export function renderActivityToCanvas(
  canvas,
  {
    type = 'maze',
    difficulty = 'medium',
    variant = 0,
    seed = Date.now(),
    mazeStyle = 'classic',
    maxHeightPx,
  } = {}
) {
  if (!canvas) {
    throw new Error('renderActivityToCanvas requires a valid canvas element');
  }

  const normalizedType = DEFAULT_HEIGHTS[type] ? type : 'maze';
  const normalizedMazeStyle = normalizeMazeStyle(mazeStyle);
  const baseH =
    normalizedType === 'maze'
      ? resolveMazeBaseHeight(normalizedMazeStyle, difficulty)
      : DEFAULT_HEIGHTS[normalizedType];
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
      title = renderMaze(ctx, CANVAS_WIDTH, clampedH, {
        difficulty,
        variant: safeVariant,
        seed,
        mazeStyle: normalizedMazeStyle,
      });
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
      title = renderMaze(ctx, CANVAS_WIDTH, clampedH, {
        difficulty,
        variant: safeVariant,
        seed,
        mazeStyle: normalizedMazeStyle,
      });
      break;
  }

  return {
    width: CANVAS_WIDTH,
    height: clampedH,
    type: normalizedType,
    difficulty,
    variant: safeVariant,
    seed,
    mazeStyle: normalizedMazeStyle,
    title,
  };
}
