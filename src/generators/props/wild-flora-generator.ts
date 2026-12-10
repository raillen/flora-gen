import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, WildFloraVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

function appendTube(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  r0: number,
  r1: number,
  rings: number,
  sides: number,
  colorBase: Vector3Tuple,
  colorTip: Vector3Tuple,
  ribDepth = 0,
  ribCount = 0,
  windMax = 0,
): void {
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const c = sampleCubicBezier(curve, t);
    const next = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const prev = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(next, prev));
    const baseR = r0 + (r1 - r0) * t;
    const col = mixVectors(colorBase, colorTip, t);
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const rib = ribCount > 0 ? 1 + ribDepth * Math.cos(a * ribCount) : 1;
      const r = baseR * rib;
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const shade = ribCount > 0 ? 0.84 + 0.22 * (0.5 + 0.5 * Math.cos(a * ribCount)) : 1;
      appendMeshVertex(mesh, addVectors(c, scaleVector(radial, r)), radial, s / sides, t * 2, scaleVector(col, shade), t * t * windMax);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/** Sculpted forest mushroom (curved stipe + ribbed underside gills + spotted domed cap). */
function appendMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: Vector3Tuple,
  height: number,
  capRadius: number,
  leanX: number,
  leanZ: number,
  capPrimary: Vector3Tuple,
  stemCream: Vector3Tuple,
  spotWhite: Vector3Tuple,
  spotIntensity: number,
  lod: 0 | 1 | 2,
  seedInt: number,
): void {
  const top: Vector3Tuple = [basePos[0] + leanX, basePos[1] + height, basePos[2] + leanZ];
  const stemCurve: CubicBezierCurve = [
    basePos,
    [basePos[0] + leanX * 0.18, basePos[1] + height * 0.34, basePos[2] + leanZ * 0.18],
    [basePos[0] + leanX * 0.72, basePos[1] + height * 0.74, basePos[2] + leanZ * 0.72],
    top,
  ];
  const stemR = capRadius * 0.28;
  appendTube(stemMesh, stemCurve, stemR * 1.38, stemR * 0.76, lod === 0 ? 7 : 4, lod === 0 ? 8 : 6, scaleVector(stemCream, 0.86), stemCream);

  // Domed cap + radial gill underside
  const rings = lod === 0 ? 8 : 5;
  const sides = lod === 0 ? 16 : 10;
  const start = capMesh.positions.length / 3;
  const capH = capRadius * 0.68;
  const capShade = scaleVector(capPrimary, 0.72);
  const gillColor = scaleVector(stemCream, 0.80);

  for (let row = 0; row <= rings; row++) {
    const t = row / rings; // 0 = top apex, 0.65 = rim lip, 1.0 = inner gill junction with stem
    let r: number;
    let yOff: number;
    let isUnder = false;
    if (t <= 0.68) {
      const k = t / 0.68;
      r = capRadius * Math.sin(k * Math.PI * 0.5);
      yOff = capH * Math.cos(k * Math.PI * 0.5) - capH * 0.16;
    } else {
      isUnder = true;
      const k = (t - 0.68) / 0.32;
      r = capRadius * (1 - k * 0.78);
      yOff = -capH * 0.16 + k * capH * 0.14;
    }

    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const wobble = 1 + 0.05 * Math.sin(a * 3 + seedInt);
      const p: Vector3Tuple = [top[0] + Math.cos(a) * r * wobble, top[1] + yOff, top[2] + Math.sin(a) * r * wobble];
      const n = isUnder
        ? normalizeVector([Math.cos(a) * 0.18, -1, Math.sin(a) * 0.18])
        : normalizeVector([Math.cos(a) * Math.sin((t / 0.68) * Math.PI * 0.45), Math.cos((t / 0.68) * Math.PI * 0.45), Math.sin(a) * Math.sin((t / 0.68) * Math.PI * 0.45)]);
      let col: Vector3Tuple;
      if (isUnder) {
        const gill = 0.85 + 0.15 * Math.sin(a * 16);
        col = scaleVector(gillColor, gill);
      } else {
        col = mixVectors(capShade, capPrimary, 0.42 + 0.58 * (1 - t));
        // Classic white Amanita veil spots across cap dome
        if (spotIntensity > 0.15) {
          const spotWave = Math.sin(a * 5 + t * 14 + seedInt) * Math.cos(a * 7 - t * 18);
          if (spotWave > 0.84 - spotIntensity * 0.22) {
            col = mixVectors(col, spotWhite, clamp(spotIntensity, 0, 1));
          }
        }
      }
      appendMeshVertex(capMesh, p, n, s / sides, t, col, 0);
    }
  }
  appendQuadGridIndices(capMesh, start, rings, sides);
}

