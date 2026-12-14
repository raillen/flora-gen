import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeFrameCameraBasis,
  computeTurntableBlendWeights,
} from '../src/core/impostor/octahedral-math';
import {
  getOrthoViewPresets,
  prepareOrthoPhotoView,
  reconstructOrthoShrinkWrap,
  reconstructOrthoSurfaceNets,
  reconstructOrthoVoxelHull,
  type OrthoPhotoInput,
  type OrthoWorldSpaceBounds,
} from '../src/core/orthoscan/ortho-reconstruct';
import {
  bakeOrthoProjectedTextureAtlas,
  packBoxProjectionUvs,
} from '../src/core/orthoscan/ortho-texture-baker';
import { clampImpostorConfig } from '../src/model/assets/impostor';
import { clampOrthoScanConfig, DEFAULT_ORTHO_SCAN_CONFIG } from '../src/model/assets/orthoscan';

function createSyntheticSphereOrthoPhotos(size: number): OrthoPhotoInput[] {
  const presets = getOrthoViewPresets('6-ortho');
  return presets.map(preset => {
    const rgba = new Uint8ClampedArray(size * size * 4);
    const geometricDepth = new Float32Array(size * size);
    const radius = 0.62;

    for (let y = 0; y < size; y++) {
      const ny = 1 - ((y + 0.5) / size) * 2;
      for (let x = 0; x < size; x++) {
        const nx = ((x + 0.5) / size) * 2 - 1;
        const r2 = nx * nx + ny * ny;
        const idx = y * size + x;
        const o = idx * 4;
        if (r2 <= radius * radius) {
          const zSurface = Math.sqrt(Math.max(0, radius * radius - r2));
          // Distinct botanical green/red tint per view for verifying projected texture baking
          const shade = 0.55 + (zSurface / radius) * 0.45;
          rgba[o] = Math.round(58 * shade);
          rgba[o + 1] = Math.round(168 * shade);
          rgba[o + 2] = Math.round(74 * shade);
          rgba[o + 3] = 255;
          // Normalized geometric depth in [0..1] where 1 = nearest (+1), 0 = farthest (-1)
          geometricDepth[idx] = Math.max(0, Math.min(1, zSurface * 0.5 + 0.5));
        } else {
          rgba[o] = 0;
          rgba[o + 1] = 0;
          rgba[o + 2] = 0;
          rgba[o + 3] = 0;
          geometricDepth[idx] = 0;
        }
      }
    }

    return {
      id: preset.id,
      label: preset.label,
      direction: preset.direction,
      width: size,
      height: size,
      rgba,
      geometricDepth,
    };
  });
}

test('computeFrameCameraBasis produces orthonormal right-handed bases including poles', () => {
  const dirs: [number, number, number][] = [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0.5, 0.7, -0.5],
  ];

  for (const raw of dirs) {
    const basis = computeFrameCameraBasis(raw);
    const lenD = Math.hypot(...basis.dir);
    const lenR = Math.hypot(...basis.right);
    const lenU = Math.hypot(...basis.up);
    assert.ok(Math.abs(lenD - 1) < 1e-5);
    assert.ok(Math.abs(lenR - 1) < 1e-5);
    assert.ok(Math.abs(lenU - 1) < 1e-5);

    const dotDR = basis.dir[0] * basis.right[0] + basis.dir[1] * basis.right[1] + basis.dir[2] * basis.right[2];
    const dotDU = basis.dir[0] * basis.up[0] + basis.dir[1] * basis.up[1] + basis.dir[2] * basis.up[2];
    const dotRU = basis.right[0] * basis.up[0] + basis.right[1] * basis.up[1] + basis.right[2] * basis.up[2];
    assert.ok(Math.abs(dotDR) < 1e-5);
    assert.ok(Math.abs(dotDU) < 1e-5);
    assert.ok(Math.abs(dotRU) < 1e-5);
  }
});

