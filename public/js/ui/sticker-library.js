/**
 * Shared Sticker Library Bottom Sheet (`.sheet--library`) — v2
 * Sticky 56px category icon rail + 3-column borderless white B&W thermal sticker grid.
 * Used by Stickers mode, Draw mode ("Add sticker"), and Badges mode ("Corner sticker").
 */

import { STICKER_CATEGORIES, getStickersByCategory } from '../content/stickers.js';
import { playPop, playStamp } from '../sound.js';
import { icon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * @param {{ dialogEl: HTMLDialogElement }} opts
 * @returns {{ open: (onPick: (sticker: Object) => void, options?: { title?: string, allowNone?: boolean, onClear?: () => void }) => void, close: () => void }}
 */
export function createStickerLibrary({ dialogEl }) {
  let activeCategory = STICKER_CATEGORIES[0]?.id || 'possums';
  let activeCallback = null;
  let activeOptions = {};
  let openerEl = null;

  function selectCategory(nextCat, focusTab = true) {
    if (!nextCat || nextCat === activeCategory) return;
    activeCategory = nextCat;
    playPop();
    render();
    const activeBtn = dialogEl.querySelector(`[data-category="${activeCategory}"]`);
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
      if (focusTab) activeBtn.focus();
    }
  }

  function render() {
    const title = activeOptions.title || 'Pick a Sticker';
    const stickers = getStickersByCategory(activeCategory);

    dialogEl.innerHTML = `
      <header class="sheet__head">
        <h2 class="sheet__title" id="library-title" tabindex="-1">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn--icon" data-action="close" aria-label="Close sticker library">
          <span class="btn__face">${icon('close', 24)}</span>
        </button>
      </header>
      <div class="library-cats rail" role="tablist" aria-label="Sticker categories">
        ${STICKER_CATEGORIES.map((cat) => {
          const selected = cat.id === activeCategory;
          const safeLabel = escapeHtml(cat.label);
          return `
            <button
              type="button"
              class="btn btn--tool chip library-cat"
              role="tab"
              aria-selected="${selected ? 'true' : 'false'}"
              tabindex="${selected ? '0' : '-1'}"
              data-category="${escapeHtml(cat.id)}"
              aria-label="${safeLabel}"
            >
              <span class="btn__face">
                <span class="library-cat__icon" aria-hidden="true">${cat.iconSvg}</span>
                <span class="library-cat__label">${safeLabel}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="sheet__body">
        <div class="sticker-grid" role="group" aria-label="Stickers">
          ${activeOptions.allowNone ? `
            <button type="button" class="btn sticker-tile sticker-tile--none" data-action="clear-sticker" aria-label="No sticker">
              <span class="btn__face">
                ${icon('close', 28)}
                <span class="sticker-tile__name">None</span>
              </span>
            </button>
          ` : ''}
          ${stickers.map((st) => {
            const safeName = escapeHtml(st.name);
            return `
              <button type="button" class="btn sticker-tile" data-sticker-id="${escapeHtml(st.id)}" aria-label="${safeName}">
                <span class="btn__face">
                  <span class="sticker-tile__art" aria-hidden="true">${st.svg}</span>
                  <span class="sticker-tile__name">${safeName}</span>
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // Wire close
    dialogEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      playPop();
      close();
    });

    // Wire categories + arrow key tab navigation
    const catButtons = Array.from(dialogEl.querySelectorAll('[data-category]'));
    catButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        selectCategory(btn.dataset.category, true);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = catButtons[(idx + 1) % catButtons.length];
          selectCategory(next?.dataset.category, true);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = catButtons[(idx - 1 + catButtons.length) % catButtons.length];
          selectCategory(prev?.dataset.category, true);
        } else if (e.key === 'Home') {
          e.preventDefault();
          selectCategory(catButtons[0]?.dataset.category, true);
        } else if (e.key === 'End') {
          e.preventDefault();
          selectCategory(catButtons[catButtons.length - 1]?.dataset.category, true);
        }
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
    const activeBtn = dialogEl.querySelector(`[data-category="${activeCategory}"]`);
    activeBtn?.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
  }

  function close() {
    activeCallback = null;
    if (dialogEl.open) {
      dialogEl.close();
    }
  }

  return { open, close };
}
