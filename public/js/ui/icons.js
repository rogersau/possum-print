/**
 * Crisp Inline SVG Icon Helpers for Possum Print
 *
 * Follows Astra's icon rules:
 * - 24x24 viewBox, 2.25 round strokes, simple kid-friendly silhouettes
 * - Pure local SVG strings (zero network fetches, zero emoji dependency)
 */

const ICON_PATHS = Object.freeze({
  printer:
    '<path d="M7 8V4h10v4"/>' +
    '<rect x="3" y="8" width="18" height="9" rx="2.5"/>' +
    '<path d="M7 14h10v6H7z"/>' +
    '<circle cx="17.5" cy="11.25" r="0.9" fill="currentColor" stroke="none"/>',

  'printer-off':
    '<path d="M7 8V4h10v4"/>' +
    '<path d="M5.5 8H18.5A2.5 2.5 0 0 1 21 10.5v4A2.5 2.5 0 0 1 18.5 17H17"/>' +
    '<path d="M7 17H5.5A2.5 2.5 0 0 1 3 14.5v-4A2.5 2.5 0 0 1 4.2 8.4"/>' +
    '<path d="M7 14v6h9"/>' +
    '<path d="M3 3l18 18"/>',

  download:
    '<path d="M12 4v11"/>' +
    '<path d="M7.5 11.5L12 16l4.5-4.5"/>' +
    '<path d="M4 17.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"/>',

  warning:
    '<path d="M10.4 4.2L2.8 17.5A1.8 1.8 0 0 0 4.4 20h15.2a1.8 1.8 0 0 0 1.6-2.5L13.6 4.2a1.8 1.8 0 0 0-3.2 0z"/>' +
    '<path d="M12 9.5v4"/>' +
    '<circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none"/>',

  paper:
    '<ellipse cx="9" cy="12" rx="4.5" ry="7"/>' +
    '<circle cx="9" cy="12" r="1.4"/>' +
    '<path d="M9 5h8.5c2 0 3.5 3.1 3.5 7s-1.5 7-3.5 7H9"/>' +
    '<path d="M13.5 19h6.5"/>',

  lid:
    '<path d="M4 12h16v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6z"/>' +
    '<path d="M4 12L9.5 4.5l9.5 3.5"/>' +
    '<path d="M9 16h6"/>',

  check:
    '<path d="M4.5 12.5l5 5 10-10.5"/>',

  close:
    '<path d="M6 6l12 12"/>' +
    '<path d="M18 6L6 18"/>',

  box:
    '<path d="M3.5 9h17v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V9z"/>' +
    '<path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h16a1.5 1.5 0 0 1 1.5 1.5V9h-19V5.5z"/>' +
    '<path d="M9.5 13h5"/>',

  'sound-on':
    '<path d="M4 9.5h3.5L12.5 5v14l-5-4.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z"/>' +
    '<path d="M16 9a4.5 4.5 0 0 1 0 6"/>' +
    '<path d="M18.8 6.5a8 8 0 0 1 0 11"/>',

  'sound-off':
    '<path d="M4 9.5h3.5L12.5 5v14l-5-4.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z"/>' +
    '<path d="M16 9.5l5 5"/>' +
    '<path d="M21 9.5l-5 5"/>',

  gear:
    '<circle cx="12" cy="12" r="3.2"/>' +
    '<path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>' +
    '<circle cx="12" cy="12" r="6.8"/>',

  draw:
    '<path d="M15.8 4.4l3.8 3.8L9 18.8 4 20l1.2-5L15.8 4.4z"/>' +
    '<path d="M13.6 6.6l3.8 3.8"/>',

  stickers:
    '<path d="M12 3.2l2.4 5 5.4.7-3.9 3.8 1 5.4L12 15.5l-4.9 2.6 1-5.4-3.9-3.8 5.4-.7L12 3.2z"/>' +
    '<path d="M15.5 16.5c1.8-.3 3.2-1.7 3.5-3.5"/>',

  camera:
    '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.5a2 2 0 0 1 2-2z"/>' +
    '<circle cx="12" cy="14" r="3.5"/>',

  badges:
    '<circle cx="12" cy="9.5" r="5.5"/>' +
    '<path d="M8.8 14.2L7 21l5-2.4L17 21l-1.8-6.8"/>' +
    '<circle cx="12" cy="9.5" r="1.4" fill="currentColor" stroke="none"/>',

  play:
    '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/>' +
    '<circle cx="8.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/>' +
    '<circle cx="15.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>' +
    '<circle cx="8.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>' +
    '<circle cx="15.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>',

  'star-outline':
    '<path d="M12 3.3l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.6l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.3z"/>',

  'star-filled':
    '<path fill="var(--ticket, #ffca36)" d="M12 3.3l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.6l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.3z"/>',

  ticket:
    '<path fill="var(--ticket, #ffca36)" d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z"/>' +
    '<path d="M10 6.5v11" stroke-dasharray="2 2.5"/>',

  moon:
    '<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',

  clock:
    '<circle cx="12" cy="12" r="8.5"/>' +
    '<path d="M12 7.5V12l3.2 2"/>',

  undo:
    '<path d="M8.5 7L4 11.5 8.5 16"/>' +
    '<path d="M4.5 11.5h9a5.5 5.5 0 0 1 0 11H11"/>',

  redo:
    '<path d="M15.5 7L20 11.5 15.5 16"/>' +
    '<path d="M19.5 11.5h-9a5.5 5.5 0 0 0 0 11H13"/>',

  trash:
    '<path d="M4.5 7h15"/>' +
    '<path d="M9.5 4h5"/>' +
    '<path d="M6.5 7l1 12.2a1.8 1.8 0 0 0 1.8 1.8h5.4a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/>' +
    '<path d="M10 11.5v5.5M14 11.5v5.5"/>',

  eraser:
    '<path d="M14.5 4.5l5 5-8.5 8.5H6.5l-3-3 11-10.5z"/>' +
    '<path d="M9 10l5 5"/>' +
    '<path d="M11 18h9"/>',

  plus:
    '<path d="M12 5v14"/>' +
    '<path d="M5 12h14"/>',

  minus:
    '<path d="M5 12h14"/>',

  rotate:
    '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/>' +
    '<path d="M19.5 4.5v4.5H15"/>',

  flip:
    '<path d="M12 4v16" stroke-dasharray="2 2.5"/>' +
    '<path d="M9 7.5L4 12l5 4.5v-9z"/>' +
    '<path d="M15 7.5L20 12l-5 4.5v-9z"/>',

  zoom:
    '<circle cx="10.5" cy="10.5" r="6.5"/>' +
    '<path d="M15.5 15.5L20.5 20.5"/>' +
    '<path d="M10.5 8v5M8 10.5h5"/>',

  hand:
    '<path d="M8.5 12.5V6.5a1.3 1.3 0 0 1 2.6 0v4.5"/>' +
    '<path d="M11.1 10.5V5a1.3 1.3 0 0 1 2.6 0v5.5"/>' +
    '<path d="M13.7 10.5V6.2a1.3 1.3 0 0 1 2.6 0v4.8"/>' +
    '<path d="M16.3 11V8.2a1.3 1.3 0 0 1 2.6 0v6.3a6.5 6.5 0 0 1-6.5 6.5h-1.2a5.5 5.5 0 0 1-4.8-2.8L4.7 15a1.4 1.4 0 0 1 2.3-1.5l1.5 1.5"/>',

  'camera-flip':
    '<path d="M4 9.5h2.8L8.2 7h7.6l1.4 2.5H20a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-7A1.5 1.5 0 0 1 4 9.5z"/>' +
    '<path d="M9.2 14.5a3 3 0 0 1 5.1-2.1"/>' +
    '<path d="M14.8 14.5a3 3 0 0 1-5.1 2.1"/>' +
    '<path d="M14.5 11v2h-2M9.5 18v-2h2"/>',

  upload:
    '<path d="M12 16V5"/>' +
    '<path d="M7.5 9.5L12 5l4.5 4.5"/>' +
    '<path d="M4 17.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"/>',

  shuffle:
    '<path d="M16.5 4.5l3.5 3.5-3.5 3.5"/>' +
    '<path d="M4 8h4.5c2 0 3.2 1.2 4.5 4s2.5 4 4.5 4H20"/>' +
    '<path d="M16.5 12.5l3.5 3.5-3.5 3.5"/>' +
    '<path d="M4 16h4.5c1.4 0 2.5-.6 3.4-2"/>' +
    '<path d="M14.2 9.8C15 8.6 16.1 8 17.5 8H20"/>',

  frame:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/>' +
    '<rect x="7" y="8" width="10" height="8" rx="1"/>',

  sparkle:
    '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>' +
    '<path d="M18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/>',

  stamp:
    '<path d="M10 10.5V7a2.5 2.5 0 0 1 5 0v3.5"/>' +
    '<path d="M6 15.5h12a1.5 1.5 0 0 0 1.3-2.2l-1.2-2.2A1.5 1.5 0 0 0 16.8 10H7.2a1.5 1.5 0 0 0-1.3.9L4.7 13.3A1.5 1.5 0 0 0 6 15.5z"/>' +
    '<path d="M5 19h14"/>',

  save:
    '<path d="M5 4h11l3 3v12a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V5.5A1.5 1.5 0 0 1 5 4z"/>' +
    '<path d="M8 4v5h7V4"/>' +
    '<rect x="7.5" y="13" width="9" height="7" rx="1"/>',

  'chevron-left':
    '<path d="M15 5.5L8.5 12 15 18.5"/>',

  'chevron-right':
    '<path d="M9 5.5L15.5 12 9 18.5"/>',

  lock:
    '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/>' +
    '<path d="M8.5 11V7.8a3.5 3.5 0 0 1 7 0V11"/>' +
    '<circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>',

  refresh:
    '<path d="M19.5 12a7.5 7.5 0 1 1-1.9-5"/>' +
    '<path d="M19.5 4.5v4.8h-4.8"/>',

  menu:
    '<path d="M4.5 7h15"/>' +
    '<path d="M4.5 12h15"/>' +
    '<path d="M4.5 17h15"/>',

  more:
    '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>' +
    '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>' +
    '<circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',

  'chevron-down':
    '<path d="M5.5 9L12 15.5 18.5 9"/>',

  sliders:
    '<path d="M4 7h4M12 7h8"/>' +
    '<circle cx="10" cy="7" r="2"/>' +
    '<path d="M4 12h10M18 12h2"/>' +
    '<circle cx="16" cy="12" r="2"/>' +
    '<path d="M4 17h3M11 17h9"/>' +
    '<circle cx="9" cy="17" r="2"/>',

  'arrow-up':
    '<path d="M12 19V5"/>' +
    '<path d="M6.5 10.5L12 5l5.5 5.5"/>',

  'arrow-down':
    '<path d="M12 5v14"/>' +
    '<path d="M6.5 13.5L12 19l5.5-5.5"/>',

  'arrow-left':
    '<path d="M19 12H5"/>' +
    '<path d="M10.5 6.5L5 12l5.5 5.5"/>',

  'arrow-right':
    '<path d="M5 12h14"/>' +
    '<path d="M13.5 6.5L19 12l-5.5 5.5"/>',

  image:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/>' +
    '<circle cx="8.5" cy="9.5" r="1.4" fill="currentColor" stroke="none"/>' +
    '<path d="M4.5 17l4.8-4.8 3.2 3.2 2.5-2.5 4.5 4.1"/>',

  font:
    '<path d="M3 18L7 6l4 12"/>' +
    '<path d="M4.5 14h5"/>' +
    '<path d="M15 11.4c.7-.8 1.8-1.4 3-1.4 1.7 0 2.8 1 2.8 2.6V18"/>' +
    '<path d="M20.8 14.3h-3.2c-1.5 0-2.6.8-2.6 1.85S16.1 18 17.6 18c1.3 0 2.4-.6 3.2-1.6"/>',

  mirror:
    '<path d="M12 3v18" stroke-dasharray="1 3.25" stroke-width="1.8"/>' +
    '<path d="M8.8 10C8.2 6.2 3.2 5.4 3.2 9.4c0 2 1.6 3.2 2.8 3.6-1.8.8-1.8 5 1 4.6 1.2-.2 1.8-1.6 1.8-3Z"/>' +
    '<path d="M15.2 10C15.8 6.2 20.8 5.4 20.8 9.4c0 2-1.6 3.2-2.8 3.6 1.8.8 1.8 5-1 4.6-1.2-.2-1.8-1.6-1.8-3Z"/>',

  'mirror-4':
    '<path d="M12 3v18" stroke-dasharray="1 3.25" stroke-width="1.8"/>' +
    '<path d="M3 12h18" stroke-dasharray="1 3.25" stroke-width="1.8"/>' +
    '<path d="M8.5 8.5Q4.2 8.8 4.2 4.2Q8.8 4.2 8.5 8.5Z"/>' +
    '<path d="M15.5 8.5Q19.8 8.8 19.8 4.2Q15.2 4.2 15.5 8.5Z"/>' +
    '<path d="M8.5 15.5Q4.2 15.2 4.2 19.8Q8.8 19.8 8.5 15.5Z"/>' +
    '<path d="M15.5 15.5Q19.8 15.2 19.8 19.8Q15.2 19.8 15.5 15.5Z"/>',
});

