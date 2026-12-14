import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzePhotoRgba } from '../src/core/photo3d/image-analysis';
import { buildVoxelSculptGeometry } from '../src/core/photo3d/reconstruct-geometry';
import {
  buildGameSpriteManifest,
  computeGameSpriteDirectionAngles,
  computeGameSpriteSheetLayout,
  computeGameSpriteWindPhase,
  processGameSpriteFrameRgba,
} from '../src/core/sprites/game-sprite-math';
import {
  buildGameSpriteIntegrationReadme,
  buildGameSpriteStandaloneHtml,
} from '../src/export/game-sprite-export';
import {
  clampGameSpriteConfig,
  DEFAULT_GAME_SPRITE_CONFIG,
  GAME_SPRITE_STYLE_CATALOG,
  getGameSpriteStyleSpec,
} from '../src/model/assets/game-sprites';
import {
  DEFAULT_PHOTO3D_CONFIG,
  voxelPalettePresets,
  voxelSculptProfiles,
  type Photo3dReconstructionConfig,
} from '../src/model/assets/impostor';

function createSyntheticBotanicalSprite(size: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const cx = size * 0.5;
  const canopyCy = size * 0.36;
  const canopyR = size * 0.28;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const inCanopy = Math.hypot(x - cx, y - canopyCy) <= canopyR;
      const inTrunk = Math.abs(x - cx) <= size * 0.08 && y >= size * 0.5 && y <= size * 0.84;
      if (inCanopy) {
        const shade = 0.65 + 0.35 * (1 - (y - (canopyCy - canopyR)) / (canopyR * 2));
        rgba[idx] = Math.round(46 * shade);
        rgba[idx + 1] = Math.round(158 * shade);
        rgba[idx + 2] = Math.round(62 * shade);
        rgba[idx + 3] = 255;
      } else if (inTrunk) {
        rgba[idx] = 112;
        rgba[idx + 1] = 74;
        rgba[idx + 2] = 44;
        rgba[idx + 3] = 255;
      }
    }
  }
  return rgba;
}

test('Game Sprite catalog provides all 10 major game projection styles with valid angles & clamping', () => {
  assert.equal(GAME_SPRITE_STYLE_CATALOG.length, 10);
  const ids = new Set(GAME_SPRITE_STYLE_CATALOG.map(s => s.id));
  for (const required of [
    'topdown-rpg-45',
    'topdown-90',
    'topdown-oblique-60',
    'sidescroll-0',
    'sidescroll-25d',
    'isometric-2to1',
    'isometric-true',
    'trimetric-rts',
    'cavalier-oblique',
    'hd2d-diorama',
  ] as const) {
    assert.ok(ids.has(required), `Missing game sprite style ${required}`);
    const spec = getGameSpriteStyleSpec(required);
    assert.equal(spec.id, required);
    assert.ok(spec.pitchDeg >= 0 && spec.pitchDeg <= 90);
  }

  // Exact isometric 2:1 dimetric pitch (~26.565 deg) and true isometric (~35.264 deg)
  assert.ok(Math.abs(getGameSpriteStyleSpec('isometric-2to1').pitchDeg - 26.565) < 0.01);
  assert.ok(Math.abs(getGameSpriteStyleSpec('isometric-true').pitchDeg - 35.264) < 0.01);
  assert.equal(getGameSpriteStyleSpec('hd2d-diorama').projection, 'telephoto');

  const clamped = clampGameSpriteConfig({
    directions: 7 as 8,
    animFrames: 10 as 12,
    frameResolution: 999,
    paddingPx: 99,
    outlinePixels: 5,
  });
  assert.equal(clamped.directions, 8);
  assert.equal(clamped.animFrames, 8);
  assert.equal(clamped.frameResolution, 256);
  assert.equal(clamped.paddingPx, 8);
  assert.equal(clamped.outlinePixels, 2);
});

test('Game Sprite layout, direction angles, and looping wind phase are mathematically seamless', () => {
  const angles4 = computeGameSpriteDirectionAngles(4, 45);
  assert.deepEqual(angles4, [45, 135, 225, 315]);

  const layout = computeGameSpriteSheetLayout(4, 6, 64, 2, 45);
  assert.equal(layout.cols, 6);
  assert.equal(layout.rows, 4);
  assert.equal(layout.sheetWidth, 6 * 68);
  assert.equal(layout.sheetHeight, 4 * 68);
  assert.equal(layout.frames.length, 24);

  for (const frame of layout.frames) {
    assert.ok(frame.u0 >= 0 && frame.u1 <= 1 && frame.u1 > frame.u0);
    assert.ok(frame.v0 >= 0 && frame.v1 <= 1 && frame.v1 > frame.v0);
  }

  // Periodic loop check: frame 0 equals frame N
  const p0 = computeGameSpriteWindPhase(0, 8, 0.7);
  const pN = computeGameSpriteWindPhase(8, 8, 0.7);
  assert.ok(Math.abs(p0.swayXRad - pN.swayXRad) < 1e-6);
  assert.ok(Math.abs(p0.swayZRad - pN.swayZRad) < 1e-6);
  assert.ok(Math.abs(p0.gustPulse - pN.gustPulse) < 1e-6);

  // Static frame returns zero sway
  const staticWind = computeGameSpriteWindPhase(0, 1, 1.0);
  assert.equal(staticWind.swayXRad, 0);
  assert.equal(staticWind.swayZRad, 0);
});

