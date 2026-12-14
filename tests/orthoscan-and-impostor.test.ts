import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeFrameCameraBasis,
  computeTurntableBlendWeights,
} from '../src/core/impostor/octahedral-math';
import { clampImpostorConfig } from '../src/model/assets/impostor';

test('computeFrameCameraBasis produces orthonormal right-handed bases including poles', () => {
  const dirs: [number, number, number][] = [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0.5, 0.7, -0.5],
  ];

  for (const raw of dirs) {
    const basis = computeFrameCameraBasis(raw);
    const lenD = Math.hypot(...basis.dir);
    const lenR = Math.hypot(...basis.right);
    const lenU = Math.hypot(...basis.up);
    assert.ok(Math.abs(lenD - 1) < 1e-5);
    assert.ok(Math.abs(lenR - 1) < 1e-5);
    assert.ok(Math.abs(lenU - 1) < 1e-5);

    const dotDR = basis.dir[0] * basis.right[0] + basis.dir[1] * basis.right[1] + basis.dir[2] * basis.right[2];
    const dotDU = basis.dir[0] * basis.up[0] + basis.dir[1] * basis.up[1] + basis.dir[2] * basis.up[2];
    const dotRU = basis.right[0] * basis.up[0] + basis.right[1] * basis.up[1] + basis.right[2] * basis.up[2];
    assert.ok(Math.abs(dotDR) < 1e-5);
    assert.ok(Math.abs(dotDU) < 1e-5);
    assert.ok(Math.abs(dotRU) < 1e-5);
  }
});

test('computeTurntableBlendWeights supports smooth dual-frame blending and crisp pixel snap', () => {
  const [s0, s1] = computeTurntableBlendWeights([0.35, 0.2, 0.91], 6, 4, true);
  assert.ok(Math.abs(s0.weight + s1.weight - 1) < 1e-5);
  assert.ok(s0.weight >= 0 && s1.weight >= 0);

  const [p0, p1] = computeTurntableBlendWeights([0.35, 0.2, 0.91], 4, 2, false);
  assert.equal(p0.weight, 1);
  assert.equal(p1.weight, 0);

  const clamped = clampImpostorConfig({ depthParallaxStrength: 1.5, blendFrames: false });
  assert.equal(clamped.depthParallaxStrength, 0.85);
  assert.equal(clamped.blendFrames, false);
});
