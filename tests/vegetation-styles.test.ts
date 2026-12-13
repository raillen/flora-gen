import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTreeRecipe, parseTreeRecipe } from '../src/model/assets/tree';
import { createShrubRecipe, parseShrubRecipe } from '../src/model/assets/shrub';
import { createNaturePropRecipe, parseNaturePropRecipe } from '../src/model/assets/nature-prop';
import { treeStyles, shrubArtStyles, parseStyleOptions } from '../src/model/assets/vegetation-style';
import { generateCartoonTree } from '../src/generators/vegetation/cartoon-tree';
import { generateShrubGeometry } from '../src/generators/vegetation/shrub';

test('only PBR Estúdio and Cartoon Cozy styles are exposed with deterministic geometry', () => {
  assert.deepEqual([...treeStyles], ['faceted', 'cartoon']);
  assert.deepEqual([...shrubArtStyles], ['cartoon', 'stylized']);

  const base = createTreeRecipe();
  const cartoonRecipe = parseTreeRecipe({ ...base, style: 'cartoon', lod: 1 as const });
  const meshes = generateCartoonTree(cartoonRecipe).meshes;
  assert.ok(meshes.length > 0);
  for (const mesh of meshes) {
    assert.ok(mesh.positions.every(Number.isFinite));
    assert.ok(mesh.indices.every(i => i >= 0 && i < mesh.positions.length / 3));
    assert.equal(mesh.positions.length / 3, mesh.weights.length);
  }
  assert.deepEqual(meshes, generateCartoonTree(cartoonRecipe).meshes);

  for (const style of shrubArtStyles) {
    const recipe = createShrubRecipe('round', 'PC-STYLE', style);
    assert.deepEqual(parseShrubRecipe(recipe), recipe);
    assert.ok(generateShrubGeometry({ ...recipe, lod: 2 }).length > 0);
  }
});

test('style options validate cartoon fields and reject removed visual styles across all categories', () => {
  assert.deepEqual(
    parseTreeRecipe({
      ...createTreeRecipe(),
      style: 'cartoon',
      styleOptions: { detail: 16, leafCoverage: 0.85 },
    }).styleOptions,
    { detail: 16, leafCoverage: 0.85 },
  );
  assert.throws(() => parseStyleOptions('faceted', { detail: 12 }));
  assert.throws(() => parseStyleOptions('cartoon', { detail: 12.5 }));
  assert.throws(() => parseStyleOptions('cartoon', { bands: 3 }));

  const baseCartoon = { ...createTreeRecipe(), style: 'cartoon' as const };
  assert.ok(
    generateCartoonTree({ ...baseCartoon, styleOptions: { detail: 8 } }).meshes.reduce((n, m) => n + m.indices.length, 0) <
      generateCartoonTree({ ...baseCartoon, styleOptions: { detail: 18 } }).meshes.reduce((n, m) => n + m.indices.length, 0),
  );

  for (const removedStyle of ['low-poly', 'hand-painted', 'toon', 'voxel', 'retro-ps1']) {
    assert.throws(() => parseTreeRecipe({ ...createTreeRecipe(), style: removedStyle }));
    assert.throws(() => parseShrubRecipe({ ...createShrubRecipe(), style: removedStyle }));
    assert.throws(() => parseNaturePropRecipe({ ...createNaturePropRecipe('sunflower'), style: removedStyle }));
  }
});

