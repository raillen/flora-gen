import { sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  normalizeVector,
  polarPoint,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { isConiferSpecies, isOrchardSpecies, isPalmSpecies } from '../../model/assets/tree';
import type { ConiferSpecies, OrnamentalPreset, PalmSpecies, TreeRecipe, TreeSpecies } from '../../model/assets/tree';
import { styleDetail, styleLeafCoverage } from '../../model/assets/vegetation-style';
import { appendBonsaiPot } from './bonsai-tree';
import {
  crownPoint,
  crownVolume,
  ornamentalStylizedBlossom,
  plantMesh,
  surfaceLeaves,
} from './cartoon-geometry';
import type { PlantMesh, Vec } from './cartoon-geometry';
import { appendBanyanAerialRoots, appendMangroveStiltRoots, appendOrchardFruits } from './orchard-fruits';
import type { OrchardFruitAnchor } from './orchard-fruits';
import { appendOrganicWood } from './wood-v7';

const speciesProfiles: Record<TreeSpecies, { spread: number; top: number; lobes: number; vertical: number }> = {
  oak: { spread: 0.28, top: 0.70, lobes: 7, vertical: 0.87 },
  willow: { spread: 0.35, top: 0.75, lobes: 9, vertical: 1.18 },
  maple: { spread: 0.29, top: 0.72, lobes: 6, vertical: 0.85 },
  birch: { spread: 0.19, top: 0.78, lobes: 5, vertical: 1.25 },
  ginkgo: { spread: 0.24, top: 0.76, lobes: 7, vertical: 1.04 },
  aspen: { spread: 0.17, top: 0.80, lobes: 5, vertical: 1.32 },
  pine: { spread: 0.27, top: 0.76, lobes: 6, vertical: 0.56 },
  spruce: { spread: 0.24, top: 0.88, lobes: 7, vertical: 0.72 },
  cypress: { spread: 0.11, top: 0.84, lobes: 5, vertical: 1.85 },
  araucaria: { spread: 0.34, top: 0.88, lobes: 7, vertical: 0.42 },
  sequoia: { spread: 0.22, top: 0.90, lobes: 8, vertical: 0.82 },
  cedar: { spread: 0.40, top: 0.86, lobes: 7, vertical: 0.40 },
  palm: { spread: 0.32, top: 0.86, lobes: 6, vertical: 0.52 },
  coconut: { spread: 0.34, top: 0.84, lobes: 6, vertical: 0.52 },
  baobab: { spread: 0.38, top: 0.78, lobes: 6, vertical: 0.48 },
  banyan: { spread: 0.44, top: 0.68, lobes: 9, vertical: 0.64 },
  eucalyptus: { spread: 0.21, top: 0.76, lobes: 6, vertical: 1.32 },
  jatoba: { spread: 0.36, top: 0.72, lobes: 8, vertical: 0.78 },
  bonsai: { spread: 0.34, top: 0.78, lobes: 6, vertical: 0.42 },
  olive: { spread: 0.34, top: 0.66, lobes: 8, vertical: 0.68 },
  mangrove: { spread: 0.38, top: 0.70, lobes: 8, vertical: 0.68 },
  'dragon-tree': { spread: 0.36, top: 0.78, lobes: 8, vertical: 0.44 },
  apple: { spread: 0.31, top: 0.68, lobes: 7, vertical: 0.82 },
  orange: { spread: 0.29, top: 0.68, lobes: 7, vertical: 0.88 },
  lemon: { spread: 0.28, top: 0.66, lobes: 6, vertical: 0.86 },
  mango: { spread: 0.36, top: 0.70, lobes: 8, vertical: 0.84 },
  jabuticaba: { spread: 0.31, top: 0.69, lobes: 7, vertical: 0.88 },
  peach: { spread: 0.32, top: 0.67, lobes: 7, vertical: 0.78 },
  'japanese-maple': { spread: 0.38, top: 0.64, lobes: 8, vertical: 0.62 },
  teak: { spread: 0.31, top: 0.76, lobes: 7, vertical: 0.94 },
  'tea-tree': { spread: 0.33, top: 0.66, lobes: 7, vertical: 0.78 },
  beech: { spread: 0.34, top: 0.72, lobes: 8, vertical: 0.88 },
  poplar: { spread: 0.14, top: 0.84, lobes: 5, vertical: 1.72 },
  larch: { spread: 0.25, top: 0.86, lobes: 7, vertical: 0.74 },
  'scots-pine': { spread: 0.31, top: 0.78, lobes: 6, vertical: 0.54 },
  'date-palm': { spread: 0.33, top: 0.84, lobes: 6, vertical: 0.52 },
  buriti: { spread: 0.32, top: 0.86, lobes: 6, vertical: 0.54 },
  carnauba: { spread: 0.28, top: 0.86, lobes: 6, vertical: 0.54 },
  'giant-bamboo': { spread: 0.24, top: 0.88, lobes: 6, vertical: 0.96 },
  'umbrella-acacia': { spread: 0.48, top: 0.76, lobes: 9, vertical: 0.36 },
  'joshua-tree': { spread: 0.33, top: 0.78, lobes: 6, vertical: 0.52 },
  banksia: { spread: 0.32, top: 0.70, lobes: 7, vertical: 0.76 },
  marula: { spread: 0.36, top: 0.72, lobes: 8, vertical: 0.74 },
  kapok: { spread: 0.44, top: 0.76, lobes: 9, vertical: 0.56 },
  'brazil-nut-tree': { spread: 0.36, top: 0.78, lobes: 8, vertical: 0.68 },
  'rubber-tree': { spread: 0.32, top: 0.76, lobes: 7, vertical: 0.86 },
  brazilwood: { spread: 0.35, top: 0.72, lobes: 8, vertical: 0.76 },
  'pau-ferro': { spread: 0.35, top: 0.72, lobes: 8, vertical: 0.76 },
  cecropia: { spread: 0.33, top: 0.78, lobes: 6, vertical: 0.58 },
  'dead-snag': { spread: 0.26, top: 0.72, lobes: 5, vertical: 0.74 },
  'charred-ashwood': { spread: 0.24, top: 0.72, lobes: 5, vertical: 0.74 },
  'swamp-hollow': { spread: 0.38, top: 0.70, lobes: 7, vertical: 0.70 },
  'durian-tree': { spread: 0.32, top: 0.74, lobes: 7, vertical: 0.84 },
  'lychee-tree': { spread: 0.35, top: 0.70, lobes: 8, vertical: 0.78 },
  'breadfruit-tree': { spread: 0.34, top: 0.72, lobes: 7, vertical: 0.80 },
  'fig-tree': { spread: 0.36, top: 0.66, lobes: 8, vertical: 0.72 },
  'pear-tree': { spread: 0.25, top: 0.74, lobes: 7, vertical: 1.04 },
  'plum-tree': { spread: 0.30, top: 0.68, lobes: 7, vertical: 0.84 },
  'walnut-tree': { spread: 0.37, top: 0.72, lobes: 8, vertical: 0.78 },
  'cocoa-tree': { spread: 0.31, top: 0.68, lobes: 7, vertical: 0.82 },
  'cupuacu-tree': { spread: 0.32, top: 0.68, lobes: 7, vertical: 0.80 },
  'acai-tree': { spread: 0.28, top: 0.86, lobes: 6, vertical: 0.52 },
  'pequi-tree': { spread: 0.36, top: 0.66, lobes: 8, vertical: 0.70 },
  'jackfruit-tree': { spread: 0.34, top: 0.72, lobes: 8, vertical: 0.80 },
  'soursop-tree': { spread: 0.28, top: 0.72, lobes: 7, vertical: 0.90 },
  'starfruit-tree': { spread: 0.31, top: 0.69, lobes: 7, vertical: 0.84 },
  'coffee-tree': { spread: 0.24, top: 0.68, lobes: 6, vertical: 0.94 },
};

const EVERGREEN_CARTOON_SPECIES = new Set<TreeSpecies>([
  'tea-tree',
  'date-palm',
  'buriti',
  'carnauba',
  'banyan',
  'eucalyptus',
  'jatoba',
  'olive',
  'mangrove',
  'dragon-tree',
  'giant-bamboo',
  'umbrella-acacia',
  'joshua-tree',
  'banksia',
  'brazil-nut-tree',
  'rubber-tree',
  'cecropia',
  'swamp-hollow',
  'orange',
  'lemon',
  'mango',
  'jabuticaba',
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
]);

const ornamentalProfiles: Record<OrnamentalPreset, { spread: number; top: number; lobes: number; vertical: number; leafy?: boolean; bulge?: number }> = {
  'ipe-yellow': { spread: 0.35, top: 0.73, lobes: 8, vertical: 0.72 },
  'ipe-pink': { spread: 0.35, top: 0.73, lobes: 8, vertical: 0.72 },
  'ipe-purple': { spread: 0.35, top: 0.73, lobes: 8, vertical: 0.72 },
  'ipe-white': { spread: 0.35, top: 0.73, lobes: 8, vertical: 0.72 },
  jacaranda: { spread: 0.39, top: 0.74, lobes: 8, vertical: 0.66, leafy: true },
  flamboyant: { spread: 0.46, top: 0.66, lobes: 9, vertical: 0.48, leafy: true },
  cherry: { spread: 0.38, top: 0.72, lobes: 8, vertical: 0.68 },
  quaresmeira: { spread: 0.31, top: 0.72, lobes: 7, vertical: 0.82, leafy: true },
  manaca: { spread: 0.30, top: 0.71, lobes: 7, vertical: 0.84, leafy: true },
  magnolia: { spread: 0.34, top: 0.74, lobes: 7, vertical: 0.78, leafy: true },
  paineira: { spread: 0.40, top: 0.79, lobes: 8, vertical: 0.64, leafy: true, bulge: 0.62 },
  acacia: { spread: 0.43, top: 0.70, lobes: 9, vertical: 0.54, leafy: true },
};

const ornamentalColorMap: Record<OrnamentalPreset, string> = {
  'ipe-yellow': '#efc947',
  'ipe-pink': '#f05a9b',
  'ipe-purple': '#a45cd9',
  'ipe-white': '#fff3df',
  jacaranda: '#7f6df0',
  flamboyant: '#f0421c',
  cherry: '#ffb4cc',
  quaresmeira: '#8a32cc',
  manaca: '#8d4ce0',
  magnolia: '#fce9ee',
  paineira: '#f25892',
  acacia: '#f7c325',
};

const manacaCartoonColors = [
  srgbHexToLinear('#fbf8fc'),
  srgbHexToLinear('#f38ec0'),
  srgbHexToLinear('#7b35cc'),
] as const;

/** Sculpted scalloped conical bough tier for stylized spruce & evergreen spires. */
function appendConiferConeTier(
  mesh: PlantMesh,
  baseCenter: Vec,
  baseRadius: number,
  tierHeight: number,
  color: Vec,
  phase: number,
  detail: number,
  flutes = 7,
  droopSkirt = 0.22,
): void {
  const rings = Math.max(3, Math.round(detail * 0.65));
  const segs = Math.max(8, detail * 2);
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0 at bottom skirt, 1 at top apex
    const radius = baseRadius * (1 - Math.pow(t, 0.92));
    const yBase = baseCenter[1] + tierHeight * t;
    const shade = 0.72 + 0.40 * t;
    for (let s = 0; s <= segs; s++) {
      const a = (TAU * (s % segs)) / segs;
      const scallop = 1 + (1 - t) * 0.14 * Math.cos(flutes * a + phase);
      const skirtDrop = (1 - t) * (1 - t) * tierHeight * droopSkirt * (0.5 + 0.5 * Math.cos(flutes * a + phase));
      const rx = radius * scallop;
      const pos: Vec = [
        baseCenter[0] + Math.cos(a) * rx,
        yBase - skirtDrop,
        baseCenter[2] + Math.sin(a) * rx,
      ];
      const normal = normalizeVector([Math.cos(a) * 0.82, 0.55, Math.sin(a) * 0.82], 1e-9);
      appendMeshVertex(mesh, pos, normal, s / segs, t, scaleVector(color, shade), 0.25 + 0.45 * (1 - t));
    }
  }
  appendQuadGridIndices(mesh, start, rings, segs);

  // Close bottom underside cleanly so low-angle orbits never look hollow
  const bottomCenter = appendMeshVertex(
    mesh,
    [baseCenter[0], baseCenter[1] + tierHeight * 0.04, baseCenter[2]],
    [0, -1, 0],
    0.5,
    0.5,
    scaleVector(color, 0.62),
    0.22,
  );
  for (let s = 0; s < segs; s++) {
    mesh.indices.push(bottomCenter, start + s, start + s + 1);
  }
}

