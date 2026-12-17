import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  generateCapsuleCollidersFromGraph,
  generateFallbackCapsuleCollider,
  transformCapsuleColliders,
} from '../src/core/botany/colliders';
import {
  resolveEffectiveTreeRecipe,
  simulateTreeGrowth,
} from '../src/core/botany/growth-simulation';
import {
  LEAF_MARGIN_STYLES,
  LEAF_OUTLINE_SHAPES,
  evaluateLeafHalfWidth,
  sampleLeafOutlinePolygon,
} from '../src/core/botany/leaf-outline';
import { createPlantMeshBuffers } from '../src/core/geometry/mesh';
import {
  buildCoveragePreservingMipmaps,
  measureRegionAlphaCoverage,
} from '../src/core/textures/foliage-mips';
import { serializeGlb } from '../src/export/asset-glb';
import { buildAssetManifest } from '../src/export/asset-manifest';
import { validateGlbBuffer } from '../src/export/glb-validator';
import { buildTreeMultiLodBundleZip } from '../src/export/multi-lod-bundle';
import { appendBranchCollar } from '../src/generators/vegetation/branch-collar';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { adaptTreeRecipeToPlantGraph } from '../src/generators/vegetation/plant-graph-adapters';
import { generateProcThreeTree } from '../src/generators/vegetation/procthreetree-canopy';
import { buildRiggedTreeWithWindAnimation, buildTreeRigPreviewData } from '../src/generators/vegetation/tree-rig';
import { generateVegetationV6 } from '../src/generators/vegetation/vegetation-v6';
import {
  MAP_PALETTE_ITEMS,
  createMapCompositionRecipe,
  parseMapCompositionRecipe,
} from '../src/model/assets/biome-composer';
import { clampImpostorConfig } from '../src/model/assets/impostor';
import { isAppearanceOnlyTreeChange } from '../src/model/assets/palette-library';
import {
  createTreeRecipe,
  isConiferSpecies,
  isSpecialTreeSpecies,
  parseTreeRecipe,
  type TreeSpecies,
} from '../src/model/assets/tree';
import {
  CURATED_TREE_RECIPES,
  TREE_COMPARE_AB_MODES,
  buildCompareAbPlan,
  deriveCompareSeed,
  findCuratedTreeRecipe,
} from '../src/model/assets/tree-showcase';
import { downsampleRgba2x } from '../src/rendering/impostor/impostor-baker';
import {
  createColliderDebugGroup,
  createRigDebugGroup,
  disposeDebugGroup,
} from '../src/rendering/vegetation/debug-overlays';
import { sortTrianglesByDepthRadix } from '../src/rendering/vegetation/leaf-opacity';
import {
  generateBarkPbrPixels,
  generateTreeFoliagePbrPixels,
} from '../src/rendering/vegetation/pbr-engine';
import { classifyDockToolId } from '../src/ui/vegetation/studio-layout';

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

function parseGlbWithAnimations(
  buffer: ArrayBuffer,
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      gltf => resolve({ scene: gltf.scene, animations: gltf.animations }),
      error => reject(error instanceof Error ? error : new Error(String(error))),
    );
  });
}

test('Wave 1: buildCoveragePreservingMipmaps preserva cobertura alfa e evita halos escuros em atlas cutout', () => {
  const size = 64;
  const rgba = new Uint8Array(size * size * 4);
  // Paint a leafy circular cluster inside each 32x32 quadrant over transparent dark pixels.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const lx = (x % 32) - 16;
      const ly = (y % 32) - 16;
      const dist = Math.hypot(lx, ly);
      const offset = (y * size + x) * 4;
      if (dist <= 9.5 && (x + y) % 2 === 0) {
        rgba[offset] = 74;
        rgba[offset + 1] = 168;
        rgba[offset + 2] = 62;
        rgba[offset + 3] = 240;
      } else {
        rgba[offset] = 0;
        rgba[offset + 1] = 0;
        rgba[offset + 2] = 0;
        rgba[offset + 3] = 0;
      }
    }
  }

  const cutoff = 0.43;
  const cutoffByte = Math.round(cutoff * 255);
  const mips = buildCoveragePreservingMipmaps(rgba, size, size, {
    alphaCutoff: cutoff,
    tileGrid: 2,
    isSrgb: true,
  });

  // 64 -> 32 -> 16 -> 8 -> 4 -> 2 -> 1 (7 levels)
  assert.equal(mips.length, 7);
  assert.equal(mips[0]!.width, 64);
  assert.equal(mips[mips.length - 1]!.width, 1);

  const cov0 = measureRegionAlphaCoverage(mips[0]!.data, 64, 0, 0, 32, 32, cutoffByte);
  const cov1 = measureRegionAlphaCoverage(mips[1]!.data, 32, 0, 0, 16, 16, cutoffByte);
  const cov2 = measureRegionAlphaCoverage(mips[2]!.data, 16, 0, 0, 8, 8, cutoffByte);

  assert.ok(cov0 > 0.1, `mip 0 deve ter cobertura real (${cov0})`);
  assert.ok(cov1 >= cov0 * 0.75, `mip 1 deve preservar cobertura alfa (${cov1} vs ${cov0})`);
  assert.ok(cov2 >= cov0 * 0.65, `mip 2 deve preservar cobertura alfa (${cov2} vs ${cov0})`);

  // Alpha-weighted linear RGB downsampling must preserve leaf green without bleeding black padding.
  let maxGreen = 0;
  for (let i = 0; i < mips[1]!.data.length; i += 4) {
    if ((mips[1]!.data[i + 3] ?? 0) >= cutoffByte) {
      maxGreen = Math.max(maxGreen, mips[1]!.data[i + 1] ?? 0);
    }
  }
  assert.ok(maxGreen >= 150, `RGB ponderado por alfa não deve escurecer folha (${maxGreen})`);
});

