import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { serializeGlb } from '../src/export/asset-glb';
import { validateGlbBuffer } from '../src/export/glb-validator';
import { createNaturePropAsset } from '../src/generators/props/nature-prop-mesh';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { generateShrubAsset } from '../src/generators/vegetation/shrub-asset';
import { createNaturePropRecipe } from '../src/model/assets/nature-prop';
import { createBotanicalShrubRecipe } from '../src/model/assets/shrub';
import { createTreeRecipe } from '../src/model/assets/tree';

class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend?.();
    });
  }
}

async function withNodeGlbEnvironment<Result>(task: () => Promise<Result>): Promise<Result> {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { FileReader: NodeFileReader },
  });
  try {
    return await task();
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
}

function parseGlbWithThreeLoader(buffer: ArrayBuffer): Promise<Group> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      gltf => resolve(gltf.scene),
      error => reject(error instanceof Error ? error : new Error(String(error))),
    );
  });
}

function measureSceneStats(root: Group): { meshCount: number; materialCount: number; box: Box3 } {
  let meshCount = 0;
  const materials = new Set<unknown>();
  root.updateMatrixWorld(true);
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    meshCount += 1;
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of list) materials.add(mat);
  });
  return {
    meshCount,
    materialCount: materials.size,
    box: new Box3().setFromObject(root),
  };
}

test('GLB contém um documento glTF 2 válido e a malha exportada', async () => {
  const group = new Group();
  const geometry = new BoxGeometry(1, 2, 1);
  const material = new MeshStandardMaterial({ color: 0x126257 });
  group.add(new Mesh(geometry, material));

  try {
    const buffer = await withNodeGlbEnvironment(() => serializeGlb(group));
    const report = validateGlbBuffer(buffer);
    assert.equal(report.valid, true, report.errors.join('; '));
    assert.equal(report.meshCount, 1);
    assert.equal(report.materialCount, 1);
    assert.ok(report.bounds);
    assert.ok(Math.abs(report.bounds.dimensions[1] - 2) < 1e-4);
  } finally {
    geometry.dispose();
    material.dispose();
  }
});

test('FG-066: validador GLB rejeita cabeçalhos truncados ou chunks corrompidos', () => {
  const tiny = new ArrayBuffer(8);
  assert.equal(validateGlbBuffer(tiny).valid, false);

  const badMagic = new ArrayBuffer(28);
  new DataView(badMagic).setUint32(0, 0xdeadbeef, true);
  const report = validateGlbBuffer(badMagic);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.includes('magic')));
});

test('FG-066: assets botânicos reais passam no validador GLB e preservam malhas, materiais, bounds e pivô no GLTFLoader', async () => {
  const treeAsset = generateDeciduousTree({
    ...createTreeRecipe('oak', 'FG-GLB-OAK'),
    lod: 1,
  });
  const cartoonTreeAsset = generateDeciduousTree({
    ...createTreeRecipe('maple', 'FG-GLB-CARTOON'),
    style: 'cartoon',
    lod: 1,
  });
  const shrubAsset = generateShrubAsset({
    ...createBotanicalShrubRecipe('azalea', 'FG-GLB-AZALEA', 'stylized'),
    lod: 1,
  });
  const flowerAsset = createNaturePropAsset({
    ...createNaturePropRecipe('sunflower', 'FG-GLB-SUNFLOWER', 'stylized'),
    lod: 1,
  });

  const cases = [
    { label: 'Árvore V10 PBR', group: treeAsset.group, dispose: () => treeAsset.dispose() },
    { label: 'Árvore V10 Cartoon Cozy', group: cartoonTreeAsset.group, dispose: () => cartoonTreeAsset.dispose() },
    { label: 'Arbusto V3 Azaleia', group: shrubAsset.group, dispose: () => shrubAsset.dispose() },
    { label: 'Flor Girassol', group: flowerAsset.group, dispose: () => flowerAsset.dispose() },
  ];

  try {
    await withNodeGlbEnvironment(async () => {
      for (const entry of cases) {
        const before = measureSceneStats(entry.group);
        const beforeSize = before.box.getSize(new Vector3());

        const glb = await serializeGlb(entry.group);
        const report = validateGlbBuffer(glb);
        assert.equal(report.valid, true, `${entry.label}: ${report.errors.join('; ')}`);
        assert.ok(report.meshCount >= 1, `${entry.label} deve exportar malhas`);
        assert.ok(report.materialCount >= 1, `${entry.label} deve exportar materiais`);

        const reimported = await parseGlbWithThreeLoader(glb);
        const after = measureSceneStats(reimported);
        const afterSize = after.box.getSize(new Vector3());

        assert.equal(after.meshCount, before.meshCount, `${entry.label}: contagem de malhas preservada`);
        assert.ok(after.materialCount >= 1, `${entry.label}: materiais preservados no GLTFLoader`);
        assert.ok(
          Math.abs(afterSize.x - beforeSize.x) < 1e-2
            && Math.abs(afterSize.y - beforeSize.y) < 1e-2
            && Math.abs(afterSize.z - beforeSize.z) < 1e-2,
          `${entry.label}: dimensões divergentes (${beforeSize.toArray().join(',')} vs ${afterSize.toArray().join(',')})`,
        );
        assert.ok(
          Math.abs(after.box.min.y - before.box.min.y) < 1e-2,
          `${entry.label}: pivô vertical alterado (${before.box.min.y} vs ${after.box.min.y})`,
        );
      }
    });
  } finally {
    for (const entry of cases) entry.dispose();
  }
});
