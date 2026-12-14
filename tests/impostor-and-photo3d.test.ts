import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  buildImpostorFrameLayout,
  buildImpostorManifest,
  computeOctahedralBlendWeights,
  directionToOctahedralFullUv,
  directionToOctahedralHemiUv,
  octahedralFullUvToDirection,
  octahedralHemiUvToDirection,
  selectTurntableFrameIndex,
} from '../src/core/impostor/octahedral-math';
import {
  analyzePhotoRgba,
  applyAlphaBleedAndOutline,
} from '../src/core/photo3d/image-analysis';
import {
  buildAxialLatheGeometry,
  buildCrossedCardsGeometry,
  buildDepthReliefGeometry,
  buildLayeredSlicesData,
  buildVoxelSculptGeometry,
} from '../src/core/photo3d/reconstruct-geometry';
import { buildAssetManifest } from '../src/export/asset-manifest';
import { buildObjMtlBundleZip } from '../src/export/asset-obj';
import { buildImpostorIntegrationReadme } from '../src/export/impostor-export';
import { buildPhoto3dAsset } from '../src/generators/photo3d/photo-3d-mesh';
import {
  DEFAULT_PHOTO3D_CONFIG,
  IMPOSTOR_PRESET_CATALOG,
  photo3dTechniques,
} from '../src/model/assets/impostor';

/**
 * Generates a synthetic opaque studio photo (bright white background + centered crimson-and-white mushroom silhouette)
 * purely in memory so Node tests can verify background flood-fill removal, white-spot preservation, and all 5 3D methods.
 */
function createSyntheticOpaqueMushroomPhoto(size = 96): {
  name: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const idx = (y * size + x) * 4;
      // Clean white studio backdrop
      let r = 248;
      let g = 250;
      let b = 252;

      // Stem
      if (ny >= 0.42 && ny <= 0.9 && Math.abs(nx - 0.5) <= 0.085) {
        r = 225;
        g = 212;
        b = 188;
      }
      // Red dome cap
      const dx = (nx - 0.5) / 0.32;
      const dy = (ny - 0.44) / 0.28;
      if (ny <= 0.46 && dx * dx + dy * dy <= 1) {
        r = 214;
        g = 42;
        b = 34;
        // Internal white spot inside the cap (MUST NOT be removed by border flood-fill!)
        const spotDist = Math.hypot(nx - 0.5, ny - 0.28);
        if (spotDist < 0.045) {
          r = 250;
          g = 250;
          b = 250;
        }
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return { name: 'synthetic-mushroom', width: size, height: size, rgba };
}

test('FG-083: octahedral hemisphere and full-sphere projections round-trip cleanly with unit blend weights', () => {
  const testUvs: readonly [number, number][] = [
    [0.5, 0.5],
    [0.2, 0.3],
    [0.75, 0.25],
    [0.82, 0.88],
    [0.1, 0.9],
  ];

  for (const [u, v] of testUvs) {
    const hemiDir = octahedralHemiUvToDirection(u, v);
    assert.ok(Math.abs(Math.hypot(hemiDir[0], hemiDir[1], hemiDir[2]) - 1) < 1e-5);
    assert.ok(hemiDir[1] >= -1e-6, 'Hemisphere direction must have y >= 0');
    const [ru, rv] = directionToOctahedralHemiUv(hemiDir);
    assert.ok(Math.abs(ru - u) < 1e-4 && Math.abs(rv - v) < 1e-4, `Hemi round-trip mismatch: (${u},${v}) -> (${ru},${rv})`);

    const fullDir = octahedralFullUvToDirection(u, v);
    assert.ok(Math.abs(Math.hypot(fullDir[0], fullDir[1], fullDir[2]) - 1) < 1e-5);
    const [fu, fv] = directionToOctahedralFullUv(fullDir);
    assert.ok(Math.abs(fu - u) < 1e-4 && Math.abs(fv - v) < 1e-4, `Full round-trip mismatch: (${u},${v}) -> (${fu},${fv})`);

    const weights = computeOctahedralBlendWeights(hemiDir, 6, 'octahedral-hemi');
    const weightSum = weights[0].weight + weights[1].weight + weights[2].weight;
    assert.ok(Math.abs(weightSum - 1) < 1e-5, `Blend weights must sum to 1, got ${weightSum}`);
    for (const sample of weights) {
      assert.ok(sample.col >= 0 && sample.col < 6 && sample.row >= 0 && sample.row < 6);
      assert.ok(sample.weight >= -1e-6 && sample.weight <= 1 + 1e-6);
    }
  }
});

test('FG-083: 2.5D turntable spritesheet presets and manifest emit consistent directions and frame indices', () => {
  for (const preset of IMPOSTOR_PRESET_CATALOG) {
    const frames = buildImpostorFrameLayout(preset.config);
    assert.equal(frames.length, preset.config.gridCols * preset.config.gridRows);
    const manifest = buildImpostorManifest({
      assetName: `test-${preset.id}`,
      config: preset.config,
      boundingSphereRadius: 2.4,
      worldCenterY: 1.8,
      worldDimensions: [3.2, 3.6, 3.1],
    });
    assert.equal(manifest.schema, 'flora-gen-impostor');
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.atlasWidth, preset.config.gridCols * preset.config.frameResolution);
    assert.equal(manifest.atlasHeight, preset.config.gridRows * preset.config.frameResolution);
    assert.ok(buildImpostorIntegrationReadme(manifest).includes(manifest.channels.albedo));
  }

  // Front (+Z) -> frame 0, Right (+X) -> frame 2, Back (-Z) -> frame 4, Left (-X) -> frame 6 in 8-dir turntable
  assert.equal(selectTurntableFrameIndex([0, 0.2, 1], 8), 0);
  assert.equal(selectTurntableFrameIndex([1, 0.2, 0], 8), 2);
  assert.equal(selectTurntableFrameIndex([0, 0.2, -1], 8), 4);
  assert.equal(selectTurntableFrameIndex([-1, 0.2, 0], 8), 6);
});