test('Wave 1: generateCapsuleCollidersFromGraph gera tronco + galhos primários e embute no manifesto', () => {
  const recipe = { ...createTreeRecipe('oak', 'COLLIDER-OAK-01'), lod: 1 as const };
  const graph = adaptTreeRecipeToPlantGraph(recipe);
  const capsules = generateCapsuleCollidersFromGraph(graph);

  assert.ok(capsules.length >= 2, `esperava >= 2 cápsulas, recebeu ${capsules.length}`);
  assert.ok(capsules.some(c => c.role === 'trunk'), 'deve incluir cápsula de tronco');
  assert.ok(capsules.some(c => c.role === 'limb'), 'deve incluir cápsulas de galhos primários');
  for (const cap of capsules) {
    assert.ok(Number.isFinite(cap.radius) && cap.radius > 0.02);
    assert.ok(cap.start.every(Number.isFinite));
    assert.ok(cap.end.every(Number.isFinite));
  }

  const asset = generateDeciduousTree(recipe);
  try {
    const manifest = buildAssetManifest(asset.group, {
      assetId: 'oak-collider-test',
      category: 'tree',
      speciesId: 'oak',
      seed: recipe.seed,
      style: recipe.style,
      lod: recipe.lod,
      baseFilename: 'oak-test',
      capsules,
    });
    assert.equal(manifest.collision.capsules.length, capsules.length);

    const fallback = generateFallbackCapsuleCollider([-1, 0, -1], [1, 4, 1]);
    assert.equal(fallback.role, 'trunk');
    assert.ok(fallback.end[1] > fallback.start[1]);
  } finally {
    asset.dispose();
  }
});

test('Wave 2: leaf-outline avalia todas as 9 formas botânicas e 6 margens sem NaN', () => {
  for (const shape of LEAF_OUTLINE_SHAPES) {
    for (const margin of LEAF_MARGIN_STYLES) {
      const polygon = sampleLeafOutlinePolygon({ shape, margin, toothCount: 10, toothDepth: 0.16 }, 16);
      assert.equal(polygon.length, 32);
      assert.deepEqual(polygon[0], [0, 0]);
      assert.deepEqual(polygon[16], [0, 1]);

      const midRight = evaluateLeafHalfWidth({ shape, margin }, 0.5, 1);
      const midLeft = evaluateLeafHalfWidth({ shape, margin }, 0.5, -1);
      assert.ok(Number.isFinite(midRight) && midRight > 0.1, `${shape}/${margin} right=${midRight}`);
      assert.ok(Number.isFinite(midLeft) && midLeft > 0.1, `${shape}/${margin} left=${midLeft}`);

      for (const [x, y] of polygon) {
        assert.ok(Number.isFinite(x) && Number.isFinite(y));
        assert.ok(y >= 0 && y <= 1);
      }
    }
  }
});

test('Wave 2: crescimento contínuo, perfis de malha e condições ambientais são não-destrutivos e válidos', () => {
  const sapling = simulateTreeGrowth({ ageYears: 5 });
  const young = simulateTreeGrowth({ ageYears: 20 });
  const mature = simulateTreeGrowth({ ageYears: 55 });
  const ancient = simulateTreeGrowth({ ageYears: 100 });

  assert.equal(sapling.stage, 'Muda');
  assert.equal(young.stage, 'Jovem');
  assert.equal(mature.stage, 'Madura');
  assert.equal(ancient.stage, 'Anciã');
  assert.ok(sapling.heightMultiplier < young.heightMultiplier);
  assert.ok(young.heightMultiplier < mature.heightMultiplier);
  assert.ok(mature.trunkRadiusMultiplier < ancient.trunkRadiusMultiplier);

  // Default recipe fast-path must return the exact same object reference.
  const baseRecipe = createTreeRecipe('oak', 'GROWTH-OAK-01');
  const fastPath = resolveEffectiveTreeRecipe(baseRecipe);
  assert.strictEqual(fastPath.effectiveRecipe, baseRecipe);

  // Serialization/parsing round-trip preserves new optional parameters.
  const customRecipe = parseTreeRecipe(
    JSON.parse(
      JSON.stringify({
        ...baseRecipe,
        parameters: {
          ...baseRecipe.parameters,
          condition: 'snow',
          growthYears: 82,
          budgetProfile: 'game',
        },
      }),
    ),
  );
  assert.equal(customRecipe.parameters.condition, 'snow');
  assert.equal(customRecipe.parameters.growthYears, 82);
  assert.equal(customRecipe.parameters.budgetProfile, 'game');

  // Mobile budget profile must produce fewer triangles than studio profile.
  const studioAsset = generateDeciduousTree({
    ...baseRecipe,
    lod: 0,
    parameters: { ...baseRecipe.parameters, budgetProfile: 'studio' },
  });
  const mobileAsset = generateDeciduousTree({
    ...baseRecipe,
    lod: 0,
    parameters: { ...baseRecipe.parameters, budgetProfile: 'mobile' },
  });
  const snowAsset = generateDeciduousTree({
    ...baseRecipe,
    lod: 2,
    parameters: { ...baseRecipe.parameters, condition: 'snow' },
  });
  const mossAsset = generateDeciduousTree({
    ...baseRecipe,
    lod: 2,
    parameters: { ...baseRecipe.parameters, condition: 'moss' },
  });

  try {
    assert.ok(
      mobileAsset.triangles < studioAsset.triangles,
      `mobile (${mobileAsset.triangles}) deve ter menos triângulos que studio (${studioAsset.triangles})`,
    );
    assert.ok(snowAsset.metadata.styleTags.includes('condition:snow'));
    assert.ok(mossAsset.metadata.styleTags.includes('condition:moss'));
    assert.equal(snowAsset.recipe.parameters.condition, 'snow');

    // Ensure no NaN positions were introduced by geometric snow/moss deposition.
    snowAsset.group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const pos = node.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      }
    });
  } finally {
    studioAsset.dispose();
    mobileAsset.dispose();
    snowAsset.dispose();
    mossAsset.dispose();
  }
});