/** Sculpted stylized arching palm frond blade with thick geometric silhouette. */
function appendCartoonPalmFrond(
  mesh: PlantMesh,
  origin: Vec,
  azimuth: number,
  length: number,
  width: number,
  lift: number,
  droop: number,
  color: Vec,
  detail: number,
): void {
  const steps = Math.max(4, Math.round(detail * 0.75));
  const dirH: Vec = [Math.cos(azimuth), 0, Math.sin(azimuth)];
  const side: Vec = [-Math.sin(azimuth), 0, Math.cos(azimuth)];
  const start = mesh.positions.length / 3;

  const sample = (v: number): Vec => [
    origin[0] + dirH[0] * length * (0.96 * v),
    origin[1] + length * (Math.sin(lift) * v - droop * Math.pow(v, 2.0)),
    origin[2] + dirH[2] * length * (0.96 * v),
  ];

  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const center = sample(v);
    const tangent = normalizeVector(subtractVectors(sample(Math.min(1, v + 0.02)), sample(Math.max(0, v - 0.02))), 1e-9);
    const up = normalizeVector(crossProduct(side, tangent), 1e-9);
    const bladeW = width * 0.5 * Math.sin(Math.PI * clamp(v * 0.94 + 0.03));
    const notch = i > 0 && i < steps ? 0.84 + 0.16 * Math.sin(v * Math.PI * 10) : 1;
    const shade = 0.78 + 0.34 * v;

    for (const u of [-1, 0, 1] as const) {
      const dropY = u === 0 ? bladeW * 0.24 : -bladeW * 0.28 * notch;
      const pos = addVectors(center, addVectors(scaleVector(side, u * bladeW * notch), scaleVector(up, dropY)));
      const normal = normalizeVector(addVectors(scaleVector(up, 0.85), scaleVector(side, u * 0.35)), 1e-9);
      appendMeshVertex(mesh, pos, normal, (u + 1) / 2, v, scaleVector(color, shade * (u === 0 ? 1.08 : 0.92)), v * v * 0.85);
    }
  }
  appendQuadGridIndices(mesh, start, steps, 2);
}

