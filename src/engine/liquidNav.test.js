import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiquidState, stepLiquidSpring, stepHoverSpring, clipPathsForCapsule } from './liquidNav.js';

test('liquid spring stretches leading edge ahead of trailing edge when moving right', () => {
  let state = createLiquidState({ x: 10, y: 4, w: 80, h: 36 });
  const target = { x: 220, y: 4, w: 80, h: 36 };
  // Step forward 4 frames (~64ms)
  for (let i = 0; i < 4; i++) {
    state = stepLiquidSpring(state, target, 16);
  }
  assert.ok(!state.settled);
  assert.ok(state.width > 80, `expected droplet stretch > 80, got ${state.width}`);
  assert.ok(state.scaleY < 1, `expected area-preserving squash < 1, got ${state.scaleY}`);
  assert.ok(state.skewX > 0, `expected positive rightward skew, got ${state.skewX}`);
});

test('liquid spring settles cleanly onto exact target coordinates', () => {
  let state = createLiquidState({ x: 0, y: 0, w: 60, h: 34 });
  const target = { x: 150, y: 2, w: 100, h: 34 };
  for (let i = 0; i < 90; i++) {
    state = stepLiquidSpring(state, target, 16);
    if (state.settled) break;
  }
  assert.ok(state.settled, 'expected spring to settle within 90 frames');
  assert.equal(state.left, 150);
  assert.equal(state.right, 250);
  assert.equal(state.top, 2);
  assert.equal(state.scaleY, 1);
  assert.equal(state.skewX, 0);
});

test('hover spring converges symmetrically', () => {
  let state = createLiquidState({ x: 20, y: 0, w: 70, h: 36 });
  const target = { x: 110, y: 0, w: 90, h: 36 };
  for (let i = 0; i < 90; i++) {
    state = stepHoverSpring(state, target, 16);
    if (state.settled) break;
  }
  assert.ok(state.settled);
  assert.equal(state.left, 110);
  assert.equal(state.right, 200);
});

test('clipPathsForCapsule emits matching inset and evenodd cutout strings', () => {
  const clips = clipPathsForCapsule(40, 140, 4, 36, 400, 44);
  assert.match(clips.lit, /^inset\(4\.00px 260\.00px 4\.00px 40\.00px round 9999px\)$/);
  assert.match(clips.cutout, /^polygon\(evenodd, /);
  assert.ok(clips.cutout.includes('40.00px 4.00px'));
  assert.ok(clips.cutout.includes('140.00px 40.00px'));
});