/** Pinnate fern frond: arching central rachis + pairs of tapered lance-shaped pinnae leaflets. */
function appendFernFrond(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  yaw: number,
  length: number,
  archHeight: number,
  droop: number,
  baseCol: Vector3Tuple,
  midCol: Vector3Tuple,
  tipCol: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const sideX = -dz;
  const sideZ = dx;

  const rachis: CubicBezierCurve = [
    [0, 0.02, 0],
    [dx * length * 0.22, archHeight * 0.72, dz * length * 0.22],
    [dx * length * 0.68, archHeight * (1.04 - droop * 0.22), dz * length * 0.68],
    [dx * length, Math.max(0.06, archHeight * (0.90 - droop * 0.76)), dz * length],
  ];

  // Central rachis stem
  appendTube(mesh, rachis, 0.0085, 0.0022, lod === 0 ? 8 : 5, 4, baseCol, midCol, 0, 0, 0.8);

  const pairs = lod === 0 ? 12 : lod === 1 ? 8 : 5;
  for (let i = 1; i <= pairs; i++) {
    const t = 0.14 + (i / (pairs + 1)) * 0.82;
    const center = sampleCubicBezier(rachis, t);
    const next = sampleCubicBezier(rachis, Math.min(1, t + 0.04));
    const fwd = normalizeVector(subtractVectors(next, center));
    const env = Math.sin(Math.PI * Math.pow(clamp((t - 0.1) / 0.9, 0.02, 0.98), 0.78));
    const pinnaLen = length * 0.22 * env;
    const pinnaW = pinnaLen * 0.34;
    const colA = mixVectors(baseCol, midCol, t);
    const colB = mixVectors(midCol, tipCol, t);

    for (const s of [-1, 1] as const) {
      const pDir = normalizeVector([sideX * s * 0.84 + fwd[0] * 0.45, fwd[1] * 0.25 + 0.12, sideZ * s * 0.84 + fwd[2] * 0.45]);
      const pSide = normalizeVector(crossProduct(pDir, [0, 1, 0]));
      const pUp = normalizeVector(crossProduct(pSide, pDir));
      const start = mesh.positions.length / 3;
      const segs = lod === 0 ? 3 : 2;
      for (let r = 0; r <= segs; r++) {
        const v = r / segs;
        const w = pinnaW * 0.5 * Math.sin(Math.PI * clamp(v, 0.03, 0.97));
        const sag = -pinnaLen * 0.12 * v * v;
        const col = mixVectors(colA, colB, v);
        for (let c = 0; c <= 1; c++) {
          const p = addVectors(center, addVectors(scaleVector(pDir, pinnaLen * v), addVectors(scaleVector(pSide, (c - 0.5) * 2 * w), scaleVector(pUp, sag))));
          appendMeshVertex(mesh, p, pUp, c, v, col, t * t * 0.85);
        }
      }
      appendQuadGridIndices(mesh, start, segs, 1);
    }
  }
}

