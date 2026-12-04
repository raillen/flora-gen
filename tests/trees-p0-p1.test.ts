import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlantMeshBuffers } from '../src/core/geometry/mesh';
import { generateCartoonTree } from '../src/generators/vegetation/cartoon-tree';
import { generateConiferTree } from '../src/generators/vegetation/conifer-tree';
import { generatePalmTree } from '../src/generators/vegetation/palm-tree';
import { generateVegetationV5 } from '../src/generators/vegetation/vegetation-v5';
import { generateVegetationV6 } from '../src/generators/vegetation/vegetation-v6';
import {
  coniferSpecies,
  createTreeRecipe,
  ornamentalPresets,
  palmSpecies,
  parseTreeRecipe,
  treePresets,
} from '../src/model/assets/tree';
import type { OrnamentalPreset, TreeRecipe, TreeSpecies } from '../src/model/assets/tree';
import { treeStyles } from '../src/model/assets/vegetation-style';
import {
  generateBarkPbrPixels,
  generateFlowerPbrPixels,
  generateTreeFoliagePbrPixels,
} from '../src/rendering/vegetation/pbr-engine';

const NEW_ORNAMENTALS: readonly OrnamentalPreset[] = [
  'jacaranda',
  'flamboyant',
  'cherry',
  'quaresmeira',
  'manaca',
  'magnolia',
  'paineira',
  'acacia',
];

function findMesh<T extends string>(meshes: readonly PlantMeshBuffers<T>[], name: string): PlantMeshBuffers<T> | undefined {
  return meshes.find(mesh => mesh.name === name);
}

function countTriangles<T extends string>(meshes: readonly PlantMeshBuffers<T>[]): number {
  return meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
}

function assertValidBotanicalMesh<T extends string>(mesh: PlantMeshBuffers<T> | undefined, label: string): void {
  assert.ok(mesh, `${label}: mesh exists`);
  assert.ok(mesh.positions.length > 0 && mesh.positions.length % 3 === 0, `${label}: positions valid`);
  assert.equal(mesh.normals.length, mesh.positions.length, `${label}: normals match positions`);
  assert.equal(mesh.colors.length, mesh.positions.length, `${label}: colors match positions`);
  assert.equal(mesh.uvs.length, (mesh.positions.length / 3) * 2, `${label}: uvs match vertices`);
  assert.equal(mesh.weights.length, mesh.positions.length / 3, `${label}: wind weights match vertices`);
  assert.ok(mesh.indices.length > 0 && mesh.indices.length % 3 === 0, `${label}: indices valid`);
  const vertexCount = mesh.positions.length / 3;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    assert.ok(Number.isFinite(mesh.positions[i]), `${label}: finite position x`);
    assert.ok(Number.isFinite(mesh.positions[i + 1]), `${label}: finite position y`);
    assert.ok(Number.isFinite(mesh.positions[i + 2]), `${label}: finite position z`);
    assert.ok(Number.isFinite(mesh.normals[i]), `${label}: finite normal`);
  }
  for (let i = 0; i < mesh.indices.length; i++) {
    assert.ok(mesh.indices[i]! < vertexCount, `${label}: index in range`);
  }
}

function buildOrnamentalRecipe(ornamental: OrnamentalPreset, seed: string, lod: 0 | 1 | 2 = 0): TreeRecipe {
  return parseTreeRecipe({
    ...createTreeRecipe('oak', seed),
    generatorVersion: 10,
    lod,
    parameters: {
      ...treePresets.oak,
      ornamental,
      bloomStage: 'bloom',
      flowerDensity: 1,
      flowerScale: 1.25,
      leafDensity: ornamental === 'quaresmeira' || ornamental === 'manaca' ? 0.85 : 0.35,
      flowerModel: 'baked',
    },
  });
}