function generateCartoonConifer(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const species = parameters.species as ConiferSpecies;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, `cartoon-conifer-${species}`));
  const phase = random() * TAU;
  const ageScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.12;
  const detail = styleDetail(recipe.style, recipe.styleOptions, recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5, recipe.lod);

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const lean = parameters.curvature * height * (species === 'pine' || species === 'scots-pine' ? 0.14 : 0.05);
  const top: Vec = [Math.cos(phase) * lean, height * (species === 'araucaria' ? 0.94 : 0.90), Math.sin(phase) * lean];
  const trunkCurve: CubicBezierCurve = [[0, 0, 0], [0, height * 0.28, 0], scaleVector(top, 0.66), top];
  const woodOpts = {
    phase,
    twist: 0.16,
    barkScale: 1,
    flare: species === 'sequoia' ? 0.88 : 0.45,
    rootExposure: parameters.rootExposure,
    rootCount: species === 'sequoia' ? 7 : 5,
  };
  appendOrganicWood(bark, trunkCurve, radius, radius * (species === 'araucaria' ? 0.28 : species === 'sequoia' ? 0.20 : 0.08), detail * 2, detail * 2, woodOpts);

  const woodColor = srgbHexToLinear(
    parameters.barkColor
      ?? (species === 'sequoia'
        ? '#944428'
        : species === 'scots-pine'
          ? '#a85334'
          : species === 'pine'
            ? '#9e5c3a'
            : species === 'larch'
              ? '#80523c'
              : species === 'araucaria'
                ? '#7b523b'
                : '#7a5944'),
  );
  const needleHex =
    parameters.leafColor
    ?? (parameters.health === 'dry'
      ? '#948647'
      : species === 'larch' && parameters.season === 'autumn'
        ? '#dca022'
        : species === 'larch'
          ? '#568d3e'
          : species === 'scots-pine'
            ? '#2f684e'
            : species === 'sequoia'
              ? '#2e6032'
              : species === 'cedar'
                ? '#326b5c'
                : species === 'spruce'
                  ? '#396f55'
                  : species === 'cypress'
                    ? '#36683f'
                    : species === 'araucaria'
                      ? '#2f6134'
                      : '#42783e');
  const needleColor = srgbHexToLinear(needleHex);
  const stage = parameters.bloomStage ?? 'foliage';
  const isDeciduousLarchWinter = species === 'larch' && parameters.season === 'winter';
  const hasNeedles =
    parameters.health !== 'dead'
    && stage !== 'bare'
    && !isDeciduousLarchWinter
    && (parameters.leafDensity ?? 1) > 0.02;
  const spread = parameters.crownWidth * (parameters.branchSpread ?? 1);

  if (hasNeedles) {
    if (species === 'spruce' || species === 'larch') {
      const tiers = recipe.lod === 0 ? 7 : recipe.lod === 1 ? 5 : 4;
      const startY = height * 0.16;
      const spanY = height * 0.84;
      for (let i = 0; i < tiers; i++) {
        const frac = i / Math.max(1, tiers - 1);
        const y = startY + spanY * frac * 0.84;
        const t = clamp(y / Math.max(0.1, top[1]));
        const c = sampleCubicBezier(trunkCurve, t);
        const coneR = height * 0.28 * spread * (1 - frac * 0.78);
        const coneH = (spanY / tiers) * (1.75 - frac * 0.25);
        appendConiferConeTier(foliage, [c[0], y, c[2]], coneR, coneH, scaleVector(needleColor, 0.88 + 0.20 * frac), phase + i * 0.9, detail, 7, 0.22);
      }
    } else if (species === 'cypress') {
      const lobes = recipe.lod === 0 ? 6 : 4;
      for (let i = 0; i < lobes; i++) {
        const frac = i / Math.max(1, lobes - 1);
        const y = height * (0.24 + frac * 0.62);
        const env = Math.pow(Math.sin(Math.PI * clamp(frac * 0.9 + 0.08)), 0.72) * (1 - 0.18 * frac);
        const rx = height * 0.145 * spread * (0.24 + 0.76 * env);
        const ry = height * (0.20 + 0.08 * (1 - frac));
        const c = sampleCubicBezier(trunkCurve, clamp(y / Math.max(0.1, top[1])));
        crownVolume(foliage, [c[0], y, c[2]], [rx, ry, rx], scaleVector(needleColor, 0.86 + 0.24 * frac), phase + i * 1.1, 0.65, detail);
      }
      // Flame apex cone
      const tip = sampleCubicBezier(trunkCurve, 0.95);
      appendConiferConeTier(foliage, [tip[0], height * 0.78, tip[2]], height * 0.10 * spread, height * 0.26, scaleVector(needleColor, 1.08), phase, detail, 6, 0.08);
    } else if (species === 'pine' || species === 'scots-pine') {
      const pads = Math.max(4, Math.round(7 * parameters.density));
      for (let i = 0; i < pads; i++) {
        const frac = i / Math.max(1, pads - 1);
        const angle = phase + i * GOLDEN_ANGLE;
        const t = 0.48 + frac * 0.44;
        const start = sampleCubicBezier(trunkCurve, t);
        const reach = i === pads - 1 ? 0 : height * 0.27 * spread * (1.1 - 0.55 * frac) * (0.85 + random() * 0.3);
        const end: Vec = [start[0] + Math.cos(angle) * reach, start[1] + height * 0.09, start[2] + Math.sin(angle) * reach];
        if (reach > 0.05) {
          appendOrganicWood(
            bark,
            [start, addVectors(start, polarPoint(angle, reach * 0.4, height * 0.02)), addVectors(start, polarPoint(angle, reach * 0.78, height * 0.07)), end],
            radius * (0.30 - 0.12 * frac),
            radius * 0.07,
            Math.max(4, detail - 2),
            Math.max(5, detail - 2),
            { ...woodOpts, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.14 },
          );
        }
        const padR = height * (i === pads - 1 ? 0.22 : 0.16 + random() * 0.05) * spread * (parameters.leafScale ?? 1);
        crownVolume(foliage, addVectors(end, [0, padR * 0.28, 0]), [padR, padR * 0.52, padR * 0.94], scaleVector(needleColor, 0.88 + 0.18 * frac), angle, 0.72, detail);
      }
    } else if (species === 'sequoia') {
      // Giant Sequoia: tall bare cinnamon trunk + dense stacked rounded-conical redwood bough tiers
      const tiers = recipe.lod === 0 ? 8 : recipe.lod === 1 ? 6 : 4;
      const startY = height * 0.36;
      const spanY = height * 0.64;
      for (let i = 0; i < tiers; i++) {
        const frac = i / Math.max(1, tiers - 1);
        const y = startY + spanY * frac * 0.85;
        const t = clamp(y / Math.max(0.1, top[1]));
        const c = sampleCubicBezier(trunkCurve, t);
        const env = (0.30 + 0.70 * Math.pow(1 - frac, 0.62)) * (0.86 + 0.20 * Math.sin(Math.PI * frac));
        const coneR = height * 0.24 * spread * env;
        const coneH = (spanY / tiers) * (1.85 - frac * 0.22);
        appendConiferConeTier(foliage, [c[0], y, c[2]], coneR, coneH, scaleVector(needleColor, 0.86 + 0.22 * frac), phase + i * 1.1, detail, 8, 0.16);
      }
    } else if (species === 'cedar') {
      // Cedar of Lebanon: wide horizontal tabular blue-green needle shelves stacked to a flat summit
      const tiers = recipe.lod === 0 ? 5 : recipe.lod === 1 ? 4 : 3;
      for (let tIdx = 0; tIdx < tiers; tIdx++) {
        const frac = tIdx / Math.max(1, tiers - 1);
        const t = 0.42 + frac * 0.50;
        const start = sampleCubicBezier(trunkCurve, t);
        const arms = tIdx === tiers - 1 ? 4 : 5;
        const env = 1.0 - 0.34 * Math.pow(frac, 1.3);
        for (let b = 0; b < arms; b++) {
          const angle = phase + tIdx * 0.9 + (b * TAU) / arms;
          const reach = height * 0.36 * spread * env * (0.88 + random() * 0.22);
          const end: Vec = [start[0] + Math.cos(angle) * reach, start[1] + height * 0.03, start[2] + Math.sin(angle) * reach];
          appendOrganicWood(
            bark,
            [start, addVectors(start, polarPoint(angle, reach * 0.45, -height * 0.01)), addVectors(start, polarPoint(angle, reach * 0.82, height * 0.02)), end],
            radius * (0.34 - 0.14 * frac),
            radius * 0.07,
            Math.max(4, detail - 2),
            Math.max(5, detail - 2),
            { ...woodOpts, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.14 },
          );
          const padR = height * (0.16 + 0.04 * (1 - frac)) * spread * (parameters.leafScale ?? 1);
          crownVolume(foliage, addVectors(end, [0, padR * 0.18, 0]), [padR, padR * 0.34, padR * 0.94], scaleVector(needleColor, 0.84 + 0.24 * frac), angle, 0.62, Math.max(5, detail - 2));
        }
      }
      const capR = height * 0.25 * spread * (parameters.leafScale ?? 1);
      crownVolume(foliage, addVectors(top, [0, height * 0.05, 0]), [capR, capR * 0.32, capR], scaleVector(needleColor, 1.06), phase, 0.56, detail);
    } else {
      // Araucária: iconic upward-curving candelabra limbs with flat umbrella cushions
      const whorls = recipe.lod === 2 ? 2 : 3;
      for (let w = 0; w < whorls; w++) {
        const wFrac = w / Math.max(1, whorls - 1);
        const t = 0.64 + wFrac * 0.32;
        const start = sampleCubicBezier(trunkCurve, t);
        const count = w === whorls - 1 ? 5 : 6;
        for (let b = 0; b < count; b++) {
          const angle = phase + w * 0.75 + (b * TAU) / count;
          const reach = height * (0.31 - 0.10 * wFrac) * spread * (0.9 + random() * 0.2);
          const lift = height * (0.13 - 0.04 * wFrac);
          const end: Vec = [start[0] + Math.cos(angle) * reach, start[1] + lift, start[2] + Math.sin(angle) * reach];
          appendOrganicWood(
            bark,
            [
              start,
              addVectors(start, polarPoint(angle, reach * 0.36, -reach * 0.08)),
              addVectors(start, polarPoint(angle, reach * 0.84, lift * 0.22)),
              end,
            ],
            radius * (0.28 - 0.08 * wFrac),
            radius * 0.08,
            Math.max(5, detail - 2),
            Math.max(5, detail - 2),
            { ...woodOpts, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.14 },
          );
          const diskR = height * 0.115 * spread * (parameters.leafScale ?? 1);
          crownVolume(foliage, addVectors(end, [0, diskR * 0.22, 0]), [diskR, diskR * 0.38, diskR], scaleVector(needleColor, 0.86 + 0.22 * wFrac), angle, 0.60, Math.max(5, detail - 2));
        }
      }
      const capR = height * 0.16 * spread;
      crownVolume(foliage, addVectors(top, [0, height * 0.04, 0]), [capR, capR * 0.42, capR], scaleVector(needleColor, 1.08), phase, 0.58, detail);
    }
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}

