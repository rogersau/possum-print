/**
 * Shared Sticker Library Bottom Sheet (`.sheet--library`)
 * Sticky 56px category icon rail + 3-column B&W thermal coloring sticker grid.
 * Used by Stickers mode, Draw mode ("Add sticker"), and Badges mode ("Corner sticker").
 */

import { STICKER_CATEGORIES, getStickersByCategory } from '../content/stickers.js';
import { playPop, playStamp } from '../sound.js';
import { icon } from './icons.js';

/**
 * @param {{ dialogEl: HTMLDialogElement }} opts
 * @returns {{ open: (onPick: (sticker: Object) => void, options?: { title?: string, allowNone?: boolean, onClear?: () => void }) => void, close: () => void }}
 */
export function createStickerLibrary({ dialogEl }) {
  let activeCategory = STICKER_CATEGORIES[0]?.id || 'possums';
  let activeCallback = null;
  let activeOptions = {};
  let openerEl = null;

  function render() {
    const title = activeOptions.title || 'Pick a Sticker';
    const stickers = getStickersByCategory(activeCategory);

    dialogEl.innerHTML = `
      <header class="sheet__head">
        <h2 class="sheet__title" id="library-title" tabindex="-1">${title}</h2>
        <button type="button" class="btn btn--icon btn--flat" data-action="close" aria-label="Close sticker library">
          <span class="btn__face">${icon('close', 24)}</span>
        </button>
      </header>
      <div class="library-cats rail" role="tablist" aria-label="Sticker categories">
        ${STICKER_CATEGORIES.map((cat) => {
          const selected = cat.id === activeCategory;
          return `
            <button
              type="button"
              class="btn btn--pill chip library-cat"
              role="tab"
              aria-selected="${selected ? 'true' : 'false'}"
              data-category="${cat.id}"
              aria-label="${cat.label}"
              title="${cat.label}"
            >
              <span class="btn__face">
                <span class="library-cat__icon" aria-hidden="true">${cat.iconSvg}</span>
                <span class="library-cat__label">${cat.label}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="sheet__body">
        <div class="sticker-grid" role="list" aria-label="Stickers">
          ${activeOptions.allowNone ? `
            <button type="button" class="btn sticker-tile sticker-tile--none" data-action="clear-sticker" aria-label="No sticker">
              <span class="btn__face">
                ${icon('close', 28)}
                <span class="sticker-tile__name">None</span>
              </span>
            </button>
          ` : ''}
          ${stickers.map((st) => `
            <button type="button" class="btn sticker-tile" data-sticker-id="${st.id}" aria-label="${st.name}">
              <span class="btn__face">
                <span class="sticker-tile__art" aria-hidden="true">${st.svg}</span>
                <span class="sticker-tile__name">${st.name}</span>
              </span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    // Wire close
    dialogEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      playPop();
      close();
    });

    // Wire categories
    dialogEl.querySelectorAll('[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.category;
        if (!nextCat || nextCat === activeCategory) return;
        activeCategory = nextCat;
        playPop();
        render();
        const activeBtn = dialogEl.querySelector(`[data-category="${activeCategory}"]`);
        activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        activeBtn?.focus();
      });
    });

    // Wire optional None clear
    dialogEl.querySelector('[data-action="clear-sticker"]')?.addEventListener('click', () => {
      playPop();
      const cb = activeOptions.onClear;
      close();
      cb?.();
    });

    // Wire sticker tiles
    dialogEl.querySelectorAll('[data-sticker-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.stickerId;
        const picked = stickers.find((s) => s.id === id);
        if (!picked) return;
        playStamp();
        const cb = activeCallback;
        close();
        cb?.(picked);
      });
    });
  }

  // Click backdrop to dismiss
  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl) {
      close();
    }
  });

  dialogEl.addEventListener('close', () => {
    if (openerEl && typeof openerEl.focus === 'function' && document.contains(openerEl)) {
      openerEl.focus();
    }
    openerEl = null;
  });

  function open(onPick, options = {}) {
    openerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activeCallback = typeof onPick === 'function' ? onPick : null;
    activeOptions = options || {};
    render();
    if (!dialogEl.open) {
      dialogEl.showModal();
    }
    const heading = dialogEl.querySelector('#library-title');
    heading?.focus();
  }

  function close() {
    activeCallback = null;
    if (dialogEl.open) {
      dialogEl.close();
    }
  }

  return { open, close };
}
