import {
  appendCappedBezierTube,
  appendClosedPole,
  appendCompoundPinnateLeaf,
  appendHighResBotanicalLeaf,
  appendOutwardQuadGridIndices,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  recomputeSmoothGridNormals,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { alignMeshesToGround, appendMeshVertex, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { CropVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

interface CropBuildContext {
  recipe: NaturePropRecipe;
  rand: () => number;
  lod: 0 | 1 | 2;
  surface: PlantMeshBuffers<PropMeshSlot>;
  foliage: PlantMeshBuffers<PropMeshSlot>;
  petals: PlantMeshBuffers<PropMeshSlot>;
  soil: PlantMeshBuffers<PropMeshSlot>;
  primaryColor: Vector3Tuple;
  secondaryColor: Vector3Tuple;
  accentColor: Vector3Tuple;
}

/** Appends a closed chamfered timber plank for raised garden beds. */
function appendTimberPlank(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  color: ReadonlyVector3Tuple,
): void {
  const hx = sizeX * 0.5;
  const hy = sizeY * 0.5;
  const hz = sizeZ * 0.5;
  const [cx, cy, cz] = center;

  const faces: { n: Vector3Tuple; v: Vector3Tuple[]; shade: number }[] = [
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]], shade: 1.06 },
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]], shade: 0.78 },
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], shade: 0.96 },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]], shade: 0.90 },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]], shade: 0.94 },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], shade: 0.88 },
  ];

  const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const face of faces) {
    const base = mesh.positions.length / 3;
    const fc = scaleVector(color, face.shade);
    for (let i = 0; i < 4; i++) {
      const p = face.v[i]!;
      appendMeshVertex(mesh, [cx + p[0], cy + p[1], cz + p[2]], face.n, uvs[i]![0], uvs[i]![1], fc, 0);
    }
    mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/** 1. Crop Rows — sculpted plowed farmland ridges (invariant across maturation!) with tall golden wheat sheaves and ears. */
function buildCropRows(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const ridgeCount = 3;
  const ridgeCols = lod === 0 ? 36 : lod === 1 ? 24 : 16;
  const ridgeRows = lod === 0 ? 18 : lod === 1 ? 12 : 8;
  const ridgePeakH = clamp(depth * 0.085, 0.09, 0.17);
  const soilDark = scaleVector(secondaryColor, 0.72);
  const soilWarm = scaleVector(secondaryColor, 1.06);

  // Structural plowed furrow terrain block — computed deterministically solely from width/depth/irregularity/seed so soil stays invariant when crop height or maturation changes!
  const soilRand = createAssetRandom(deriveAssetSeed(recipe.seed, 'crop-rows:soil'));
  const phaseA = soilRand() * TAU;
  const phaseB = soilRand() * TAU;
  const startV = soil.positions.length / 3;
  const startI = soil.indices.length;

  for (let row = 0; row <= ridgeRows; row++) {
    const tz = row / ridgeRows;
    const z = (tz - 0.5) * depth;
    // Edge taper drops cleanly to y = 0 along the perimeter
    const zEdge = Math.sin(tz * Math.PI);
    for (let col = 0; col <= ridgeCols; col++) {
      const tx = col / ridgeCols;
      const x = (tx - 0.5) * width;
      const xEdge = Math.sin(tx * Math.PI);
      const furrowWave = 0.5 - 0.5 * Math.cos(tx * ridgeCount * TAU);
      const clod = 0.012 * irregularity * Math.sin(tx * 24 + phaseA) * Math.cos(tz * 18 + phaseB);
      const y = Math.max(0, (ridgePeakH * (0.25 + 0.75 * furrowWave) + clod) * Math.pow(xEdge * zEdge, 0.28));
      const colMix = clamp(0.2 + furrowWave * 0.7 + clod * 4, 0, 1);
      appendMeshVertex(soil, [x, y, z], [0, 1, 0], tx * 3, tz * 3, mixVectors(soilDark, soilWarm, colMix), 0);
    }
  }
  appendOutwardQuadGridIndices(soil, startV, ridgeRows, ridgeCols);
  recomputeSmoothGridNormals(soil, startV, startI, ridgeRows, ridgeCols, { weldPeriodicColumn: false });

  // Plant lush wheat/grain stalks neatly along the 3 furrow crests
  const perRidge = clamp(Math.round(detailCount / ridgeCount), 3, 9);
  const stalkColor = mixVectors(accentColor, primaryColor, accentFactor * 0.78);
  const headColor = mixVectors(accentColor, primaryColor, clamp(accentFactor * 1.15, 0.2, 1));
  const awnColor = mixVectors(headColor, srgbHexToLinear('#f4e2a0'), 0.42);

  for (let r = 0; r < ridgeCount; r++) {
    const crestX = ((r + 0.5) / ridgeCount - 0.5) * width;
    for (let p = 0; p < perRidge; p++) {
      const tz = lerp(0.14, 0.86, p / Math.max(1, perRidge - 1));
      const baseZ = (tz - 0.5) * depth + (rand() - 0.5) * 0.06 * irregularity;
      const baseX = crestX + (rand() - 0.5) * 0.05 * irregularity;
      const baseY = ridgePeakH * 0.88;
      const tuftCulms = lod === 0 ? 5 : lod === 1 ? 3 : 2;

      for (let c = 0; c < tuftCulms; c++) {
        const ca = (c / tuftCulms) * TAU + p * 1.3 + r;
        const spread = 0.035 + 0.04 * rand();
        const stalkH = height * (0.76 + 0.24 * rand());
        const droopX = Math.cos(ca) * (0.06 + 0.14 * formFactor);
        const droopZ = Math.sin(ca) * (0.06 + 0.14 * formFactor);
        const curve: BezierPoints = {
          p0: [baseX + Math.cos(ca) * spread * 0.4, baseY, baseZ + Math.sin(ca) * spread * 0.4],
          p1: [baseX + Math.cos(ca) * spread, baseY + stalkH * 0.42, baseZ + Math.sin(ca) * spread],
          p2: [baseX + droopX * 0.65, baseY + stalkH * 0.82, baseZ + droopZ * 0.65],
          p3: [baseX + droopX, baseY + stalkH, baseZ + droopZ],
        };
        appendCappedBezierTube(foliage, {
          curve,
          segments: lod === 0 ? 8 : 5,
          sides: 5,
          radiusStart: 0.0055,
          radiusEnd: 0.0026,
          colorStart: accentColor,
          colorEnd: stalkColor,
          windStart: 0.05,
          windEnd: 0.82,
        });

        // Two slender ribbon leaves sprouting mid-culm
        if (c % 2 === 0) {
          const mid = sampleBezierPoint(curve, 0.45).position;
          appendHighResBotanicalLeaf(foliage, {
            origin: mid,
            direction: normalizeVector([Math.cos(ca + 0.5), 0.38, Math.sin(ca + 0.5)]),
            length: stalkH * 0.32,
            width: 0.018,
            shape: 'lanceolate',
            rows: 5,
            cols: 2,
            arch: 0.22,
            droop: 0.54,
            vFold: 0.14,
            colorBase: accentColor,
            colorTip: stalkColor,
            windBase: 0.32,
            windTip: 0.88,
          });
        }

        // Plump braided golden grain ear (wheat spike) + fine awns at the tip
        const tip = sampleBezierPoint(curve, 0.98).position;
        const tipTan = normalizeVector(sampleBezierPoint(curve, 0.98).tangent);
        const earLen = stalkH * 0.18;
        const earR = 0.0145;
        appendSeamlessLatheSolid(surface, {
          center: addVectors(tip, scaleVector(tipTan, earLen * 0.35)),
          axis: normalizeVector(addVectors(tipTan, [droopX * 1.4, -0.35, droopZ * 1.4])),
          height: earLen,
          rings: lod === 0 ? 10 : 6,
          sides: lod === 0 ? 8 : 6,
          radiusFn: (rt, angle) =>
            earR * Math.pow(Math.sin(rt * Math.PI), 0.52) * (1 + 0.14 * Math.sin(angle * 4 + rt * Math.PI * 10)),
          colorFn: rt => mixVectors(headColor, awnColor, rt * 0.55),
          wind: 0.86,
        });
      }
    }
  }
}

/** 2. Garden Vegetables — CLEAN standalone harvest group resting flush on y = 0 (zero mud blob!): lush butterhead lettuce, compact green cabbage & crisp carrots with feathery fronds. */
function buildCropVegetables(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const heartPale = mixVectors(primaryColor, srgbHexToLinear('#e0f29c'), 0.56);
  const cabbageEdge = mixVectors(primaryColor, srgbHexToLinear('#2d6b38'), 0.42);
  const leafRows = lod === 0 ? 9 : 6;
  const leafCols = lod === 0 ? 5 : 3;

  // 2 lush Curly Lettuce rosettes grounded cleanly at y = 0
  const lettucePositions: [number, number, number][] = [
    [-width * 0.24, width * 0.06, 1.05],
    [width * 0.24, -width * 0.10, 0.94],
  ];
  for (let idx = 0; idx < lettucePositions.length; idx++) {
    const [lx, lz, sc] = lettucePositions[idx]!;
    const r = width * 0.21 * sc;
    appendClosedPole(soil, {
      start: [lx, 0, lz],
      end: [lx, height * 0.14, lz],
      radiusStart: r * 0.16,
      radiusEnd: r * 0.20,
      sides: 7,
      segments: 2,
      colorStart: heartPale,
      colorEnd: heartPale,
    });
    const leaves = clamp(Math.round(detailCount * (lod === 0 ? 2.4 : 1.5)), 12, 26);
    for (let i = 0; i < leaves; i++) {
      const frac = i / Math.max(1, leaves - 1);
      const phi = i * GOLDEN_ANGLE + idx * 1.4;
      const pitch = lerp(1.18, 0.24, frac);
      const len = r * lerp(0.54, 1.24, frac) * (0.85 + 0.24 * formFactor);
      appendHighResBotanicalLeaf(foliage, {
        origin: [lx + Math.cos(phi) * r * 0.10 * frac, height * 0.06, lz + Math.sin(phi) * r * 0.10 * frac],
        direction: normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]),
        length: len,
        width: len * 0.86,
        shape: 'ruffled',
        rows: leafRows,
        cols: leafCols,
        arch: 0.18,
        droop: lerp(-0.10, 0.28, frac),
        cup: lerp(0.28, 0.12, frac),
        colorBase: heartPale,
        colorTip: mixVectors(heartPale, idx === 0 ? primaryColor : cabbageEdge, Math.pow(frac, 0.62)),
        midribColor: heartPale,
        splitSeed: i * 2.1 + idx * 11,
      });
    }
  }

  // 3 plump freshly-harvested Carrots lying cleanly on y = 0 in front
  for (let c = 0; c < 3; c++) {
    const yaw = -0.35 + c * 0.42;
    const cx = (c - 1) * width * 0.14;
    const cz = width * (0.24 - Math.abs(c - 1) * 0.05);
    const len = width * 0.30;
    const maxR = len * 0.15;
    const axis = normalizeVector([Math.cos(yaw), 0.12, Math.sin(yaw)]);
    const center: Vector3Tuple = [cx, maxR * 0.96, cz];
    appendSeamlessLatheSolid(surface, {
      center,
      axis,
      height: len,
      rings: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 14 : 10,
      radiusFn: rt => maxR * Math.pow(clamp(rt, 0.02, 1), 0.56) * Math.pow(Math.sin(Math.min(1, rt * 1.04) * Math.PI * 0.95), 0.34),
      colorFn: rt => mixVectors(scaleVector(accentColor, 0.84), accentColor, rt),
    });

    const crown = addVectors(center, scaleVector(axis, len * 0.48));
    for (let f = 0; f < 4; f++) {
      const fa = yaw + (f - 1.5) * 0.36;
      appendCompoundPinnateLeaf(foliage, foliage, {
        origin: crown,
        direction: normalizeVector([Math.cos(fa), 0.48 + 0.16 * rand(), Math.sin(fa)]),
        length: height * 0.56,
        leafletPairs: lod === 0 ? 3 : 2,
        leafletLength: height * 0.10,
        leafletWidth: height * 0.048,
        leafletShape: 'serrated',
        rachisRadius: 0.0032,
        rachisDroop: 0.32,
        rowsPerLeaflet: 5,
        colsPerLeaflet: 2,
        colorBase: primaryColor,
        colorTip: heartPale,
        rachisColor: primaryColor,
        seed: c * 5 + f,
      });
    }
  }
}

