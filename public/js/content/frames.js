/**
 * Possum Print — Thermal-Friendly B&W Frame Templates
 *
 * 10 bold black-and-white frames that render crisply at any 384px-wide sticker
 * height (square badges, landscape name tags, or tall photo strips) directly
 * onto a 2D canvas context with zero blur.
 */

const wrapPreview = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80" fill="none" stroke="#000000" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const FRAMES = [
  {
    id: 'none',
    name: 'No Frame',
    padding: { top: 14, right: 14, bottom: 14, left: 14 },
    previewSvg: wrapPreview(
      `<rect x="12" y="12" width="56" height="56" rx="8" stroke-dasharray="6 6" stroke-width="2.5"/><path d="M24 56 L56 24" stroke-width="2.5"/>`
    ),
  },
  {
    id: 'stars',
    name: 'Starry Frame',
    padding: { top: 44, right: 36, bottom: 44, left: 36 },
    previewSvg: wrapPreview(`
      <rect x="12" y="12" width="56" height="56" rx="8" stroke-width="3.5"/>
      <rect x="19" y="19" width="42" height="42" rx="4" stroke-width="2"/>
      <polygon points="14,5 16.5,11 23,11.5 18,15.5 19.5,22 14,18.5 8.5,22 10,15.5 5,11.5 11.5,11" fill="#ffffff" stroke-width="2.2"/>
      <polygon points="66,5 68.5,11 75,11.5 70,15.5 71.5,22 66,18.5 60.5,22 62,15.5 57,11.5 63.5,11" fill="#ffffff" stroke-width="2.2"/>
      <polygon points="14,56 16.5,62 23,62.5 18,66.5 19.5,73 14,69.5 8.5,73 10,66.5 5,62.5 11.5,62" fill="#ffffff" stroke-width="2.2"/>
      <polygon points="66,56 68.5,62 75,62.5 70,66.5 71.5,73 66,69.5 60.5,73 62,66.5 57,62.5 63.5,62" fill="#ffffff" stroke-width="2.2"/>
    `),
  },
  {
    id: 'cloud',
    name: 'Fluffy Cloud',
    padding: { top: 46, right: 44, bottom: 46, left: 44 },
    previewSvg: wrapPreview(`
      <path d="M22 16 C22 8 34 8 36 14 C40 7 52 9 52 16 C62 12 70 20 65 28 C73 32 73 46 65 50 C71 58 63 68 54 64 C52 72 40 73 36 66 C32 72 20 70 20 62 C10 66 6 56 13 48 C6 44 6 32 13 28 C7 20 14 11 22 16 Z" fill="#ffffff" stroke-width="3.5"/>
    `),
  },
  {
    id: 'dino-chomp',
    name: 'Dino Chomp',
    padding: { top: 46, right: 36, bottom: 46, left: 36 },
    previewSvg: wrapPreview(`
      <path d="M12 12 H44 L50 22 L58 14 L62 25 L70 20 V68 H36 L30 58 L22 66 L18 55 L10 60 V12 Z" fill="#ffffff" stroke-width="3.5"/>
    `),
  },
  {
    id: 'caution',
    name: 'Caution Zone',
    padding: { top: 56, right: 26, bottom: 56, left: 26 },
    previewSvg: wrapPreview(`
      <rect x="10" y="10" width="60" height="60" rx="4" stroke-width="3.5"/>
      <rect x="10" y="10" width="60" height="13" fill="#ffffff" stroke-width="3"/>
      <rect x="10" y="57" width="60" height="13" fill="#ffffff" stroke-width="3"/>
      <path d="M18 10 L10 23 M32 10 L24 23 M46 10 L38 23 M60 10 L52 23" stroke-width="4"/>
      <path d="M18 57 L10 70 M32 57 L24 70 M46 57 L38 70 M60 57 L52 70" stroke-width="4"/>
    `),
  },
  {
    id: 'ribbon',
    name: 'Classic Ribbon',
    padding: { top: 62, right: 32, bottom: 56, left: 32 },
    previewSvg: wrapPreview(`
      <rect x="14" y="18" width="52" height="44" rx="5" stroke-width="3"/>
      <polygon points="4,10 16,10 16,22 4,22 9,16" fill="#ffffff" stroke-width="2.5"/>
      <polygon points="76,10 64,10 64,22 76,22 71,16" fill="#ffffff" stroke-width="2.5"/>
      <rect x="14" y="8" width="52" height="14" rx="3" fill="#ffffff" stroke-width="3"/>
      <rect x="18" y="58" width="44" height="12" rx="3" fill="#ffffff" stroke-width="3"/>
    `),
  },
  {
    id: 'shield',
    name: 'Hero Shield',
    padding: { top: 44, right: 48, bottom: 68, left: 48 },
    previewSvg: wrapPreview(`
      <path d="M14 14 Q40 8 66 14 V42 C66 56 54 66 40 72 C26 66 14 56 14 42 Z" fill="#ffffff" stroke-width="3.5"/>
      <path d="M21 20 Q40 16 59 20 V41 C59 52 50 60 40 65 C30 60 21 52 21 41 Z" stroke-width="2"/>
    `),
  },
  {
    id: 'speech',
    name: 'Comic Bubble',
    padding: { top: 34, right: 34, bottom: 72, left: 34 },
    previewSvg: wrapPreview(`
      <path d="M18 12 H62 C68 12 72 16 72 22 V48 C72 54 68 58 62 58 H34 L18 72 L22 58 H18 C12 58 8 54 8 48 V22 C8 16 12 12 18 12 Z" fill="#ffffff" stroke-width="3.5"/>
    `),
  },
  {
    id: 'possum-ears',
    name: 'Possum Ears',
    padding: { top: 72, right: 32, bottom: 34, left: 32 },
    previewSvg: wrapPreview(`
      <ellipse cx="22" cy="20" rx="10" ry="13" transform="rotate(-18 22 20)" fill="#ffffff" stroke-width="3.2"/>
      <ellipse cx="58" cy="20" rx="10" ry="13" transform="rotate(18 58 20)" fill="#ffffff" stroke-width="3.2"/>
      <rect x="10" y="24" width="60" height="46" rx="14" fill="#ffffff" stroke-width="3.5"/>
    `),
  },
  {
    id: 'belongs-to',
    name: 'Belongs To',
    padding: { top: 82, right: 28, bottom: 30, left: 28 },
    previewSvg: wrapPreview(`
      <rect x="10" y="10" width="60" height="60" rx="7" fill="#ffffff" stroke-width="3.5"/>
      <path d="M10 17 C10 13 13 10 17 10 H63 C67 10 70 13 70 17 V28 H10 Z" fill="#000000" stroke-width="3"/>
      <path d="M22 19 H58" stroke="#ffffff" stroke-width="3"/>
    `),
  },
];

