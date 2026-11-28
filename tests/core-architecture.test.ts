import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { sampleCubicBezier, sampleCubicBezierTangent } from '../src/core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, createPlantMeshBuffers } from '../src/core/geometry/mesh';
import { crossProduct, dotProduct, normalizeVector, srgbHexToLinear } from '../src/core/geometry/vector';
import { samplePeriodicNoise } from '../src/core/noise';

function listTypeScriptFiles(directory: string): string[] {
  const entries = readdirSync(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTypeScriptFiles(fullPath));
    } else if (entry.name.endsWith('.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractRelativeImports(source: string): string[] {
  const imports: string[] = [];
  const pattern = /from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    imports.push(match[1]!);
  }
  return imports;
}

test('core geometry and periodic noise primitives are deterministic and consistent', () => {
  const unit = normalizeVector([3, 4, 0]);
  assert.ok(Math.abs(dotProduct(unit, unit) - 1) < 1e-12);
  assert.deepEqual(crossProduct([1, 0, 0], [0, 1, 0]), [0, 0, 1]);

  const linear = srgbHexToLinear('#ffffff');
  assert.ok(linear.every(channel => Math.abs(channel - 1) < 1e-9));

  const curve: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]] = [
    [0, 0, 0],
    [0, 1, 0],
    [0, 2, 0],
    [0, 3, 0],
  ];
  assert.deepEqual(sampleCubicBezier(curve, 0), [0, 0, 0]);
  assert.deepEqual(sampleCubicBezier(curve, 1), [0, 3, 0]);
  assert.deepEqual(sampleCubicBezierTangent(curve, 0.5), [0, 1, 0]);

  const mesh = createPlantMeshBuffers('bark');
  appendMeshVertex(mesh, [0, -2, 0], [0, 1, 0], 0, 0, [1, 1, 1], 0);
  const offset = alignMeshesToGround([mesh]);
  assert.equal(offset, -2);
  assert.equal(mesh.positions[1], 0);

  assert.equal(samplePeriodicNoise(0, 0, 8, 8, 42), samplePeriodicNoise(1, 1, 8, 8, 42));
});

test('architectural layer boundaries prohibit inward-outward dependency leaks', () => {
  const root = resolve(import.meta.dirname, '..');

  for (const file of listTypeScriptFiles(join(root, 'src/model'))) {
    const imports = extractRelativeImports(readFileSync(file, 'utf8'));
    for (const target of imports) {
      assert.ok(
        !target.startsWith('three') && !target.includes('/rendering/') && !target.includes('/ui/') && !target.includes('/generators/'),
        `Forbidden dependency "${target}" in model file ${file}`,
      );
    }
  }

  for (const file of listTypeScriptFiles(join(root, 'src/core'))) {
    const imports = extractRelativeImports(readFileSync(file, 'utf8'));
    for (const target of imports) {
      assert.ok(
        !target.startsWith('three') && !target.includes('/rendering/') && !target.includes('/ui/') && !target.includes('/generators/'),
        `Forbidden dependency "${target}" in core file ${file}`,
      );
    }
  }

  for (const file of listTypeScriptFiles(join(root, 'src/generators'))) {
    const imports = extractRelativeImports(readFileSync(file, 'utf8'));
    for (const target of imports) {
      assert.ok(
        !target.includes('/rendering/') && !target.includes('/ui/') && !target.includes('/export/'),
        `Forbidden dependency "${target}" in generator file ${file}`,
      );
    }
  }
});
