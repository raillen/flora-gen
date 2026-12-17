import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as Three from 'three';
import { queryFloraCatalog } from '../src/api/flora-catalog';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import {
  createTreeRecipe,
  isOrchardSpecies,
  orchardSpecies,
  parseTreeRecipe,
  treePresets,
  treeSpecies,
  type TreeSpecies,
} from '../src/model/assets/tree';
import { CURATED_TREE_RECIPES } from '../src/model/assets/tree-showcase';
import { treeStyles } from '../src/model/assets/vegetation-style';
import {
  generateBarkPbrPixels,
  generateTreeFoliagePbrPixels,
} from '../src/rendering/vegetation/pbr-engine';
import { ORCHARD_TREE_CARDS } from '../src/ui/vegetation/orchard-catalog';

const V160_NEW_SPECIES: readonly TreeSpecies[] = [
  // Frondosas (5)
  'japanese-maple',
  'teak',
  'tea-tree',
  'beech',
  'poplar',
  // Coníferas (2)
  'larch',
  'scots-pine',
  // Palmeiras (3)
  'date-palm',
  'buriti',
  'carnauba',
  // Especiais, Tropicais & Survival (14)
  'giant-bamboo',
  'umbrella-acacia',
  'joshua-tree',
  'banksia',
  'marula',
  'kapok',
  'brazil-nut-tree',
  'rubber-tree',
  'brazilwood',
  'pau-ferro',
  'cecropia',
  'dead-snag',
  'charred-ashwood',
  'swamp-hollow',
  // Frutíferas / Pomar (15)
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'fig-tree',
  'pear-tree',
  'plum-tree',
  'walnut-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
];

function countMeshTriangles(group: Three.Group, name?: string): number {
  let triangles = 0;
  group.traverse(node => {
    if (!(node instanceof Three.Mesh)) return;
    if (name && node.name !== name) return;
    const geometry = node.geometry;
    triangles += geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
  });
  return triangles;
}

function measureMeshBounds(group: Three.Group, name?: string): Three.Box3 {
  const box = new Three.Box3();
  group.updateMatrixWorld(true);
  group.traverse(node => {
    if (!(node instanceof Three.Mesh)) return;
    if (name && node.name !== name) return;
    node.geometry.computeBoundingBox();
    if (node.geometry.boundingBox) box.union(node.geometry.boundingBox);
  });
  return box;
}

test('v1.6.0 catalog reaches 67 treeSpecies, 244 API catalog items, 16 curated presets, and strict orchard separation', () => {
  assert.equal(treeSpecies.length, 67);
  assert.equal(V160_NEW_SPECIES.length, 39);
  for (const species of treeSpecies) {
    assert.ok(treePresets[species], `Preset missing for species ${species}`);
  }

  const fullCatalog = queryFloraCatalog({ limit: 500 });
  assert.equal(fullCatalog.total, 324);
  assert.equal(fullCatalog.returned, 324);
  assert.equal(fullCatalog.curatedPresetCount, 16);
  assert.equal(CURATED_TREE_RECIPES.length, 16);

  assert.equal(orchardSpecies.length, 21);
  assert.equal(ORCHARD_TREE_CARDS.length, 21);
  const orchardCardIds = new Set(ORCHARD_TREE_CARDS.map(card => card.id));
  for (const sp of orchardSpecies) {
    assert.ok(orchardCardIds.has(sp), `ORCHARD_TREE_CARDS must include ${sp}`);
  }
});

test('all 39 new v1.6.0 species generate valid deterministic geometry across both styles and strict LOD 0 > 1 > 2 reduction', () => {
  for (const species of V160_NEW_SPECIES) {
    const base = createTreeRecipe(species, `V160-${species}`);
    const lod0a = generateDeciduousTree({ ...base, generatorVersion: 10, lod: 0 });
    const lod0b = generateDeciduousTree({ ...base, generatorVersion: 10, lod: 0 });
    const lod1 = generateDeciduousTree({ ...base, generatorVersion: 10, lod: 1 });
    const lod2 = generateDeciduousTree({ ...base, generatorVersion: 10, lod: 2 });

    const t0a = countMeshTriangles(lod0a.group);
    const t0b = countMeshTriangles(lod0b.group);
    const t1 = countMeshTriangles(lod1.group);
    const t2 = countMeshTriangles(lod2.group);

    assert.equal(t0a, t0b, `${species} must be deterministic`);
    assert.ok(t0a > 120, `${species} LOD 0 must build substantial geometry (${t0a})`);
    assert.ok(t0a > t1 && t1 > t2, `${species} LOD triangles must strictly decrease (${t0a} > ${t1} > ${t2})`);

    const bounds = measureMeshBounds(lod0a.group);
    assert.ok(Number.isFinite(bounds.min.y) && Number.isFinite(bounds.max.y), `${species} bounds finite`);
    assert.ok(Math.abs(bounds.min.y) < 0.08, `${species} rests on ground (min.y=${bounds.min.y.toFixed(3)})`);

    for (const style of treeStyles) {
      const styled = generateDeciduousTree({ ...base, style, generatorVersion: 10, lod: 1 });
      assert.ok(countMeshTriangles(styled.group) > 40, `${species} in style ${style} builds valid geometry`);
      styled.dispose();
    }

    const bark = generateBarkPbrPixels({ species }, 64);
    assert.equal(bark.albedo.length, 64 * 64 * 4);
    const foliage = generateTreeFoliagePbrPixels(species, base.parameters.season, 'healthy', undefined, undefined, 64);
    assert.equal(foliage.albedo.length, 64 * 64 * 4);

    lod0a.dispose();
    lod0b.dispose();
    lod1.dispose();
    lod2.dispose();
  }
});

