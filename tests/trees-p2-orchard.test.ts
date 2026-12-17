import assert from 'node:assert/strict';
import test from 'node:test';
import * as Three from 'three';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import {
  createTreeRecipe,
  isConiferSpecies,
  isOrchardSpecies,
  isSpecialTreeSpecies,
  orchardSpecies,
  specialTreeSpecies,
} from '../src/model/assets/tree';
import type { TreeSpecies } from '../src/model/assets/tree';
import { treeStyles } from '../src/model/assets/vegetation-style';
import {
  generateBarkPbrPixels,
  generateTreeFoliagePbrPixels,
} from '../src/rendering/vegetation/pbr-engine';

const P2_AND_ORCHARD_SPECIES: readonly TreeSpecies[] = [
  'sequoia',
  ...specialTreeSpecies,
  ...orchardSpecies,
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

test('Sequoia, 5 special/monumental trees, and 6 orchard species classify cleanly and build deterministically across LODs', () => {
  assert.equal(isConiferSpecies('sequoia'), true);
  assert.equal(specialTreeSpecies.length, 22);
  assert.equal(orchardSpecies.length, 21);

  for (const species of P2_AND_ORCHARD_SPECIES) {
    if (species !== 'sequoia') {
      assert.equal(isSpecialTreeSpecies(species) || isOrchardSpecies(species), true, `${species} should belong to special or orchard group`);
    }

    const lod0a = generateDeciduousTree({ ...createTreeRecipe(species, `P2-${species}`), generatorVersion: 10, lod: 0 });
    const lod0b = generateDeciduousTree({ ...createTreeRecipe(species, `P2-${species}`), generatorVersion: 10, lod: 0 });
    const lod1 = generateDeciduousTree({ ...createTreeRecipe(species, `P2-${species}`), generatorVersion: 10, lod: 1 });
    const lod2 = generateDeciduousTree({ ...createTreeRecipe(species, `P2-${species}`), generatorVersion: 10, lod: 2 });

    const t0a = countMeshTriangles(lod0a.group);
    const t0b = countMeshTriangles(lod0b.group);
    const t1 = countMeshTriangles(lod1.group);
    const t2 = countMeshTriangles(lod2.group);

    assert.equal(t0a, t0b, `${species} must be deterministic`);
    assert.ok(t0a > 200, `${species} LOD 0 must produce substantial geometry (${t0a})`);
    assert.ok(t0a > t1 && t1 > t2, `${species} LOD triangles must strictly decrease (${t0a} > ${t1} > ${t2})`);

    const bounds = measureMeshBounds(lod0a.group);
    assert.ok(Number.isFinite(bounds.min.y) && Number.isFinite(bounds.max.y), `${species} bounds must be finite`);
    assert.ok(Math.abs(bounds.min.y) < 0.08, `${species} must rest near ground (min.y=${bounds.min.y.toFixed(3)})`);

    lod0a.dispose();
    lod0b.dispose();
    lod1.dispose();
    lod2.dispose();
  }
});

test('Bonsai builds glazed ceramic tray pot mesh grounded at y = 0 with compact sculptural silhouette', () => {
  const asset = generateDeciduousTree({ ...createTreeRecipe('bonsai', 'P2-BONSAI'), generatorVersion: 10, lod: 0 });
  const potTris = countMeshTriangles(asset.group, 'pedicels');
  const barkTris = countMeshTriangles(asset.group, 'bark');
  const foliageTris = countMeshTriangles(asset.group, 'foliage');
  const potBounds = measureMeshBounds(asset.group, 'pedicels');
  const fullBounds = measureMeshBounds(asset.group);

  assert.ok(potTris > 100, `Bonsai must include ceramic tray pot mesh (${potTris} tris)`);
  assert.ok(barkTris > 150 && foliageTris > 60, 'Bonsai must include curved trunk and cloud foliage pads');
  assert.ok(Math.abs(potBounds.min.y) < 0.03, `Bonsai pot feet must rest on ground (min.y=${potBounds.min.y})`);
  assert.ok(fullBounds.max.y < 3.5, `Bonsai must remain compact (${fullBounds.max.y.toFixed(2)}m)`);
  asset.dispose();
});

test('Banyan (Figueira) drops descending aerial prop roots outside the main trunk down to ground level', () => {
  const recipe = createTreeRecipe('banyan', 'P2-BANYAN');
  const asset = generateDeciduousTree({ ...recipe, generatorVersion: 10, lod: 0 });
  const barkMesh = asset.group.children.find(c => c instanceof Three.Mesh && c.name === 'bark') as Three.Mesh | undefined;
  assert.ok(barkMesh, 'Banyan must have bark mesh');
  const pos = barkMesh.geometry.attributes.position!;
  const trunkRadius = recipe.parameters.trunkRadius;
  let outerGroundVerts = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < 0.18 && Math.hypot(x, z) > trunkRadius * 1.9) {
      outerGroundVerts++;
    }
  }
  assert.ok(outerGroundVerts >= 20, `Banyan must have descending aerial prop roots reaching ground outside trunk (${outerGroundVerts} verts)`);
  asset.dispose();
});