test('Wave 2: appendBranchCollar gera colar cúbico indexado com normais unitárias finitas', () => {
  const buffers = createPlantMeshBuffers('wood');
  appendBranchCollar(
    buffers,
    [
      [0.18, 2.0, 0],
      [0.6, 2.35, 0.1],
      [1.1, 2.7, 0.15],
      [1.5, 3.0, 0.2],
    ],
    0.12,
    0.24,
    [0, 1, 0],
    { rings: 4, sides: 10 },
  );

  assert.equal(buffers.positions.length / 3, 5 * 11);
  assert.equal(buffers.indices.length, 4 * 10 * 6);
  for (let i = 0; i < buffers.normals.length; i += 3) {
    const len = Math.hypot(buffers.normals[i]!, buffers.normals[i + 1]!, buffers.normals[i + 2]!);
    assert.ok(Math.abs(len - 1) < 1e-3, `normal deve ser unitária (${len})`);
  }
});

test('Wave 3: rig esqueletal + animação WindSwayLoop exporta GLB válido e reimporta no GLTFLoader', async () => {
  const recipe = { ...createTreeRecipe('oak', 'RIG-OAK-01'), lod: 2 as const };
  const asset = generateDeciduousTree(recipe);
  const rigged = buildRiggedTreeWithWindAnimation(asset.group, recipe, {
    durationSeconds: 4.0,
    keyframeSteps: 16,
    windStrength: 1.0,
  });

  try {
    assert.ok(rigged.boneCount >= 5, `esperava >= 5 ossos, recebeu ${rigged.boneCount}`);
    assert.equal(rigged.animations.length, 1);
    const clip = rigged.animations[0]!;
    assert.equal(clip.name, 'WindSwayLoop');
    assert.ok(clip.tracks.length >= 4);

    // Check periodic seamlessness: first and last quaternion of each track must match.
    for (const track of clip.tracks) {
      const vals = track.values;
      const lastOffset = vals.length - 4;
      for (let k = 0; k < 4; k++) {
        assert.ok(
          Math.abs(vals[k]! - vals[lastOffset + k]!) < 1e-4,
          `trilha ${track.name} deve fechar ciclo perfeitamente`,
        );
      }
    }

    const glb = await withNodeGlbEnvironment(() =>
      serializeGlb(rigged.group, { animations: rigged.animations }),
    );
    const report = validateGlbBuffer(glb);
    assert.equal(report.valid, true, report.errors.join('; '));

    const reimported = await withNodeGlbEnvironment(() => parseGlbWithAnimations(glb));
    let skinnedCount = 0;
    let reimportedBones = 0;
    reimported.scene.traverse(node => {
      if (node instanceof THREE.SkinnedMesh) {
        skinnedCount += 1;
        reimportedBones = Math.max(reimportedBones, node.skeleton.bones.length);
      }
    });

    assert.ok(skinnedCount >= 1, 'GLB reimportado deve conter SkinnedMesh');
    assert.ok(reimportedBones >= 5, `esqueleto reimportado deve preservar ossos (${reimportedBones})`);
    assert.equal(reimported.animations.length, 1);
    assert.equal(reimported.animations[0]!.name, 'WindSwayLoop');
  } finally {
    rigged.dispose();
    asset.dispose();
  }
});

test('Wave 3: configuração do Impostor Studio, downsample 2x e ordenador radix de opacidade da copa', () => {
  const cfg = clampImpostorConfig({
    supersample: 2,
    alphaMode: 'dither',
    depthWriteMode: 'surface',
    diagnosticChannel: 'normal',
  });
  assert.equal(cfg.supersample, 2);
  assert.equal(cfg.alphaMode, 'dither');
  assert.equal(cfg.depthWriteMode, 'surface');
  assert.equal(cfg.diagnosticChannel, 'normal');

  // Verify 2x normal downsampling re-normalizes world normal vectors accurately.
  const srcNormal = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    srcNormal[i * 4] = 128;
    srcNormal[i * 4 + 1] = 255; // +Y normal
    srcNormal[i * 4 + 2] = 128;
    srcNormal[i * 4 + 3] = 255;
  }
  const down = downsampleRgba2x(srcNormal, 4, 'normal');
  assert.equal(down.length, 2 * 2 * 4);
  assert.ok(down[1]! >= 250 && down[3] === 255);

  // Verify O(n) 4096-bucket radix depth sorter orders triangles strictly back-to-front along +Z view dir.
  const positions = new Float32Array([
    // Tri 0: centroid z = +5 (closest)
    0, 0, 5, 1, 0, 5, 0, 1, 5,
    // Tri 1: centroid z = -4 (farthest)
    0, 0, -4, 1, 0, -4, 0, 1, -4,
    // Tri 2: centroid z = +1 (middle)
    0, 0, 1, 1, 0, 1, 0, 1, 1,
  ]);
  const indices = new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const sorted = sortTrianglesByDepthRadix(positions, indices, [0, 0, 1]);

  // Expected paint order: farthest (z=-4 -> vertex 3), middle (z=+1 -> vertex 6), closest (z=+5 -> vertex 0).
  assert.deepEqual(Array.from(sorted), [3, 4, 5, 6, 7, 8, 0, 1, 2]);
});