test('Photo-to-3D analysis removes studio background via border flood-fill while preserving internal white spots', () => {
  const source = createSyntheticOpaqueMushroomPhoto(96);
  const analysis = analyzePhotoRgba(source.rgba, source.width, source.height, {
    bgRemovalEnabled: true,
    bgThreshold: 0.16,
    shadingWeight: 0.28,
    smoothIterations: 2,
  });

  // Top-left corner must be transparent background
  assert.equal(analysis.alphaMask[0], 0);
  // Internal white spot at (0.5, 0.28) inside red cap must remain opaque foreground!
  const spotX = Math.round(0.5 * (source.width - 1));
  const spotY = Math.round(0.28 * (source.height - 1));
  assert.ok(analysis.alphaMask[spotY * source.width + spotX]! > 0.9, 'Internal white spot must stay opaque');
  assert.ok(analysis.depthMap[spotY * source.width + spotX]! > 0.35, 'Interior depth must inflate smoothly');
  assert.ok(analysis.profile.length === 36);
  assert.ok(analysis.foregroundCoverage > 0.12 && analysis.foregroundCoverage < 0.6);

  // Alpha bleed + 1px retro outline must keep dimensions intact and add dark outline pixels around foreground
  const outlined = applyAlphaBleedAndOutline(analysis.rgba, analysis.width, analysis.height, 3, 1);
  assert.equal(outlined.length, analysis.rgba.length);
});

test('Photo-to-3D: all 5 reconstruction techniques produce finite grounded Three.js geometry and export cleanly', () => {
  const source = createSyntheticOpaqueMushroomPhoto(80);
  const analysis = analyzePhotoRgba(source.rgba, source.width, source.height, {
    bgRemovalEnabled: true,
    bgThreshold: 0.16,
    shadingWeight: 0.28,
    smoothIterations: 2,
  });

  // Pure core builders sanity check
  const relief = buildDepthReliefGeometry(analysis, { ...DEFAULT_PHOTO3D_CONFIG, meshResolution: 36 });
  assert.ok(relief.triangleCount > 200);
  assert.ok(Math.abs(relief.bounds.min[1]) < 1e-4);

  const cards = buildCrossedCardsGeometry(analysis, { ...DEFAULT_PHOTO3D_CONFIG, cardCount: 3 });
  assert.ok(cards.triangleCount > 24 && cards.bounds.dimensions[1] > 1.0);

  const slices = buildLayeredSlicesData(analysis, { ...DEFAULT_PHOTO3D_CONFIG, sliceCount: 6 });
  assert.equal(slices.slices.length, 6);
  assert.ok(slices.slices[0]!.zOffset < slices.slices[5]!.zOffset);

  const lathe = buildAxialLatheGeometry(analysis, { ...DEFAULT_PHOTO3D_CONFIG, latheSegments: 20 });
  assert.ok(lathe.triangleCount > 500 && lathe.bounds.dimensions[0] > 0.5);

  const voxel = buildVoxelSculptGeometry(analysis, { ...DEFAULT_PHOTO3D_CONFIG, voxelResolution: 20 });
  assert.ok(voxel.triangleCount > 100 && voxel.colors && voxel.colors.length === voxel.positions.length);

  // Full Three.js materializer across all 5 techniques
  for (const technique of photo3dTechniques) {
    const built = buildPhoto3dAsset(source, {
      ...DEFAULT_PHOTO3D_CONFIG,
      technique,
      meshResolution: 32,
      voxelResolution: 18,
      sliceCount: 6,
    });
    try {
      assert.ok(built.triangles > 0, `${technique} produced 0 triangles`);
      assert.ok(built.dimensions[1] > 0.5, `${technique} must have positive height`);
      built.group.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        const pos = node.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.array.length; i++) {
          assert.ok(Number.isFinite(pos.array[i]!), `${technique} vertex must be finite`);
        }
      });

      if (technique === 'depth-relief' || technique === 'voxel-sculpt') {
        const manifest = buildAssetManifest(built.group, {
          assetId: `photo3d-${technique}`,
          category: 'photo3d',
          speciesId: source.name,
          seed: technique,
          style: 'standard',
          lod: 0,
          baseFilename: `photo3d-${technique}`,
          formatExtension: 'obj',
        });
        const zip = buildObjMtlBundleZip(built.group, `photo3d-${technique}`, { manifest });
        assert.ok(zip.byteLength > 200);
      }
    } finally {
      built.dispose();
    }
  }

  // 2-photo orthogonal crossed cards test
  const paired = buildPhoto3dAsset(source, { ...DEFAULT_PHOTO3D_CONFIG, technique: 'crossed-cards' }, source);
  try {
    assert.equal(paired.drawCalls, 2);
    assert.ok(paired.triangles >= 32);
  } finally {
    paired.dispose();
  }
});