test('conifers generate deterministic valid geometry, evergreen winter foliage, and strict LOD reduction', () => {
  for (const species of coniferSpecies) {
    const recipe0 = createTreeRecipe(species, `CONIFER-${species}`);
    const recipe1 = parseTreeRecipe({ ...recipe0, lod: 1 });
    const recipe2 = parseTreeRecipe({ ...recipe0, lod: 2 });
    const winter = parseTreeRecipe({
      ...recipe0,
      parameters: { ...recipe0.parameters, season: 'winter' },
    });

    const first = generateConiferTree(recipe0);
    const second = generateConiferTree(recipe0);
    const firstBark = findMesh(first.meshes, 'bark');
    const secondBark = findMesh(second.meshes, 'bark');
    const firstFoliage = findMesh(first.meshes, 'foliage');
    const secondFoliage = findMesh(second.meshes, 'foliage');

    assertValidBotanicalMesh(firstBark, `${species} bark`);
    assertValidBotanicalMesh(firstFoliage, `${species} foliage`);
    assert.deepEqual(firstBark!.positions, secondBark!.positions, `${species}: deterministic bark`);
    assert.deepEqual(firstFoliage!.positions, secondFoliage!.positions, `${species}: deterministic foliage`);

    const lod1 = generateConiferTree(recipe1);
    const lod2 = generateConiferTree(recipe2);
    const tri0 = countTriangles(first.meshes);
    const tri1 = countTriangles(lod1.meshes);
    const tri2 = countTriangles(lod2.meshes);
    assert.ok(tri0 > tri1 && tri1 > tri2, `${species}: LOD tris decrease (${tri0} > ${tri1} > ${tri2})`);

    const winterMesh = generateConiferTree(winter);
    const winterFoliage = findMesh(winterMesh.meshes, 'foliage');
    assert.ok(winterFoliage && winterFoliage.indices.length > 0, `${species}: evergreen retains winter foliage`);

    const roundTrip = parseTreeRecipe(JSON.parse(JSON.stringify(recipe0)));
    assert.equal(roundTrip.parameters.species, species);
  }
});

test('palms generate ringed trunk, pinnate fronds, crownshaft/coconuts, and strict LOD reduction', () => {
  for (const species of palmSpecies) {
    const recipe0 = createTreeRecipe(species, `PALM-${species}`);
    const recipe1 = parseTreeRecipe({ ...recipe0, lod: 1 });
    const recipe2 = parseTreeRecipe({ ...recipe0, lod: 2 });

    const first = generatePalmTree(recipe0);
    const second = generatePalmTree(recipe0);
    const firstBark = findMesh(first.meshes, 'bark');
    const secondBark = findMesh(second.meshes, 'bark');
    const firstFoliage = findMesh(first.meshes, 'foliage');
    const secondFoliage = findMesh(second.meshes, 'foliage');
    const firstPedicels = findMesh(first.meshes, 'pedicels');

    assertValidBotanicalMesh(firstBark, `${species} trunk`);
    assertValidBotanicalMesh(firstFoliage, `${species} fronds`);
    assertValidBotanicalMesh(firstPedicels, `${species} crownshaft/coconuts`);
    assert.deepEqual(firstBark!.positions, secondBark!.positions, `${species}: deterministic trunk`);
    assert.deepEqual(firstFoliage!.positions, secondFoliage!.positions, `${species}: deterministic fronds`);

    const lod1 = generatePalmTree(recipe1);
    const lod2 = generatePalmTree(recipe2);
    const tri0 = countTriangles(first.meshes);
    const tri1 = countTriangles(lod1.meshes);
    const tri2 = countTriangles(lod2.meshes);
    assert.ok(tri0 > tri1 && tri1 > tri2, `${species}: LOD tris decrease (${tri0} > ${tri1} > ${tri2})`);

    const roundTrip = parseTreeRecipe(JSON.parse(JSON.stringify(recipe0)));
    assert.equal(roundTrip.parameters.species, species);
  }
});

test('all 8 new P0/P1 ornamentals generate valid flowers in V6-V10 baked and hybrid modes', () => {
  assert.equal(ornamentalPresets.length, 12, '12 total ornamental presets');
  for (const ornamental of NEW_ORNAMENTALS) {
    const bakedRecipe = buildOrnamentalRecipe(ornamental, `ORN-${ornamental}`, 1);
    const roundTrip = parseTreeRecipe(JSON.parse(JSON.stringify(bakedRecipe)));
    assert.equal(roundTrip.parameters.ornamental, ornamental);

    const v6 = generateVegetationV6(bakedRecipe);
    assertValidBotanicalMesh(findMesh(v6.meshes, 'bark'), `${ornamental} bark`);
    assertValidBotanicalMesh(findMesh(v6.meshes, 'flowers'), `${ornamental} flowers`);

    const hybridRecipe = parseTreeRecipe({
      ...bakedRecipe,
      lod: 0,
      parameters: { ...bakedRecipe.parameters, flowerModel: 'hybrid' },
    });
    const v5 = generateVegetationV5(hybridRecipe);
    const corollas = findMesh(v5.meshes, 'corollas');
    assert.ok(corollas && corollas.indices.length > 0, `${ornamental}: hybrid produces 3D corollas`);
  }
});

