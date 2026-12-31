import test from 'node:test';
import assert from 'node:assert/strict';

import {
  listSavedStickers,
  saveSticker,
  deleteSavedSticker,
  clearSavedStickers,
} from '../public/js/storage.js';
import {
  getSettings,
  updateSettings,
  resetSettings,
  getDailyState,
  canPrint,
  recordPrint,
  addBonusTickets,
  resetDailyUsage,
  generateMathChallenge,
  verifyMathChallenge,
} from '../public/js/guardrails.js';

const VALID_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('storage: validates image data URLs and enforces 16-item cap', () => {
  clearSavedStickers();

  // Reject unsafe or malformed URLs
  assert.equal(saveSticker({ dataUrl: 'javascript:alert(1)', title: 'Bad' }), null);
  assert.equal(saveSticker({ dataUrl: 'data:text/html;base64,PHNjcmlwdD4=', title: 'Bad2' }), null);
  assert.equal(saveSticker({ dataUrl: 'https://evil.example/a.png', title: 'Bad3' }), null);
  assert.equal(listSavedStickers().length, 0);

  // Accept valid PNG data URLs and cap at 16
  for (let i = 0; i < 20; i++) {
    const saved = saveSticker({
      id: `s-${i}`,
      dataUrl: VALID_PNG,
      title: `Sticker ${i}`,
      createdAt: 1000 + i,
    });
    assert.ok(saved);
  }
  const list = listSavedStickers();
  assert.equal(list.length, 16);
  assert.equal(list[0].id, 's-19');
  assert.equal(deleteSavedSticker('s-19'), true);
  assert.equal(listSavedStickers().length, 15);
  clearSavedStickers();
});

test('guardrails: daily limits, bonus tickets, cooldown, and backward clock skew handling', () => {
  resetSettings();
  resetDailyUsage();

  updateSettings({ dailyLimit: 2, cooldownSeconds: 10 });
  assert.equal(getDailyState().remaining, 2);

  const beforePrint = Date.now();
  recordPrint(50);
  const afterPrint = Date.now();

  assert.equal(getDailyState().remaining, 1);

  // Immediate check -> cooldown
  const cool = canPrint(afterPrint + 1000);
  assert.equal(cool.allowed, false);
  assert.equal(cool.reason, 'cooldown');
  assert.ok(cool.waitSeconds >= 8 && cool.waitSeconds <= 10);

  // Brief backward clock jitter (<= 5s) -> still enforces cooldown
  const smallSkew = canPrint(beforePrint - 2000);
  assert.equal(smallSkew.allowed, false);
  assert.equal(smallSkew.reason, 'cooldown');
  assert.equal(smallSkew.waitSeconds, 10);

  // Major backward clock jump (> 5s) -> does not lock user out indefinitely
  const bigSkew = canPrint(beforePrint - 60_000);
  assert.equal(bigSkew.allowed, true);
  assert.equal(bigSkew.reason, 'ok');

  // Exhaust daily limit, then unlock with bonus tickets
  recordPrint(50);
  assert.equal(canPrint(afterPrint + 20_000).reason, 'limit');
  addBonusTickets(3);
  assert.equal(getDailyState().remaining, 3);
  assert.equal(canPrint(afterPrint + 20_000).allowed, true);

  // Math challenge verification
  const ch = generateMathChallenge();
  assert.equal(verifyMathChallenge(ch, String(ch.answer)), true);
  assert.equal(verifyMathChallenge(ch, String(ch.answer + 1)), false);
  assert.equal(verifyMathChallenge(ch, 'abc'), false);

  // Camera Roll auto-save defaults to true and persists toggling
  assert.equal(getSettings().savePhotosToCameraRoll, true);
  updateSettings({ savePhotosToCameraRoll: false });
  assert.equal(getSettings().savePhotosToCameraRoll, false);
  resetSettings();
  assert.equal(getSettings().savePhotosToCameraRoll, true);

  resetDailyUsage();
});