test('Wave 4: designer de folha paramétrica atualiza PBR ao vivo sem rebuild estrutural', () => {
  const base = createTreeRecipe('oak', 'LEAF-DESIGN-01');
  const styled = parseTreeRecipe({
    ...base,
    parameters: {
      ...base.parameters,
      leafShape: 'bilobed',
      leafMargin: 'spiny',
    },
  });

  assert.equal(styled.parameters.leafShape, 'bilobed');
  assert.equal(styled.parameters.leafMargin, 'spiny');
  assert.equal(isAppearanceOnlyTreeChange(base, styled), true);

  const defaultPixels = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', '#487c2f', 0.68, 128);
  const bilobedPixels = generateTreeFoliagePbrPixels(
    'oak',
    'summer',
    'healthy',
    '#487c2f',
    0.68,
    128,
    undefined,
    { shape: 'bilobed', margin: 'spiny' },
  );

  let alphaDiffs = 0;
  for (let i = 3; i < defaultPixels.albedo.length; i += 4) {
    if (defaultPixels.albedo[i] !== bilobedPixels.albedo[i]) alphaDiffs += 1;
  }
  assert.ok(alphaDiffs > 400, `folha bilobada espinhosa deve alterar silhueta alfa do atlas (${alphaDiffs})`);
});

test('Wave 4: cápsulas embutidas no GLB (extras.floraGenColliders), preview do rig, overlays 3D e drop-up Exibição', async () => {
  const recipe = { ...createTreeRecipe('oak', 'WAVE4-DEBUG-01'), lod: 2 as const };
  const graph = adaptTreeRecipeToPlantGraph(recipe);
  const capsules = generateCapsuleCollidersFromGraph(graph);
  const rigPreview = buildTreeRigPreviewData(recipe, recipe.parameters.height);

  assert.ok(rigPreview.joints.length >= 5, `esperava >= 5 juntas, recebeu ${rigPreview.joints.length}`);
  assert.equal(rigPreview.segments.length, rigPreview.joints.length - 1);
  for (const joint of rigPreview.joints) {
    assert.ok(joint.position.every(Number.isFinite));
  }

  const colliderOverlay = createColliderDebugGroup(capsules);
  const rigOverlay = createRigDebugGroup(rigPreview, recipe.parameters.height);
  assert.equal(colliderOverlay.children.length, capsules.length);
  assert.ok(rigOverlay.children.length >= rigPreview.joints.length);
  disposeDebugGroup(colliderOverlay);
  disposeDebugGroup(rigOverlay);

  assert.equal(classifyDockToolId('tree-debug-colliders'), 'display');
  assert.equal(classifyDockToolId('tree-debug-rig'), 'display');
  assert.equal(classifyDockToolId('tree-compare-lod'), 'display');

  const asset = generateDeciduousTree(recipe);
  try {
    const glb = await withNodeGlbEnvironment(() => serializeGlb(asset.group, { colliders: capsules }));
    const report = validateGlbBuffer(glb);
    assert.equal(report.valid, true, report.errors.join('; '));

    const reimported = await withNodeGlbEnvironment(() => parseGlbWithAnimations(glb));
    let foundColliders: unknown;
    reimported.scene.traverse(node => {
      if (Array.isArray(node.userData?.floraGenColliders)) {
        foundColliders = node.userData.floraGenColliders;
      }
    });
    assert.ok(Array.isArray(foundColliders), 'GLB reimportado deve preservar extras.floraGenColliders');
    assert.equal(foundColliders.length, capsules.length);
  } finally {
    asset.dispose();
  }
});

test('Wave 5: pacote Multi-LOD 0/1/2 (.zip) gera PKZIP válido com 3 GLBs, manifesto enriquecido e redução monotônica', async () => {
  const recipe = createTreeRecipe('oak', 'MULTILOD-OAK-01');
  const progressLog: number[] = [];

  const result = await withNodeGlbEnvironment(() =>
    buildTreeMultiLodBundleZip(recipe, {
      onProgress: lod => progressLog.push(lod),
    }),
  );

  assert.deepEqual(progressLog, [0, 1, 2]);
  assert.equal(result.filename, 'flora-gen-oak-multi-lod.zip');
  assert.equal(result.zipBytes[0], 0x50); // 'P'
  assert.equal(result.zipBytes[1], 0x4b); // 'K'
  assert.equal(result.zipBytes[2], 0x03);
  assert.equal(result.zipBytes[3], 0x04);
  assert.deepEqual(result.entryNames, [
    'flora-gen-oak-lod0.glb',
    'flora-gen-oak-lod1.glb',
    'flora-gen-oak-lod2.glb',
    'flora-gen-oak-manifest.json',
    'flora-gen-oak-recipe.json',
    'README-INTEGRATION.txt',
  ]);
  assert.ok(result.capsuleCount >= 2, `esperava >= 2 cápsulas, recebeu ${result.capsuleCount}`);
  assert.ok(
    result.lodTriangles[0] > result.lodTriangles[1] && result.lodTriangles[1] > result.lodTriangles[2],
    `redução monotônica esperada: LOD0=${result.lodTriangles[0]} > LOD1=${result.lodTriangles[1]} > LOD2=${result.lodTriangles[2]}`,
  );
  assert.equal(result.manifest.lodFiles.length, 3);
  assert.equal(result.manifest.lodFiles[0]?.triangles, result.lodTriangles[0]);
  assert.equal(result.manifest.lodFiles[1]?.triangles, result.lodTriangles[1]);
  assert.equal(result.manifest.lodFiles[2]?.triangles, result.lodTriangles[2]);
});