/**
 * Return an inline SVG markup string for the named icon.
 * Leaves default 28px sizing to CSS `.icon` (so context rules like `.mode .icon` work cleanly),
 * and pins explicit non-default sizes via inline width/height style so `.icon` does not clobber them.
 *
 * @param {string} name
 * @param {number} [size=28]
 * @returns {string}
 */
export function icon(name, size = 28) {
  const safeSize = Math.max(8, Math.round(Number(size) || 28));
  const key = Object.prototype.hasOwnProperty.call(ICON_PATHS, name) ? name : 'sparkle';
  const body = ICON_PATHS[key];
  const sizeStyle =
    safeSize !== 28
      ? ` style="width:${safeSize}px;height:${safeSize}px;flex:0 0 ${safeSize}px;"`
      : '';
  return (
    `<svg class="icon icon--${key}" viewBox="0 0 24 24" width="${safeSize}" height="${safeSize}"${sizeStyle} ` +
    `stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" ` +
    `fill="none" aria-hidden="true" focusable="false">${body}</svg>`
  );
}

/**
 * Return a 32x16 four-segment battery SVG (or `?` when percent is null/unknown).
 * Inline dimensions prevent parent `.printer svg` 24x24 rules from squishing the 2:1 battery shape.
 *
 * @param {number|null|undefined} percent
 * @returns {string}
 */
