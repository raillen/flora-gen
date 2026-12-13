import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Three from 'three';
import {
  BIOME_PRESET_META,
  MAP_PALETTE_ITEMS,
  MAX_MAP_PLACEMENTS,
  appendMapPlacement,
  biomePresets,
  createMapCompositionRecipe,
  duplicateMapPlacement,
  generateBiomePlacements,
  parseMapCompositionRecipe,
  removeMapPlacement,
  updateMapPlacement,
} from '../src/model/assets/biome-composer';
import { createMapScene } from '../src/rendering/vegetation/map-scene';

function assertFiniteGeometry(root: Three.Object3D): number {
  let totalTriangles = 0;
  root.traverse(node => {
    if (!(node instanceof Three.Mesh)) return;
    const geometry = node.geometry as Three.BufferGeometry;
    const position = geometry.getAttribute('position');
    assert.ok(position && position.count > 0, 'malha do mapa deve ter vértices');
    for (let i = 0; i < position.count; i++) {
      assert.ok(
        Number.isFinite(position.getX(i))
          && Number.isFinite(position.getY(i))
          && Number.isFinite(position.getZ(i)),
        'coordenadas de vértice do mapa devem ser finitas',
      );
    }
    totalTriangles += geometry.index ? geometry.index.count / 3 : position.count / 3;
  });
  return Math.round(totalTriangles);
}

test('todos os 4 biomas do Grupo 8 geram composições determinísticas e dentro dos limites', () => {
  for (const preset of biomePresets) {
    const first = createMapCompositionRecipe(preset);
    const second = createMapCompositionRecipe(preset);

    assert.deepEqual(first, second, `bioma ${preset} deve ser 100% determinístico`);
    assert.ok(first.placements.length >= 8, `bioma ${preset} deve ter múltiplos exemplares`);
    assert.ok(first.placements.length <= MAX_MAP_PLACEMENTS);
    assert.equal(first.groundTheme, BIOME_PRESET_META[preset].defaultGround);

    const uniqueIds = new Set(first.placements.map(item => item.id));
    assert.equal(uniqueIds.size, first.placements.length, `IDs do bioma ${preset} devem ser únicos`);

    for (const item of first.placements) {
      const radial = Math.hypot(item.x, item.z);
      assert.ok(
        radial <= first.plotRadius + 0.5,
        `exemplar ${item.id} de ${preset} fora do raio do terreno (${radial.toFixed(2)}m > ${first.plotRadius}m)`,
      );
    }
  }
});

test('horta e lavoura posiciona fileiras alinhadas aos 3 canteiros cultivados', () => {
  const recipe = createMapCompositionRecipe('vegetable-farm');
  const bedZ = [-recipe.plotRadius * 0.42, 0, recipe.plotRadius * 0.42];
  const alignedCount = recipe.placements.filter(item =>
    bedZ.some(center => Math.abs(item.z - center) <= 1.25),
  ).length;
  assert.ok(
    alignedCount >= recipe.placements.length * 0.7,
    'maioria das plantas da horta deve estar posicionada sobre os canteiros cultivados',
  );
});

test('parseMapCompositionRecipe faz round-trip JSON e rejeita estilos removidos ou entradas inválidas', () => {
  const original = createMapCompositionRecipe('fruit-orchard', undefined, 'cartoon');
  const serialized = JSON.parse(JSON.stringify(original)) as unknown;
  const parsed = parseMapCompositionRecipe(serialized);
  assert.deepEqual(parsed, original);

  for (const removedStyle of ['low-poly', 'hand-painted', 'toon', 'voxel', 'retro-ps1']) {
    assert.throws(
      () => parseMapCompositionRecipe({ ...(serialized as Record<string, unknown>), style: removedStyle }),
      /Estilo visual inválido/,
      `estilo removido ${removedStyle} deve ser rejeitado`,
    );
  }

  assert.throws(
    () => parseMapCompositionRecipe({ ...(serialized as Record<string, unknown>), preset: 'desert-rocks' }),
    /Bioma inválido/,
  );

  assert.throws(
    () =>
      parseMapCompositionRecipe({
        ...(serialized as Record<string, unknown>),
        placements: [original.placements[0], original.placements[0]],
      }),
    /duplicado/,
  );
});

test('operações imutáveis de adição, atualização, duplicação e remoção preservam o contrato do mapa', () => {
  const base = createMapCompositionRecipe('flower-garden');
  const brush = MAP_PALETTE_ITEMS[0]!;
  const added = appendMapPlacement(base, brush.asset, 2.5, -1.75);
  assert.equal(added.placements.length, base.placements.length + 1);
  const newId = added.selectedId;
  assert.ok(newId > 0);

  const moved = updateMapPlacement(added, newId, { x: -3.2, z: 4.1, scale: 1.3, rotation: 90 });
  const movedItem = moved.placements.find(item => item.id === newId);
  assert.ok(movedItem);
  assert.equal(movedItem.x, -3.2);
  assert.equal(movedItem.z, 4.1);
  assert.equal(movedItem.scale, 1.3);
  assert.equal(movedItem.rotation, 90);

  const duplicated = duplicateMapPlacement(moved, newId);
  assert.equal(duplicated.placements.length, moved.placements.length + 1);

  const removed = removeMapPlacement(duplicated, newId);
  assert.equal(removed.placements.length, duplicated.placements.length - 1);
  assert.ok(!removed.placements.some(item => item.id === newId));
});

test('cena 3D do compositor constrói geometria finita para os 4 biomas em PBR Estúdio e Cartoon Cozy', () => {
  const scene = createMapScene();
  try {
    for (const preset of biomePresets) {
      const pbrBase = createMapCompositionRecipe(preset, undefined, 'stylized');
      const pbrRecipe = { ...pbrBase, lod: 2 as const };
      const statsPbr = scene.sync(pbrRecipe);
      assert.equal(statsPbr.plants, pbrRecipe.placements.length);
      assert.ok(statsPbr.triangles > 500, `bioma ${preset} PBR deve gerar geometria 3D substancial`);
      assertFiniteGeometry(scene.root);

      const cartoonRecipe = {
        ...createMapCompositionRecipe(preset, undefined, 'cartoon'),
        lod: 2 as const,
      };
      const statsCartoon = scene.sync(cartoonRecipe);
      assert.equal(statsCartoon.plants, cartoonRecipe.placements.length);
      assert.ok(statsCartoon.triangles > 500, `bioma ${preset} Cartoon Cozy deve gerar geometria 3D`);
      assertFiniteGeometry(scene.root);
    }

    const noGround = {
      ...createMapCompositionRecipe('mixed-forest'),
      showGround: false,
      lod: 2 as const,
    };
    scene.sync(noGround);
    scene.setWind(1.5, 0.5, 1.0);
    assertFiniteGeometry(scene.root);

    const dense = generateBiomePlacements('mixed-forest', 'FLORA-MAP-ALT', 11, 1.35);
    assert.ok(dense.length <= MAX_MAP_PLACEMENTS);
  } finally {
    scene.dispose();
  }
});