/** 3. Fruit Harvest — CLEAN woven orchard basket resting flush on y = 0 filled with glossy dimpled apples, pears, oranges, and fresh orchard leaves. */
function buildFruitHarvest(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, detailCount } = recipe.parameters;

  const wickerDark = scaleVector(secondaryColor, 0.72);
  const wickerLight = scaleVector(secondaryColor, 1.12);
  const pearGreen = srgbHexToLinear('#9ec22c');
  const orangeGlow = srgbHexToLinear('#f08214');
  const leafGreen = srgbHexToLinear('#3d7c28');
  const stemBrown = srgbHexToLinear('#543a24');

  const basketR = width * 0.42;
  const basketH = height * 0.52;
  const sides = lod === 0 ? 28 : lod === 1 ? 18 : 12;

  // Woven orchard harvest basket with ribbed wicker weave & braided upper rim resting flush at y = 0
  appendSeamlessLatheSolid(soil, {
    center: [0, basketH * 0.5, 0],
    height: basketH,
    rings: lod === 0 ? 12 : 8,
    sides,
    topCavityDepth: basketH * 0.56,
    radiusFn: (rt, angle) => {
      const flare = lerp(0.76, 1.04, Math.pow(rt, 0.65));
      const weave = 1 + 0.022 * Math.sin(angle * 16 + Math.floor(rt * 10) * Math.PI);
      const lip = rt > 0.88 ? 1.05 : 1;
      return basketR * flare * weave * lip;
    },
    colorFn: (rt, angle) => {
      const band = Math.sin(angle * 16 + rt * Math.PI * 10) * 0.5 + 0.5;
      return mixVectors(wickerDark, wickerLight, 0.3 + 0.65 * band);
    },
  });

  // Woven braided rope rim ring around the top lip
  const rimSegs = lod === 0 ? 24 : 14;
  for (let s = 0; s < rimSegs; s++) {
    const a0 = (s / rimSegs) * TAU;
    const a1 = ((s + 1) / rimSegs) * TAU;
    appendClosedPole(soil, {
      start: [Math.cos(a0) * basketR * 1.03, basketH * 0.94, Math.sin(a0) * basketR * 1.03],
      end: [Math.cos(a1) * basketR * 1.03, basketH * 0.94, Math.sin(a1) * basketR * 1.03],
      radiusStart: basketH * 0.085,
      radiusEnd: basketH * 0.085,
      sides: 6,
      segments: 1,
      colorStart: wickerLight,
      colorEnd: wickerDark,
      capStart: false,
      capEnd: false,
    });
  }

  // Mound of glossy seamless orchard fruits (apples, pears, oranges) piled naturally inside the basket
  const fruitCount = clamp(Math.round(detailCount), 7, 15);
  const fRings = lod === 0 ? 12 : 8;
  const fSides = lod === 0 ? 16 : 10;
  for (let i = 0; i < fruitCount; i++) {
    const frac = i / Math.max(1, fruitCount - 1);
    const rNorm = Math.sqrt(frac) * 0.68;
    const phi = i * GOLDEN_ANGLE;
    const isTopLayer = rNorm < 0.35;
    const fx = Math.cos(phi) * basketR * rNorm;
    const fz = Math.sin(phi) * basketR * rNorm;
    const fR = width * (0.095 + 0.02 * rand());
    const fy = basketH * (isTopLayer ? 1.06 : 0.82) + fR * 0.45;
    const kind = i % 3; // 0 apple, 1 pear, 2 orange

    const axis = normalizeVector([(rand() - 0.5) * 0.45, 1, (rand() - 0.5) * 0.45]);
    if (kind === 0) {
      // Glossy red/blush apple with crown stem cavity
      appendSeamlessLatheSolid(surface, {
        center: [fx, fy, fz],
        axis,
        height: fR * 1.88,
        rings: fRings,
        sides: fSides,
        topCavityDepth: fR * 0.22,
        bottomCavityDepth: fR * 0.14,
        radiusFn: (rt, angle) =>
          fR * Math.pow(Math.sin(rt * Math.PI), 0.72) * lerp(0.86, 1.06, rt) * (1 + 0.03 * Math.cos(angle * 5)),
        colorFn: rt => mixVectors(scaleVector(primaryColor, 0.84), mixVectors(primaryColor, accentColor, 0.28), rt),
      });
    } else if (kind === 1) {
      // Elegant curved Bartlett pear
      appendSeamlessLatheSolid(surface, {
        center: [fx, fy + fR * 0.12, fz],
        axis,
        height: fR * 2.38,
        rings: fRings,
        sides: fSides,
        topCavityDepth: fR * 0.08,
        radiusFn: rt =>
          fR * Math.pow(Math.sin(rt * Math.PI), 0.66) * (lerp(1.16, 0.44, Math.pow(rt, 1.15)) + 0.12 * Math.sin(rt * Math.PI * 2)),
        colorFn: rt => mixVectors(pearGreen, accentColor, 0.25 + 0.45 * rt),
      });
    } else {
      // Vibrant dimpled citrus orange
      appendSeamlessLatheSolid(surface, {
        center: [fx, fy, fz],
        axis,
        height: fR * 1.86,
        rings: fRings,
        sides: fSides,
        radiusFn: rt => fR * Math.pow(Math.sin(rt * Math.PI), 0.74),
        colorFn: rt => mixVectors(scaleVector(orangeGlow, 0.86), mixVectors(orangeGlow, accentColor, 0.22), rt),
      });
    }

    // Short stem + fresh orchard leaf tucked onto top fruits
    const stemBase = addVectors([fx, fy, fz], scaleVector(axis, fR * 0.82));
    appendClosedPole(soil, {
      start: stemBase,
      end: addVectors(stemBase, scaleVector(axis, fR * 0.34)),
      radiusStart: 0.004,
      radiusEnd: 0.003,
      sides: 5,
      segments: 2,
      colorStart: stemBrown,
      colorEnd: stemBrown,
    });
    if (i % 2 === 0) {
      appendHighResBotanicalLeaf(foliage, {
        origin: addVectors(stemBase, scaleVector(axis, fR * 0.22)),
        direction: normalizeVector([Math.cos(phi + 0.7), 0.32, Math.sin(phi + 0.7)]),
        length: fR * 1.05,
        width: fR * 0.56,
        shape: 'ovate',
        rows: 5,
        cols: 3,
        arch: 0.14,
        droop: 0.24,
        colorBase: leafGreen,
        colorTip: mixVectors(leafGreen, srgbHexToLinear('#74b836'), 0.3),
      });
    }
  }
}