test('Game Sprite RGBA post-processor adds crisp outline, pixel quantization, and ground shadow', () => {
  const size = 64;
  const raw = createSyntheticBotanicalSprite(size);

  const plain = processGameSpriteFrameRgba(raw, size, {
    pixelArtMode: false,
    colorLevels: 16,
    outlinePixels: 0,
    ditherStrength: 0,
    castGroundShadow: false,
    shadowOpacity: 0,
    pivotY: 0.88,
    pitchDeg: 26.565,
  });

  const stylized = processGameSpriteFrameRgba(raw, size, {
    pixelArtMode: true,
    colorLevels: 12,
    outlinePixels: 1,
    ditherStrength: 0.35,
    castGroundShadow: true,
    shadowOpacity: 0.32,
    pivotY: 0.88,
    pitchDeg: 26.565,
  });

  const countNonTransparent = (buf: Uint8ClampedArray) => {
    let n = 0;
    for (let i = 3; i < buf.length; i += 4) {
      if (buf[i]! > 0) n++;
    }
    return n;
  };
  assert.ok(
    countNonTransparent(stylized) > countNonTransparent(plain),
    'Outline + ground shadow should expand non-transparent pixel coverage',
  );

  const manifest = buildGameSpriteManifest('oak-v10', DEFAULT_GAME_SPRITE_CONFIG, [2.4, 4.1, 2.3]);
  assert.equal(manifest.generator, 'flora-gen-game-sprites');
  assert.equal(manifest.frames.length, manifest.directions * manifest.animFrames);

  const readme = buildGameSpriteIntegrationReadme(manifest);
  assert.ok(readme.includes('Godot 4') && readme.includes('Unity') && readme.includes('RPG Maker'));

  const html = buildGameSpriteStandaloneHtml(manifest, 'data:image/png;base64,AA==');
  assert.ok(html.includes('Flora Gen') && html.includes('isometric-2to1'));
});

test('Pro Voxel Sculpture generates valid grounded geometry across all 5 profiles, 360° symmetry, AO, bevel, noise, hollow & palettes', () => {
  const size = 64;
  const rgba = createSyntheticBotanicalSprite(size);
  const analysis = analyzePhotoRgba(rgba, size, size, {
    bgRemovalEnabled: false,
    bgThreshold: 0.15,
    shadingWeight: 0.25,
    smoothIterations: 1,
  });

  // Test all 5 volumetric profiles
  for (const profile of voxelSculptProfiles) {
    const cfg: Photo3dReconstructionConfig = {
      ...DEFAULT_PHOTO3D_CONFIG,
      technique: 'voxel-sculpt',
      voxelResolution: 22,
      voxelProfile: profile,
      voxelSymmetry360: false,
      voxelAoStrength: 0.65,
      voxelBevelGap: 0.04,
      voxelSurfaceNoise: 0.25,
      voxelHollowInterior: false,
    };
    const mesh = buildVoxelSculptGeometry(analysis, cfg);
    assert.ok(mesh.triangleCount > 40, `Profile ${profile} should produce substantial voxel geometry`);
    assert.ok(mesh.bounds.min[1] >= -0.02, `Profile ${profile} should rest near ground y=0`);
    assert.ok(mesh.colors && mesh.colors.length === mesh.positions.length, `Profile ${profile} should include AO vertex colors`);
    for (let i = 0; i < mesh.positions.length; i++) {
      assert.ok(Number.isFinite(mesh.positions[i]!), `Profile ${profile} position finite`);
    }
  }

  // Test 360° Radial Symmetry + Hollow Interior + All Palette Presets
  for (const palette of voxelPalettePresets) {
    const cfg: Photo3dReconstructionConfig = {
      ...DEFAULT_PHOTO3D_CONFIG,
      technique: 'voxel-sculpt',
      voxelResolution: 24,
      voxelProfile: 'organic-canopy',
      voxelSymmetry360: true,
      voxelDepthScale: 1.25,
      voxelAoStrength: 0.72,
      voxelBevelGap: 0.06,
      voxelColorLevels: 10,
      voxelSurfaceNoise: 0.3,
      voxelHollowInterior: true,
      voxelPalettePreset: palette,
    };
    const mesh = buildVoxelSculptGeometry(analysis, cfg);
    assert.ok(mesh.triangleCount > 80, `360° hollow voxel with palette ${palette} should produce full 3D volume`);
    assert.ok(mesh.bounds.max[2] - mesh.bounds.min[2] > 0.4, `360° voxel should have real Z depth`);
  }
});