test('Wave 5: compositor de mapas valida clima/idade, transforma cápsulas para world-space e agrupa overlay em Exibição', () => {
  const baseMap = createMapCompositionRecipe('mixed-forest');
  const legacyRoundTrip = parseMapCompositionRecipe(baseMap);
  assert.equal(legacyRoundTrip.environmentCondition, undefined);
  assert.equal(legacyRoundTrip.forestAgeYears, undefined);

  const snowOldMap = parseMapCompositionRecipe({
    ...baseMap,
    environmentCondition: 'snow',
    forestAgeYears: 75,
  });
  assert.equal(snowOldMap.environmentCondition, 'snow');
  assert.equal(snowOldMap.forestAgeYears, 75);

  const normalizedNone = parseMapCompositionRecipe({
    ...baseMap,
    environmentCondition: 'none',
    forestAgeYears: 0,
  });
  assert.equal(normalizedNone.environmentCondition, undefined);
  assert.equal(normalizedNone.forestAgeYears, undefined);

  assert.throws(() => parseMapCompositionRecipe({ ...baseMap, environmentCondition: 'lava' }));
  assert.throws(() => parseMapCompositionRecipe({ ...baseMap, forestAgeYears: 140 }));
  assert.throws(() => parseMapCompositionRecipe({ ...baseMap, forestAgeYears: -3 }));

  // Verify 90-degree Y-rotation + uniform scale + translation matches Three.js right-handed space.
  const worldCapsules = transformCapsuleColliders(
    [
      {
        id: 'trunk-seg-0',
        role: 'trunk',
        start: [1, 0, 0],
        end: [1, 2, 0],
        radius: 0.2,
      },
    ],
    {
      x: 4,
      z: -3,
      rotationYRadians: Math.PI / 2,
      scale: 1.5,
      idPrefix: 'plant-7',
    },
  );
  assert.equal(worldCapsules.length, 1);
  const transformed = worldCapsules[0]!;
  assert.equal(transformed.id, 'plant-7-trunk-seg-0');
  assert.equal(transformed.radius, 0.3);
  assert.ok(Math.abs(transformed.start[0] - 4) < 1e-3);
  assert.ok(Math.abs(transformed.start[1] - 0) < 1e-3);
  assert.ok(Math.abs(transformed.start[2] - -4.5) < 1e-3);
  assert.ok(Math.abs(transformed.end[1] - 3) < 1e-3);

  assert.equal(classifyDockToolId('map-debug-colliders'), 'display');
});

test('ProcThreeTree species expansion: Ginkgo, Aspen, Cedar, Olive, Mangrove and Dragon Tree build across PBR/Cartoon/LOD/PBR-maps/PlantGraph/BiomePalette', () => {
  const newSpecies: readonly TreeSpecies[] = [
    'ginkgo',
    'aspen',
    'cedar',
    'olive',
    'mangrove',
    'dragon-tree',
  ];

  assert.equal(isConiferSpecies('cedar'), true);
  assert.equal(isSpecialTreeSpecies('olive'), true);
  assert.equal(isSpecialTreeSpecies('mangrove'), true);
  assert.equal(isSpecialTreeSpecies('dragon-tree'), true);

  const countTris = (group: THREE.Group): number => {
    let tris = 0;
    group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const g = node.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    });
    return tris;
  };

  const measureBox = (group: THREE.Group): THREE.Box3 => {
    const box = new THREE.Box3();
    group.updateMatrixWorld(true);
    group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.computeBoundingBox();
      if (node.geometry.boundingBox) box.union(node.geometry.boundingBox);
    });
    return box;
  };

  const paletteIds = new Set(MAP_PALETTE_ITEMS.map(item => item.id));

  for (const species of newSpecies) {
    assert.ok(paletteIds.has(`tree:${species}`), `MAP_PALETTE_ITEMS deve incluir tree:${species}`);

    const recipe = parseTreeRecipe(createTreeRecipe(species, `PTT-${species.toUpperCase()}`));
    const lod0 = generateDeciduousTree({ ...recipe, generatorVersion: 10, lod: 0, style: 'faceted' });
    const lod1 = generateDeciduousTree({ ...recipe, generatorVersion: 10, lod: 1, style: 'faceted' });
    const lod2 = generateDeciduousTree({ ...recipe, generatorVersion: 10, lod: 2, style: 'faceted' });
    const cartoon = generateDeciduousTree({ ...recipe, generatorVersion: 10, lod: 0, style: 'cartoon' });

    const t0 = countTris(lod0.group);
    const t1 = countTris(lod1.group);
    const t2 = countTris(lod2.group);
    const tCartoon = countTris(cartoon.group);

    assert.ok(t0 > 200, `${species} LOD 0 deve gerar geometria substancial (${t0})`);
    assert.ok(t0 > t1 && t1 > t2, `${species} deve reduzir triângulos em LOD (${t0} > ${t1} > ${t2})`);
    assert.ok(tCartoon > 100, `${species} Cartoon Cozy deve gerar geometria (${tCartoon})`);

    const bounds = measureBox(lod0.group);
    assert.ok(Number.isFinite(bounds.min.y) && Number.isFinite(bounds.max.y), `${species} bounds finitos`);
    assert.ok(Math.abs(bounds.min.y) < 0.1, `${species} deve assentar no solo (min.y=${bounds.min.y.toFixed(3)})`);

    const cartoonBounds = measureBox(cartoon.group);
    assert.ok(Math.abs(cartoonBounds.min.y) < 0.12, `${species} Cartoon deve assentar no solo (min.y=${cartoonBounds.min.y.toFixed(3)})`);

    const graph = adaptTreeRecipeToPlantGraph(recipe);
    const capsules = generateCapsuleCollidersFromGraph(graph);
    assert.ok(capsules.length >= 1, `${species} deve gerar cápsulas de colisão a partir do PlantGraph`);

    const barkPbr = generateBarkPbrPixels({ species }, 64);
    const leafPbr = generateTreeFoliagePbrPixels(
      species,
      recipe.parameters.season,
      recipe.parameters.health,
      undefined,
      undefined,
      64,
    );
    assert.equal(barkPbr.albedo.length, 64 * 64 * 4);
    assert.equal(leafPbr.albedo.length, 64 * 64 * 4);
    let opaqueLeafPixels = 0;
    for (let i = 3; i < leafPbr.albedo.length; i += 4) {
      if ((leafPbr.albedo[i] ?? 0) > 128) opaqueLeafPixels += 1;
    }
    assert.ok(opaqueLeafPixels > 250, `${species} atlas de folhagem PBR deve conter cobertura visível (${opaqueLeafPixels})`);

    lod0.dispose();
    lod1.dispose();
    lod2.dispose();
    cartoon.dispose();
  }
});

