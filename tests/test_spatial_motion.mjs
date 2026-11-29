import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const Vis = require('../web/spatial_visual.js');

test('computeOrganicPosition adds bounded natural micro-sway to non-drift modes while keeping anchored ear', () => {
  const leftSamples = [];
  const rightSamples = [];
  const behindSamples = [];

  for (let t = 0; t <= 30; t += 0.5) {
    const l = Vis.computeOrganicPosition({ mode: 'left', baseX: -0.28, baseZ: -0.02, timeSec: t, swayAmount: 0.75 });
    const r = Vis.computeOrganicPosition({ mode: 'right', baseX: 0.28, baseZ: -0.02, timeSec: t, swayAmount: 0.75 });
    const b = Vis.computeOrganicPosition({ mode: 'behind', baseX: -0.24, baseZ: 0.26, timeSec: t, swayAmount: 0.75 });
    leftSamples.push(l);
    rightSamples.push(r);
    behindSamples.push(b);

    // Must stay strictly on intended ear/region
    assert.ok(l.x <= -0.14, `left mode crossed center: ${l.x}`);
    assert.ok(r.x >= 0.14, `right mode crossed center: ${r.x}`);
    assert.ok(b.z >= 0.16, `behind mode drifted in front: ${b.z}`);
  }

  const spreadX = (arr) => Math.max(...arr.map((p) => p.x)) - Math.min(...arr.map((p) => p.x));
  const spreadZ = (arr) => Math.max(...arr.map((p) => p.z)) - Math.min(...arr.map((p) => p.z));

  assert.ok(spreadX(leftSamples) > 0.04, 'left mode should have organic X sway');
  assert.ok(spreadZ(leftSamples) > 0.05, 'left mode should have organic Z sway');
  assert.ok(spreadX(behindSamples) > 0.10, 'behind mode should sway gently left/right behind head');
});

test('computeOrganicPosition returns exact base position when swayAmount is 0 or dragging', () => {
  const staticPos = Vis.computeOrganicPosition({ mode: 'left', baseX: -0.28, baseZ: -0.02, timeSec: 12.3, swayAmount: 0 });
  assert.equal(staticPos.x, -0.28);
  assert.equal(staticPos.z, -0.02);

  const dragPos = Vis.computeOrganicPosition({ mode: 'drift', baseX: 0.31, baseZ: 0.15, timeSec: 12.3, swayAmount: 1.0, isDragging: true });
  assert.equal(dragPos.x, 0.31);
  assert.equal(dragPos.z, 0.15);
});

test('computeOrganicPosition drift mode sweeps full left to right over time', () => {
  const xs = [];
  for (let t = 0; t <= 20; t += 0.4) {
    xs.push(Vis.computeOrganicPosition({ mode: 'drift', timeSec: t }).x);
  }
  assert.ok(Math.min(...xs) < -0.35, 'drift should reach left ear');
  assert.ok(Math.max(...xs) > 0.35, 'drift should reach right ear');
});

test('computeOrganicPosition zero-drift mode stays ultra-close while wandering quasi-randomly between ears', () => {
  const pts = [];
  for (let t = 0; t <= 45; t += 0.5) {
    pts.push(Vis.computeOrganicPosition({ mode: 'zero-drift', timeSec: t, seedOffset: 7.5 }));
  }
  const xs = pts.map((p) => p.x);
  const radii = pts.map((p) => Math.hypot(p.x, p.z));
  assert.ok(Math.min(...xs) < -0.15, 'zero-drift should lean tightly into left ear');
  assert.ok(Math.max(...xs) > 0.15, 'zero-drift should lean tightly into right ear');
  assert.ok(Math.max(...radii) <= 0.36, `zero-drift should remain ultra-close (max r=${Math.max(...radii)})`);
});