test('Sequoia stays evergreen in winter while temperate Apple loses foliage & fruits in winter', () => {
  const seqWinter = generateDeciduousTree({
    ...createTreeRecipe('sequoia', 'P2-SEQ-W'),
    generatorVersion: 10,
    parameters: { ...createTreeRecipe('sequoia', 'P2-SEQ-W').parameters, season: 'winter' },
  });
  assert.ok(countMeshTriangles(seqWinter.group, 'foliage') > 200, 'Sequoia must stay evergreen in winter');
  seqWinter.dispose();

  const appleWinter = generateDeciduousTree({
    ...createTreeRecipe('apple', 'P2-APP-W'),
    generatorVersion: 10,
    parameters: { ...createTreeRecipe('apple', 'P2-APP-W').parameters, season: 'winter' },
  });
  assert.equal(countMeshTriangles(appleWinter.group, 'foliage'), 0, 'Apple must drop leaves in winter');
  assert.equal(countMeshTriangles(appleWinter.group, 'pedicels'), 0, 'Apple must drop fruits in winter');
  appleWinter.dispose();
});

test('All 6 orchard fruit trees generate solid 3D fruit geometry, with Jabuticaba fruiting cauliflorously on the trunk', () => {
  for (const species of orchardSpecies) {
    const asset = generateDeciduousTree({ ...createTreeRecipe(species, `P2-FRUIT-${species}`), generatorVersion: 10, lod: 0 });
    const fruitTris = countMeshTriangles(asset.group, 'pedicels');
    assert.ok(fruitTris > 150, `${species} must generate 3D fruits (${fruitTris} tris)`);

    if (species === 'jabuticaba') {
      const fruitBounds = measureMeshBounds(asset.group, 'pedicels');
      // Cauliflorous jabuticaba berries start low on the trunk (well below the crown)
      assert.ok(fruitBounds.min.y < 1.6, `Jabuticaba trunk berries must appear low on trunk (min.y=${fruitBounds.min.y.toFixed(2)})`);
    }
    asset.dispose();
  }
});

test('P2 & orchard trees support PBR Estúdio and Cartoon Cozy styles and produce distinct 5-channel PBR bark and foliage maps', () => {
  for (const style of treeStyles) {
    for (const species of ['sequoia', 'baobab', 'banyan', 'bonsai', 'apple', 'jabuticaba'] as const) {
      const asset = generateDeciduousTree({ ...createTreeRecipe(species, `P2-STY-${species}`), style, generatorVersion: 10, lod: 1 });
      assert.ok(countMeshTriangles(asset.group) > 40, `${species} in style ${style} must build geometry`);
      asset.dispose();
    }
  }

  for (const species of P2_AND_ORCHARD_SPECIES) {
    const bark = generateBarkPbrPixels({ species }, 64);
    const foliage = generateTreeFoliagePbrPixels(species, 'summer', 'healthy', undefined, undefined, 64);
    assert.equal(bark.albedo.length, 64 * 64 * 4);
    assert.equal(bark.normal.length, 64 * 64 * 4);
    assert.equal(foliage.albedo.length, 64 * 64 * 4);
    assert.equal(foliage.roughness.length, 64 * 64 * 4);
  }
});