test('Curated Tree Recipe Gallery & Side-by-Side A/B Comparator: 16 showcase recipes and 5 comparison modes work deterministically', () => {
  assert.equal(CURATED_TREE_RECIPES.length, 16);
  const seenIds = new Set<string>();
  for (const entry of CURATED_TREE_RECIPES) {
    assert.ok(!seenIds.has(entry.id), `curated recipe id must be unique: ${entry.id}`);
    seenIds.add(entry.id);
    assert.equal(findCuratedTreeRecipe(entry.id)?.id, entry.id);

    const recipe = entry.buildRecipe();
    assert.equal(recipe.generatorVersion, 10);
    const asset = generateDeciduousTree({ ...recipe, lod: 2 });
    assert.ok(asset.triangles > 30, `curated recipe ${entry.id} must build valid geometry (${asset.triangles} tris)`);
    asset.dispose();
  }

  const base = createTreeRecipe('ginkgo', 'SHOW-AB-01');
  const seedB1 = deriveCompareSeed(base.seed, 1);
  const seedB2 = deriveCompareSeed(base.seed, 2);
  assert.notEqual(seedB1, base.seed);
  assert.notEqual(seedB1, seedB2);
  assert.equal(seedB1, deriveCompareSeed(base.seed, 1));

  assert.equal(TREE_COMPARE_AB_MODES.length, 5);
  const seedPlan = buildCompareAbPlan(base, 'seed', seedB1);
  assert.equal(seedPlan.slots.length, 2);
  assert.equal(seedPlan.slots[0]?.isPrimary, true);
  assert.equal(seedPlan.slots[1]?.canAdopt, true);
  assert.equal(seedPlan.slots[1]?.recipe.seed, seedB1);

  const seasonPlan = buildCompareAbPlan(base, 'seasons');
  assert.equal(seasonPlan.slots.length, 4);
  const uniqueSeasons = new Set(seasonPlan.slots.map(slot => slot.recipe.parameters.season));
  assert.equal(uniqueSeasons.size, 4, 'seasons mode must cover all 4 seasons');

  const growthPlan = buildCompareAbPlan(base, 'growth');
  assert.equal(growthPlan.slots.length, 4);
  assert.equal(growthPlan.slots[0]?.isPrimary, true);

  const climatePlan = buildCompareAbPlan(base, 'climate');
  assert.equal(climatePlan.slots.length, 3);
  const climateConds = new Set(climatePlan.slots.map(slot => slot.recipe.parameters.condition ?? 'none'));
  assert.equal(climateConds.size, 3, 'climate mode must compare 3 distinct conditions');

  const stylePlan = buildCompareAbPlan(base, 'style');
  assert.equal(stylePlan.slots.length, 2);
  assert.notEqual(stylePlan.slots[0]?.recipe.style, stylePlan.slots[1]?.recipe.style);

  assert.equal(classifyDockToolId('tree-compare-ab'), 'display');
});