test('larch acts as a deciduous conifer (golden in autumn, bare in winter) while scots-pine stays evergreen', () => {
  const larchBase = createTreeRecipe('larch', 'V160-LARCH');
  const larchAutumn = generateDeciduousTree({
    ...larchBase,
    lod: 1,
    parameters: { ...larchBase.parameters, season: 'autumn' },
  });
  const larchWinter = generateDeciduousTree({
    ...larchBase,
    lod: 1,
    parameters: { ...larchBase.parameters, season: 'winter' },
  });
  assert.ok(countMeshTriangles(larchAutumn.group, 'foliage') > 200, 'larch keeps autumn foliage');
  assert.equal(countMeshTriangles(larchWinter.group, 'foliage'), 0, 'larch drops all needles in winter');
  larchAutumn.dispose();
  larchWinter.dispose();

  const scotsBase = createTreeRecipe('scots-pine', 'V160-SCOTS');
  const scotsWinter = generateDeciduousTree({
    ...scotsBase,
    lod: 1,
    parameters: { ...scotsBase.parameters, season: 'winter' },
  });
  assert.ok(countMeshTriangles(scotsWinter.group, 'foliage') > 200, 'scots-pine stays evergreen in winter');
  scotsWinter.dispose();
});

test('evergreen global & tropical species retain foliage in winter', () => {
  const winterEvergreens: readonly TreeSpecies[] = [
    'tea-tree',
    'giant-bamboo',
    'umbrella-acacia',
    'buriti',
    'carnauba',
    'date-palm',
    'joshua-tree',
    'acai-tree',
  ];
  for (const species of winterEvergreens) {
    const base = createTreeRecipe(species, `V160-WIN-${species}`);
    const winter = generateDeciduousTree({
      ...base,
      lod: 1,
      parameters: { ...base.parameters, season: 'winter' },
    });
    assert.ok(countMeshTriangles(winter.group, 'foliage') > 80, `${species} must stay evergreen in winter`);
    winter.dispose();
  }
});

test('cauliflorous cocoa & jackfruit, acai berry panicles, banksia flower spikes, and survival leafless trees behave correctly', () => {
  for (const sp of ['cocoa-tree', 'jackfruit-tree'] as const) {
    const asset = generateDeciduousTree({ ...createTreeRecipe(sp, `V160-CAUL-${sp}`), lod: 0 });
    const fruitTris = countMeshTriangles(asset.group, 'pedicels');
    assert.ok(fruitTris > 150, `${sp} must emit 3D trunk fruits (${fruitTris} tris)`);
    const fruitBounds = measureMeshBounds(asset.group, 'pedicels');
    assert.ok(fruitBounds.min.y < 1.8, `${sp} cauliflorous fruits must appear low on trunk (min.y=${fruitBounds.min.y.toFixed(2)})`);
    asset.dispose();
  }

  const acai = generateDeciduousTree({ ...createTreeRecipe('acai-tree', 'V160-ACAI'), lod: 0 });
  const acaiPedicels = countMeshTriangles(acai.group, 'pedicels');
  assert.ok(acaiPedicels > 150, `acai-tree must include crownshaft + berry panicles (${acaiPedicels} tris)`);
  acai.dispose();

  const banksia = generateDeciduousTree({ ...createTreeRecipe('banksia', 'V160-BANKSIA'), lod: 0 });
  const banksiaSpikes = countMeshTriangles(banksia.group, 'pedicels') + countMeshTriangles(banksia.group, 'flowers');
  assert.ok(banksiaSpikes > 120, `banksia must generate bottlebrush flower spikes (${banksiaSpikes} tris)`);
  banksia.dispose();

  for (const survival of ['dead-snag', 'charred-ashwood'] as const) {
    for (const style of treeStyles) {
      const asset = generateDeciduousTree({ ...createTreeRecipe(survival, `V160-DEAD-${survival}`), style, lod: 1 });
      assert.equal(countMeshTriangles(asset.group, 'foliage'), 0, `${survival} (${style}) must have zero leaves`);
      asset.dispose();
    }
  }
});

test('bamboo-tree.ts remains a pure generator module with zero Three.js or rendering imports', () => {
  const source = readFileSync(new URL('../src/generators/vegetation/bamboo-tree.ts', import.meta.url), 'utf8');
  assert.ok(!source.includes("'three'") && !source.includes('"three"'));
  assert.ok(!source.includes('/rendering/') && !source.includes('/ui/') && !source.includes('/export/'));
  const roundTrip = parseTreeRecipe(JSON.parse(JSON.stringify(createTreeRecipe('giant-bamboo', 'BAMBOO-RT'))));
  assert.equal(roundTrip.parameters.species, 'giant-bamboo');
  assert.equal(isOrchardSpecies('giant-bamboo'), false);
});