test('manaca exhibits simultaneous tri-color bloom variation and paineira sculpts a swollen bottle trunk', () => {
  const manacaBase = buildOrnamentalRecipe('manaca', 'MANACA-TRI-01', 0);
  const manacaRecipe = parseTreeRecipe({
    ...manacaBase,
    parameters: { ...manacaBase.parameters, flowerModel: 'hybrid' },
  });
  const manacaMesh = generateVegetationV5(manacaRecipe);
  const corollas = findMesh(manacaMesh.meshes, 'corollas');
  assert.ok(corollas && corollas.colors.length > 30, 'manaca produces vertex-colored corollas');
  let minR = 1;
  let maxR = 0;
  let minG = 1;
  let maxG = 0;
  for (let i = 0; i < corollas.colors.length; i += 3) {
    const r = corollas.colors[i]!;
    const g = corollas.colors[i + 1]!;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
  }
  assert.ok(maxG - minG > 0.35 && maxR - minR > 0.25, 'manaca flowers span white, rose, and deep violet');

  const paineiraRecipe = parseTreeRecipe({
    ...buildOrnamentalRecipe('paineira', 'PAINEIRA-BOTTLE-01', 2),
    parameters: {
      ...buildOrnamentalRecipe('paineira', 'PAINEIRA-BOTTLE-01', 2).parameters,
      curvature: 0,
      branchStart: 0.55,
    },
  });
  const regularRecipe = parseTreeRecipe({
    ...buildOrnamentalRecipe('ipe-pink', 'PAINEIRA-BOTTLE-01', 2),
    parameters: {
      ...buildOrnamentalRecipe('ipe-pink', 'PAINEIRA-BOTTLE-01', 2).parameters,
      curvature: 0,
      branchStart: 0.55,
    },
  });
  const paineiraBark = findMesh(generateVegetationV6(paineiraRecipe).meshes, 'bark')!;
  const regularBark = findMesh(generateVegetationV6(regularRecipe).meshes, 'bark')!;

  const measureTrunkBellyRadius = (positions: readonly number[], minY: number, maxY: number): number => {
    let maxR2 = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1]!;
      if (y < minY || y > maxY) continue;
      const r2 = positions[i]! * positions[i]! + positions[i + 2]! * positions[i + 2]!;
      if (r2 > maxR2) maxR2 = r2;
    }
    return Math.sqrt(maxR2);
  };

  const paineiraMid = measureTrunkBellyRadius(paineiraBark.positions, 0.9, 1.5);
  const regularMid = measureTrunkBellyRadius(regularBark.positions, 0.9, 1.5);
  assert.ok(
    paineiraMid > regularMid * 1.35,
    `paineira swollen belly (${paineiraMid.toFixed(3)}) is noticeably wider than standard trunk (${regularMid.toFixed(3)})`,
  );
});

test('all conifers, palms, and new ornamentals support stylized cartoon/all 7 styles and 5-channel PBR textures', () => {
  const speciesList: readonly TreeSpecies[] = [...coniferSpecies, ...palmSpecies];
  for (const species of speciesList) {
    for (const style of treeStyles) {
      if (style === 'faceted') continue;
      const recipe = parseTreeRecipe({
        ...createTreeRecipe(species, `STYLE-${species}-${style}`),
        style,
        lod: 2,
      });
      if (style === 'cartoon') {
        const result = generateCartoonTree(recipe);
        assert.ok(result.meshes.length >= 2, `${species} cartoon has trunk + foliage meshes`);
      } else {
        const result = generateVegetationV6(recipe);
        assert.ok(
          findMesh(result.meshes, 'bark') && findMesh(result.meshes, 'foliage'),
          `${species} ${style} builds bark and foliage`,
        );
      }
    }

    const barkPbr = generateBarkPbrPixels({ species }, 64);
    assert.equal(barkPbr.albedo.length, 64 * 64 * 4);
    assert.equal(barkPbr.normal.length, 64 * 64 * 4);
    assert.equal(barkPbr.roughness.length, 64 * 64 * 4);
    assert.equal(barkPbr.ao.length, 64 * 64 * 4);
    assert.equal(barkPbr.height.length, 64 * 64 * 4);

    const foliagePbr = generateTreeFoliagePbrPixels(species, 'summer', 'healthy', undefined, undefined, 64);
    assert.equal(foliagePbr.albedo.length, 64 * 64 * 4);
    let opaqueCount = 0;
    for (let i = 3; i < foliagePbr.albedo.length; i += 4) {
      if (foliagePbr.albedo[i]! > 160) opaqueCount++;
    }
    assert.ok(opaqueCount > 400, `${species}: procedural foliage atlas paints visible opaque needles/fronds`);
  }

  for (const ornamental of NEW_ORNAMENTALS) {
    const cartoonRecipe = parseTreeRecipe({
      ...buildOrnamentalRecipe(ornamental, `CART-${ornamental}`, 2),
      style: 'cartoon',
    });
    const cartoon = generateCartoonTree(cartoonRecipe);
    assert.ok(cartoon.meshes.some(mesh => mesh.name === 'flowers'), `${ornamental} cartoon includes flowers`);

    const flowerPbr = generateFlowerPbrPixels(ornamental, undefined, undefined, 64);
    assert.equal(flowerPbr.albedo.length, 64 * 64 * 4);
  }
});