test('computeTurntableBlendWeights supports smooth dual-frame blending and crisp pixel snap', () => {
  const [s0, s1] = computeTurntableBlendWeights([0.35, 0.2, 0.91], 6, 4, true);
  assert.ok(Math.abs(s0.weight + s1.weight - 1) < 1e-5);
  assert.ok(s0.weight >= 0 && s1.weight >= 0);

  const [p0, p1] = computeTurntableBlendWeights([0.35, 0.2, 0.91], 4, 2, false);
  assert.equal(p0.weight, 1);
  assert.equal(p1.weight, 0);

  const clamped = clampImpostorConfig({ depthParallaxStrength: 1.5, blendFrames: false });
  assert.equal(clamped.depthParallaxStrength, 0.85);
  assert.equal(clamped.blendFrames, false);
});

test('Orto-Scan 3D reconstructs valid meshes across all 3 methods and bakes projected PBR textures', () => {
  assert.equal(getOrthoViewPresets('6-ortho').length, 6);
  assert.equal(getOrthoViewPresets('10-multi').length, 10);

  const bounds: OrthoWorldSpaceBounds = { orthoRadius: 1.4, worldCenterY: 1.2 };
  const rawPhotos = createSyntheticSphereOrthoPhotos(64);

  const configHybrid = clampOrthoScanConfig({
    ...DEFAULT_ORTHO_SCAN_CONFIG,
    depthSource: 'hybrid-depth',
    volumeResolution: 20,
    smoothIterations: 1,
    atlasResolution: 256,
  });
  const preparedHybrid = rawPhotos.map(p => prepareOrthoPhotoView(p, configHybrid));

  // Also check pure photo-estimated depth mode works cleanly with zero geometricDepth
  const configPurePhoto = clampOrthoScanConfig({
    ...configHybrid,
    depthSource: 'photo-estimated',
  });
  const preparedPure = rawPhotos.map(p => prepareOrthoPhotoView({ ...p, geometricDepth: undefined }, configPurePhoto));
  assert.ok(preparedPure[0]!.depthVisual01.some(v => v > 0.4));

  for (const method of ['ortho-surface-nets', 'ortho-shrinkwrap', 'ortho-voxel-hull'] as const) {
    const cfg = { ...configHybrid, method };
    const mesh =
      method === 'ortho-shrinkwrap'
        ? reconstructOrthoShrinkWrap(preparedHybrid, bounds, cfg)
        : method === 'ortho-voxel-hull'
          ? reconstructOrthoVoxelHull(preparedHybrid, bounds, cfg)
          : reconstructOrthoSurfaceNets(preparedHybrid, bounds, cfg);

    assert.ok(mesh.triangleCount > 24, `${method} should produce meaningful triangles`);
    assert.ok(mesh.bounds.min[1] >= -0.02, `${method} should be grounded near y = 0`);
    for (let i = 0; i < mesh.positions.length; i++) {
      assert.ok(Number.isFinite(mesh.positions[i]!), `${method} position[${i}] finite`);
    }
    for (let i = 0; i < mesh.normals.length; i++) {
      assert.ok(Number.isFinite(mesh.normals[i]!), `${method} normal[${i}] finite`);
    }

    if (method !== 'ortho-voxel-hull') {
      const unwrappedCheck = packBoxProjectionUvs(mesh, bounds);
      for (let i = 0; i < unwrappedCheck.uvs.length; i++) {
        const uv = unwrappedCheck.uvs[i]!;
        assert.ok(uv >= 0 && uv <= 1, `${method} UV[${i}] must stay within [0, 1]`);
      }
      const { maps } = bakeOrthoProjectedTextureAtlas(mesh, preparedHybrid, bounds, 256);
      assert.equal(maps.width, 256);
      assert.equal(maps.height, 256);

      // Verify green botanical color was actually projected onto the UV atlas
      let greenDominantTexels = 0;
      for (let p = 0; p < 256 * 256; p++) {
        const r = maps.albedoRgba[p * 4]!;
        const g = maps.albedoRgba[p * 4 + 1]!;
        const b = maps.albedoRgba[p * 4 + 2]!;
        if (g > r + 20 && g > b + 20) greenDominantTexels += 1;
      }
      assert.ok(greenDominantTexels > 200, `${method} baked atlas should contain projected botanical colors`);
    }
  }
});