export function generateWildFloraPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as WildFloraVariant;
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-${variant}`));

  if (variant === 'mushroom') {
    const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
    const capMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const count = Math.max(1, Math.min(12, Math.round(params.detailCount)));
    for (let i = 0; i < count; i++) {
      const isHero = i === 0;
      const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.4;
      const dist = isHero ? 0 : params.width * (0.20 + rng() * 0.34);
      const scale = isHero ? 1 : 0.42 + rng() * 0.46;
      const mh = params.height * scale * (0.85 + rng() * 0.3);
      const capR = params.depth * 0.34 * scale * (0.85 + rng() * 0.3);
      appendMushroom(
        stemMesh,
        capMesh,
        [Math.cos(a) * dist, 0, Math.sin(a) * dist],
        mh,
        capR,
        Math.cos(a) * mh * (0.14 + params.irregularity * 0.25),
        Math.sin(a) * mh * (0.14 + params.irregularity * 0.25),
        primary,
        secondary,
        accent,
        params.accentFactor,
        recipe.lod,
        i * 31,
      );
    }
    alignMeshesToGround([stemMesh, capMesh]);
    return [capMesh, stemMesh];
  }

  if (variant === 'fern') {
    const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const frondCount = Math.max(6, Math.round(params.detailCount * (recipe.lod === 2 ? 0.6 : 1)));
    for (let i = 0; i < frondCount; i++) {
      const progress = i / Math.max(1, frondCount - 1);
      const yaw = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.25;
      const fLen = params.width * 0.55 * (0.62 + progress * 0.48) * (0.88 + rng() * 0.24 * params.irregularity);
      const fH = params.height * (0.55 + (1 - progress * 0.4) * 0.55);
      const droop = clamp(params.formFactor * (0.55 + progress * 0.55), 0.1, 1.0);
      appendFernFrond(foliageMesh, yaw, fLen, fH, droop, secondary, primary, accent, recipe.lod);
    }
    alignMeshesToGround([foliageMesh]);
    return [foliageMesh];
  }

  if (variant === 'cactus') {
    const bodyMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const bloomMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const h = params.height;
    const baseR = Math.min(0.24, params.depth * 0.26);
    const ribSides = recipe.lod === 0 ? 24 : recipe.lod === 1 ? 16 : 10;
    const ribCount = 10;

    // Main ribbed columnar trunk with rounded dome apex
    const mainCurve: CubicBezierCurve = [
      [0, 0, 0],
      [0.04 * params.irregularity, h * 0.35, -0.03 * params.irregularity],
      [-0.03 * params.irregularity, h * 0.72, 0.04 * params.irregularity],
      [0, h, 0],
    ];
    appendTube(bodyMesh, mainCurve, baseR * 0.92, baseR * 0.78, recipe.lod === 0 ? 12 : 7, ribSides, secondary, primary, 0.14, ribCount);

    // Rounded domed cap on main column
    const capStart = bodyMesh.positions.length / 3;
    for (let r = 0; r <= 4; r++) {
      const v = r / 4;
      const rad = baseR * 0.78 * Math.cos(v * Math.PI * 0.5);
      const y = h + baseR * 0.65 * Math.sin(v * Math.PI * 0.5);
      for (let s = 0; s <= ribSides; s++) {
        const a = (TAU * (s % ribSides)) / ribSides;
        const rib = 1 + 0.10 * (1 - v) * Math.cos(a * ribCount);
        const n = normalizeVector([Math.cos(a) * Math.cos(v * Math.PI * 0.5), Math.sin(v * Math.PI * 0.5), Math.sin(a) * Math.cos(v * Math.PI * 0.5)]);
        appendMeshVertex(bodyMesh, [Math.cos(a) * rad * rib, y, Math.sin(a) * rad * rib], n, s / ribSides, v, primary, 0);
      }
    }
    appendQuadGridIndices(bodyMesh, capStart, 4, ribSides);

    const appendSaguaroBlossom = (tipPos: Vector3Tuple, tiltDir: Vector3Tuple, bloomScale: number) => {
      const axis = normalizeVector(tiltDir);
      const ref: Vector3Tuple = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const tanA = normalizeVector(crossProduct(axis, ref));
      const tanB = normalizeVector(crossProduct(axis, tanA));
      const pRows = recipe.lod === 0 ? 4 : 2;
      const pCols = recipe.lod === 0 ? 2 : 1;
      const petalBase = mixVectors(accent, [0.95, 0.90, 0.62], 0.25);
      const petalTip = mixVectors(accent, [1.0, 0.99, 0.94], 0.50);
      const stamenGold: Vector3Tuple = [0.96, 0.78, 0.16];
      const baseOrigin = addVectors(tipPos, scaleVector(axis, bloomScale * 0.14));

      // Scaly green floral base cup
      const cupSides = recipe.lod === 0 ? 8 : 5;
      const cupStart = bodyMesh.positions.length / 3;
      for (let r = 0; r <= 2; r++) {
        const v = r / 2;
        const cr = bloomScale * (0.18 + v * 0.16);
        const cPos = addVectors(tipPos, scaleVector(axis, v * bloomScale * 0.20));
        for (let s = 0; s <= cupSides; s++) {
          const a = (TAU * (s % cupSides)) / cupSides;
          const radial = addVectors(scaleVector(tanA, Math.cos(a)), scaleVector(tanB, Math.sin(a)));
          const pt = addVectors(cPos, scaleVector(radial, cr));
          appendMeshVertex(bodyMesh, pt, normalizeVector(addVectors(radial, scaleVector(axis, 0.25))), s / cupSides, v, primary, 0);
        }
      }
      appendQuadGridIndices(bodyMesh, cupStart, 2, cupSides);

      // 2 alternating overlapping whorls of broad rounded waxy funnel petals
      const whorls = [
        { count: recipe.lod === 0 ? 8 : 6, open: 0.94, len: bloomScale * 0.88, width: bloomScale * 0.44, phase: 0 },
        { count: recipe.lod === 0 ? 7 : 5, open: 0.58, len: bloomScale * 0.76, width: bloomScale * 0.38, phase: 0.42 },
      ];
      for (const whorl of whorls) {
        for (let p = 0; p < whorl.count; p++) {
          const pa = (TAU * p) / whorl.count + whorl.phase;
          const radial = addVectors(scaleVector(tanA, Math.cos(pa)), scaleVector(tanB, Math.sin(pa)));
          const side = addVectors(scaleVector(tanA, -Math.sin(pa)), scaleVector(tanB, Math.cos(pa)));
          const dir = normalizeVector(addVectors(scaleVector(radial, Math.sin(whorl.open)), scaleVector(axis, Math.cos(whorl.open))));
          const up = normalizeVector(crossProduct(side, dir));
          const bStart = bloomMesh.positions.length / 3;
          for (let r = 0; r <= pRows; r++) {
            const v = r / pRows;
            const basal = Math.min(1, 0.30 + 0.70 * Math.pow(Math.min(1, v / 0.45), 0.75));
            const apical = Math.pow(Math.max(0, 1 - v * v), 0.42);
            const hw = whorl.width * 0.5 * Math.max(0.04, basal * apical);
            const arch = bloomScale * 0.14 * Math.sin(Math.PI * v) - bloomScale * 0.12 * v * v;
            const col = mixVectors(petalBase, petalTip, v);
            for (let c = 0; c <= pCols; c++) {
              const sVal = pCols === 1 ? (c === 0 ? -1 : 1) : (c / pCols - 0.5) * 2;
              const cup = bloomScale * 0.09 * sVal * sVal * Math.sin(Math.PI * v);
              const pt = addVectors(
                baseOrigin,
                addVectors(
                  scaleVector(dir, whorl.len * v),
                  addVectors(scaleVector(side, sVal * hw), scaleVector(up, arch + cup)),
                ),
              );
              appendMeshVertex(bloomMesh, pt, up, c / pCols, v, col, 0.08);
            }
          }
          appendQuadGridIndices(bloomMesh, bStart, pRows, pCols);
        }
      }

      // Dense golden stamen cushion & central ring
      const stCount = recipe.lod === 0 ? 10 : 6;
      const stStart = bloomMesh.positions.length / 3;
      const stR = bloomScale * 0.24;
      const stH = bloomScale * 0.24;
      for (let r = 0; r <= 2; r++) {
        const v = r / 2;
        const rad = stR * (0.45 + 0.55 * Math.sin(v * Math.PI * 0.78));
        const ringCenter = addVectors(baseOrigin, scaleVector(axis, stH * v));
        const col = mixVectors([0.84, 0.62, 0.10], stamenGold, v);
        for (let s = 0; s <= stCount; s++) {
          const a = (TAU * (s % stCount)) / stCount;
          const radial = addVectors(scaleVector(tanA, Math.cos(a)), scaleVector(tanB, Math.sin(a)));
          appendMeshVertex(bloomMesh, addVectors(ringCenter, scaleVector(radial, rad)), normalizeVector(addVectors(radial, axis)), s / stCount, v, col, 0.04);
        }
      }
      appendQuadGridIndices(bloomMesh, stStart, 2, stCount);
    };

    // Crown ring of waxy blossoms on the main column apex
    if (params.accentFactor > 0.25) {
      const apexY = h + baseR * 0.52;
      const crownCount = recipe.lod === 0 ? 3 : 2;
      for (let k = 0; k < crownCount; k++) {
        const ca = (TAU * k) / crownCount + 0.5;
        const pos: Vector3Tuple = [Math.cos(ca) * baseR * 0.44, apexY, Math.sin(ca) * baseR * 0.44];
        appendSaguaroBlossom(pos, [Math.cos(ca) * 0.42, 0.90, Math.sin(ca) * 0.42], Math.max(0.11, baseR * 0.68));
      }
    }

    // Classic curved saguaro arms
    const armCount = Math.max(0, Math.min(5, Math.round(params.detailCount)));
    for (let i = 0; i < armCount; i++) {
      const a = (TAU * i) / Math.max(1, armCount) + 0.4 + (rng() - 0.5) * 0.4;
      const startY = h * (0.34 + (i / Math.max(1, armCount)) * 0.26);
      const armReach = params.width * (0.34 + rng() * 0.16);
      const armTopY = startY + h * (0.28 + params.formFactor * 0.24);
      const armCurve: CubicBezierCurve = [
        [Math.cos(a) * baseR * 0.55, startY, Math.sin(a) * baseR * 0.55],
        [Math.cos(a) * armReach * 0.95, startY - 0.04, Math.sin(a) * armReach * 0.95],
        [Math.cos(a) * armReach, startY + (armTopY - startY) * 0.45, Math.sin(a) * armReach],
        [Math.cos(a) * armReach * 0.96, armTopY, Math.sin(a) * armReach * 0.96],
      ];
      appendTube(bodyMesh, armCurve, baseR * 0.62, baseR * 0.56, recipe.lod === 0 ? 10 : 6, Math.max(8, ribSides - 6), secondary, primary, 0.13, 8);

      // Desert saguaro crown blossom on arm tip
      if (params.accentFactor > 0.25) {
        const tip = armCurve[3];
        appendSaguaroBlossom(tip, [Math.cos(a) * 0.28, 0.96, Math.sin(a) * 0.28], Math.max(0.10, baseR * 0.62));
      }
    }

    alignMeshesToGround([bodyMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
  }

  if (variant === 'fallen-log') {
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const len = params.width;
    const rad = Math.min(0.45, params.height * 0.50);
    const logCurve: CubicBezierCurve = [
      [-len * 0.5, rad * 0.88, -0.08 * params.irregularity],
      [-len * 0.16, rad * 0.92, 0.14 * params.irregularity],
      [len * 0.20, rad * 0.86, -0.10 * params.irregularity],
      [len * 0.5, rad * 0.72, 0.08 * params.irregularity],
    ];
    appendTube(barkMesh, logCurve, rad * 1.08, rad * 0.78, recipe.lod === 0 ? 12 : 7, recipe.lod === 0 ? 14 : 9, primary, scaleVector(primary, 0.88), 0.07 * params.irregularity, 7);

    // Cut wood heartwood end-caps with concentric growth rings
    for (const endIdx of [0, 1] as const) {
      const center = endIdx === 0 ? logCurve[0] : logCurve[3];
      const capR = endIdx === 0 ? rad * 1.04 : rad * 0.76;
      const nx = endIdx === 0 ? -1 : 1;
      const cIdx = appendMeshVertex(barkMesh, center, [nx, 0, 0], 0.5, 0.5, scaleVector(secondary, 0.85), 0);
      const ringStart = barkMesh.positions.length / 3;
      const sides = 12;
      for (let s = 0; s <= sides; s++) {
        const a = (TAU * (s % sides)) / sides;
        appendMeshVertex(
          barkMesh,
          [center[0], center[1] + Math.sin(a) * capR, center[2] + Math.cos(a) * capR],
          [nx, 0, 0],
          0.5 + 0.5 * Math.cos(a),
          0.5 + 0.5 * Math.sin(a),
          secondary,
          0,
        );
      }
      for (let s = 0; s < sides; s++) {
        if (endIdx === 0) barkMesh.indices.push(cIdx, ringStart + s + 1, ringStart + s);
        else barkMesh.indices.push(cIdx, ringStart + s, ringStart + s + 1);
      }
    }

    // Broken branch stubs & mossy cushions perched along upper log ridge
    const stubCount = Math.max(1, Math.min(6, Math.round(params.detailCount)));
    for (let i = 0; i < stubCount; i++) {
      const t = 0.18 + (i / stubCount) * 0.65;
      const p = sampleCubicBezier(logCurve, t);
      const a = (i % 2 === 0 ? 1 : -1) * (0.4 + rng() * 0.6);
      const stubEnd: Vector3Tuple = [p[0] + (rng() - 0.5) * 0.25, p[1] + rad * (1.2 + rng() * 0.7), p[2] + Math.sin(a) * rad * 1.2];
      appendTube(barkMesh, [p, mixVectors(p, stubEnd, 0.35), mixVectors(p, stubEnd, 0.7), stubEnd], rad * 0.32, rad * 0.18, 4, 6, primary, secondary);
    }

    if (params.accentFactor > 0.15) {
      const patches = Math.max(3, Math.round(8 * params.accentFactor));
      for (let m = 0; m < patches; m++) {
        const t = 0.12 + (m / patches) * 0.76;
        const p = sampleCubicBezier(logCurve, t);
        const mStart = mossMesh.positions.length / 3;
        const mR = rad * (0.55 + rng() * 0.35);
        for (let lat = 0; lat <= 4; lat++) {
          const v = lat / 4;
          for (let lon = 0; lon <= 8; lon++) {
            const phi = (TAU * (lon % 8)) / 8;
            const px = p[0] + Math.cos(phi) * mR * 1.4 * Math.sin(v * Math.PI * 0.5);
            const py = p[1] + rad * 0.72 + Math.cos(v * Math.PI * 0.5) * rad * 0.22;
            const pz = p[2] + Math.sin(phi) * mR * 0.85 * Math.sin(v * Math.PI * 0.5);
            appendMeshVertex(mossMesh, [px, py, pz], [0, 1, 0], lon / 8, v, scaleVector(accent, 0.82 + 0.28 * (1 - v)), 0);
          }
        }
        appendQuadGridIndices(mossMesh, mStart, 4, 8);
      }
    }

    alignMeshesToGround([barkMesh, mossMesh]);
    return mossMesh.positions.length > 0 ? [barkMesh, mossMesh] : [barkMesh];
  }

  if (variant === 'stump') {
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const h = params.height;
    const baseR = params.width * 0.36;
    const topR = baseR * 0.68;
    const sides = recipe.lod === 0 ? 18 : 12;
    const rings = recipe.lod === 0 ? 8 : 5;
    const rootCount = Math.max(4, Math.min(9, Math.round(params.detailCount)));

    // Flared buttressed stump cylinder
    const start = barkMesh.positions.length / 3;
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const flare = Math.pow(1 - t, 2.2) * 0.55 * params.formFactor;
      const rad = baseR * (1 - t * 0.30) * (1 + flare);
      const y = t * h;
      for (let s = 0; s <= sides; s++) {
        const a = -(TAU * (s % sides)) / sides;
        const rootWave = 1 + Math.pow(1 - t, 1.5) * 0.34 * Math.max(0, Math.cos(a * rootCount));
        const px = Math.cos(a) * rad * rootWave;
        const pz = Math.sin(a) * rad * rootWave;
        const col = scaleVector(primary, 0.78 + 0.26 * t);
        appendMeshVertex(barkMesh, [px, y, pz], normalizeVector([Math.cos(a), 0.15, Math.sin(a)]), s / sides, t, col, 0);
      }
    }
    appendQuadGridIndices(barkMesh, start, rings, sides);

    // Cut wood top face with warm concentric heartwood rings
    const ringSteps = 4;
    const capStart = barkMesh.positions.length / 3;
    for (let r = 0; r <= ringSteps; r++) {
      const t = r / ringSteps;
      const ringTone = 0.76 + 0.24 * Math.sin(t * Math.PI * 5);
      const col = scaleVector(secondary, ringTone);
      for (let s = 0; s <= sides; s++) {
        const a = (TAU * (s % sides)) / sides;
        const px = Math.cos(a) * topR * t;
        const pz = Math.sin(a) * topR * t;
        appendMeshVertex(barkMesh, [px, h + 0.006 * (1 - t), pz], [0, 1, 0], 0.5 + 0.5 * t * Math.cos(a), 0.5 + 0.5 * t * Math.sin(a), col, 0);
      }
    }
    appendQuadGridIndices(barkMesh, capStart, ringSteps, sides);

    // Radiating surface roots gripping the ground
    for (let i = 0; i < rootCount; i++) {
      const a = (TAU * i) / rootCount + (rng() - 0.5) * 0.22;
      const reach = params.width * (0.48 + rng() * 0.22);
      const rootCurve: CubicBezierCurve = [
        [Math.cos(a) * baseR * 0.52, h * 0.42, Math.sin(a) * baseR * 0.52],
        [Math.cos(a) * reach * 0.48, h * 0.22, Math.sin(a) * reach * 0.48],
        [Math.cos(a) * reach * 0.80, 0.08, Math.sin(a) * reach * 0.80],
        [Math.cos(a) * reach, 0.02, Math.sin(a) * reach],
      ];
      appendTube(barkMesh, rootCurve, baseR * 0.28, baseR * 0.07, 6, 6, primary, scaleVector(primary, 0.78));
    }

    // Fresh green stump sprouts at base if accentFactor > 0.2
    if (params.accentFactor > 0.2) {
      const sprouts = Math.max(2, Math.round(6 * params.accentFactor));
      for (let s = 0; s < sprouts; s++) {
        const a = s * GOLDEN_ANGLE;
        appendFernFrond(foliageMesh, a, baseR * 1.15, h * 0.65, 0.45, scaleVector(accent, 0.72), accent, mixVectors(accent, [0.9, 1, 0.6], 0.25), recipe.lod);
      }
    }

    alignMeshesToGround([barkMesh, foliageMesh]);
    return foliageMesh.positions.length > 0 ? [barkMesh, foliageMesh] : [barkMesh];
  }

  if (variant === 'water-lily') {
    // Water-lily / Vitória-régia floating notched lily pads + sculpted multi-layered lotus blossom
    const padMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const lotusMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const padCount = Math.max(3, Math.min(12, Math.round(params.detailCount)));
    const segs = recipe.lod === 0 ? 18 : 12;

    for (let i = 0; i < padCount; i++) {
      const isHero = i === 0;
      const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.4;
      const dist = isHero ? 0 : params.width * (0.24 + rng() * 0.34);
      const padR = params.depth * (isHero ? 0.24 : 0.14 + rng() * 0.12);
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      const notchYaw = rng() * TAU;

      const cIdx = appendMeshVertex(padMesh, [cx, 0.015, cz], [0, 1, 0], 0.5, 0.5, secondary, 0);
      const rimStart = padMesh.positions.length / 3;
      for (let s = 0; s <= segs; s++) {
        const frac = s / segs;
        const ang = notchYaw + 0.16 + frac * (TAU - 0.32);
        const lipLift = 0.018 + 0.025 * params.formFactor;
        const px = cx + Math.cos(ang) * padR;
        const pz = cz + Math.sin(ang) * padR;
        appendMeshVertex(padMesh, [px, lipLift, pz], normalizeVector([-Math.cos(ang) * 0.12, 1, -Math.sin(ang) * 0.12]), 0.5 + 0.5 * Math.cos(ang), 0.5 + 0.5 * Math.sin(ang), primary, 0.08);
      }
      for (let s = 0; s < segs; s++) {
        padMesh.indices.push(cIdx, rimStart + s + 1, rimStart + s);
      }
    }

    if (params.accentFactor > 0.15) {
      const lotusScale = Math.max(0.11, params.height * 0.85);
      const layers = 3;
      const petalBright = mixVectors(accent, [1, 0.98, 0.98], 0.28);
      const petalDeep = scaleVector(accent, 0.72);
      const pRows = recipe.lod === 0 ? 4 : 2;
      const pCols = recipe.lod === 0 ? 2 : 1;
      for (let layer = 0; layer < layers; layer++) {
        const pCount = layer === 0 ? 6 : layer === 1 ? 8 : 10;
        const tilt = 0.30 + layer * 0.40;
        const len = lotusScale * (0.74 + layer * 0.22);
        const w = len * 0.56;
        for (let p = 0; p < pCount; p++) {
          const pa = (TAU * p) / pCount + layer * 0.35;
          const dir = normalizeVector([Math.cos(pa) * Math.sin(tilt), Math.cos(tilt), Math.sin(pa) * Math.sin(tilt)]);
          const side = normalizeVector(crossProduct(dir, [0, 1, 0]));
          const up = normalizeVector(crossProduct(side, dir));
          const start = lotusMesh.positions.length / 3;
          for (let r = 0; r <= pRows; r++) {
            const v = r / pRows;
            const basal = Math.min(1, 0.26 + 0.74 * Math.pow(Math.min(1, v / 0.42), 0.72));
            const apical = Math.pow(Math.max(0, 1 - v * v), 0.40);
            const pw = w * 0.5 * Math.max(0.03, basal * apical);
            const arch = 0.020 * Math.sin(Math.PI * v) - (layer === 2 ? 0.014 * v * v : 0);
            const col = mixVectors(petalDeep, petalBright, v);
            for (let c = 0; c <= pCols; c++) {
              const sVal = pCols === 1 ? (c === 0 ? -1 : 1) : (c / pCols - 0.5) * 2;
              const cup = 0.022 * sVal * sVal * Math.sin(Math.PI * v);
              const pt = addVectors(
                [0, 0.025, 0],
                addVectors(scaleVector(dir, len * v), addVectors(scaleVector(side, sVal * pw), scaleVector(up, arch + cup))),
              );
              appendMeshVertex(lotusMesh, pt, up, c / pCols, v, col, 0.15);
            }
          }
          appendQuadGridIndices(lotusMesh, start, pRows, pCols);
        }
      }

      // Golden central lotus seed receptacle & stamen crown
      const podStart = lotusMesh.positions.length / 3;
      const podR = lotusScale * 0.24;
      const podH = lotusScale * 0.28;
      const podBaseCol: Vector3Tuple = [0.82, 0.68, 0.16];
      const podTopCol: Vector3Tuple = [0.96, 0.84, 0.22];
      const podSides = recipe.lod === 0 ? 10 : 6;
      for (let row = 0; row <= 2; row++) {
        const t = row / 2;
        const r = podR * (0.55 + t * 0.45);
        const y = 0.025 + podH * t;
        const col = mixVectors(podBaseCol, podTopCol, t);
        for (let s = 0; s <= podSides; s++) {
          const a = (TAU * (s % podSides)) / podSides;
          appendMeshVertex(lotusMesh, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a), 0.35, Math.sin(a)], s / podSides, t, col, 0.10);
        }
      }
      appendQuadGridIndices(lotusMesh, podStart, 2, podSides);
      const capCenter = lotusMesh.positions.length / 3;
      appendMeshVertex(lotusMesh, [0, 0.025 + podH, 0], [0, 1, 0], 0.5, 0.5, podTopCol, 0.10);
      for (let s = 0; s < podSides; s++) {
        const ringIdx = podStart + 2 * (podSides + 1) + s;
        lotusMesh.indices.push(ringIdx, ringIdx + 1, capCenter);
      }
    }

    alignMeshesToGround([padMesh, lotusMesh]);
    return lotusMesh.positions.length > 0 ? [padMesh, lotusMesh] : [padMesh];
  }

  if (variant === 'vine') {
    // Climbing & trailing vine curtain with winding stems, heart-shaped ivy leaves, and optional blossoms
    const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
    const leafMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const bloomMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const strandCount = Math.max(3, Math.min(10, Math.round(params.detailCount * 0.55)));
    const leafRings = recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5;

    for (let s = 0; s < strandCount; s++) {
      const xBase = strandCount === 1 ? 0 : ((s / (strandCount - 1)) - 0.5) * params.width * 0.88;
      const sway = (rng() - 0.5) * params.width * 0.30 * params.irregularity;
      const zOut = (rng() - 0.5) * params.depth * 0.45;
      const vineCurve: CubicBezierCurve = [
        [xBase, 0, zOut * 0.3],
        [xBase + sway, params.height * 0.35, zOut + 0.08 * params.formFactor],
        [xBase - sway * 0.8, params.height * 0.72, -zOut * 0.5 + 0.12 * params.formFactor],
        [xBase + sway * 0.4, params.height * (0.85 + rng() * 0.18), zOut * 0.6],
      ];
      appendTube(stemMesh, vineCurve, 0.016, 0.006, 10, 5, secondary, scaleVector(secondary, 1.15), 0, 0, 0.35);

      for (let i = 1; i <= leafRings; i++) {
        const t = i / (leafRings + 1);
        const p = sampleCubicBezier(vineCurve, t);
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.7 + rng() * 1.1);
        const lDir = normalizeVector([Math.cos(yaw) * 0.75, -0.35 * params.formFactor + 0.15, Math.sin(yaw) * 0.75]);
        const lSide = normalizeVector(crossProduct(lDir, [0, 1, 0]));
        const lUp = normalizeVector(crossProduct(lSide, lDir));
        const lLen = 0.095 + rng() * 0.065;
        const lW = lLen * 0.76;
        const start = leafMesh.positions.length / 3;
        const colA = scaleVector(primary, 0.80 + rng() * 0.30);
        const colB = mixVectors(colA, [0.85, 0.96, 0.52], 0.18);
        for (let r = 0; r <= 2; r++) {
          const v = r / 2;
          const w = lW * 0.5 * Math.sin(Math.PI * clamp(v, 0.06, 0.94));
          for (let c = 0; c <= 1; c++) {
            const pt = addVectors(p, addVectors(scaleVector(lDir, lLen * v), scaleVector(lSide, (c - 0.5) * 2 * w)));
            appendMeshVertex(leafMesh, pt, lUp, c, v, mixVectors(colA, colB, v), t * 0.65);
          }
        }
        appendQuadGridIndices(leafMesh, start, 2, 1);

        if (params.accentFactor > 0.2 && rng() < params.accentFactor * 0.34) {
          // 5-petal cupped star/funnel climbing vine blossom oriented outward with golden stamen throat
          const bloomAxis = normalizeVector(addVectors(lDir, scaleVector(lUp, 0.45)));
          const bTanA = normalizeVector(crossProduct(bloomAxis, [0, 1, 0]));
          const bTanB = normalizeVector(crossProduct(bloomAxis, bTanA));
          const bCenter = addVectors(p, scaleVector(bloomAxis, 0.028));
          const br = 0.044 + rng() * 0.014;
          const petalTip = mixVectors(accent, [1, 0.98, 0.98], 0.30);
          const petalThroat = mixVectors(accent, [0.95, 0.80, 0.22], 0.32);
          const vRows = recipe.lod === 0 ? 3 : 2;
          for (let k = 0; k < 5; k++) {
            const ka = (TAU * k) / 5 + s * 0.6;
            const radial = addVectors(scaleVector(bTanA, Math.cos(ka)), scaleVector(bTanB, Math.sin(ka)));
            const pSide = addVectors(scaleVector(bTanA, -Math.sin(ka)), scaleVector(bTanB, Math.cos(ka)));
            const pDir = normalizeVector(addVectors(scaleVector(radial, 0.88), scaleVector(bloomAxis, 0.48)));
            const pUp = normalizeVector(crossProduct(pSide, pDir));
            const bStart = bloomMesh.positions.length / 3;
            for (let r = 0; r <= vRows; r++) {
              const v = r / vRows;
              const basal = Math.min(1, 0.24 + 0.76 * Math.pow(Math.min(1, v / 0.45), 0.7));
              const apical = Math.pow(Math.max(0, 1 - v * v), 0.42);
              const hw = br * 0.44 * Math.max(0.05, basal * apical);
              const col = mixVectors(petalThroat, petalTip, v);
              for (let c = 0; c <= 1; c++) {
                const pt = addVectors(
                  bCenter,
                  addVectors(scaleVector(pDir, br * v), addVectors(scaleVector(pSide, (c - 0.5) * 2 * hw), scaleVector(pUp, br * 0.14 * Math.sin(Math.PI * v)))),
                );
                appendMeshVertex(bloomMesh, pt, pUp, c, v, col, t * 0.65);
              }
            }
            appendQuadGridIndices(bloomMesh, bStart, vRows, 1);
          }
          // Tiny golden center pistil/anther bud
          const gStart = bloomMesh.positions.length / 3;
          const gCol: Vector3Tuple = [0.96, 0.82, 0.18];
          const gR = br * 0.16;
          for (let r = 0; r <= 1; r++) {
            const hOff = r * gR * 1.1;
            const rad = r === 0 ? gR : gR * 0.35;
            for (let c = 0; c <= 4; c++) {
              const ca = (TAU * (c % 4)) / 4;
              const radial = addVectors(scaleVector(bTanA, Math.cos(ca)), scaleVector(bTanB, Math.sin(ca)));
              const pt = addVectors(addVectors(bCenter, scaleVector(bloomAxis, hOff)), scaleVector(radial, rad));
              appendMeshVertex(bloomMesh, pt, bloomAxis, c / 4, r, gCol, t * 0.65);
            }
          }
          appendQuadGridIndices(bloomMesh, gStart, 1, 4);
        }
      }
    }

    alignMeshesToGround([stemMesh, leafMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [stemMesh, leafMesh, bloomMesh] : [stemMesh, leafMesh];
  }

  if (variant === 'fallen-branch') {
    // Weathered bifurcated woodland branch resting horizontally with organic forks & twigs
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const len = params.width;
    const baseR = clamp(params.height * 0.24, 0.025, 0.12);
    const mainCurve: CubicBezierCurve = [
      [-len * 0.5, baseR, -0.06 * params.irregularity],
      [-len * 0.15, baseR * 1.4 + params.formFactor * 0.12, 0.14 * params.irregularity],
      [len * 0.18, baseR * 1.1, -0.12 * params.irregularity],
      [len * 0.5, baseR * 0.45, 0.08 * params.irregularity],
    ];
    appendTube(barkMesh, mainCurve, baseR, baseR * 0.28, recipe.lod === 0 ? 12 : 7, 8, primary, scaleVector(primary, 0.86), 0.06 * params.irregularity, 6);

    const forks = Math.max(2, Math.min(8, Math.round(params.detailCount)));
    for (let i = 0; i < forks; i++) {
      const t = 0.22 + (i / forks) * 0.62;
      const p0 = sampleCubicBezier(mainCurve, t);
      const side = i % 2 === 0 ? 1 : -1;
      const fLen = len * (0.20 + rng() * 0.22);
      const pEnd: Vector3Tuple = [
        p0[0] + fLen * (0.55 + rng() * 0.3),
        Math.max(0.02, p0[1] + (rng() - 0.25) * params.height * 0.7),
        p0[2] + side * fLen * (0.55 + rng() * 0.35),
      ];
      appendTube(barkMesh, [p0, mixVectors(p0, pEnd, 0.35), mixVectors(p0, pEnd, 0.7), pEnd], baseR * (0.55 - t * 0.25), baseR * 0.12, 6, 5, primary, secondary);
    }

    if (params.accentFactor > 0.2) {
      const patches = Math.max(2, Math.round(6 * params.accentFactor));
      for (let m = 0; m < patches; m++) {
        const t = 0.18 + (m / patches) * 0.64;
        const p = sampleCubicBezier(mainCurve, t);
        const mStart = mossMesh.positions.length / 3;
        const mR = baseR * (0.75 + rng() * 0.45);
        for (let lat = 0; lat <= 3; lat++) {
          const v = lat / 3;
          for (let lon = 0; lon <= 6; lon++) {
            const phi = (TAU * (lon % 6)) / 6;
            const px = p[0] + Math.cos(phi) * mR * 1.3 * Math.sin(v * Math.PI * 0.5);
            const py = p[1] + baseR * 0.62 + Math.cos(v * Math.PI * 0.5) * baseR * 0.42;
            const pz = p[2] + Math.sin(phi) * mR * 0.9 * Math.sin(v * Math.PI * 0.5);
            appendMeshVertex(mossMesh, [px, py, pz], [0, 1, 0], lon / 6, v, scaleVector(accent, 0.80 + 0.28 * (1 - v)), 0);
          }
        }
        appendQuadGridIndices(mossMesh, mStart, 3, 6);
      }
    }

    alignMeshesToGround([barkMesh, mossMesh]);
    return mossMesh.positions.length > 0 ? [barkMesh, mossMesh] : [barkMesh];
  }

  // Leaf-litter: scattered woodland carpet of curled 3D fallen leaves and arching twigs
  const litterMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const twigMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const leafCount = Math.max(18, Math.round(params.detailCount * (recipe.lod === 0 ? 4 : recipe.lod === 1 ? 2.5 : 1.5)));
  const maxR = params.width * 0.5;

  for (let i = 0; i < leafCount; i++) {
    const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.4;
    const r = Math.sqrt((i + 0.5) / leafCount) * maxR;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const yaw = rng() * TAU;
    const dir = normalizeVector([Math.cos(yaw), (rng() - 0.35) * 0.24 * params.formFactor, Math.sin(yaw)]);
    const side = normalizeVector(crossProduct(dir, [0, 1, 0]));
    const up = normalizeVector(crossProduct(side, dir));
    const len = 0.095 + rng() * 0.085;
    const wid = len * (0.54 + rng() * 0.28);
    const moundFalloff = Math.pow(Math.max(0, 1 - r / Math.max(0.01, maxR)), 1.4);
    const layerY = 0.008 + moundFalloff * params.height * 0.58 + (i % 5) * 0.006;
    const baseCol = i % 3 === 0 ? primary : i % 3 === 1 ? accent : mixVectors(primary, secondary, 0.5);
    const col = scaleVector(baseCol, 0.80 + rng() * 0.32);
    const start = litterMesh.positions.length / 3;
    for (let row = 0; row <= 2; row++) {
      const v = row / 2;
      const w = wid * 0.5 * Math.sin(Math.PI * clamp(v, 0.08, 0.92));
      const curl = Math.pow(v - 0.5, 2) * 0.055 * params.formFactor;
      for (let c = 0; c <= 1; c++) {
        const pt = addVectors([cx, layerY + curl, cz], addVectors(scaleVector(dir, len * (v - 0.5)), scaleVector(side, (c - 0.5) * 2 * w)));
        appendMeshVertex(litterMesh, pt, up, c, v, col, 0.12);
      }
    }
    appendQuadGridIndices(litterMesh, start, 2, 1);
  }

  // Scattered arching woodland twigs across the leaf pile
  const twigCount = Math.max(2, Math.round(4 * params.accentFactor));
  for (let t = 0; t < twigCount; t++) {
    const ang = rng() * TAU;
    const dist = rng() * maxR * 0.58;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    const tyaw = rng() * TAU;
    const tlen = 0.24 + rng() * 0.26;
    const p0: Vector3Tuple = [cx - Math.cos(tyaw) * tlen * 0.5, 0.015, cz - Math.sin(tyaw) * tlen * 0.5];
    const pMid: Vector3Tuple = [cx, 0.045 + rng() * 0.035, cz];
    const p1: Vector3Tuple = [cx + Math.cos(tyaw) * tlen * 0.5, 0.025 + rng() * 0.03, cz + Math.sin(tyaw) * tlen * 0.5];
    appendTube(twigMesh, [p0, mixVectors(p0, pMid, 0.6), mixVectors(pMid, p1, 0.6), p1], 0.011, 0.006, 4, 4, secondary, scaleVector(secondary, 0.8));
  }

  alignMeshesToGround([litterMesh, twigMesh]);
  return twigMesh.positions.length > 0 ? [litterMesh, twigMesh] : [litterMesh];
}
