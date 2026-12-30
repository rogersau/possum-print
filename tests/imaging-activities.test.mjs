import test from 'node:test';
import assert from 'node:assert/strict';

import { ditherPixels, DITHER_MODES } from '../public/js/imaging/dither.js';
import { packPixelsToRaster } from '../public/js/imaging/raster.js';
import { generateMazeGraph, MAZE_STYLES } from '../public/js/content/activities.js';

test('ditherPixels: all 5 modes emit strict 1-bit B&W RGBA pixels', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const g = (i * 7) % 256;
    rgba[i * 4] = g;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = g;
    rgba[i * 4 + 3] = 255;
  }

  for (const mode of DITHER_MODES) {
    const out = ditherPixels(rgba, w, h, { mode, brightness: 10, contrast: 15 });
    assert.equal(out.length, w * h * 4);
    for (let i = 0; i < out.length; i += 4) {
      assert.ok(out[i] === 0 || out[i] === 255, `${mode} R must be 0 or 255`);
      assert.equal(out[i], out[i + 1]);
      assert.equal(out[i], out[i + 2]);
      assert.equal(out[i + 3], 255);
    }
  }
});

test('packPixelsToRaster: packs MSB-first black dots and centers narrower images', () => {
  // 8x1 row: alternating black, white, black, white, ...
  const rgba = new Uint8ClampedArray(8 * 4);
  for (let x = 0; x < 8; x++) {
    const v = x % 2 === 0 ? 0 : 255;
    rgba[x * 4] = v;
    rgba[x * 4 + 1] = v;
    rgba[x * 4 + 2] = v;
    rgba[x * 4 + 3] = 255;
  }
  const raster = packPixelsToRaster(rgba, 8, 1, 1, 'left');
  assert.equal(raster.widthBytes, 1);
  assert.equal(raster.heightLines, 1);
  assert.equal(raster.data[0], 0b10101010);

  // Center 8px into 24px (3 bytes) -> byte 1 should be 0b10101010
  const centered = packPixelsToRaster(rgba, 8, 1, 3, 'center');
  assert.equal(centered.data[0], 0);
  assert.equal(centered.data[1], 0b10101010);
  assert.equal(centered.data[2], 0);
});

test('activities: all 5 maze styles x 3 difficulties are 100% solvable spanning trees', () => {
  for (const style of MAZE_STYLES.map((s) => s.id)) {
    for (const difficulty of ['easy', 'medium', 'hard']) {
      for (const seed of [1, 42, 98765]) {
        const g = generateMazeGraph({ style, difficulty, seed, maxHeightPx: 480 });
        const visited = new Set([g.startId]);
        const queue = [g.startId];
        for (let head = 0; head < queue.length; head++) {
          const cur = queue[head];
          for (const nb of g.adjacency.get(cur) || []) {
            if (!visited.has(nb)) {
              visited.add(nb);
              queue.push(nb);
            }
          }
        }
        assert.ok(visited.has(g.goalId), `Maze ${style}/${difficulty}/${seed} must be solvable`);
        assert.equal(
          visited.size,
          g.adjacency.size,
          `Maze ${style}/${difficulty}/${seed} must have no disconnected cells`
        );
      }
    }
  }
});
