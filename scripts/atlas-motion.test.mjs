// node --experimental-strip-types --test scripts/atlas-motion.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Dolly } from '../src/components/webgl/atlas/dolly.ts';
import { DragMomentum } from '../src/components/webgl/drag-momentum.ts';

const rates = [24, 30, 60, 90, 120, 144];
const pixels = 3552;

test('the camera follows the same unbounded stroke at different frame rates', () => {
  for (const touching of [true, false]) {
    const positions = [30, 60, 90, 120].map(hz => {
      const camera = new Dolly();
      for (let i = 0; i < hz / 10; i++) camera.follow(.02, 1 / hz, touching, pixels);
      return camera.position;
    });
    for (const at of positions) assert.ok(Math.abs(at - positions[0]) < 1e-10);
  }
});

test('lifting a finger preserves motion and lands exactly on the requested frame', () => {
  for (const hz of rates) {
    const camera = new Dolly();
    for (const target of [.08, .85, 1, 0]) {
      const direction = Math.sign(target - camera.position);
      let settled = false;
      for (let i = 0; i < hz * 3 && !settled; i++) {
        const before = camera.position;
        settled = camera.follow(target, 1 / hz, i < hz / 10, pixels);
        assert.ok((camera.position - before) * direction >= 0);
        assert.ok((target - camera.position) * direction >= 0);
        if (i === Math.ceil(hz / 10)) assert.notEqual(camera.position, before);
      }
      assert.ok(settled);
      assert.equal(camera.position, target);
    }
  }
});

test('a suspended frame, reversal or jump cannot leave a drifting camera', () => {
  const camera = new Dolly();
  camera.follow(.09, 3, false, pixels);
  assert.ok(camera.position > 0 && camera.position < .011);
  for (let i = 0; i < 120; i++) camera.follow(0, 1 / 60, false, pixels);
  assert.equal(camera.position, 0);
  camera.follow(1, 1 / 60, true, pixels);
  camera.stop(.5);
  assert.ok(camera.follow(.5, 1 / 60, false, pixels));
  assert.equal(camera.position, .5);
});

test('the globe coasts consistently and stops on the next grab', () => {
  const arcs = rates.map(hz => {
    const spin = new DragMomentum();
    for (let ms = 30; ms <= 300; ms += 30) spin.track(.13, ms);
    spin.release(316);
    let distance = 0, frames = 0;
    while (spin.moving && frames < hz * 3) {
      distance += spin.advance(1 / hz, 1.74, .125);
      frames++;
    }
    assert.ok(frames > 1.4 * hz && frames < 2 * hz);
    assert.equal(spin.moving, false);
    spin.track(.6, 366);
    spin.release(380);
    assert.ok(spin.moving);
    spin.reset(400);
    assert.equal(spin.advance(1 / hz, 1.74, .125), 0);
    return distance;
  });
  for (const arc of arcs) assert.ok(Math.abs(arc - arcs[0]) < 1e-10);
});