function generateCartoonPalm(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const species = parameters.species as PalmSpecies | 'acai-tree';
  const isCoconut = species === 'coconut';
  const isDatePalm = species === 'date-palm';
  const isBuriti = species === 'buriti';
  const isCarnauba = species === 'carnauba';
  const isAcai = species === 'acai-tree';
  const isPalmate = isBuriti || isCarnauba;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, `cartoon-palm-${species}`));
  const phase = random() * TAU;
  const ageScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.1;
  const detail = styleDetail(recipe.style, recipe.styleOptions, recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5, recipe.lod);

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const lean = parameters.curvature * height * (isCoconut ? 0.40 : isAcai ? 0.24 : 0.16);
  const trunkHeight = height * (isCoconut ? 0.88 : isPalmate ? 0.78 : 0.82);
  const trunkCurve: CubicBezierCurve = isCoconut
    ? [
        [0, 0, 0],
        polarPoint(phase, lean * 0.68, trunkHeight * 0.32),
        polarPoint(phase + 0.06, lean * 1.10, trunkHeight * 0.72),
        polarPoint(phase, lean * 0.95, trunkHeight),
      ]
    : [
        [0, 0, 0],
        polarPoint(phase, lean * 0.32, trunkHeight * 0.34),
        polarPoint(phase - 0.04, lean * 0.74, trunkHeight * 0.72),
        polarPoint(phase, lean, trunkHeight),
      ];

  appendOrganicWood(bark, trunkCurve, radius, radius * (isDatePalm ? 0.68 : 0.50), detail * 2, detail * 2, {
    phase,
    twist: 0.08,
    barkScale: 1.2,
    flare: 0.45,
    rootExposure: parameters.rootExposure,
    rootCount: 5,
  });

  const crowns: Vec[] = [sampleCubicBezier(trunkCurve, 1)];
  if (isAcai && recipe.lod < 2) {
    const compCurve: CubicBezierCurve = [
      polarPoint(phase + 2.3, radius * 1.5, 0),
      polarPoint(phase + 2.3, radius * 2.3 + lean * 0.4, trunkHeight * 0.32),
      polarPoint(phase + 2.4, radius * 3.1 + lean * 0.8, trunkHeight * 0.68),
      polarPoint(phase + 2.4, radius * 3.6 + lean * 1.0, trunkHeight * 0.84),
    ];
    appendOrganicWood(bark, compCurve, radius * 0.76, radius * 0.44, detail + 4, detail + 4, {
      phase: phase + 2.3,
      twist: 0.08,
      barkScale: 1.2,
      flare: 0.35,
      rootExposure: parameters.rootExposure * 0.6,
      rootCount: 4,
    });
    crowns.push(sampleCubicBezier(compCurve, 1));
  }

  const woodColor = srgbHexToLinear(
    parameters.barkColor
      ?? (isCoconut ? '#9c8568' : isDatePalm ? '#8a6d4c' : isCarnauba ? '#8e785e' : '#a89b87'),
  );
  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }

  const leafColor = srgbHexToLinear(
    parameters.leafColor
      ?? (parameters.health === 'dry'
        ? '#a69649'
        : isCoconut
          ? '#5ca23d'
          : isDatePalm
            ? '#4f8c4a'
            : isCarnauba
              ? '#5a9448'
              : '#438f3a'),
  );

  for (let cIdx = 0; cIdx < crowns.length; cIdx++) {
    const apex = crowns[cIdx]!;
    if (isCoconut && parameters.health !== 'dead' && cIdx === 0) {
      const nutColor = srgbHexToLinear('#7d6127');
      const nutCount = recipe.lod === 2 ? 3 : 6;
      for (let i = 0; i < nutCount; i++) {
        const a = phase + (i * TAU) / nutCount;
        const nutPos: Vec = [apex[0] + Math.cos(a) * radius * 0.9, apex[1] - radius * 0.35, apex[2] + Math.sin(a) * radius * 0.9];
        crownVolume(foliage, nutPos, [height * 0.022, height * 0.026, height * 0.022], nutColor, a, 0.15, 4);
      }
    } else if (isDatePalm && parameters.health !== 'dead' && cIdx === 0) {
      const dateColor = srgbHexToLinear('#d98816');
      const clusters = recipe.lod === 2 ? 3 : 5;
      for (let i = 0; i < clusters; i++) {
        const a = phase + (i * TAU) / clusters;
        const pos: Vec = [apex[0] + Math.cos(a) * radius * 0.95, apex[1] - radius * 0.5, apex[2] + Math.sin(a) * radius * 0.95];
        crownVolume(foliage, pos, [height * 0.026, height * 0.044, height * 0.026], dateColor, a, 0.3, 4);
      }
    } else if (isBuriti && parameters.health !== 'dead' && cIdx === 0) {
      const buritiColor = srgbHexToLinear('#9a3b18');
      const clusters = recipe.lod === 2 ? 2 : 4;
      for (let i = 0; i < clusters; i++) {
        const a = phase + (i * TAU) / clusters;
        const pos: Vec = [apex[0] + Math.cos(a) * radius * 0.95, apex[1] - radius * 0.4, apex[2] + Math.sin(a) * radius * 0.95];
        crownVolume(foliage, pos, [height * 0.024, height * 0.036, height * 0.024], buritiColor, a, 0.25, 4);
      }
    } else if (isAcai && parameters.health !== 'dead') {
      const acaiColor = srgbHexToLinear('#27083b');
      const clusters = cIdx === 0 ? (recipe.lod === 2 ? 3 : 5) : 3;
      for (let i = 0; i < clusters; i++) {
        const a = phase + (i * TAU) / clusters;
        const pos: Vec = [apex[0] + Math.cos(a) * radius * 0.95, apex[1] - radius * 0.2, apex[2] + Math.sin(a) * radius * 0.95];
        crownVolume(foliage, pos, [height * 0.022, height * 0.042, height * 0.022], acaiColor, a, 0.3, 4);
      }
    }

    if (!isCoconut && !isDatePalm && !isCarnauba) {
      crownVolume(
        foliage,
        [apex[0], apex[1] + height * 0.055, apex[2]],
        [radius * 0.58, height * 0.07, radius * 0.58],
        srgbHexToLinear('#4f8f3b'),
        phase,
        0.1,
        Math.max(5, detail - 2),
      );
    }

    const stage = parameters.bloomStage ?? 'foliage';
    if (parameters.health !== 'dead' && stage !== 'bare' && (parameters.leafDensity ?? 1) > 0.02) {
      const crownOrigin: Vec = [apex[0], apex[1] + (isCoconut || isDatePalm ? 0.04 : height * 0.10), apex[2]];
      const scale = cIdx === 0 ? 1 : 0.82;
      const frondLen = height * scale * (isCoconut ? 0.40 : isPalmate ? 0.33 : 0.35) * parameters.crownWidth * (parameters.branchSpread ?? 1);
      const frondWid = frondLen * (isPalmate ? 0.68 : 0.34) * (parameters.leafScale ?? 1);
      const tiers = [
        { count: recipe.lod === 2 ? 4 : 6, lift: isCoconut ? 0.34 : isPalmate ? 0.52 : 0.44, droop: isCoconut ? 0.84 : isPalmate ? 0.42 : 0.68, scale: 1.04 },
        { count: recipe.lod === 2 ? 4 : 6, lift: isCoconut ? 0.68 : isPalmate ? 0.82 : 0.78, droop: isCoconut ? 0.74 : isPalmate ? 0.36 : 0.58, scale: 0.96 },
        { count: recipe.lod === 2 ? 3 : 4, lift: 1.12, droop: isPalmate ? 0.28 : 0.48, scale: 0.72 },
      ] as const;
      tiers.forEach((tier, tIdx) => {
        for (let i = 0; i < tier.count; i++) {
          const a = phase + cIdx + tIdx * 0.7 + (i * TAU) / tier.count + (random() - 0.5) * 0.22;
          appendCartoonPalmFrond(
            foliage,
            crownOrigin,
            a,
            frondLen * tier.scale * (0.9 + random() * 0.2),
            frondWid,
            tier.lift + (random() - 0.5) * 0.14,
            tier.droop,
            scaleVector(leafColor, 0.86 + tIdx * 0.10),
            detail,
          );
        }
      });
    }
  }

  const activeMeshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}