/**
 * Look up a frame definition by ID.
 * @param {string} id
 */
export function getFrameById(id) {
  return FRAMES.find((f) => f.id === id) || FRAMES[0];
}

// ============================================================================
// Canvas Drawing Helpers
// ============================================================================

function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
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

function drawStar(ctx, cx, cy, outerR, innerR, points = 5, fill = '#ffffff', stroke = '#000000', lineWidth = 4) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / points - Math.PI / 2;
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
  if (stroke && lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Mask everything OUTSIDE a closed silhouette path with opaque #ffffff so
 * full-bleed photos underneath get cleanly clipped into custom frame shapes.
 */
function maskOutsidePath(ctx, width, height, traceInnerFn) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  traceInnerFn(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.restore();
}

function drawStarsFrame(ctx, w, h, u) {
  const m = 16 * u;
  const inner = 26 * u;
  const r = 16 * u;

  // Mask outer margin cleanly
  maskOutsidePath(ctx, w, h, (c) => traceRoundedRect(c, m, m, w - 2 * m, h - 2 * m, r));

  // Outer bold rounded frame
  ctx.beginPath();
  traceRoundedRect(ctx, m, m, w - 2 * m, h - 2 * m, r);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 6 * u;
  ctx.stroke();

  // Inner crisp parallel frame
  ctx.beginPath();
  traceRoundedRect(ctx, inner, inner, w - 2 * inner, h - 2 * inner, Math.max(6, r - 6 * u));
  ctx.lineWidth = 3 * u;
  ctx.stroke();

  // Four corner 5-point stars (filled opaque white to break cleanly over frame corners)
  const starOffset = 25 * u;
  const outerR = 20 * u;
  const innerR = 9 * u;
  const corners = [
    [starOffset, starOffset],
    [w - starOffset, starOffset],
    [starOffset, h - starOffset],
    [w - starOffset, h - starOffset],
  ];
  for (const [cx, cy] of corners) {
    drawStar(ctx, cx, cy, outerR, innerR, 5, '#ffffff', '#000000', 4.2 * u);
  }

  // Small accent stars at mid-top & mid-bottom if wide enough
  if (w >= 240) {
    drawStar(ctx, w / 2, m, 11 * u, 5 * u, 5, '#000000', null, 0);
    drawStar(ctx, w / 2, h - m, 11 * u, 5 * u, 5, '#000000', null, 0);
  }
}

function traceCloudPerimeter(ctx, w, h, u) {
  const pad = 31 * u;
  const x0 = pad;
  const x1 = w - pad;
  const y0 = pad;
  const y1 = h - pad;
  const spanW = Math.max(40, x1 - x0);
  const spanH = Math.max(40, y1 - y0);

  const targetStep = 40 * u;
  const nx = Math.max(3, Math.round(spanW / targetStep));
  const ny = Math.max(3, Math.round(spanH / targetStep));
  const dx = spanW / nx;
  const dy = spanH / ny;

  // Build clockwise ring of overlapping cloud puff circles
  const circles = [];
  const rTop = Math.max(dx * 0.62, 18 * u);
  const rSide = Math.max(dy * 0.62, 18 * u);
  const rCorner = Math.max(rTop, rSide) * 0.96;

  // Top-left corner -> top edge
  circles.push({ x: x0, y: y0, r: rCorner });
  for (let i = 1; i < nx; i++) {
    circles.push({ x: x0 + i * dx, y: y0 - 2 * u, r: rTop });
  }
  // Top-right corner -> right edge
  circles.push({ x: x1, y: y0, r: rCorner });
  for (let i = 1; i < ny; i++) {
    circles.push({ x: x1 + 2 * u, y: y0 + i * dy, r: rSide });
  }
  // Bottom-right corner -> bottom edge
  circles.push({ x: x1, y: y1, r: rCorner });
  for (let i = 1; i < nx; i++) {
    circles.push({ x: x1 - i * dx, y: y1 + 2 * u, r: rTop });
  }
  // Bottom-left corner -> left edge
  circles.push({ x: x0, y: y1, r: rCorner });
  for (let i = 1; i < ny; i++) {
    circles.push({ x: x0 - 2 * u, y: y1 - i * dy, r: rSide });
  }

  // Compute exact outer intersection cusps between consecutive overlapping circles
  const n = circles.length;
  const cusps = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = circles[i];
    const b = circles[(i + 1) % n];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const d = Math.hypot(vx, vy) || 1;
    const distA = (a.r * a.r - b.r * b.r + d * d) / (2 * d);
    const hPerp = Math.sqrt(Math.max(0, a.r * a.r - distA * distA));
    // Left-hand normal in Y-down coordinates points outward for clockwise ring
    const px = a.x + (distA / d) * vx + (hPerp / d) * vy;
    const py = a.y + (distA / d) * vy - (hPerp / d) * vx;
    cusps[i] = { x: px, y: py };
  }

  // Trace single clean outer envelope arc by arc
  for (let i = 0; i < n; i++) {
    const c = circles[i];
    const prev = cusps[(i - 1 + n) % n];
    const next = cusps[i];
    const aStart = Math.atan2(prev.y - c.y, prev.x - c.x);
    const aEnd = Math.atan2(next.y - c.y, next.x - c.x);
    if (i === 0) {
      ctx.moveTo(prev.x, prev.y);
    }
    ctx.arc(c.x, c.y, c.r, aStart, aEnd, false);
  }
  ctx.closePath();
}

