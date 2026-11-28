import {
  GOLDEN_ANGLE,
  addVectors,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { TreeRecipe } from '../../model/assets/tree';
import { styleDetail, styleLeafCoverage } from '../../model/assets/vegetation-style';
import {
  blossom,
  crownPoint,
  crownVolume,
  plantMesh,
  surfaceLeaves,
} from './cartoon-geometry';
import type { Vec } from './cartoon-geometry';
import { applyStyleGeometry } from './style-geometry';
import { appendOrganicWood } from './wood-v7';

const speciesProfiles = {
  oak: { spread: 0.28, top: 0.70, lobes: 7, vertical: 0.87 },
  willow: { spread: 0.35, top: 0.75, lobes: 9, vertical: 1.18 },
  maple: { spread: 0.29, top: 0.72, lobes: 6, vertical: 0.85 },
  birch: { spread: 0.19, top: 0.78, lobes: 5, vertical: 1.25 },
} as const;

const ornamentalColorMap: Record<string, string> = {
  'ipe-yellow': '#efc947',
  'ipe-white': '#fff0d9',
  'ipe-purple': '#bd82d5',
};

export function generateCartoonTree(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'cartoon-v1'));
  const phase = random() * Math.PI * 2;
  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.18;
  const profile = parameters.ornamental
    ? { spread: 0.35, top: 0.73, lobes: 8, vertical: 0.72 }
    : speciesProfiles[parameters.species];

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const flowers = plantMesh('flowers');
  const lean = parameters.curvature * height * 0.13;
  const top: Vec = [Math.cos(phase) * lean, height * profile.top, Math.sin(phase) * lean];
  const detail = styleDetail(
    recipe.style,
    recipe.styleOptions,
    recipe.lod === 0 ? 14 : recipe.lod === 1 ? 9 : 5,
    recipe.lod,
  );
  const coverage = styleLeafCoverage(recipe.style, recipe.styleOptions);
  const wood = { phase, twist: 0.22, barkScale: 1, flare: 0.52, rootExposure: parameters.rootExposure, rootCount: 5 };

  appendOrganicWood(bark, [[0, 0, 0], [0, height * 0.20, 0], scaleVector(top, 0.65), top], radius, radius * 0.13, detail * 2, detail * 2, wood);

  const woodColor = srgbHexToLinear(parameters.species === 'birch' ? '#c6b99a' : '#aa7447');
  const leafColor = srgbHexToLinear(
    parameters.health === 'dry'
      ? '#a78f48'
      : parameters.season === 'autumn'
        ? '#db9242'
        : parameters.season === 'spring'
          ? '#8eb65a'
          : '#69a14b',
  );
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  const hasVisibleFoliage = parameters.health !== 'dead' && stage !== 'bare' && parameters.season !== 'winter';
  const hasBloom = parameters.health !== 'dead' && ['buds', 'bloom', 'fading'].includes(stage);
  const bloomColor = srgbHexToLinear(ornamentalColorMap[parameters.ornamental ?? ''] ?? '#e68cb0');

  const shape = parameters.crownShape ?? 'natural';
  const widthFactor = shape === 'columnar' ? 0.66 : shape === 'spreading' ? 1.23 : shape === 'open' ? 1.12 : 1;
  const lobeCount = Math.max(3, Math.round(profile.lobes * parameters.density) + 2);
  const wide = height * profile.spread * parameters.crownWidth * widthFactor * (parameters.branchSpread ?? 1);
  const vertical =
    profile.vertical * (shape === 'columnar' ? 1.25 : shape === 'spreading' ? 0.75 : shape === 'rounded' ? 0.94 : 1);
  const leafDensity = parameters.leafDensity ?? 1;
  const flowerDensity = parameters.flowerDensity ?? 0.85;

  for (let index = 0; index < lobeCount; index++) {
    const angle = phase + index * GOLDEN_ANGLE;
    const radial = index === 0 ? 0 : wide * (0.57 + random() * 0.38);
    const level = index === 0 ? 1 : 0.58 + random() * 0.32;
    const offset = radial * (1 + (parameters.asymmetry ?? 0.3) * 0.22 * Math.sin(angle - phase));
    const center: Vec = [top[0] + Math.cos(angle) * offset, height * profile.top * level, top[2] + Math.sin(angle) * offset];
    const start: Vec = [
      top[0] * 0.45,
      height * ((parameters.branchStart ?? 0.32) + (index / lobeCount) * 0.20),
      top[2] * 0.45,
    ];
    const end = addVectors(center, [0, -wide * 0.18, 0]);
    appendOrganicWood(
      bark,
      [start, addVectors(start, [0, height * 0.13, 0]), scaleVector(addVectors(start, end), 0.5), end],
      radius * (0.36 - (index / lobeCount) * 0.12),
      radius * 0.045,
      detail,
      detail,
      { ...wood, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.15 },
    );

    const size = wide * (index === 0 ? 0.74 : 0.52 + random() * 0.18);
    const radii: Vec = [size, size * vertical, size * (0.80 + random() * 0.2)];
    if (hasVisibleFoliage && leafDensity > 0 && (!parameters.ornamental || !hasBloom || leafDensity > 0.92)) {
      const leafRadii: Vec = scaleVector(radii, 0.65 + 0.35 * leafDensity);
      crownVolume(foliage, center, leafRadii, leafColor, angle, 0.75, detail);
      if (recipe.lod !== 2) {
        surfaceLeaves(
          foliage,
          center,
          leafRadii,
          Math.round((recipe.lod === 0 ? 104 : 30) * leafDensity * coverage),
          size * 0.44 * (parameters.leafScale ?? 1),
          leafColor,
          angle,
          0.75,
        );
      }
    }

    if (hasBloom && flowerDensity > 0) {
      // Flower masses use the same sculpted silhouette, with independent petal geometry on their surface.
      if (parameters.ornamental && stage === 'bloom' && flowerDensity > 0.55) {
        crownVolume(flowers, center, scaleVector(radii, 0.75 + 0.25 * flowerDensity), bloomColor, angle, 0.85, detail);
      }
      const blossomCount = Math.round(
        (recipe.lod === 0 ? 42 : recipe.lod === 1 ? 18 : 7)
          * flowerDensity
          * (stage === 'buds' ? 0.55 : stage === 'fading' ? 0.40 : 1),
      );
      for (let j = 0; j < blossomCount; j++) {
        const y = 1 - (2 * (j + 0.5)) / blossomCount;
        const blossomAngle = j * GOLDEN_ANGLE + angle;
        const ringRadius = Math.sqrt(1 - y * y);
        const normal: Vec = [Math.cos(blossomAngle) * ringRadius, y, Math.sin(blossomAngle) * ringRadius];
        const spot = addVectors(crownPoint(center, radii, Math.acos(y), blossomAngle, angle, 0.85), scaleVector(normal, size * 0.025));
        blossom(
          flowers,
          spot,
          normal,
          size * 0.32 * (parameters.flowerScale ?? 1) * (stage === 'buds' ? 0.45 : 1),
          bloomColor,
        );
      }
    }
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: applyStyleGeometry(activeMeshes, recipe.style, recipe.styleOptions, recipe.lod),
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}
