import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';
import { createNaturePropRecipe, naturePropVariants } from '../src/model/assets/nature-prop';

/**
 * Regression gate for the missing-generator blocker (2026-12-04): the
 * grass and rock generators were absent from main while still imported by
 * nature-prop-mesh.ts, so every grass/rock model failed to build. This test
 * pins the two files in place and proves all 24 variants generate geometry.
 */
test('grass and rock generator modules exist and all 24 variants generate geometry', () => {
  const root = resolve(import.meta.dirname, '..');
  assert.ok(
    existsSync(join(root, 'src/generators/props/grass-generator.ts')),
    'src/generators/props/grass-generator.ts is missing',
  );
  assert.ok(
    existsSync(join(root, 'src/generators/props/rock-generator.ts')),
    'src/generators/props/rock-generator.ts is missing',
  );

  assert.equal(naturePropVariants.length, 24);
  for (const variant of naturePropVariants) {
    const buffers = generateNaturePropBuffers(createNaturePropRecipe(variant));
    assert.ok(buffers.length >= 1, `${variant} must emit at least one mesh buffer`);
    const triangles = buffers.reduce((sum, buffer) => sum + buffer.indices.length / 3, 0);
    assert.ok(triangles >= 12, `${variant} should have >= 12 triangles (got ${triangles})`);
    for (const buffer of buffers) {
      assert.ok(buffer.positions.length >= 9, `${variant} buffer ${buffer.name} must have vertices`);
      assert.ok(buffer.indices.length >= 3, `${variant} buffer ${buffer.name} must have triangles`);
    }
  }
});