function drawCloudFrame(ctx, w, h, u) {
  maskOutsidePath(ctx, w, h, (c) => traceCloudPerimeter(c, w, h, u));

  ctx.beginPath();
  traceCloudPerimeter(ctx, w, h, u);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 6.5 * u;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function traceDinoChompPath(ctx, w, h, u) {
  const m = 14 * u;
  const r = 14 * u;
  const chompW = Math.min(116 * u, w * 0.34);
  const chompH = Math.min(112 * u, h * 0.32);

  // Start top-left rounded corner, go clockwise with big toothy chomps at top-right & bottom-left!
  ctx.moveTo(m + r, m);
  // Top edge up to top-right dino bite
  const trX = w - m - chompW;
  ctx.lineTo(trX, m);
  // Jagged bite mark cutting across top-right corner
  ctx.lineTo(trX + chompW * 0.16, m + chompH * 0.28);
  ctx.lineTo(trX + chompW * 0.36, m + chompH * 0.14);
  ctx.lineTo(trX + chompW * 0.48, m + chompH * 0.48);
  ctx.lineTo(trX + chompW * 0.72, m + chompH * 0.38);
  ctx.lineTo(trX + chompW * 0.76, m + chompH * 0.72);
  ctx.lineTo(w - m, m + chompH);

  // Right edge down to bottom-right rounded corner
  ctx.lineTo(w - m, h - m - r);
  ctx.quadraticCurveTo(w - m, h - m, w - m - r, h - m);

  // Bottom edge leftward to bottom-left dino bite
  const blX = m + chompW;
  ctx.lineTo(blX, h - m);
  // Jagged bite mark cutting across bottom-left corner
  ctx.lineTo(blX - chompW * 0.16, h - m - chompH * 0.28);
  ctx.lineTo(blX - chompW * 0.36, h - m - chompH * 0.14);
  ctx.lineTo(blX - chompW * 0.48, h - m - chompH * 0.48);
  ctx.lineTo(blX - chompW * 0.72, h - m - chompH * 0.38);
  ctx.lineTo(blX - chompW * 0.76, h - m - chompH * 0.72);
  ctx.lineTo(m, h - m - chompH);

  // Left edge back to top-left corner
  ctx.lineTo(m, m + r);
  ctx.quadraticCurveTo(m, m, m + r, m);
  ctx.closePath();
}

function drawDinoChompFrame(ctx, w, h, u) {
  maskOutsidePath(ctx, w, h, (c) => traceDinoChompPath(c, w, h, u));

  ctx.beginPath();
  traceDinoChompPath(ctx, w, h, u);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 7 * u;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Playful little floating chomp crumb triangles outside the bitten corners
  const crumbs = [
    [w - 28 * u, 28 * u, 9 * u],
    [w - 50 * u, 16 * u, 6 * u],
    [28 * u, h - 28 * u, 9 * u],
    [52 * u, h - 18 * u, 6 * u],
  ];
  for (const [cx, cy, sz] of crumbs) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - sz);
    ctx.lineTo(cx + sz, cy + sz * 0.7);
    ctx.lineTo(cx - sz * 0.8, cy + sz * 0.5);
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
  }
}