/** 4. Pumpkins & Squash — CLEAN ribbed pumpkins resting squarely on y = 0 with twisted woody stems, sprawling trailing vines, 5-lobed cucurbit leaves & yellow blossoms (zero mud mound!). */
function buildPumpkin(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const pumpkinCount = clamp(Math.round(detailCount), 1, 5);
  const ribDepth = lerp(0.06, 0.16, formFactor);
  const ribCount = 10;
  const stemWood = secondaryColor;
  const grooveCol = scaleVector(mixVectors(primaryColor, srgbHexToLinear('#5c2408'), 0.35), 0.72);
  const highlightCol = mixVectors(primaryColor, srgbHexToLinear('#e06410'), 0.16);
  const leafTip = mixVectors(accentColor, srgbHexToLinear('#70b238'), 0.32);

  const rings = lod === 0 ? 16 : lod === 1 ? 11 : 7;
  const sides = lod === 0 ? 28 : lod === 1 ? 18 : 12;

  for (let i = 0; i < pumpkinCount; i++) {
    const isHero = i === 0;
    const scale = isHero ? 1.0 : lerp(0.56, 0.78, rand());
    const px = isHero ? 0 : Math.cos((i - 1) * 2.1 + 0.4) * width * 0.32;
    const pz = isHero ? 0 : Math.sin((i - 1) * 2.1 + 0.4) * width * 0.30;
    const pR = width * 0.26 * scale;
    const pH = height * 0.78 * scale;
    const phase = i * 1.3;

    appendSeamlessLatheSolid(surface, {
      center: [px, pH * 0.48, pz],
      axis: normalizeVector([(rand() - 0.5) * 0.10, 1, (rand() - 0.5) * 0.10]),
      height: pH,
      rings,
      sides,
      topCavityDepth: pH * 0.18,
      bottomCavityDepth: pH * 0.10,
      radiusFn: (rt, angle) => {
        const oblate = Math.pow(Math.sin(rt * Math.PI), 0.66);
        const ribs = 1 + ribDepth * Math.abs(Math.cos(angle * (ribCount * 0.5) + phase)) * Math.sin(rt * Math.PI);
        return pR * oblate * ribs;
      },
      colorFn: (rt, angle) => {
        const ribMask = Math.abs(Math.cos(angle * (ribCount * 0.5) + phase));
        const base = mixVectors(grooveCol, highlightCol, 0.22 + 0.78 * ribMask);
        return scaleVector(base, 0.78 + 0.22 * Math.sin(rt * Math.PI * 0.85));
      },
    });

    // Flared 5-ribbed curving woody pumpkin peduncle stem emerging from the top cavity
    const stemBaseY = pH * 0.82;
    const stemH = pH * 0.34;
    const sAng = i * 2.4 + 0.6;
    const stemCurve: BezierPoints = {
      p0: [px, stemBaseY, pz],
      p1: [px + Math.cos(sAng) * pR * 0.06, stemBaseY + stemH * 0.48, pz + Math.sin(sAng) * pR * 0.06],
      p2: [px + Math.cos(sAng) * pR * 0.22, stemBaseY + stemH * 0.92, pz + Math.sin(sAng) * pR * 0.22],
      p3: [px + Math.cos(sAng) * pR * 0.34, stemBaseY + stemH * 0.84, pz + Math.sin(sAng) * pR * 0.34],
    };
    appendCappedBezierTube(soil, {
      curve: stemCurve,
      segments: 8,
      sides: 8,
      radiusStart: pR * 0.17,
      radiusEnd: pR * 0.068,
      colorStart: stemWood,
      colorEnd: scaleVector(stemWood, 1.18),
      radiusProfile: (t, angle) => (1 + 0.35 * Math.exp(-t * 6)) * (1 + 0.12 * Math.cos(angle * 5)),
    });
  }

  // Clean sprawling pumpkin vines, 5-lobed leaves & golden squash blossoms on y = 0
  if (accentFactor > 0.15) {
    const vines = lod === 2 ? 2 : 3;
    for (let v = 0; v < vines; v++) {
      const va = (v / vines) * TAU + 0.5;
      const span = width * 0.52;
      const vCurve: BezierPoints = {
        p0: [Math.cos(va) * width * 0.14, 0.022, Math.sin(va) * width * 0.14],
        p1: [Math.cos(va + 0.25) * span * 0.52, 0.030, Math.sin(va + 0.25) * span * 0.52],
        p2: [Math.cos(va - 0.15) * span * 0.82, 0.026, Math.sin(va - 0.15) * span * 0.82],
        p3: [Math.cos(va) * span, 0.018, Math.sin(va) * span],
      };
      appendCappedBezierTube(foliage, {
        curve: vCurve,
        segments: 8,
        sides: 5,
        radiusStart: 0.010,
        radiusEnd: 0.0045,
        colorStart: accentColor,
        colorEnd: leafTip,
      });

      for (let l = 0; l < 3; l++) {
        const pt = sampleBezierPoint(vCurve, 0.35 + l * 0.28).position;
        const petEnd: Vector3Tuple = [pt[0], pt[1] + Math.max(0.14, height * 0.30), pt[2]];
        appendClosedPole(foliage, {
          start: pt,
          end: petEnd,
          radiusStart: 0.0055,
          radiusEnd: 0.0038,
          sides: 5,
          segments: 2,
          colorStart: accentColor,
          colorEnd: accentColor,
        });
        appendPalmateBotanicalLeaf(foliage, {
          origin: petEnd,
          direction: normalizeVector([Math.cos(va + l * 0.8), 0.28, Math.sin(va + l * 0.8)]),
          radius: width * 0.11,
          lobes: 5,
          rings: lod === 0 ? 5 : 3,
          angularSteps: lod === 0 ? 24 : 14,
          droop: 0.14,
          cup: 0.10,
          colorCenter: accentColor,
          colorMargin: leafTip,
          seedPhase: v * 7 + l,
        });
      }

      if (v < 2) {
        const flPt = sampleBezierPoint(vCurve, 0.72).position;
        appendSculptedStarFlower(petals, foliage, {
          center: [flPt[0], flPt[1] + 0.055, flPt[2]],
          normal: [0, 1, 0],
          radius: width * 0.048,
          petalCount: 5,
          petalColorBase: srgbHexToLinear('#f2b416'),
          petalColorTip: srgbHexToLinear('#ffe162'),
          centerColor: srgbHexToLinear('#c8760e'),
          sepalColor: accentColor,
          cup: 0.32,
        });
      }
    }
  }
}