function generateCartoonBonsai(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'cartoon-bonsai'));
  const phase = random() * TAU;
  const ageScale = parameters.age === 'young' ? 0.78 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.18;
  const detail = styleDetail(recipe.style, recipe.styleOptions, recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5, recipe.lod);

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const pot = plantMesh('flowers');
  const { soilTopY } = appendBonsaiPot(pot, height, recipe.lod);

  const bend = Math.max(0.18, parameters.curvature) * height * 0.34;
  const treeTopY = height * 0.85;
  const span = treeTopY - soilTopY;
  const trunkCurve: CubicBezierCurve = [
    [0, soilTopY - height * 0.015, 0],
    [Math.cos(phase) * bend * 0.92, soilTopY + span * 0.34, Math.sin(phase) * bend * 0.62],
    [-Math.cos(phase) * bend * 0.74, soilTopY + span * 0.72, -Math.sin(phase) * bend * 0.42],
    [Math.cos(phase) * bend * 0.20, treeTopY, Math.sin(phase) * bend * 0.14],
  ];
  const woodOpts = { phase, twist: 0.42, barkScale: 1, flare: 0.68, rootExposure: Math.max(0.45, parameters.rootExposure), rootCount: 6 };
  appendOrganicWood(bark, trunkCurve, radius * 1.14, radius * 0.20, detail * 2, detail * 2, woodOpts);

  const spread = parameters.crownWidth * (parameters.branchSpread ?? 1);
  const leafColor = srgbHexToLinear(
    parameters.leafColor ?? (parameters.health === 'dry' ? '#9e8d47' : parameters.season === 'autumn' ? '#cf7734' : '#407c3c'),
  );
  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && (parameters.leafDensity ?? 1) > 0.02;

  const pads: readonly [number, number, number, number][] = [
    [0.42, 0.14, 0.36, 0.165],
    [0.56, Math.PI - 0.25, 0.33, 0.150],
    [0.70, Math.PI * 0.56, 0.27, 0.135],
    [0.82, -Math.PI * 0.42, 0.24, 0.125],
    [1.0, 0.2, 0.02, 0.175],
  ];

  for (let i = 0; i < pads.length; i++) {
    const [t, angOff, reachFrac, padFrac] = pads[i]!;
    const start = sampleCubicBezier(trunkCurve, t);
    const angle = phase + angOff;
    const reach = height * reachFrac * spread;
    const end: Vec = [start[0] + Math.cos(angle) * reach, start[1] + height * 0.05, start[2] + Math.sin(angle) * reach];
    if (reach > 0.05) {
      appendOrganicWood(
        bark,
        [start, addVectors(start, polarPoint(angle, reach * 0.45, -height * 0.015)), addVectors(start, polarPoint(angle, reach * 0.80, height * 0.04)), end],
        radius * (0.42 - 0.18 * t),
        radius * 0.08,
        Math.max(4, detail - 2),
        Math.max(5, detail - 2),
        { ...woodOpts, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.18 },
      );
    }
    if (hasLeaves) {
      const padR = height * padFrac * spread * (parameters.leafScale ?? 1);
      crownVolume(foliage, addVectors(end, [0, padR * 0.24, 0]), [padR, padR * 0.44, padR * 0.90], scaleVector(leafColor, 0.88 + 0.18 * t), angle, 0.58, detail);
    }
  }

  const woodColor = srgbHexToLinear(parameters.barkColor ?? '#7d6148');
  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage, pot].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}