function drawCautionFrame(ctx, w, h, u) {
  const m = 12 * u;
  const bandH = Math.min(34 * u, h * 0.16);
  const innerW = w - 2 * m;

  // Mask very outer edge
  maskOutsidePath(ctx, w, h, (c) => traceRoundedRect(c, m, m, innerW, h - 2 * m, 6 * u));

  // Helper to draw clipped diagonal black/white hazard band
  const drawHazardBar = (y) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(m, y, innerW, bandH);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#000000';
    const stripeW = 20 * u;
    const period = stripeW * 2;
    for (let x = -bandH - period; x < w + period; x += period) {
      ctx.beginPath();
      ctx.moveTo(x, y + bandH);
      ctx.lineTo(x + bandH, y);
      ctx.lineTo(x + bandH + stripeW, y);
      ctx.lineTo(x + stripeW, y + bandH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5 * u;
    ctx.strokeRect(m, y, innerW, bandH);
  };

  drawHazardBar(m);
  drawHazardBar(h - m - bandH);

  // Thick outer border rails connecting top & bottom hazard bands
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 6 * u;
  ctx.strokeRect(m, m, innerW, h - 2 * m);

  // Inner thin rail accents
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  ctx.moveTo(m + 8 * u, m + bandH + 4 * u);
  ctx.lineTo(m + 8 * u, h - m - bandH - 4 * u);
  ctx.moveTo(w - m - 8 * u, m + bandH + 4 * u);
  ctx.lineTo(w - m - 8 * u, h - m - bandH - 4 * u);
  ctx.stroke();
}

function drawRibbonFrame(ctx, w, h, u) {
  const sideM = 20 * u;
  const topY = 26 * u;
  const botY = h - 26 * u;

  // Mask outer margin outside main box
  maskOutsidePath(ctx, w, h, (c) => traceRoundedRect(c, sideM, topY, w - 2 * sideM, botY - topY, 10 * u));

  // Double frame box
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5.5 * u;
  ctx.beginPath();
  traceRoundedRect(ctx, sideM, topY, w - 2 * sideM, botY - topY, 10 * u);
  ctx.stroke();

  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  traceRoundedRect(
    ctx,
    sideM + 8 * u,
    topY + 8 * u,
    w - 2 * (sideM + 8 * u),
    botY - topY - 16 * u,
    6 * u
  );
  ctx.stroke();

  // Helper for classic folded swallowtail ribbon banner
  const drawBanner = (cy, barW, barH) => {
    const x0 = (w - barW) / 2;
    const y0 = cy - barH / 2;
    const tailW = 28 * u;
    const tailDrop = 7 * u;

    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4.5 * u;
    ctx.lineJoin = 'round';

    // Left swallowtail wing
    ctx.beginPath();
    ctx.moveTo(x0 + 10 * u, y0 + tailDrop);
    ctx.lineTo(x0 - tailW, y0 + tailDrop);
    ctx.lineTo(x0 - tailW + 12 * u, y0 + tailDrop + barH / 2);
    ctx.lineTo(x0 - tailW, y0 + tailDrop + barH);
    ctx.lineTo(x0 + 10 * u, y0 + tailDrop + barH);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();

    // Right swallowtail wing
    ctx.beginPath();
    ctx.moveTo(x0 + barW - 10 * u, y0 + tailDrop);
    ctx.lineTo(x0 + barW + tailW, y0 + tailDrop);
    ctx.lineTo(x0 + barW + tailW - 12 * u, y0 + tailDrop + barH / 2);
    ctx.lineTo(x0 + barW + tailW, y0 + tailDrop + barH);
    ctx.lineTo(x0 + barW - 10 * u, y0 + tailDrop + barH);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();

    // Little dark triangular fold shadows
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + barH);
    ctx.lineTo(x0 + 10 * u, y0 + barH + tailDrop);
    ctx.lineTo(x0 + 10 * u, y0 + barH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x0 + barW, y0 + barH);
    ctx.lineTo(x0 + barW - 10 * u, y0 + barH + tailDrop);
    ctx.lineTo(x0 + barW - 10 * u, y0 + barH);
    ctx.closePath();
    ctx.fill();

    // Front ribbon face
    ctx.beginPath();
    traceRoundedRect(ctx, x0, y0, barW, barH, 6 * u);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();

    // Decorative centered dots/stars on ribbon
    const dotY = cy;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(x0 + 20 * u, dotY, 3.5 * u, 0, Math.PI * 2);
    ctx.arc(x0 + barW - 20 * u, dotY, 3.5 * u, 0, Math.PI * 2);
    ctx.fill();
    drawStar(ctx, w / 2, dotY, 9 * u, 4 * u, 5, '#000000', null, 0);

    ctx.restore();
  };

  const bannerW = Math.min(w - 86 * u, 264 * u);
  drawBanner(28 * u, bannerW, 28 * u);
  drawBanner(h - 32 * u, bannerW * 0.86, 24 * u);
}

