import { alignMeshesToGround } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  addVectors,
  scaleVector,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { styleDetail, styleLeafCoverage } from '../../model/assets/vegetation-style';
import { generateBoxwoodV2 } from './boxwood-v2';
import {
  blossom,
  crownPoint,
  crownVolume,
  linearColor,
  plantMesh,
  surfaceLeaves,
} from './cartoon-geometry';
import type { Vec } from './cartoon-geometry';
import { generateBotanicalShrubV3 } from './shrub-v3';
import { applyStyleGeometry } from './style-geometry';
import { appendOrganicWood } from './wood-v7';

export function generateShrubGeometry(input: ShrubRecipe) {
  const recipe = parseShrubRecipe(input);
  if (recipe.generatorVersion === 3) return generateBotanicalShrubV3(recipe).meshes;
  if (recipe.generatorVersion === 2) return generateBoxwoodV2(recipe).meshes;

  const parameters = recipe.parameters;
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, 'shrub-v1'));
  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const flowers = plantMesh('flowers');
  const leafColor = linearColor(parameters.leafColor);
  const flowerColor = linearColor(parameters.flowerColor);
  const woodColor = linearColor('#846344');
  const detail = styleDetail(
    recipe.style,
    recipe.styleOptions,
    recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 4,
    recipe.lod,
  );
  const isCartoon = recipe.style !== 'stylized';
  const phase = rng() * Math.PI * 2;
  const coverage = styleLeafCoverage(recipe.style, recipe.styleOptions);
  const count = Math.max(3, Math.round(parameters.stemCount * (recipe.lod === 2 ? 0.65 : 1)));

  for (let i = 0; i < count; i++) {
    const angle = phase + i * GOLDEN_ANGLE;
    const ring = i === 0 ? 0 : 0.55 + 0.34 * rng();
    const isHedge = parameters.type === 'hedge';
    const x = isHedge ? (i / (count - 1) - 0.5) * parameters.width * 0.73 : Math.cos(angle) * parameters.width * 0.31 * ring;
    const z = isHedge ? Math.sin(angle) * parameters.depth * 0.16 : Math.sin(angle) * parameters.depth * 0.31 * ring;
    const height = parameters.height * (i === 0 ? 0.56 : 0.39 + 0.15 * rng()) * (parameters.type === 'upright' ? 1.06 : 1);
    const center: Vec = [x, height, z];
    const start: Vec = [x * 0.35, 0, z * 0.35];
    const radius = Math.min(parameters.height, parameters.width, parameters.depth) * 0.035;

    appendOrganicWood(
      bark,
      [start, addVectors(start, [0, height * 0.35, 0]), [x * 0.72, height * 0.68, z * 0.72], center],
      radius,
      radius * 0.16,
      detail,
      6,
      { phase: angle, twist: 0.15, barkScale: 1, flare: 0.15, rootExposure: 0, rootCount: 0 },
    );

    if (parameters.stage === 'bare') continue;

    const factor = (0.78 + 0.22 * parameters.density) * (1 + (rng() - 0.5) * parameters.irregularity * 0.24);
    const rx = parameters.width * (isHedge ? 0.23 : 0.30) * factor;
    const rz = parameters.depth * (isHedge ? 0.39 : 0.30) * factor;
    const ry = parameters.height * (parameters.type === 'upright' ? 0.47 : 0.45) * factor;
    const radii: Vec = [rx, ry, rz];
    const lobeIrregularity = isCartoon ? parameters.irregularity * 0.7 : Math.min(1, parameters.irregularity + 0.35);

    crownVolume(foliage, center, radii, leafColor, angle, lobeIrregularity, detail);
    if (recipe.lod !== 2) {
      surfaceLeaves(
        foliage,
        center,
        radii,
        Math.round((isCartoon ? 78 : 110) * coverage * parameters.density * (recipe.lod === 1 ? 0.45 : 1)),
        parameters.leafSize,
        leafColor,
        angle,
        lobeIrregularity,
      );
    }

    if (parameters.stage === 'bloom') {
      const flowersPerStem = Math.round((recipe.lod === 0 ? 12 : recipe.lod === 1 ? 6 : 3) * parameters.flowerDensity);
      for (let j = 0; j < flowersPerStem; j++) {
        const y = 0.12 + (0.85 * (j + 0.5)) / flowersPerStem;
        const blossomAngle = angle + j * GOLDEN_ANGLE;
        const radial = Math.sqrt(1 - y * y);
        const normal: Vec = [radial * Math.cos(blossomAngle), y, radial * Math.sin(blossomAngle)];
        const point = addVectors(
          crownPoint(center, radii, Math.acos(y), blossomAngle, angle, lobeIrregularity),
          scaleVector(normal, parameters.flowerSize * 0.07),
        );
        if (parameters.type === 'hydrangea') {
          for (let k = 0; k < 5; k++) {
            const subAngle = k * GOLDEN_ANGLE;
            blossom(
              flowers,
              addVectors(point, scaleVector([Math.cos(subAngle), 0.45, Math.sin(subAngle)], parameters.flowerSize * 0.24)),
              normal,
              parameters.flowerSize * 0.55,
              flowerColor,
              4,
            );
          }
        } else {
          blossom(flowers, point, normal, parameters.flowerSize, flowerColor, 5);
        }
      }
    }
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const meshes = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return applyStyleGeometry(meshes, recipe.style, recipe.styleOptions, recipe.lod);
}