test('ProcThreeTree engine: individual 3D leaves attach directly onto woody shoots with voxel AO and single-leaf petiole atlas', () => {
  const pointToSegmentDist = (
    p: readonly [number, number, number],
    a: THREE.Vector3,
    b: THREE.Vector3,
  ): number => {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const lenSq = abx * abx + aby * aby + abz * abz;
    const t = lenSq > 1e-12
      ? Math.max(0, Math.min(1, ((p[0] - a.x) * abx + (p[1] - a.y) * aby + (p[2] - a.z) * abz) / lenSq))
      : 0;
    const dx = p[0] - (a.x + abx * t);
    const dy = p[1] - (a.y + aby * t);
    const dz = p[2] - (a.z + abz * t);
    return Math.hypot(dx, dy, dz);
  };

  const testCases: ReadonlyArray<{ label: string; recipe: ReturnType<typeof createTreeRecipe> }> = [
    { label: 'oak', recipe: createTreeRecipe('oak', 'PTT-ATTACH-OAK') },
    { label: 'maple', recipe: createTreeRecipe('maple', 'PTT-ATTACH-MAPLE') },
    { label: 'willow', recipe: createTreeRecipe('willow', 'PTT-ATTACH-WILLOW') },
    { label: 'pine', recipe: createTreeRecipe('pine', 'PTT-ATTACH-PINE') },
    {
      label: 'ipe-yellow',
      recipe: {
        ...createTreeRecipe('oak', 'PTT-ATTACH-IPE'),
        parameters: {
          ...createTreeRecipe('oak', 'PTT-ATTACH-IPE').parameters,
          ornamental: 'ipe-yellow',
          bloomStage: 'bloom',
        },
      },
    },
  ];

  for (const { label, recipe } of testCases) {
    const result = generateProcThreeTree(recipe);
    assert.ok(result.woodShootCount >= 120, `${label}: expected >= 120 level-3 woody shoots, got ${result.woodShootCount}`);
    assert.ok(result.leafCount >= 600, `${label}: expected >= 600 individual leaves, got ${result.leafCount}`);
    assert.ok(result.leafBases.length > 0, `${label}: recorded leaf attachment bases`);

    const shootMap = new Map(result.shoots.map(s => [s.id, s]));
    let maxDist = 0;
    for (const leaf of result.leafBases) {
      const shoot = shootMap.get(leaf.shootId);
      assert.ok(shoot, `${label}: leaf shoot ${leaf.shootId} must exist`);
      let best = Infinity;
      for (let i = 0; i < shoot.points.length - 1; i++) {
        const d = pointToSegmentDist(leaf.base, shoot.points[i]!, shoot.points[i + 1]!);
        if (d < best) best = d;
      }
      if (best > maxDist) maxDist = best;
    }
    assert.ok(
      maxDist < 0.005,
      `${label}: every individual leaf base must sit directly on its woody shoot (maxDist=${maxDist.toFixed(6)}m)`,
    );

    // Voxel canopy AO must modulate vertex luminance between shadowed interior and sunlit exterior.
    const foliageMesh = result.meshes.find(m => m.name === 'foliage');
    assert.ok(foliageMesh, `${label}: foliage mesh exists`);
    let minLum = Infinity;
    let maxLum = -Infinity;
    for (let i = 0; i < foliageMesh.colors.length; i += 3) {
      const lum = (foliageMesh.colors[i]! + foliageMesh.colors[i + 1]! + foliageMesh.colors[i + 2]!) / 3;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
    assert.ok(
      maxLum - minLum > 0.14,
      `${label}: 48^3 voxel canopy AO must create interior-to-exterior shading contrast (${minLum.toFixed(2)}..${maxLum.toFixed(2)})`,
    );
  }

  // Single-leaf 2x2 PBR atlas must anchor opaque petiole at localV≈0.05, localU=0.5 (flipY=true) with clean transparent margins.
  const size = 256;
  const oakAtlas = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', undefined, undefined, size);
  const alphaAtUv = (uvU: number, uvV: number): number => {
    const px = Math.min(size - 1, Math.max(0, Math.floor(uvU * size)));
    const py = Math.min(size - 1, Math.max(0, Math.floor((1 - uvV) * size)));
    return oakAtlas.albedo[(py * size + px) * 4 + 3]!;
  };
  for (let tileRow = 0; tileRow < 2; tileRow++) {
    for (let tileCol = 0; tileCol < 2; tileCol++) {
      const petioleAlpha = alphaAtUv((tileCol + 0.5) * 0.5, (tileRow + 0.05) * 0.5);
      const bladeAlpha = alphaAtUv((tileCol + 0.5) * 0.5, (tileRow + 0.55) * 0.5);
      const cornerAlpha = alphaAtUv((tileCol + 0.01) * 0.5, (tileRow + 0.01) * 0.5);
      assert.equal(petioleAlpha, 255, `tile (${tileCol},${tileRow}) petiole base must be opaque at v=0.05`);
      assert.equal(bladeAlpha, 255, `tile (${tileCol},${tileRow}) center blade must be opaque at v=0.55`);
      assert.equal(cornerAlpha, 0, `tile (${tileCol},${tileRow}) outer border must be transparent`);
    }
  }
});

test('ProcThreeTree wood integrity: ZERO floating branches, real Bézier collar quads, closed tips and connected sockets across species and LODs', () => {
  const branchingSpecies: readonly TreeSpecies[] = [
    'oak',
    'maple',
    'willow',
    'pine',
    'baobab',
    'mangrove',
    'olive',
    'birch',
    'cedar',
  ];

  for (const species of branchingSpecies) {
    for (const lod of [0, 1, 2] as const) {
      const recipe = { ...createTreeRecipe(species, `PTT-JOIN-${species}`), lod };
      const result = generateProcThreeTree(recipe);
      assert.ok(result.limbAttachments.length > 0, `${species} LOD${lod}: must record limb attachments`);

      const collared = result.limbAttachments.filter(a => a.hasCollar);
      if (lod < 2) {
        assert.ok(collared.length >= 4, `${species} LOD${lod}: expected >= 4 collared primary boughs, got ${collared.length}`);
        for (const record of collared) {
          assert.ok(
            record.collarQuadCount > 0,
            `${species} LOD${lod}: collared branch must emit real non-degenerate collar quads (got 0 — floating branch bug!)`,
          );
        }
      }

      let maxGap = 0;
      for (const record of result.limbAttachments) {
        if (record.maxGapToParent > maxGap) maxGap = record.maxGapToParent;
      }
      assert.ok(
        maxGap < 0.04,
        `${species} LOD${lod}: zero floating branches allowed (maxGap=${maxGap.toFixed(4)}m)`,
      );
    }
  }
});

test('ProcThreeTree floral distribution: flowerDensity = 1.0 covers 100% of crown (base to summit, 4 quadrants) and scales monotonically', () => {
  const ornamentals = ['ipe-yellow', 'cherry', 'jacaranda', 'flamboyant', 'magnolia', 'quaresmeira'] as const;

  for (const ornamental of ornamentals) {
    for (const mode of ['corolla', 'hybrid', 'baked'] as const) {
      const base = createTreeRecipe('oak', `PTT-BLOOM-${ornamental}`);
      const fullRecipe = {
        ...base,
        parameters: {
          ...base.parameters,
          ornamental,
          bloomStage: 'bloom' as const,
          flowerModel: mode,
          flowerDensity: 1.0,
        },
      };
      const v6 = generateVegetationV6(fullRecipe);
      const bark = v6.meshes.find(m => m.name === 'bark');
      assert.ok(bark, `${ornamental}/${mode}: bark mesh must exist`);

      let barkMaxY = -Infinity;
      for (let i = 1; i < bark.positions.length; i += 3) {
        if (bark.positions[i]! > barkMaxY) barkMaxY = bark.positions[i]!;
      }

      let flowerMinY = Infinity;
      let flowerMaxY = -Infinity;
      const quadrants = new Set<number>();
      for (const flower of v6.flowerAnchors) {
        if (flower.base[1] < flowerMinY) flowerMinY = flower.base[1];
        if (flower.base[1] > flowerMaxY) flowerMaxY = flower.base[1];
        quadrants.add((flower.base[0] >= 0 ? 1 : 0) + (flower.base[2] >= 0 ? 2 : 0));
      }

      assert.ok(
        v6.flowerStats.clusterCount >= 180,
        `${ornamental}/${mode}: density=1.0 must saturate full crown (>=180 clusters, got ${v6.flowerStats.clusterCount})`,
      );
      assert.ok(
        flowerMaxY >= barkMaxY * 0.92,
        `${ornamental}/${mode}: flowers must reach summit of crown (flowerMaxY=${flowerMaxY.toFixed(2)} vs barkMaxY=${barkMaxY.toFixed(2)})`,
      );
      assert.equal(quadrants.size, 4, `${ornamental}/${mode}: flowers must span all 4 horizontal quadrants`);
    }
  }

  // Verify strictly monotonic scaling across flowerDensity and bloomStage on Ipê Amarelo.
  const densityCounts = [0, 0.35, 0.7, 1.0].map(flowerDensity => {
    const r = createTreeRecipe('oak', 'PTT-MONO-IPE');
    r.parameters.ornamental = 'ipe-yellow';
    r.parameters.bloomStage = 'bloom';
    r.parameters.flowerModel = 'corolla';
    r.parameters.flowerDensity = flowerDensity;
    return generateVegetationV6(r).flowerStats.flowerCount;
  });
  assert.equal(densityCounts[0], 0);
  assert.ok(
    densityCounts[0]! < densityCounts[1]! && densityCounts[1]! < densityCounts[2]! && densityCounts[2]! < densityCounts[3]!,
    `flowerCount must scale strictly monotonically with flowerDensity: ${densityCounts.join(' < ')}`,
  );

  const stageCount = (stage: 'bare' | 'foliage' | 'fading' | 'bloom') => {
    const r = createTreeRecipe('oak', 'PTT-STAGE-IPE');
    r.parameters.ornamental = 'ipe-yellow';
    r.parameters.bloomStage = stage;
    r.parameters.flowerDensity = 0.9;
    return generateVegetationV6(r).flowerStats.flowerCount;
  };
  assert.equal(stageCount('bare'), 0);
  assert.equal(stageCount('foliage'), 0);
  assert.ok(stageCount('bloom') > stageCount('fading') && stageCount('fading') > 0);
});

test('ProcThreeTree parameter sensitivity & orchard budgets: all 29 geometry/condition sliders affect output and all 6 orchard species stay within budget', () => {
  const hashTree = (recipe: ReturnType<typeof createTreeRecipe>): number => {
    const v6 = generateVegetationV6(recipe);
    let sum = 0;
    for (const mesh of v6.meshes) {
      assert.ok(mesh.positions.every(Number.isFinite), 'all positions must be finite');
      assert.ok(mesh.normals.every(Number.isFinite), 'all normals must be finite');
      sum += mesh.positions.length * 13 + mesh.indices.length * 7;
      for (let i = 0; i < mesh.positions.length; i += 19) sum += mesh.positions[i]! * 100;
    }
    return Math.round(sum * 1000) / 1000;
  };

  const baseHash = hashTree(createTreeRecipe('oak', 'PTT-PARAM-AUDIT'));
  const mutations: ReadonlyArray<[string, (r: ReturnType<typeof createTreeRecipe>) => void]> = [
    ['height', r => { r.parameters.height = 10; }],
    ['trunkRadius', r => { r.parameters.trunkRadius = 0.72; }],
    ['crownWidth', r => { r.parameters.crownWidth = 1.45; }],
    ['density', r => { r.parameters.density = 1.4; }],
    ['curvature', r => { r.parameters.curvature = 0.85; }],
    ['rootExposure', r => { r.parameters.rootExposure = 0.95; }],
    ['rootCount', r => { r.parameters.rootCount = 9; }],
    ['rootFlare', r => { r.parameters.rootFlare = 1.1; }],
    ['rootLength', r => { r.parameters.rootLength = 5.4; }],
    ['junctionBlend', r => { r.parameters.junctionBlend = 0.95; }],
    ['woodTwist', r => { r.parameters.woodTwist = 0.95; }],
    ['branchVariation', r => { r.parameters.branchVariation = 0.1; }],
    ['branchStart', r => { r.parameters.branchStart = 0.55; }],
    ['branchSpread', r => { r.parameters.branchSpread = 1.4; }],
    ['asymmetry', r => { r.parameters.asymmetry = 0.9; }],
    ['crownShape', r => { r.parameters.crownShape = 'columnar'; }],
    ['crownFill', r => { r.parameters.crownFill = 0.15; }],
    ['crownLobes', r => { r.parameters.crownLobes = 8; }],
    ['crownDepth', r => { r.parameters.crownDepth = 1.45; }],
    ['crownGap', r => { r.parameters.crownGap = 0.9; }],
    ['leafDensity', r => { r.parameters.leafDensity = 0.35; }],
    ['leafScale', r => { r.parameters.leafScale = 1.5; }],
    ['age', r => { r.parameters.age = 'young'; }],
    ['season', r => { r.parameters.season = 'winter'; }],
    ['health', r => { r.parameters.health = 'dry'; }],
    ['woodResolution', r => { r.parameters.woodResolution = 52; }],
    ['condition:lightning', r => { r.parameters.condition = 'lightning'; }],
    ['condition:storm', r => { r.parameters.condition = 'storm'; }],
    ['condition:dead', r => { r.parameters.condition = 'dead'; }],
  ];

  for (const [label, mutate] of mutations) {
    const recipe = createTreeRecipe('oak', 'PTT-PARAM-AUDIT');
    mutate(recipe);
    const nextHash = hashTree(recipe);
    assert.ok(Math.abs(nextHash - baseHash) > 1e-3, `parameter "${label}" must measurably change tree geometry`);
  }

  for (const orchard of ['apple', 'orange', 'lemon', 'mango', 'jabuticaba', 'peach'] as const) {
    const asset = generateDeciduousTree(createTreeRecipe(orchard, `PTT-ORCH-${orchard}`));
    try {
      assert.ok(
        asset.triangles > 20_000 && asset.triangles < 130_000,
        `${orchard}: expected healthy LOD0 triangle budget (20k..130k), got ${asset.triangles}`,
      );
      assert.ok(Math.abs(asset.metadata.bounds.min[1]) < 0.1, `${orchard}: grounded cleanly`);
    } finally {
      asset.dispose();
    }
  }
});




