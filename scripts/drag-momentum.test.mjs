// node --experimental-strip-types --test scripts/drag-momentum.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { DragMomentum } from '../src/components/webgl/drag-momentum.ts';

function stroke(step = 30, velocity = 5, held = 0) {
  const spin = new DragMomentum();
  spin.reset(0);
  for (let ms = step; ms <= 300; ms += step) spin.track(step * velocity / 1000, ms);
  spin.release(316 + held);
  return spin;
}

function coast(spin, hz = 60) {
  let rad = 0, last = Infinity;
  for (let i = 0; i < hz * 3 && spin.moving; i++) {
    const delta = spin.advance(1 / hz);
    assert.ok(Math.abs(delta) <= last);
    last = Math.abs(delta);
    rad += delta;
  }
  assert.equal(spin.moving, false);
  return rad;
}

test('event coalescing and frame rate preserve rotation distance', () => {
  const expected = coast(stroke());
  assert.ok(expected > .7 && expected < 1.6);
  for (const frequency of [24, 30, 60, 90, 120, 144]) {
    for (const step of [5, 10, 20, 30, 50]) {
      assert.ok(Math.abs(coast(stroke(step), frequency) - expected) < 1e-10);
    }
  }
});

test('a flick outlasts a nudge, and even very fast swipes cannot freewheel', () => {
  const gentle = coast(stroke(15, 1));
  const fast = coast(stroke(15, 16));
  assert.ok(gentle > 0 && gentle < fast && fast < Math.PI);
  assert.equal(fast, -coast(stroke(15, -16)));
});

test('holding still, grabbing again and resetting stop the spin', () => {
  assert.equal(coast(stroke(15, 9, 200)), 0);
  const spin = stroke();
  assert.ok(spin.advance(.3) > 0);
  spin.reset(850);
  assert.equal(spin.advance(.05), 0);
  spin.track(.01, 863);
  spin.release(870);
  assert.equal(spin.moving, false);
});

test('the last direction wins even on a short reversal', () => {
  const spin = new DragMomentum();
  spin.track(1, 65);
  spin.track(-.27, 87);
  spin.release(92);
  assert.ok(coast(spin) < 0);
});