function traceShieldPath(ctx, w, h, inset) {
  const x0 = inset;
  const x1 = w - inset;
  const topY = inset + 12;
  const crestDrop = Math.min(14, (h - 2 * inset) * 0.05);
  const sideEnd = inset + (h - 2 * inset) * 0.56;
  const botY = h - inset;

  ctx.moveTo(x0, topY);
  // Gentle heroic crown curve across top
  ctx.quadraticCurveTo(w / 2, inset - crestDrop * 0.3, x1, topY);
  // Vertical upper right wall
  ctx.lineTo(x1, sideEnd);
  // Sweeping curve to bottom apex
  ctx.bezierCurveTo(x1, sideEnd + (botY - sideEnd) * 0.56, w * 0.72, botY - (botY - sideEnd) * 0.18, w / 2, botY);
  // Sweeping curve up left side
  ctx.bezierCurveTo(w * 0.28, botY - (botY - sideEnd) * 0.18, x0, sideEnd + (botY - sideEnd) * 0.56, x0, sideEnd);
  ctx.closePath();
}

function drawShieldFrame(ctx, w, h, u) {
  const outerInset = 18 * u;
  const innerInset = 29 * u;

  maskOutsidePath(ctx, w, h, (c) => traceShieldPath(c, w, h, outerInset));

  // Bold outer shield outline
  ctx.beginPath();
  traceShieldPath(ctx, w, h, outerInset);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 7 * u;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Inner parallel crest border
  ctx.beginPath();
  traceShieldPath(ctx, w, h, innerInset);
  ctx.lineWidth = 3 * u;
  ctx.stroke();

  // Top crest star emblem
  drawStar(ctx, w / 2, outerInset + 10 * u, 13 * u, 5.5 * u, 5, '#ffffff', '#000000', 3.5 * u);
}