export function batteryIcon(percent) {
  const isKnown = percent !== null && percent !== undefined && Number.isFinite(Number(percent));
  let inner = '';

  if (!isKnown) {
    inner =
      '<text x="13.75" y="11.6" text-anchor="middle" fill="currentColor" stroke="none" ' +
      'font-family="var(--font-display, system-ui, sans-serif)" font-size="10.5" font-weight="700">?</text>';
  } else {
    const pct = Math.max(0, Math.min(100, Number(percent)));
    const filledSegments = pct <= 0 ? 0 : Math.min(4, Math.ceil(pct / 25));
    const lowColor = pct <= 20 ? 'var(--danger, #b52136)' : 'currentColor';
    const xs = [4.25, 9.25, 14.25, 19.25];
    inner = xs
      .map((x, idx) => {
        const active = idx < filledSegments;
        return active
          ? `<rect x="${x}" y="4.5" width="3.5" height="7" rx="0.9" fill="${lowColor}" stroke="none"/>`
          : `<rect x="${x}" y="4.5" width="3.5" height="7" rx="0.9" fill="currentColor" fill-opacity="0.18" stroke="none"/>`;
      })
      .join('');
  }

  return (
    '<svg class="icon icon--battery" viewBox="0 0 32 16" width="32" height="16" ' +
    'style="width:32px;height:16px;flex:0 0 32px;" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'fill="none" aria-hidden="true" focusable="false">' +
    '<rect x="1.5" y="2" width="24.5" height="12" rx="3"/>' +
    '<path d="M28.5 5.5v5" stroke-width="2.5"/>' +
    inner +
    '</svg>'
  );
}