/** 5. Raised Garden Bed — crisp chamfered timber frame with corner posts, rich tilled structural soil bed inside, and lush rows of leafy lettuce, herbs & flowering seedlings. */
function buildGardenBed(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, detailCount } = recipe.parameters;

  const boxH = clamp(height * 0.56, 0.24, 0.42);
  const wallT = 0.065;
  const timberLight = scaleVector(secondaryColor, 1.06);
  const timberDark = scaleVector(secondaryColor, 0.82);
  const richSoilDark = srgbHexToLinear('#3b291c');
  const richSoilWarm = srgbHexToLinear('#573d29');
  const leafTip = mixVectors(primaryColor, srgbHexToLinear('#82c844'), 0.34);

  // Two stacked horizontal timber plank tiers on all 4 sides + sturdy corner posts
  for (let tier = 0; tier < 2; tier++) {
    const py = boxH * (0.25 + tier * 0.5);
    const ph = boxH * 0.47;
    const col = tier === 0 ? timberDark : timberLight;
    appendTimberPlank(surface, [0, py, depth * 0.5 - wallT * 0.5], width, ph, wallT, col);
    appendTimberPlank(surface, [0, py, -depth * 0.5 + wallT * 0.5], width, ph, wallT, col);
    appendTimberPlank(surface, [width * 0.5 - wallT * 0.5, py, 0], wallT, ph, depth - wallT * 2, col);
    appendTimberPlank(surface, [-width * 0.5 + wallT * 0.5, py, 0], wallT, ph, depth - wallT * 2, col);
  }
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      appendTimberPlank(
        surface,
        [sx * (width * 0.5 - wallT * 0.6), boxH * 0.52, sz * (depth * 0.5 - wallT * 0.6)],
        wallT * 1.45,
        boxH * 1.04,
        wallT * 1.45,
        timberDark,
      );
    }
  }

  // Rich sculpted structural soil fill neatly enclosed inside the timber walls
  const innerW = width - wallT * 2.1;
  const innerD = depth - wallT * 2.1;
  const soilY = boxH * 0.86;
  const cols = lod === 0 ? 16 : 10;
  const rows = lod === 0 ? 12 : 8;
  const startV = soil.positions.length / 3;
  const startI = soil.indices.length;
  for (let r = 0; r <= rows; r++) {
    const tz = r / rows;
    const z = (tz - 0.5) * innerD;
    for (let c = 0; c <= cols; c++) {
      const tx = c / cols;
      const x = (tx - 0.5) * innerW;
      const mound = 0.022 * Math.sin(tx * Math.PI) * Math.sin(tz * Math.PI) + 0.012 * Math.sin(tx * 16) * Math.cos(tz * 12);
      appendMeshVertex(soil, [x, soilY + mound, z], [0, 1, 0], tx * 2, tz * 2, mixVectors(richSoilDark, richSoilWarm, 0.5 + mound * 12), 0);
    }
  }
  appendOutwardQuadGridIndices(soil, startV, rows, cols);
  recomputeSmoothGridNormals(soil, startV, startI, rows, cols, { weldPeriodicColumn: false });

  // Grid of lush garden seedlings (lettuce rosettes + flowering herbs) rooted inside the bed
  const gridCols = clamp(Math.round(Math.sqrt(detailCount * 1.3)), 3, 5);
  const gridRows = clamp(Math.round(detailCount / gridCols), 2, 4);
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const px = lerp(-innerW * 0.36, innerW * 0.36, gridCols === 1 ? 0.5 : c / (gridCols - 1));
      const pz = lerp(-innerD * 0.34, innerD * 0.34, gridRows === 1 ? 0.5 : r / (gridRows - 1));
      const plantR = Math.min(innerW / gridCols, innerD / gridRows) * 0.36;
      const leaves = lod === 0 ? 8 : 5;
      for (let l = 0; l < leaves; l++) {
        const phi = l * GOLDEN_ANGLE + r + c;
        const pitch = lerp(0.35, 1.02, l / leaves);
        appendHighResBotanicalLeaf(foliage, {
          origin: [px, soilY + 0.015, pz],
          direction: normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]),
          length: plantR * (0.95 + 0.25 * rand()),
          width: plantR * 0.68,
          shape: r % 2 === 0 ? 'ruffled' : 'ovate',
          rows: 6,
          cols: 3,
          arch: 0.16,
          droop: 0.22,
          colorBase: primaryColor,
          colorTip: leafTip,
          windBase: 0.15,
          windTip: 0.58,
          splitSeed: r * 7 + c * 3 + l,
        });
      }
      if ((r + c) % 3 === 1) {
        appendSculptedStarFlower(petals, foliage, {
          center: [px, soilY + plantR * 0.95, pz],
          normal: [0, 1, 0],
          radius: plantR * 0.28,
          petalCount: 5,
          petalColorBase: accentColor,
          petalColorTip: mixVectors(accentColor, srgbHexToLinear('#ffe48a'), 0.35),
          centerColor: srgbHexToLinear('#6b3a12'),
          wind: 0.45,
        });
      }
    }
  }
}