function generateCartoonDragonTree(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const isJoshua = parameters.species === 'joshua-tree';
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, isJoshua ? 'cartoon-joshua' : 'cartoon-dragon'));
  const phase = random() * TAU;
  const ageScale = parameters.age === 'young' ? 0.74 : parameters.age === 'old' ? 1.14 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.15;
  const detail = styleDetail(recipe.style, recipe.styleOptions, recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5, recipe.lod);

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const forkY = height * (isJoshua ? 0.36 : 0.45);
  const lean = parameters.curvature * height * (isJoshua ? 0.18 : 0.10);
  const top: Vec = [Math.cos(phase) * lean, forkY, Math.sin(phase) * lean];
  const trunkCurve: CubicBezierCurve = [[0, 0, 0], [0, forkY * 0.36, 0], scaleVector(top, 0.70), top];
  const woodOpts = { phase, twist: isJoshua ? 0.28 : 0.18, barkScale: 1, flare: 0.62, rootExposure: parameters.rootExposure * 0.6, rootCount: 5 };
  appendOrganicWood(bark, trunkCurve, radius * 1.08, radius * 0.74, detail * 2, detail * 2, woodOpts);

  const spread = parameters.crownWidth * (parameters.branchSpread ?? 1);
  const leafColor = srgbHexToLinear(
    parameters.leafColor ?? (parameters.health === 'dry' ? '#958b4e' : isJoshua ? '#5b6f36' : '#3a7c66'),
  );
  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && (parameters.leafDensity ?? 1) > 0.02;

  const arms = isJoshua ? (recipe.lod === 2 ? 4 : 5) : recipe.lod === 2 ? 5 : 7;
  for (let i = 0; i < arms; i++) {
    const angle = phase + (i * TAU) / arms + (random() - 0.5) * (isJoshua ? 0.44 : 0.22);
    const reach = height * (isJoshua ? 0.32 : 0.34) * spread * (0.88 + random() * 0.20);
    const tipY = height * ((isJoshua ? 0.74 : 0.78) + (random() - 0.5) * 0.08);
    const end: Vec = [top[0] + Math.cos(angle) * reach, tipY, top[2] + Math.sin(angle) * reach];
    const mid: Vec = [top[0] + Math.cos(angle) * reach * 0.55, forkY + (tipY - forkY) * 0.38, top[2] + Math.sin(angle) * reach * 0.55];
    appendOrganicWood(
      bark,
      [top, mid, addVectors(mid, polarPoint(angle, reach * 0.3, (tipY - forkY) * 0.35)), end],
      radius * 0.42,
      radius * 0.18,
      Math.max(4, detail - 2),
      Math.max(5, detail - 2),
      { ...woodOpts, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.18 },
    );
    if (hasLeaves) {
      const puffR = height * (isJoshua ? 0.16 : 0.18) * spread * (parameters.leafScale ?? 1);
      crownVolume(foliage, addVectors(end, [0, puffR * 0.34, 0]), [puffR, puffR * 0.54, puffR], scaleVector(leafColor, 0.88 + 0.16 * (i % 2)), angle, 0.58, detail);
    }
  }
  if (hasLeaves && !isJoshua) {
    const capR = height * 0.29 * spread * (parameters.leafScale ?? 1);
    crownVolume(foliage, [top[0], height * 0.85, top[2]], [capR, capR * 0.44, capR], scaleVector(leafColor, 1.06), phase, 0.52, detail);
  }

  const woodColor = srgbHexToLinear(parameters.barkColor ?? (isJoshua ? '#9c8b70' : '#b8b3a6'));
  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}