function traceSpeechBubblePath(ctx, w, h, u) {
  const m = 14 * u;
  const tailH = Math.min(44 * u, h * 0.2);
  const boxBottom = h - m - tailH;
  const r = 28 * u;
  const tailBaseRight = Math.min(w * 0.36, 146 * u);
  const tailBaseLeft = Math.max(m + r + 8 * u, 68 * u);
  const tailTipX = Math.max(m + 24 * u, 54 * u);
  const tailTipY = h - m;

  ctx.moveTo(m + r, m);
  ctx.lineTo(w - m - r, m);
  ctx.quadraticCurveTo(w - m, m, w - m, m + r);
  ctx.lineTo(w - m, boxBottom - r);
  ctx.quadraticCurveTo(w - m, boxBottom, w - m - r, boxBottom);
  // Bottom edge to comic tail
  ctx.lineTo(tailBaseRight, boxBottom);
  ctx.lineTo(tailTipX, tailTipY);
  ctx.lineTo(tailBaseLeft, boxBottom);
  ctx.lineTo(m + r, boxBottom);
  ctx.quadraticCurveTo(m, boxBottom, m, boxBottom - r);
  ctx.lineTo(m, m + r);
  ctx.quadraticCurveTo(m, m, m + r, m);
  ctx.closePath();
}

function drawSpeechFrame(ctx, w, h, u) {
  maskOutsidePath(ctx, w, h, (c) => traceSpeechBubblePath(c, w, h, u));

  ctx.beginPath();
  traceSpeechBubblePath(ctx, w, h, u);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 7 * u;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle comic highlight arc in top-left corner
  ctx.beginPath();
  ctx.arc(44 * u, 44 * u, 16 * u, Math.PI * 1.08, Math.PI * 1.42);
  ctx.lineWidth = 4 * u;
  ctx.stroke();
}

function drawPossumEarsFrame(ctx, w, h, u) {
  const m = 16 * u;
  const topY = Math.min(54 * u, h * 0.2);
  const boxW = w - 2 * m;
  const boxH = h - topY - m;
  const r = 30 * u;

  // Mask outside main rounded box first (above topY and around sides)
  maskOutsidePath(ctx, w, h, (c) => traceRoundedRect(c, m, topY, boxW, boxH, r));

  // Draw cute rounded possum ears peeking cleanly above the frame
  const drawEar = (cx, cy, rot) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    // Outer ear
    ctx.beginPath();
    ctx.ellipse(0, 0, 30 * u, 38 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 7 * u;
    ctx.stroke();

    // Inner ear line
    ctx.beginPath();
    ctx.ellipse(0, 4 * u, 15 * u, 21 * u, 0, 0, Math.PI * 2);
    ctx.lineWidth = 4.5 * u;
    ctx.stroke();

    ctx.restore();
  };

  // Draw cute rounded possum ears clipped strictly outside the main frame rim
  // so they tuck cleanly behind the border without overlapping inner photos/text!
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  traceRoundedRect(ctx, m, topY, boxW, boxH, r);
  ctx.clip('evenodd');
  drawEar(m + 52 * u, topY + 2 * u, -0.34);
  drawEar(w - m - 52 * u, topY + 2 * u, 0.34);
  ctx.restore();

  // Main rounded frame outline
  ctx.beginPath();
  traceRoundedRect(ctx, m, topY, boxW, boxH, r);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 7 * u;
  ctx.stroke();

  // Cute little possum fur tuft at top-center
  ctx.beginPath();
  ctx.moveTo(w / 2 - 14 * u, topY);
  ctx.quadraticCurveTo(w / 2 - 4 * u, topY - 14 * u, w / 2, topY - 4 * u);
  ctx.quadraticCurveTo(w / 2 + 6 * u, topY - 16 * u, w / 2 + 14 * u, topY);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 5 * u;
  ctx.stroke();

  // Tiny playful whisker ticks on left & right sides near bottom
  const wy = h - m - 44 * u;
  ctx.lineWidth = 4 * u;
  ctx.beginPath();
  ctx.moveTo(m - 8 * u, wy - 6 * u);
  ctx.lineTo(m + 10 * u, wy - 2 * u);
  ctx.moveTo(m - 8 * u, wy + 8 * u);
  ctx.lineTo(m + 10 * u, wy + 5 * u);
  ctx.moveTo(w - m + 8 * u, wy - 6 * u);
  ctx.lineTo(w - m - 10 * u, wy - 2 * u);
  ctx.moveTo(w - m + 8 * u, wy + 8 * u);
  ctx.lineTo(w - m - 10 * u, wy + 5 * u);
  ctx.stroke();
}