/**
 * Return the sleeping possum mascot (112px default) paired with a cute moon + Zzz SVG badge
 * for the zero-tickets "Nap time" state.
 *
 * @param {number} [size=112]
 * @returns {string}
 */
export function sleepingMascotMarkup(size = 112) {
  const safeSize = Math.max(32, Math.round(Number(size) || 112));
  const badgeW = Math.max(26, Math.round(safeSize * 0.5));
  const badgeH = Math.round(badgeW * 0.86);
  return (
    `<div class="nap-view__art sleeping-mascot" aria-hidden="true" ` +
      `style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:${safeSize + Math.round(badgeW * 0.42)}px;height:${safeSize}px;">` +
      `<img class="sleeping-mascot__img" src="./assets/icons/mascot.svg" alt="" width="${safeSize}" height="${safeSize}" style="width:${safeSize}px;height:${safeSize}px;object-fit:contain;">` +
      `<svg class="sleeping-mascot__badge" viewBox="0 0 56 48" width="${badgeW}" height="${badgeH}" ` +
        `style="position:absolute;top:-4px;right:0;width:${badgeW}px;height:${badgeH}px;pointer-events:none;" aria-hidden="true" focusable="false">` +
        '<path fill="var(--ticket, #ffca36)" stroke="var(--ink, #302939)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" ' +
          'd="M23.5 19.5A9.5 9.5 0 0 1 11.8 7.8a10 10 0 1 0 11.7 11.7z"/>' +
        '<text x="28" y="20" fill="var(--ink, #302939)" font-family="var(--font-display, system-ui, sans-serif)" font-size="13" font-weight="700">Z</text>' +
        '<text x="38" y="30" fill="var(--ink, #302939)" font-family="var(--font-display, system-ui, sans-serif)" font-size="11" font-weight="700">z</text>' +
        '<text x="45" y="38" fill="var(--ink, #302939)" font-family="var(--font-display, system-ui, sans-serif)" font-size="9" font-weight="700">z</text>' +
      '</svg>' +
    '</div>'
  );
}