function generateCartoonBamboo(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'cartoon-bamboo'));
  const phase = random() * TAU;
  const ageScale = parameters.age === 'young' ? 0.72 : parameters.age === 'old' ? 1.10 : 1;
  const height = parameters.height * ageScale;
  const radius = clamp(parameters.trunkRadius * ageScale * 0.62, 0.035, 0.14);
  const detail = styleDetail(recipe.style, recipe.styleOptions, recipe.lod === 0 ? 10 : recipe.lod === 1 ? 7 : 5, recipe.lod);

  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const culmCount = recipe.lod === 0 ? 6 : recipe.lod === 1 ? 4 : 3;
  const spread = parameters.crownWidth * (parameters.branchSpread ?? 1);
  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && (parameters.leafDensity ?? 1) > 0.02;
  const leafColor = srgbHexToLinear(
    parameters.leafColor ?? (parameters.health === 'dry' ? '#a49b46' : '#4d8832'),
  );
  const culmColor = srgbHexToLinear(parameters.barkColor ?? '#588636');

  for (let c = 0; c < culmCount; c++) {
    const a = phase + c * GOLDEN_ANGLE;
    const baseDist = c === 0 ? 0 : radius * (1.8 + 0.9 * c);
    const sx = Math.cos(a) * baseDist;
    const sz = Math.sin(a) * baseDist;
    const culmH = height * (c === 0 ? 1 : 0.80 + 0.18 * random());
    const lean = (c === 0 ? 0.12 : 0.24 + 0.18 * random()) * culmH * (0.55 + parameters.curvature);
    const tip: Vec = [sx + Math.cos(a) * lean, culmH, sz + Math.sin(a) * lean];
    const culmCurve: CubicBezierCurve = [
      [sx, 0, sz],
      [sx + Math.cos(a) * lean * 0.14, culmH * 0.36, sz + Math.sin(a) * lean * 0.14],
      [sx + Math.cos(a) * lean * 0.56, culmH * 0.74, sz + Math.sin(a) * lean * 0.56],
      tip,
    ];
    appendOrganicWood(bark, culmCurve, radius * (c === 0 ? 1 : 0.84), radius * 0.28, detail * 2, detail + 2, {
      phase: a,
      twist: 0.04,
      barkScale: 1.4,
      flare: 0.12,
      rootExposure: 0,
      rootCount: 0,
    });
    if (hasLeaves) {
      const tiers = recipe.lod === 2 ? [0.76, 0.96] : [0.58, 0.78, 0.96];
      tiers.forEach((t, tIdx) => {
        const pt = sampleCubicBezier(culmCurve, t);
        const padR = height * (0.12 + 0.03 * tIdx) * spread * (parameters.leafScale ?? 1);
        crownVolume(foliage, [pt[0], pt[1], pt[2]], [padR, padR * 0.42, padR], scaleVector(leafColor, 0.86 + 0.12 * tIdx), a + tIdx, 0.62, detail);
      });
    }
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * culmColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}