function drawBelongsToFrame(ctx, w, h, u) {
  const m = 14 * u;
  const innerW = w - 2 * m;
  const headerH = Math.min(54 * u, h * 0.22);
  const r = 14 * u;

  maskOutsidePath(ctx, w, h, (c) => traceRoundedRect(c, m, m, innerW, h - 2 * m, r));

  // Solid black top header banner with rounded top corners
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(m + r, m);
  ctx.lineTo(w - m - r, m);
  ctx.quadraticCurveTo(w - m, m, w - m, m + r);
  ctx.lineTo(w - m, m + headerH);
  ctx.lineTo(m, m + headerH);
  ctx.lineTo(m, m + r);
  ctx.quadraticCurveTo(m, m, m + r, m);
  ctx.closePath();
  ctx.fillStyle = '#000000';
  ctx.fill();

  // Crisp bold white header text
  const fontSize = Math.round(Math.min(24 * u, headerH * 0.48));
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${fontSize}px "Fredoka", "Nunito", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THIS BELONGS TO', w / 2, m + headerH * 0.52);

  // Cute white flank stars inside header
  drawStar(ctx, m + 26 * u, m + headerH * 0.5, 9 * u, 4 * u, 5, '#ffffff', null, 0);
  drawStar(ctx, w - m - 26 * u, m + headerH * 0.5, 9 * u, 4 * u, 5, '#ffffff', null, 0);
  ctx.restore();

  // Outer thick frame around full box
  ctx.beginPath();
  traceRoundedRect(ctx, m, m, innerW, h - 2 * m, r);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 6.5 * u;
  ctx.stroke();

  // Inner accent border below banner
  ctx.beginPath();
  traceRoundedRect(
    ctx,
    m + 9 * u,
    m + headerH + 9 * u,
    innerW - 18 * u,
    h - 2 * m - headerH - 18 * u,
    8 * u
  );
  ctx.lineWidth = 2.5 * u;
  ctx.stroke();
}

/**
 * Draw a crisp pure-black thermal-friendly frame directly onto a 2D canvas.
 * Safe to invoke on top of existing badge text or photo strip pixels.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} frameId
 * @param {number} width
 * @param {number} height
 */
export function drawFrameOnCanvas(ctx, frameId, width, height) {
  if (!ctx || !frameId || frameId === 'none' || width <= 0 || height <= 0) {
    return;
  }

  const u = Math.max(0.45, Math.min(1.5, width / 384));

  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';

  switch (frameId) {
    case 'stars':
      drawStarsFrame(ctx, width, height, u);
      break;
    case 'cloud':
      drawCloudFrame(ctx, width, height, u);
      break;
    case 'dino-chomp':
      drawDinoChompFrame(ctx, width, height, u);
      break;
    case 'caution':
      drawCautionFrame(ctx, width, height, u);
      break;
    case 'ribbon':
      drawRibbonFrame(ctx, width, height, u);
      break;
    case 'shield':
      drawShieldFrame(ctx, width, height, u);
      break;
    case 'speech':
      drawSpeechFrame(ctx, width, height, u);
      break;
    case 'possum-ears':
      drawPossumEarsFrame(ctx, width, height, u);
      break;
    case 'belongs-to':
      drawBelongsToFrame(ctx, width, height, u);
      break;
    default:
      break;
  }

  ctx.restore();
}