/** 6. Hay Bales — CLEAN stacked golden cylindrical straw bales resting squarely on y = 0 with tightly wrapped twine bands and protruding organic straw wisps (zero mud blob!). */
function buildHayBale(ctx: CropBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, accentFactor, detailCount } = recipe.parameters;

  const baleCount = clamp(Math.round(detailCount), 1, 4);
  const strawBright = mixVectors(primaryColor, srgbHexToLinear('#f2dc84'), 0.35);
  const strawShadow = secondaryColor;
  const twineCol = accentColor;
  const cylR = clamp(height * 0.42, 0.28, 0.46);
  const cylLen = clamp(width * 0.58, 0.56, 1.05);

  const baleSpecs: { pos: Vector3Tuple; yaw: number }[] = [
    { pos: [-cylLen * 0.42, cylR, 0], yaw: 0.15 },
    { pos: [cylLen * 0.48, cylR, cylR * 0.38], yaw: 1.48 },
    { pos: [0.02, cylR * 2.52, cylR * 0.12], yaw: 0.72 },
    { pos: [-cylLen * 0.15, cylR, -cylR * 1.45], yaw: -0.45 },
  ];

  for (let b = 0; b < baleCount; b++) {
    const spec = baleSpecs[b]!;
    const [bx, by, bz] = spec.pos;
    const axis = normalizeVector([Math.cos(spec.yaw), 0, Math.sin(spec.yaw)]);
    const halfAxis = scaleVector(axis, cylLen * 0.5);
    const start = addVectors([bx, by, bz], scaleVector(halfAxis, -1));
    const end = addVectors([bx, by, bz], halfAxis);

    // Fibrous compressed round hay bale cylinder with closed concentric straw end-caps
    appendClosedPole(surface, {
      start,
      end,
      radiusStart: cylR,
      radiusEnd: cylR,
      sides: lod === 0 ? 22 : lod === 1 ? 14 : 10,
      segments: lod === 0 ? 10 : 6,
      colorStart: strawShadow,
      colorEnd: primaryColor,
      chamferRatio: 0.14,
      barkFlutes: 14,
      barkAmplitude: 0.032,
      uvVScale: 2.0,
    });

    // 3 tight binding twine straps wrapping around the bale circumference
    if (accentFactor > 0.12) {
      for (const strapT of [0.22, 0.50, 0.78]) {
        const sCenter = mixVectors(start, end, strapT);
        appendClosedPole(soil, {
          start: addVectors(sCenter, scaleVector(axis, -0.012)),
          end: addVectors(sCenter, scaleVector(axis, 0.012)),
          radiusStart: cylR * 1.028,
          radiusEnd: cylR * 1.028,
          sides: lod === 0 ? 20 : 12,
          segments: 1,
          colorStart: twineCol,
          colorEnd: twineCol,
          chamferRatio: 0,
          capStart: false,
          capEnd: false,
        });
      }
    }

    // Protruding golden straw wisps breaking the silhouette organically
    const wisps = lod === 0 ? 22 : lod === 1 ? 12 : 6;
    for (let w = 0; w < wisps; w++) {
      const wt = lerp(0.08, 0.92, rand());
      const wa = rand() * TAU;
      const spine = mixVectors(start, end, wt);
      const perpX = -axis[2];
      const perpZ = axis[0];
      const rx = perpX * Math.cos(wa);
      const ry = Math.sin(wa);
      const rz = perpZ * Math.cos(wa);
      const origin: Vector3Tuple = [spine[0] + rx * cylR * 0.95, spine[1] + ry * cylR * 0.95, spine[2] + rz * cylR * 0.95];
      appendHighResBotanicalLeaf(foliage, {
        origin,
        direction: normalizeVector([rx + axis[0] * (rand() - 0.5), ry + 0.25, rz + axis[2] * (rand() - 0.5)]),
        length: cylR * (0.28 + 0.22 * rand()),
        width: 0.012,
        shape: 'lanceolate',
        rows: 3,
        cols: 2,
        arch: 0.14,
        droop: 0.42,
        colorBase: strawShadow,
        colorTip: strawBright,
        windBase: 0.12,
        windTip: 0.65,
      });
    }
  }
}

export function generateCropPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as CropVariant;
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `crop:${variant}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: CropBuildContext = {
    recipe,
    rand,
    lod: recipe.lod,
    surface,
    foliage,
    petals,
    soil,
    primaryColor: srgbHexToLinear(recipe.parameters.primaryColor),
    secondaryColor: srgbHexToLinear(recipe.parameters.secondaryColor),
    accentColor: srgbHexToLinear(recipe.parameters.accentColor),
  };

  switch (variant) {
    case 'crop-rows':
      buildCropRows(ctx);
      break;
    case 'vegetables':
      buildCropVegetables(ctx);
      break;
    case 'fruit-harvest':
      buildFruitHarvest(ctx);
      break;
    case 'pumpkin':
      buildPumpkin(ctx);
      break;
    case 'garden-bed':
      buildGardenBed(ctx);
      break;
    case 'hay-bale':
      buildHayBale(ctx);
      break;
  }

  const all = [surface, foliage, petals, soil].filter(buf => buf.positions.length > 0 && buf.indices.length > 0);
  if (variant !== 'crop-rows') {
    alignMeshesToGround(all);
  }
  return all;
}