export function generateCartoonTree(recipe: TreeRecipe) {
  const parameters = recipe.parameters;
  if (isConiferSpecies(parameters.species)) {
    return generateCartoonConifer(recipe);
  }
  if (isPalmSpecies(parameters.species) || parameters.species === 'acai-tree') {
    return generateCartoonPalm(recipe);
  }
  if (parameters.species === 'bonsai') {
    return generateCartoonBonsai(recipe);
  }
  if (parameters.species === 'dragon-tree' || parameters.species === 'joshua-tree') {
    return generateCartoonDragonTree(recipe);
  }
  if (parameters.species === 'giant-bamboo') {
    return generateCartoonBamboo(recipe);
  }

  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'cartoon-v1'));
  const phase = random() * Math.PI * 2;
  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * ageScale * 1.18;
  const ornamentalMeta = parameters.ornamental ? ornamentalProfiles[parameters.ornamental] : undefined;
  const profile = ornamentalMeta ?? speciesProfiles[parameters.species];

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
  const trunkBulge =
    parameters.species === 'baobab'
      ? 0.96
      : parameters.species === 'swamp-hollow'
        ? 0.62
        : ornamentalMeta?.bulge;
  const wood = {
    phase,
    twist: 0.22,
    barkScale: 1,
    flare:
      parameters.species === 'kapok' || parameters.species === 'swamp-hollow'
        ? 0.92
        : parameters.species === 'jatoba' || parameters.species === 'banyan' || parameters.species === 'brazil-nut-tree'
          ? 0.72
          : 0.52,
    rootExposure: parameters.rootExposure,
    rootCount: 5,
    ...(trunkBulge ? { bulge: trunkBulge } : {}),
  };

  const trunkCurve: CubicBezierCurve = [[0, 0, 0], [0, height * 0.20, 0], scaleVector(top, 0.65), top];
  appendOrganicWood(bark, trunkCurve, radius, radius * (parameters.species === 'baobab' ? 0.36 : 0.13), detail * 2, detail * 2, wood);

  const woodColor = srgbHexToLinear(
    parameters.barkColor
      ?? (parameters.ornamental === 'cherry'
        ? '#6b4238'
        : parameters.ornamental === 'paineira'
          ? '#7f8368'
          : parameters.species === 'birch'
            ? '#c6b99a'
            : parameters.species === 'aspen'
              ? '#e2e0d6'
              : parameters.species === 'olive'
                ? '#949084'
                : parameters.species === 'mangrove'
                  ? '#7d7063'
                  : parameters.species === 'ginkgo'
                    ? '#857868'
                    : parameters.species === 'baobab'
                      ? '#9b8b7a'
                      : parameters.species === 'eucalyptus'
                        ? '#c4c0a8'
                        : parameters.species === 'jabuticaba'
                          ? '#b38366'
                          : parameters.species === 'banyan'
                            ? '#8a7e6e'
                            : parameters.species === 'jatoba'
                              ? '#664a37'
                              : parameters.species === 'charred-ashwood'
                                ? '#26211f'
                                : parameters.species === 'dead-snag'
                                  ? '#9b9286'
                                  : parameters.species === 'pau-ferro'
                                    ? '#9e8f77'
                                    : parameters.species === 'cecropia'
                                      ? '#929686'
                                      : parameters.species === 'kapok'
                                        ? '#887e6c'
                                        : parameters.species === 'beech'
                                          ? '#95918b'
                                          : '#aa7447'),
  );
  const leafColor = srgbHexToLinear(
    parameters.leafColor
      ?? (parameters.health === 'dry'
        ? '#a78f48'
        : parameters.ornamental === 'acacia'
          ? '#5e9a87'
          : parameters.ornamental === 'magnolia'
            ? '#2f6b36'
            : parameters.ornamental === 'flamboyant'
              ? '#489438'
              : parameters.ornamental === 'quaresmeira' || parameters.ornamental === 'manaca'
                ? '#3f7c37'
                : parameters.species === 'japanese-maple'
                  ? '#a81d1a'
                  : parameters.season === 'autumn' && parameters.species === 'ginkgo'
                    ? '#edc026'
                    : parameters.season === 'autumn' && !EVERGREEN_CARTOON_SPECIES.has(parameters.species)
                      ? '#db9242'
                      : parameters.season === 'spring' && !EVERGREEN_CARTOON_SPECIES.has(parameters.species)
                        ? '#8eb65a'
                        : parameters.species === 'olive'
                          ? '#7d926c'
                          : parameters.species === 'mangrove'
                            ? '#2f7642'
                            : parameters.species === 'aspen'
                              ? '#8ec04c'
                              : parameters.species === 'eucalyptus'
                                ? '#5b9082'
                                : parameters.species === 'tea-tree'
                                  ? '#4b8648'
                                  : parameters.species === 'umbrella-acacia'
                                    ? '#64853b'
                                    : parameters.species === 'banksia'
                                      ? '#4d7340'
                                      : parameters.species === 'swamp-hollow'
                                        ? '#4a683e'
                                        : parameters.species === 'cecropia'
                                          ? '#67994c'
                                          : isOrchardSpecies(parameters.species)
                                            ? '#438236'
                                            : parameters.species === 'jatoba' || parameters.species === 'banyan' || parameters.species === 'kapok'
                                              ? '#4c883d'
                                              : '#69a14b'),
  );
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  const isSkeletalSpecies = parameters.species === 'dead-snag' || parameters.species === 'charred-ashwood';
  const isEvergreen = !parameters.ornamental && EVERGREEN_CARTOON_SPECIES.has(parameters.species);
  const hasVisibleFoliage =
    !isSkeletalSpecies
    && parameters.health !== 'dead'
    && stage !== 'bare'
    && (parameters.season !== 'winter' || isEvergreen);
  const hasBloom =
    !isSkeletalSpecies
    && parameters.health !== 'dead'
    && ['buds', 'bloom', 'fading'].includes(stage);
  const bloomColor = srgbHexToLinear(
    parameters.flowerColor ?? (parameters.ornamental ? ornamentalColorMap[parameters.ornamental] : '#e68cb0'),
  );
  const isManaca = parameters.ornamental === 'manaca' && !parameters.flowerColor;

  const shape = parameters.crownShape ?? 'natural';
  const widthFactor = shape === 'columnar' ? 0.66 : shape === 'spreading' ? 1.23 : shape === 'open' ? 1.12 : 1;
  const lobeCount = Math.max(3, Math.round(profile.lobes * parameters.density) + 2);
  const wide = height * profile.spread * parameters.crownWidth * widthFactor * (parameters.branchSpread ?? 1);
  const vertical =
    profile.vertical * (shape === 'columnar' ? 1.25 : shape === 'spreading' ? 0.75 : shape === 'rounded' ? 0.94 : 1);
  const leafDensity = parameters.leafDensity ?? 1;
  const flowerDensity = parameters.flowerDensity ?? 0.85;

  const primaryLimbs: CubicBezierCurve[] = [];
  const fruitAnchors: OrchardFruitAnchor[] = [];
  if (isOrchardSpecies(parameters.species) && !parameters.ornamental) {
    for (let s = 0; s < 10; s++) {
      const st = 0.14 + (0.64 * s) / 9;
      fruitAnchors.push({
        id: `ct-trunk-${s}`,
        position: sampleCubicBezier(trunkCurve, st),
        direction: [0, 1, 0],
        radius: radius * (1 - 0.65 * st),
        isTrunk: true,
      });
    }
  }

  for (let index = 0; index < lobeCount; index++) {
    const angle = phase + index * GOLDEN_ANGLE;
    const radial = index === 0 ? 0 : wide * (0.57 + random() * 0.38);
    const level = index === 0 ? 1 : 0.58 + random() * 0.32;
    const offset = radial * (1 + (parameters.asymmetry ?? 0.3) * 0.22 * Math.sin(angle - phase));
    const center: Vec = [top[0] + Math.cos(angle) * offset, height * profile.top * level, top[2] + Math.sin(angle) * offset];
    const start: Vec = [
      top[0] * 0.45,
      height * ((parameters.branchStart ?? (parameters.species === 'baobab' ? 0.58 : 0.32)) + (index / lobeCount) * 0.20),
      top[2] * 0.45,
    ];
    const end = addVectors(center, [0, -wide * 0.18, 0]);
    const limbCurve: CubicBezierCurve = [start, addVectors(start, [0, height * 0.13, 0]), scaleVector(addVectors(start, end), 0.5), end];
    primaryLimbs.push(limbCurve);
    appendOrganicWood(
      bark,
      limbCurve,
      radius * (0.36 - (index / lobeCount) * 0.12),
      radius * 0.045,
      detail,
      detail,
      { ...wood, phase: angle, rootExposure: 0, rootCount: 0, flare: 0.15, bulge: undefined },
    );

    const size = wide * (index === 0 ? 0.74 : 0.52 + random() * 0.18);
    const radii: Vec = [size, size * vertical, size * (0.80 + random() * 0.2)];
    const showLeafyWithBloom = Boolean(ornamentalMeta?.leafy) && leafDensity > 0.2;
    if (hasVisibleFoliage && leafDensity > 0 && (!parameters.ornamental || !hasBloom || showLeafyWithBloom || leafDensity > 0.92)) {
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
      if (isOrchardSpecies(parameters.species) && !parameters.ornamental) {
        for (let k = 0; k < 4; k++) {
          const fa = angle + k * GOLDEN_ANGLE;
          fruitAnchors.push({
            id: `ct-lobe-${index}-${k}`,
            position: [
              center[0] + Math.cos(fa) * leafRadii[0] * 0.82,
              center[1] + (k % 2 === 0 ? 0.22 : -0.18) * leafRadii[1],
              center[2] + Math.sin(fa) * leafRadii[2] * 0.82,
            ],
            direction: [Math.cos(fa), 0, Math.sin(fa)],
            radius: size * 0.2,
            isTrunk: false,
          });
        }
      }
    }

    if (hasBloom && flowerDensity > 0) {
      // Flower masses use the same sculpted silhouette, with independent petal geometry on their surface.
      if (parameters.ornamental && stage === 'bloom' && flowerDensity > 0.55 && !showLeafyWithBloom) {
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
        const petalColor = isManaca ? manacaCartoonColors[(index + j) % manacaCartoonColors.length]! : bloomColor;
        ornamentalStylizedBlossom(
          flowers,
          spot,
          normal,
          size * 0.34 * (parameters.flowerScale ?? 1) * (stage === 'buds' ? 0.45 : 1),
          petalColor,
          parameters.ornamental,
        );
      }
    }
  }

  if (parameters.species === 'banyan') {
    const banyanRng = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, `ct-${id}`));
    appendBanyanAerialRoots(bark, primaryLimbs, radius, recipe.lod, banyanRng);
  }
  if (parameters.species === 'mangrove') {
    const mangroveRng = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, `ct-${id}`));
    appendMangroveStiltRoots(bark, trunkCurve, height, radius, recipe.lod, mangroveRng);
  }
  if (parameters.species === 'banksia' && hasVisibleFoliage && !parameters.ornamental) {
    const goldColor = srgbHexToLinear(parameters.flowerColor ?? '#e0b31e');
    const spikeCount = recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5;
    for (let s = 0; s < spikeCount; s++) {
      const a = phase + s * GOLDEN_ANGLE;
      const limb = primaryLimbs[s % primaryLimbs.length]!;
      const tip = sampleCubicBezier(limb, 0.92);
      const rSpike = height * 0.018 * (parameters.flowerScale ?? 1);
      crownVolume(
        flowers,
        [tip[0] + Math.cos(a) * rSpike * 1.6, tip[1] + rSpike * 2.2, tip[2] + Math.sin(a) * rSpike * 1.6],
        [rSpike, rSpike * 2.4, rSpike],
        goldColor,
        a,
        0.2,
        4,
      );
    }
  }
  if (isOrchardSpecies(parameters.species) && !parameters.ornamental) {
    appendOrchardFruits(flowers, parameters.species, fruitAnchors, recipe);
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }
  const activeMeshes = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  return {
    meshes: activeMeshes,
    flowerStats: undefined,
    flowerFocus: undefined,
  };
}
