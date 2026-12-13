import {
  appendCappedBezierTube,
  appendClosedPole,
  appendCompoundPinnateLeaf,
  appendHighResBotanicalLeaf,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  recomputeSmoothGridNormals,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  subtractVectors,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { appendPinecone } from './wild-flora-wood';

export type CactusSpecies = 'saguaro' | 'prickly-pear' | 'barrel' | 'organ-pipe' | 'agave-succulent';
export type WaterLilySpecies = 'victoria' | 'lotus' | 'nymphaea';
export type VineSpecies = 'ivy' | 'wisteria' | 'bougainvillea' | 'monstera-philodendron' | 'morning-glory';
export type LeafLitterSpecies = 'autumn-mix' | 'maple-palmate' | 'oak-acorns' | 'tropical-fronds' | 'pine-needles';

// ============================================================================
// 1. CACTUS & SUCCULENTS (5 DISTINCT DESERT SPECIES)
// ============================================================================

/** Ribbed hemispherical cactus dome cap closing columns and arms seamlessly. */
function appendCactusDomeCap(
  bodyMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  axis: ReadonlyVector3Tuple,
  radius: number,
  ribCount: number,
  ribDepth: number,
  ribSides: number,
  color: ReadonlyVector3Tuple,
  apexWoolColor?: ReadonlyVector3Tuple,
): void {
  const up = normalizeVector(axis);
  const { right, up: bitangent } = createOrthonormalBasis(up);
  const startV = bodyMesh.positions.length / 3;
  const startI = bodyMesh.indices.length;
  const rings = 6;
  const woolCol: ReadonlyVector3Tuple = apexWoolColor ?? [0.88, 0.84, 0.70];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const rad = radius * Math.cos(v * Math.PI * 0.5);
    const lift = radius * 0.74 * Math.sin(v * Math.PI * 0.5);
    for (let s = 0; s <= ribSides; s++) {
      const a = (TAU * (s % ribSides)) / ribSides;
      const rib = 1 + ribDepth * (1 - v * 0.88) * Math.cos(a * ribCount);
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(bitangent, Math.sin(a)));
      const pos = addVectors(addVectors(center, scaleVector(up, lift)), scaleVector(radial, rad * rib));
      const shade = 0.84 + 0.18 * (0.5 + 0.5 * Math.cos(a * ribCount));
      const baseCol = scaleVector(color, shade);
      const finalCol = v > 0.72 ? mixVectors(baseCol, woolCol, ((v - 0.72) / 0.28) * 0.55) : baseCol;
      appendMeshVertex(
        bodyMesh,
        pos,
        normalizeVector(addVectors(radial, scaleVector(up, v + 0.28))),
        s / ribSides,
        v,
        finalCol,
        0,
      );
    }
  }
  appendQuadGridIndices(bodyMesh, startV, rings, ribSides);
  recomputeSmoothGridNormals(bodyMesh, startV, startI, rings, ribSides, {
    weldPeriodicColumn: true,
    northPoleNormal: up,
  });
}

/**
 * Raised pale felted woolly cactus areole cushion + radiating 5- or 6-ray spine halo.
 * Gives unmistakable botanical rim-lit desert silhouettes across Saguaro, Barrel, Prickly Pear & Organ Pipe.
 */
function appendSpineAreole(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  outNormal: ReadonlyVector3Tuple,
  spineLen: number,
  spineColor: ReadonlyVector3Tuple,
  rayCount = 5,
): void {
  const n = normalizeVector(outNormal);
  const { right, up } = createOrthonormalBasis(n);
  const woolCol = mixVectors(spineColor, [0.94, 0.90, 0.78], 0.58);
  const tipCol = mixVectors(spineColor, [0.98, 0.95, 0.84], 0.35);
  const baseDark = scaleVector(spineColor, 0.72);

  // Raised felted cushion pad seated onto the rib crest
  const padR = Math.max(0.0038, spineLen * 0.16);
  const padH = padR * 0.72;
  appendClosedPole(mesh, {
    start: addVectors(origin, scaleVector(n, -padH * 0.35)),
    end: addVectors(origin, scaleVector(n, padH * 0.85)),
    radiusStart: padR,
    radiusEnd: padR * 0.62,
    sides: 5,
    segments: 1,
    colorStart: scaleVector(woolCol, 0.88),
    colorEnd: woolCol,
    capStart: false,
    capEnd: true,
  });

  // Central prominent spine pointing almost straight out
  const spineBase = addVectors(origin, scaleVector(n, padH * 0.45));
  appendClosedPole(mesh, {
    start: spineBase,
    end: addVectors(spineBase, scaleVector(n, spineLen * 1.12)),
    radiusStart: Math.max(0.0022, spineLen * 0.056),
    radiusEnd: 0.0007,
    sides: 3,
    segments: 1,
    colorStart: baseDark,
    colorEnd: tipCol,
    capStart: false,
    capEnd: true,
  });

  // Radial spreading spine halo catching grazing studio light
  const radials = clamp(rayCount, 3, 6);
  for (let i = 0; i < radials; i++) {
    const a = (TAU * i) / radials + 0.35;
    const radialDir = normalizeVector(
      addVectors(
        scaleVector(n, 0.62),
        addVectors(scaleVector(right, Math.cos(a) * 0.78), scaleVector(up, Math.sin(a) * 0.78)),
      ),
    );
    const len = spineLen * (i % 2 === 0 ? 0.92 : 0.76);
    appendClosedPole(mesh, {
      start: spineBase,
      end: addVectors(spineBase, scaleVector(radialDir, len)),
      radiusStart: Math.max(0.0017, len * 0.046),
      radiusEnd: 0.0006,
      sides: 3,
      segments: 1,
      colorStart: spineColor,
      colorEnd: tipCol,
      capStart: false,
      capEnd: true,
    });
  }
}

/** Watertight flat fleshy obovate Opuntia cladode pad (with woody corking option & dimpled skin + rim & face areoles). */
function appendCladodePad(
  bodyMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  axisDir: ReadonlyVector3Tuple,
  faceNormalHint: ReadonlyVector3Tuple,
  padHeight: number,
  padWidth: number,
  padThickness: number,
  baseCol: ReadonlyVector3Tuple,
  tipCol: ReadonlyVector3Tuple,
  spineCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  corkedBase = false,
): { center: Vector3Tuple; up: Vector3Tuple; right: Vector3Tuple; front: Vector3Tuple } {
  const up = normalizeVector(axisDir);
  const proj = subtractVectors(faceNormalHint, scaleVector(up, dotProduct(faceNormalHint, up)));
  const front = Math.hypot(proj[0], proj[1], proj[2]) > 1e-4 ? normalizeVector(proj) : createOrthonormalBasis(up).right;
  const right = normalizeVector(crossProduct(up, front));
  const center = addVectors(basePos, scaleVector(up, padHeight * 0.44));
  const corkCol: Vector3Tuple = [0.34, 0.27, 0.18];

  const rings = lod === 0 ? 18 : 10;
  const sides = lod === 0 ? 28 : 14;
  const startV = bodyMesh.positions.length / 3;
  const startI = bodyMesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const rawT = row / rings;
    const t = 0.5 - 0.5 * Math.cos(rawT * Math.PI);
    const isPole = row === 0 || row === rings;
    const widthProfile =
      Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.56) * lerp(0.64, 1.08, Math.sin(t * Math.PI * 0.68));
    const thickProfile = Math.pow(Math.sin(t * Math.PI), 0.66) * lerp(1.18, 0.72, t);
    const y = (t - 0.5) * padHeight;

    for (let col = 0; col <= sides; col++) {
      const u = col / sides;
      const a = u * TAU;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      // Subtle fleshy quilted dimples around areole sites
      const dimple = 1 + 0.045 * Math.sin(a * 6) * Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI);
      const rx = isPole ? 0 : padWidth * 0.5 * widthProfile * cosA;
      const rz = isPole ? 0 : padThickness * 0.5 * thickProfile * sinA * dimple;
      const pos = addVectors(
        center,
        addVectors(scaleVector(up, y), addVectors(scaleVector(right, rx), scaleVector(front, rz))),
      );
      const n = isPole
        ? scaleVector(up, row === 0 ? -1 : 1)
        : normalizeVector(addVectors(scaleVector(right, cosA * 0.5), scaleVector(front, sinA)));
      let colMix = mixVectors(baseCol, tipCol, clamp(0.16 + t * 0.74, 0, 1));
      if (corkedBase && t < 0.24) {
        colMix = mixVectors(corkCol, colMix, t / 0.24);
      }
      // Subtle sun-blushed reddish rim edge
      const rimFactor = Math.pow(Math.abs(cosA), 4) * Math.sin(t * Math.PI);
      colMix = mixVectors(colMix, [0.46, 0.30, 0.20], rimFactor * 0.14);
      appendMeshVertex(bodyMesh, pos, n, u, rawT, colMix, 0.04 * t);
    }
  }

  const pMidRow = startV + Math.floor(rings / 2) * (sides + 1);
  const q0: Vector3Tuple = [bodyMesh.positions[pMidRow * 3]!, bodyMesh.positions[pMidRow * 3 + 1]!, bodyMesh.positions[pMidRow * 3 + 2]!];
  const q1: Vector3Tuple = [bodyMesh.positions[(pMidRow + 1) * 3]!, bodyMesh.positions[(pMidRow + 1) * 3 + 1]!, bodyMesh.positions[(pMidRow + 1) * 3 + 2]!];
  const qUp: Vector3Tuple = [bodyMesh.positions[(pMidRow + sides + 1) * 3]!, bodyMesh.positions[(pMidRow + sides + 1) * 3 + 1]!, bodyMesh.positions[(pMidRow + sides + 1) * 3 + 2]!];
  const triN = crossProduct(subtractVectors(qUp, q0), subtractVectors(q1, q0));
  const radial0 = subtractVectors(q0, center);
  const flip = dotProduct(triN, radial0) < 0;

  for (let row = 0; row < rings; row++) {
    for (let col = 0; col < sides; col++) {
      const idx = startV + row * (sides + 1) + col;
      const next = idx + sides + 1;
      if (flip) {
        bodyMesh.indices.push(idx, idx + 1, next, idx + 1, next + 1, next);
      } else {
        bodyMesh.indices.push(idx, next, idx + 1, idx + 1, next, next + 1);
      }
    }
  }
  recomputeSmoothGridNormals(bodyMesh, startV, startI, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: scaleVector(up, -1),
    northPoleNormal: up,
  });

  // Diagonal diamond-grid felted spine areoles on both broad faces + rim areoles at LOD 0
  if (lod === 0) {
    const faceGrid: readonly (readonly [number, number])[] = [
      [-0.44, 0.02],
      [0.44, 0.02],
      [0, -0.14],
      [-0.26, 0.22],
      [0.26, 0.22],
      [0, 0.14],
      [-0.30, -0.24],
      [0.30, -0.24],
      [0, 0.34],
    ];
    for (const [fx, fy] of faceGrid) {
      for (const side of [-1, 1] as const) {
        const sPos = addVectors(
          center,
          addVectors(
            scaleVector(right, fx * padWidth * 0.5),
            addVectors(scaleVector(up, fy * padHeight * 0.72), scaleVector(front, side * padThickness * 0.43)),
          ),
        );
        appendSpineAreole(bodyMesh, sPos, scaleVector(front, side), padWidth * 0.092, spineCol, 4);
      }
    }
    // Rim areole tufts along left/right pad margins
    for (const side of [-1, 1] as const) {
      for (const ry of [-0.14, 0.10, 0.30]) {
        const rPos = addVectors(
          center,
          addVectors(scaleVector(right, side * padWidth * 0.48), scaleVector(up, ry * padHeight * 0.78)),
        );
        appendSpineAreole(bodyMesh, rPos, normalizeVector(addVectors(scaleVector(right, side), scaleVector(up, ry * 0.6))), padWidth * 0.095, spineCol, 4);
      }
    }
  }

  return { center, up, right, front };
}

/** True 3D thick fleshy channeled Agave/Succulent leaf (triangular-keeled cross-section + 3D hooked marginal teeth + dark terminal spine). */
function appendThickAgaveLeaf(
  bodyMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  length: number,
  baseWidth: number,
  thickness: number,
  arch: number,
  droop: number,
  baseCol: ReadonlyVector3Tuple,
  tipCol: ReadonlyVector3Tuple,
  spineCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const fwd = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(worldUp, fwd));
  const up = normalizeVector(crossProduct(fwd, right));

  const rows = lod === 0 ? 14 : 7;
  // 8 cross-section points around a thick succulent crescent (concave top channel, thick keeled bottom)
  const crossPts: readonly (readonly [x: number, y: number])[] = [
    [1.0, 0.24],
    [0.52, -0.02],
    [0.0, -0.12],
    [-0.52, -0.02],
    [-1.0, 0.24],
    [-0.58, -0.60],
    [0.0, -1.0],
    [0.58, -0.60],
  ];
  const sides = crossPts.length;
  const startV = bodyMesh.positions.length / 3;
  const startI = bodyMesh.indices.length;

  let tipPos: Vector3Tuple = [origin[0], origin[1], origin[2]];
  let tipDir: Vector3Tuple = [fwd[0], fwd[1], fwd[2]];
  const leftMarginPts: Vector3Tuple[] = [];
  const rightMarginPts: Vector3Tuple[] = [];
  const rowTangents: Vector3Tuple[] = [];

  let prevSpine = origin;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const along = length * t;
    const archY = length * (arch * Math.sin(t * Math.PI * 0.85) - droop * t * t);
    const wEnv =
      t < 0.99
        ? Math.max(0.03, (0.74 + 0.34 * Math.sin(Math.pow(t, 0.65) * Math.PI)) * Math.pow(1 - t, 0.56))
        : 0.008;
    const thEnv = Math.max(0.04, (1 - t * 0.88) * (1 + 0.24 * (1 - t)));
    const halfW = baseWidth * 0.5 * wEnv;
    const thick = thickness * thEnv;
    const spineCenter = addVectors(origin, addVectors(scaleVector(fwd, along), scaleVector(up, archY)));
    const segTan = r > 0 ? normalizeVector(subtractVectors(spineCenter, prevSpine)) : fwd;
    rowTangents.push(segTan);
    prevSpine = spineCenter;
    if (r === rows - 1) tipDir = subtractVectors(spineCenter, tipPos);
    tipPos = spineCenter;

    rightMarginPts.push(
      addVectors(spineCenter, addVectors(scaleVector(right, halfW), scaleVector(up, 0.24 * thick))),
    );
    leftMarginPts.push(
      addVectors(spineCenter, addVectors(scaleVector(right, -halfW), scaleVector(up, 0.24 * thick))),
    );

    for (let c = 0; c <= sides; c++) {
      const pt = crossPts[c % sides]!;
      const pos = addVectors(
        spineCenter,
        addVectors(scaleVector(right, pt[0] * halfW), scaleVector(up, pt[1] * thick)),
      );
      const isMargin = c % sides === 0 || c % sides === 4;
      const isKeel = c % sides === 6;
      const baseTone = mixVectors(baseCol, tipCol, Math.pow(t, 0.76));
      let finalCol = isMargin ? mixVectors(baseTone, spineCol, 0.38) : baseTone;
      if (isKeel) finalCol = scaleVector(finalCol, 0.86);
      const initN = normalizeVector(addVectors(scaleVector(right, pt[0]), scaleVector(up, pt[1])));
      appendMeshVertex(bodyMesh, pos, initN, c / sides, t, finalCol, 0.08 * t);
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < sides; col++) {
      const idx = startV + row * (sides + 1) + col;
      const next = idx + sides + 1;
      bodyMesh.indices.push(idx, idx + 1, next, idx + 1, next + 1, next);
    }
  }
  recomputeSmoothGridNormals(bodyMesh, startV, startI, rows, sides, { weldPeriodicColumn: true });

  // 3D hooked mahogany marginal spine teeth marching along both sharp leaf edges at LOD 0!
  const toothColBase = scaleVector(spineCol, 0.56);
  const toothColTip = scaleVector(spineCol, 0.24);
  if (lod === 0) {
    for (let r = 3; r <= rows - 3; r += 2) {
      const tan = rowTangents[r] ?? fwd;
      const toothLen = Math.max(0.011, baseWidth * 0.14 * (1 - (r / rows) * 0.38));
      for (const side of [-1, 1] as const) {
        const anchor = side > 0 ? rightMarginPts[r]! : leftMarginPts[r]!;
        const toothDir = normalizeVector(
          addVectors(scaleVector(right, side * 0.86), addVectors(scaleVector(tan, 0.42), scaleVector(up, 0.16))),
        );
        appendClosedPole(bodyMesh, {
          start: addVectors(anchor, scaleVector(right, -side * 0.003)),
          end: addVectors(anchor, scaleVector(toothDir, toothLen)),
          radiusStart: Math.max(0.0026, toothLen * 0.22),
          radiusEnd: 0.0007,
          sides: 4,
          segments: 1,
          colorStart: toothColBase,
          colorEnd: toothColTip,
          capStart: false,
          capEnd: true,
        });
      }
    }
  }

  // Sharp dark terminal mahogany agave spine at the leaf apex
  const normTip = normalizeVector(tipDir);
  appendClosedPole(bodyMesh, {
    start: addVectors(tipPos, scaleVector(normTip, -0.008)),
    end: addVectors(tipPos, scaleVector(normTip, Math.max(0.028, length * 0.105))),
    radiusStart: Math.max(0.0045, thickness * 0.15),
    radiusEnd: 0.001,
    sides: 5,
    segments: 1,
    colorStart: toothColBase,
    colorEnd: toothColTip,
    capStart: false,
    capEnd: true,
  });
}

export function generateCactusBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const species = (params.subType as CactusSpecies | undefined) ?? 'saguaro';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-cactus-${species}`));

  const bodyMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const bloomMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const spineCol = mixVectors(accent, [0.94, 0.88, 0.68], 0.65);

  const appendDesertBlossom = (tipPos: Vector3Tuple, tiltDir: Vector3Tuple, bloomScale: number) => {
    const n = normalizeVector(tiltDir);
    const origin = addVectors(tipPos, scaleVector(n, bloomScale * 0.14));
    // Outer fuller whorl of waxy desert petals + inner bright cupped ring
    appendSculptedStarFlower(bloomMesh, bodyMesh, {
      center: origin,
      normal: n,
      radius: bloomScale * 1.0,
      petalCount: recipe.lod === 0 ? 12 : 7,
      petalColorBase: mixVectors(accent, [0.96, 0.84, 0.52], 0.22),
      petalColorTip: mixVectors(accent, [1.0, 0.98, 0.94], 0.48),
      centerColor: [0.96, 0.78, 0.14],
      sepalColor: primary,
      reflex: -0.06,
      cup: 0.28,
      wind: 0.06,
      rows: recipe.lod === 0 ? 5 : 3,
      cols: recipe.lod === 0 ? 4 : 2,
    });
    if (recipe.lod === 0) {
      appendSculptedStarFlower(bloomMesh, bodyMesh, {
        center: addVectors(origin, scaleVector(n, bloomScale * 0.06)),
        normal: n,
        radius: bloomScale * 0.62,
        petalCount: 8,
        petalColorBase: [0.98, 0.84, 0.24],
        petalColorTip: mixVectors(accent, [1.0, 0.99, 0.92], 0.62),
        centerColor: [0.92, 0.68, 0.08],
        sepalColor: primary,
        reflex: 0.04,
        cup: 0.42,
        wind: 0.06,
        rows: 4,
        cols: 3,
      });
    }
  };

  if (species === 'prickly-pear') {
    const padScale = clamp(Math.min(params.width, params.height * 0.82) * 0.41, 0.18, 0.52);
    const padT = padScale * 0.22;
    const baseYaw = rng() * TAU;
    const basePad = appendCladodePad(
      bodyMesh,
      [0, 0, 0],
      [0.04 * (rng() - 0.5), 1, 0.04 * (rng() - 0.5)],
      [Math.cos(baseYaw), 0, Math.sin(baseYaw)],
      padScale * 1.26,
      padScale * 0.90,
      padT * 1.32,
      scaleVector(secondary, 0.90),
      primary,
      spineCol,
      recipe.lod,
      true,
    );

    const tier1Count = clamp(Math.round(params.detailCount), 2, 4);
    const rimAnchor = (
      pad: { center: Vector3Tuple; up: Vector3Tuple; right: Vector3Tuple; front: Vector3Tuple },
      h: number,
      w: number,
      sideFrac: number,
    ): Vector3Tuple =>
      addVectors(
        pad.center,
        addVectors(
          scaleVector(pad.up, h * (0.34 - Math.abs(sideFrac) * 0.14)),
          scaleVector(pad.right, sideFrac * w * 0.34),
        ),
      );

    for (let i = 0; i < tier1Count; i++) {
      const sideFrac = tier1Count === 1 ? 0 : lerp(-0.82, 0.82, i / (tier1Count - 1));
      const attach1 = rimAnchor(basePad, padScale * 1.26, padScale * 0.90, sideFrac);
      const twist1 = (rng() - 0.5) * 0.85;
      const dir1 = normalizeVector(
        addVectors(
          scaleVector(basePad.up, 0.82),
          addVectors(scaleVector(basePad.right, sideFrac * 0.62), scaleVector(basePad.front, Math.sin(twist1) * 0.28)),
        ),
      );
      const face1 = normalizeVector(addVectors(scaleVector(basePad.front, Math.cos(twist1)), scaleVector(basePad.right, Math.sin(twist1))));
      const p1H = padScale * (0.96 + rng() * 0.18);
      const p1W = p1H * 0.78;
      const pad1 = appendCladodePad(bodyMesh, attach1, dir1, face1, p1H, p1W, padT, secondary, primary, spineCol, recipe.lod);

      const subCount = i % 2 === 0 ? 2 : 1;
      for (let j = 0; j < subCount; j++) {
        const sf2 = subCount === 1 ? (rng() - 0.5) * 0.5 : j === 0 ? -0.62 : 0.62;
        const attach2 = rimAnchor(pad1, p1H, p1W, sf2);
        const twist2 = (rng() - 0.5) * 1.1;
        const dir2 = normalizeVector(
          addVectors(
            scaleVector(pad1.up, 0.86),
            addVectors(scaleVector(pad1.right, sf2 * 0.58), scaleVector(pad1.front, Math.sin(twist2) * 0.32)),
          ),
        );
        const face2 = normalizeVector(addVectors(scaleVector(pad1.front, Math.cos(twist2)), scaleVector(pad1.right, Math.sin(twist2))));
        const p2H = padScale * (0.76 + rng() * 0.18);
        const p2W = p2H * 0.78;
        const pad2 = appendCladodePad(bodyMesh, attach2, dir2, face2, p2H, p2W, padT * 0.86, secondary, primary, spineCol, recipe.lod);

        if (params.accentFactor > 0.2) {
          const crownPos = addVectors(pad2.center, scaleVector(pad2.up, p2H * 0.46));
          if ((i + j) % 2 === 0) {
            appendDesertBlossom(crownPos, pad2.up, padScale * 0.30);
          } else {
            const tunaCol = mixVectors(accent, [0.78, 0.12, 0.24], 0.48);
            appendSeamlessLatheSolid(bloomMesh, {
              center: addVectors(crownPos, scaleVector(pad2.up, padScale * 0.11)),
              axis: pad2.up,
              height: padScale * 0.25,
              rings: 8,
              sides: 12,
              radiusFn: t => padScale * 0.088 * Math.pow(Math.sin(t * Math.PI), 0.64) * lerp(0.72, 1.10, t),
              colorFn: t => mixVectors(scaleVector(primary, 0.88), tunaCol, clamp(t * 1.25, 0, 1)),
              topCavityDepth: padScale * 0.032,
            });
          }
        }
      }
    }

    alignMeshesToGround([bodyMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
  }

  if (species === 'barrel') {
    // Golden Barrel Cactus (Echinocactus grusonii) with 20 deep razor-pleated ribs, woolly golden apex & interlocking spine halos
    const barrelR = clamp(Math.min(params.width, params.depth) * 0.36, 0.18, 0.56);
    const barrelH = clamp(params.height * 0.52, barrelR * 1.45, barrelR * 2.1);
    const ribCount = 20;
    const sides = recipe.lod === 0 ? 60 : 32;
    const rings = recipe.lod === 0 ? 18 : 10;

    appendSeamlessLatheSolid(bodyMesh, {
      center: [0, barrelH * 0.46, 0],
      axis: [0, 1, 0],
      height: barrelH,
      rings,
      sides,
      radiusFn: (t, a) => {
        const globe = Math.pow(Math.sin(t * Math.PI), 0.64);
        const rib = 1 + 0.16 * Math.sin(t * Math.PI) * Math.pow(0.5 + 0.5 * Math.cos(a * ribCount), 1.45);
        return barrelR * globe * rib;
      },
      colorFn: (t, a) => {
        const crest = 0.5 + 0.5 * Math.cos(a * ribCount);
        const base = mixVectors(scaleVector(secondary, 0.76), primary, 0.24 + 0.70 * crest);
        return t > 0.90 ? mixVectors(base, [0.88, 0.78, 0.42], (t - 0.90) / 0.10) : base;
      },
      topCavityDepth: barrelH * 0.06,
    });

    // Sculpted woolly golden apical crown cushion (compact & warm amber-gold)
    appendSeamlessLatheSolid(bodyMesh, {
      center: [0, barrelH * 0.915, 0],
      axis: [0, 1, 0],
      height: barrelH * 0.095,
      rings: 5,
      sides: recipe.lod === 0 ? 18 : 10,
      radiusFn: (t, a) => barrelR * 0.23 * Math.pow(Math.sin(t * Math.PI), 0.58) * (1 + 0.10 * Math.cos(a * 9)),
      colorFn: t => mixVectors([0.76, 0.65, 0.30], [0.92, 0.84, 0.52], t),
    });

    // Interlocking golden spine halos down all 20 rib crests
    const goldSpine = mixVectors(accent, [0.98, 0.86, 0.38], 0.58);
    if (recipe.lod === 0) {
      for (let rib = 0; rib < ribCount; rib++) {
        const a = (TAU * rib) / ribCount;
        for (let row = 2; row <= 7; row++) {
          const t = row / 8.5;
          const globe = Math.pow(Math.sin(t * Math.PI), 0.64);
          const rr = barrelR * globe * (1 + 0.155 * Math.sin(t * Math.PI));
          const py = barrelH * 0.46 + (t - 0.5) * barrelH;
          appendSpineAreole(
            bodyMesh,
            [Math.cos(a) * rr, py, Math.sin(a) * rr],
            [Math.cos(a), (t - 0.45) * 0.68, Math.sin(a)],
            barrelR * 0.155,
            goldSpine,
            6,
          );
        }
      }
    }

    if (params.accentFactor > 0.2) {
      const crownCount = recipe.lod === 0 ? 8 : 4;
      for (let k = 0; k < crownCount; k++) {
        const a = (TAU * k) / crownCount + 0.25;
        const cr = barrelR * 0.34;
        appendDesertBlossom(
          [Math.cos(a) * cr, barrelH * 0.90, Math.sin(a) * cr],
          [Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35],
          barrelR * 0.25,
        );
      }
    }

    const pupCount = clamp(Math.round(params.detailCount), 0, 5);
    for (let p = 0; p < pupCount; p++) {
      const pa = p * GOLDEN_ANGLE + 0.5;
      const pupR = barrelR * (0.28 + rng() * 0.14);
      const dist = barrelR * 1.08 + pupR * 0.84;
      const pupCenter: Vector3Tuple = [Math.cos(pa) * dist, pupR * 0.84, Math.sin(pa) * dist];
      appendSeamlessLatheSolid(bodyMesh, {
        center: pupCenter,
        axis: normalizeVector([Math.cos(pa) * 0.14, 1, Math.sin(pa) * 0.14]),
        height: pupR * 1.72,
        rings: recipe.lod === 0 ? 10 : 6,
        sides: recipe.lod === 0 ? 28 : 14,
        radiusFn: (t, a) => pupR * Math.pow(Math.sin(t * Math.PI), 0.66) * (1 + 0.13 * Math.sin(t * Math.PI) * Math.cos(a * 14)),
        colorFn: (t, a) => {
          const base = mixVectors(scaleVector(secondary, 0.82), primary, 0.30 + 0.62 * (0.5 + 0.5 * Math.cos(a * 14)));
          return t > 0.91 ? mixVectors(base, [0.88, 0.78, 0.44], (t - 0.91) / 0.09) : base;
        },
        topCavityDepth: pupR * 0.08,
      });
      if (recipe.lod === 0) {
        for (let pr = 0; pr < 7; pr++) {
          const ra = (TAU * pr) / 7;
          const sr = pupR * 1.04;
          appendSpineAreole(
            bodyMesh,
            [pupCenter[0] + Math.cos(ra) * sr, pupCenter[1] + pupR * 0.16, pupCenter[2] + Math.sin(ra) * sr],
            [Math.cos(ra), 0.22, Math.sin(ra)],
            pupR * 0.22,
            goldSpine,
            4,
          );
        }
      }
    }

    alignMeshesToGround([bodyMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
  }

  if (species === 'organ-pipe') {
    const colCount = clamp(Math.round(params.detailCount) + 3, 4, 9);
    const baseR = clamp(params.depth * 0.13, 0.055, 0.14);
    const ribSides = recipe.lod === 0 ? 27 : 12;
    const ribCount = 9;

    for (let i = 0; i < colCount; i++) {
      const isCenter = i === 0;
      const a = isCenter ? 0 : ((i - 1) / Math.max(1, colCount - 1)) * TAU + (rng() - 0.5) * 0.25;
      const colH = params.height * (isCenter ? 1.0 : 0.62 + rng() * 0.34);
      const spread = isCenter ? 0 : params.width * (0.26 + rng() * 0.22);
      const colR = baseR * (isCenter ? 1.10 : 0.78 + rng() * 0.24);

      const curve: BezierPoints = {
        p0: [Math.cos(a) * baseR * 0.6, 0, Math.sin(a) * baseR * 0.6],
        p1: [Math.cos(a) * spread * 0.92, colH * 0.18, Math.sin(a) * spread * 0.92],
        p2: [Math.cos(a) * spread * 1.04, colH * 0.62, Math.sin(a) * spread * 1.04],
        p3: [Math.cos(a) * spread, colH, Math.sin(a) * spread],
      };

      appendCappedBezierTube(bodyMesh, {
        curve,
        segments: recipe.lod === 0 ? 14 : 7,
        sides: ribSides,
        radiusStart: colR * 0.92,
        radiusEnd: colR * 0.78,
        colorStart: scaleVector(secondary, 0.86),
        colorEnd: primary,
        radiusProfile: (t, ang) => {
          const growthJoint = 1 - 0.055 * Math.pow(Math.sin(t * Math.PI * 3), 6);
          return (1 + 0.16 * Math.cos(ang * ribCount)) * growthJoint;
        },
        capStart: true,
        capEnd: false,
      });

      const tip = sampleBezierPoint(curve, 1);
      appendCactusDomeCap(bodyMesh, tip.position, tip.tangent, colR * 0.78, ribCount, 0.13, ribSides, primary);

      if (recipe.lod === 0) {
        for (let rib = 0; rib < ribCount; rib += 2) {
          const ra = (TAU * rib) / ribCount;
          for (let row = 2; row <= 6; row++) {
            const t = row / 7;
            const sPt = sampleBezierPoint(curve, t);
            const { right, up: bitan } = createOrthonormalBasis(sPt.tangent);
            const radial = addVectors(scaleVector(right, Math.cos(ra)), scaleVector(bitan, Math.sin(ra)));
            const rad = lerp(colR * 0.92, colR * 0.78, t) * 1.15;
            appendSpineAreole(
              bodyMesh,
              addVectors(sPt.position, scaleVector(radial, rad)),
              radial,
              colR * 0.26,
              spineCol,
              4,
            );
          }
        }
      }

      if (params.accentFactor > 0.28 && (isCenter || i % 2 === 0)) {
        appendDesertBlossom(
          addVectors(tip.position, scaleVector(normalizeVector(tip.tangent), colR * 0.52)),
          [Math.cos(a) * 0.25, 0.96, Math.sin(a) * 0.25],
          Math.max(0.085, colR * 0.95),
        );
      }
    }

    alignMeshesToGround([bodyMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
  }

  if (species === 'agave-succulent') {
    const leafTotal = clamp(Math.round(params.detailCount * 4 + 16), 16, 36);
    const rosetteR = clamp(params.width * 0.62, 0.35, 1.25);
    const rosetteH = clamp(params.height * 0.42, 0.28, 1.15);

    // Central tightly furled upright apical agave cone bud
    appendSeamlessLatheSolid(bodyMesh, {
      center: [0, rosetteH * 0.28, 0],
      axis: [0, 1, 0],
      height: rosetteH * 0.52,
      rings: 8,
      sides: 12,
      radiusFn: t => rosetteR * 0.11 * Math.pow(Math.sin(t * Math.PI), 0.58) * (1 - t * 0.72),
      colorFn: t => mixVectors(primary, [0.76, 0.92, 0.80], t * 0.65),
    });

    for (let i = 0; i < leafTotal; i++) {
      const frac = i / Math.max(1, leafTotal - 1);
      const yaw = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.08;
      const pitch = lerp(1.36, 0.18, Math.pow(frac, 0.74));
      const len = lerp(rosetteH * 0.72, rosetteR * 1.08, Math.pow(frac, 0.58)) * (0.92 + rng() * 0.16);
      const baseW = len * lerp(0.18, 0.26, frac);
      const thick = baseW * 0.35;
      const dir: Vector3Tuple = [
        Math.cos(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.sin(yaw) * Math.cos(pitch),
      ];
      const baseOff = frac * rosetteR * 0.08;
      appendThickAgaveLeaf(
        bodyMesh,
        [Math.cos(yaw) * baseOff, 0.03 + (1 - frac) * 0.04, Math.sin(yaw) * baseOff],
        dir,
        len,
        baseW,
        thick,
        lerp(0.04, 0.16, frac),
        lerp(0.02, 0.22 * params.formFactor, frac),
        mixVectors(secondary, primary, 0.28 + 0.35 * (1 - frac)),
        mixVectors(primary, [0.74, 0.90, 0.82], 0.24),
        spineCol,
        recipe.lod,
      );
    }

    alignMeshesToGround([bodyMesh]);
    return [bodyMesh];
  }

  // Default: Classic Saguaro Columnar Cactus (12 deep ribs, corked woody base, growth joints, trunk & arm spine halos)
  const h = params.height;
  const baseR = Math.min(0.24, params.depth * 0.26);
  const ribSides = recipe.lod === 0 ? 36 : recipe.lod === 1 ? 20 : 12;
  const ribCount = 12;

  const mainCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [0.04 * params.irregularity, h * 0.35, -0.03 * params.irregularity],
    p2: [-0.03 * params.irregularity, h * 0.72, 0.04 * params.irregularity],
    p3: [0, h, 0],
  };
  appendCappedBezierTube(bodyMesh, {
    curve: mainCurve,
    segments: recipe.lod === 0 ? 18 : 9,
    sides: ribSides,
    radiusStart: baseR * 0.94,
    radiusEnd: baseR * 0.80,
    colorStart: scaleVector(secondary, 0.86),
    colorEnd: primary,
    radiusProfile: (t, a) => {
      const growthWaist = 1 - 0.045 * Math.pow(Math.sin(t * Math.PI * 3.2), 6);
      const flareBase = t < 0.12 ? 1 + (0.12 - t) * 0.65 : 1;
      return (1 + 0.16 * Math.cos(a * ribCount)) * growthWaist * flareBase;
    },
    capStart: true,
    capEnd: false,
  });
  appendCactusDomeCap(bodyMesh, [0, h, 0], [0, 1, 0], baseR * 0.80, ribCount, 0.14, ribSides, primary);

  if (recipe.lod === 0) {
    for (let rib = 0; rib < ribCount; rib++) {
      const a = (TAU * rib) / ribCount;
      for (let row = 1; row <= 9; row++) {
        const t = row / 10;
        const pt = sampleBezierPoint(mainCurve, t).position;
        const rad = lerp(baseR * 0.94, baseR * 0.80, t) * 1.15;
        appendSpineAreole(
          bodyMesh,
          [pt[0] + Math.cos(a) * rad, pt[1], pt[2] + Math.sin(a) * rad],
          [Math.cos(a), 0.16, Math.sin(a)],
          baseR * 0.145,
          spineCol,
          5,
        );
      }
    }
  }

  if (params.accentFactor > 0.25) {
    const apexY = h + baseR * 0.54;
    const crownCount = recipe.lod === 0 ? 4 : 2;
    for (let k = 0; k < crownCount; k++) {
      const ca = (TAU * k) / crownCount + 0.5;
      appendDesertBlossom(
        [Math.cos(ca) * baseR * 0.42, apexY, Math.sin(ca) * baseR * 0.42],
        [Math.cos(ca) * 0.42, 0.90, Math.sin(ca) * 0.42],
        Math.max(0.11, baseR * 0.74),
      );
    }
  }

  const armCount = clamp(Math.round(params.detailCount), 0, 5);
  for (let i = 0; i < armCount; i++) {
    const a = (TAU * i) / Math.max(1, armCount) + 0.4 + (rng() - 0.5) * 0.4;
    const startY = h * (0.34 + (i / Math.max(1, armCount)) * 0.26);
    const armReach = params.width * (0.34 + rng() * 0.16);
    const armTopY = startY + h * (0.28 + params.formFactor * 0.24);
    const armCurve: BezierPoints = {
      p0: [Math.cos(a) * baseR * 0.55, startY, Math.sin(a) * baseR * 0.55],
      p1: [Math.cos(a) * armReach * 0.95, startY - 0.04, Math.sin(a) * armReach * 0.95],
      p2: [Math.cos(a) * armReach, startY + (armTopY - startY) * 0.45, Math.sin(a) * armReach],
      p3: [Math.cos(a) * armReach * 0.96, armTopY, Math.sin(a) * armReach * 0.96],
    };
    const armRibs = 10;
    const armSides = Math.max(10, recipe.lod === 0 ? 30 : 14);
    appendCappedBezierTube(bodyMesh, {
      curve: armCurve,
      segments: recipe.lod === 0 ? 12 : 6,
      sides: armSides,
      radiusStart: baseR * 0.62,
      radiusEnd: baseR * 0.56,
      colorStart: secondary,
      colorEnd: primary,
      radiusProfile: (t, ang) => {
        const elbowNeck = t < 0.16 ? 0.78 + (t / 0.16) * 0.22 : 1.0;
        return (1 + 0.15 * Math.cos(ang * armRibs)) * elbowNeck;
      },
      capStart: false,
      capEnd: false,
    });
    const tipSample = sampleBezierPoint(armCurve, 1);
    appendCactusDomeCap(bodyMesh, tipSample.position, tipSample.tangent, baseR * 0.56, armRibs, 0.13, armSides, primary);

    // Felted spine areoles marched along every curved Saguaro arm too!
    if (recipe.lod === 0) {
      for (let rib = 0; rib < armRibs; rib += 2) {
        const ra = (TAU * rib) / armRibs;
        for (let row = 2; row <= 5; row++) {
          const t = row / 6;
          const sPt = sampleBezierPoint(armCurve, t);
          const { right, up: bitan } = createOrthonormalBasis(sPt.tangent);
          const radial = addVectors(scaleVector(right, Math.cos(ra)), scaleVector(bitan, Math.sin(ra)));
          const rad = lerp(baseR * 0.62, baseR * 0.56, t) * 1.14;
          appendSpineAreole(
            bodyMesh,
            addVectors(sPt.position, scaleVector(radial, rad)),
            radial,
            baseR * 0.125,
            spineCol,
            4,
          );
        }
      }
    }

    if (params.accentFactor > 0.25) {
      appendDesertBlossom(
        addVectors(tipSample.position, scaleVector(normalizeVector(tipSample.tangent), baseR * 0.38)),
        [Math.cos(a) * 0.28, 0.96, Math.sin(a) * 0.28],
        Math.max(0.10, baseR * 0.66),
      );
    }
  }

  alignMeshesToGround([bodyMesh, bloomMesh]);
  return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
}

// ============================================================================
// 2. WATER LILY & LOTUS — ZERO-OVERLAP CIRCLE PACKING + RADIAL PADS + SPOON PETALS
// ============================================================================

export interface PlacedWaterLilyPad {
  x: number;
  z: number;
  radius: number;
  notchYaw: number;
  isHero: boolean;
}

/**
 * Pure 2D circle-packing solver for floating water-lily pads.
 * Mathematically guarantees dist(i, j) >= r_i + r_j + minGap for every pair across all counts.
 */
export function resolveWaterLilyPads(
  width: number,
  depth: number,
  detailCount: number,
  rng: () => number,
): PlacedWaterLilyPad[] {
  const padCount = clamp(Math.round(detailCount), 2, 12);
  const span = Math.max(width, depth);
  const minGap = Math.max(0.032, span * 0.036);
  const scaleFactor = padCount > 7 ? Math.sqrt(7 / padCount) : 1.0;

  const pads: PlacedWaterLilyPad[] = [];
  for (let i = 0; i < padCount; i++) {
    const isHero = i === 0;
    const radius = span * (isHero ? 0.24 : lerp(0.125, 0.205, rng())) * scaleFactor;
    const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.35;
    const initialDist = isHero ? 0 : radius * 2.1 + Math.sqrt(i) * span * 0.22;
    pads.push({
      x: Math.cos(a) * initialDist,
      z: Math.sin(a) * initialDist,
      radius,
      notchYaw: rng() * TAU,
      isHero,
    });
  }

  for (let pass = 0; pass < 48; pass++) {
    if (pass < 22) {
      for (let i = 1; i < pads.length; i++) {
        const p = pads[i]!;
        p.x *= 0.965;
        p.z *= 0.965;
      }
    }

    let moved = false;
    for (let i = 0; i < pads.length; i++) {
      for (let j = i + 1; j < pads.length; j++) {
        const a = pads[i]!;
        const b = pads[j]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minSep = a.radius + b.radius + minGap;
        if (dist < minSep) {
          const nx = dist > 1e-5 ? dx / dist : Math.cos((i + j) * GOLDEN_ANGLE);
          const nz = dist > 1e-5 ? dz / dist : Math.sin((i + j) * GOLDEN_ANGLE);
          const push = minSep - dist + 0.002;
          if (a.isHero) {
            b.x += nx * push;
            b.z += nz * push;
          } else {
            a.x -= nx * push * 0.5;
            a.z -= nz * push * 0.5;
            b.x += nx * push * 0.5;
            b.z += nz * push * 0.5;
          }
          moved = true;
        }
      }
    }
    if (!moved && pass >= 22) break;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pads) {
    minX = Math.min(minX, p.x - p.radius);
    maxX = Math.max(maxX, p.x + p.radius);
    minZ = Math.min(minZ, p.z - p.radius);
    maxZ = Math.max(maxZ, p.z + p.radius);
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  for (const p of pads) {
    p.x -= cx;
    p.z -= cz;
  }

  return pads;
}

/** Rounded spoon-shaped cupped botanical petal (for Victoria, Nelumbo Lotus, and Nymphaea blooms — zero spiky triangles!). */
function appendCuppedSpoonPetal(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  length: number,
  width: number,
  cupDepth: number,
  arch: number,
  colorBase: ReadonlyVector3Tuple,
  colorTip: ReadonlyVector3Tuple,
  rows: number,
  cols: number,
): void {
  const fwd = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(worldUp, fwd));
  const up = normalizeVector(crossProduct(fwd, right));
  const startV = mesh.positions.length / 3;
  const startI = mesh.indices.length;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    // Broad obovate botanical spoon silhouette: plump rounded tip, gentle tapered claw base
    const spoonW =
      Math.pow(Math.sin(Math.pow(v, 0.40) * Math.PI), 0.34) * lerp(0.54, 1.12, Math.sin(v * Math.PI * 0.68));
    const halfW = width * 0.5 * spoonW;
    const along = length * v;
    const bowlArch = length * arch * Math.sin(v * Math.PI * 0.92);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const side = (u - 0.5) * 2;
      const cupLift = width * cupDepth * (side * side) * Math.sin(v * Math.PI * 0.90);
      const pos = addVectors(
        origin,
        addVectors(scaleVector(fwd, along), addVectors(scaleVector(right, side * halfW), scaleVector(up, bowlArch + cupLift))),
      );
      const col = mixVectors(colorBase, colorTip, Math.pow(v, 0.78));
      appendMeshVertex(mesh, pos, up, u, v, col, 0.08 * v);
    }
  }

  appendQuadGridIndices(mesh, startV, rows, cols);
  recomputeSmoothGridNormals(mesh, startV, startI, rows, cols, { weldPeriodicColumn: false });
}

/** Sculpted floating or elevated lily pad with true radial planar UVs matching our `lily-pad` PBR map. */
function appendSculptedLilyPad(
  padMesh: PlantMeshBuffers<PropMeshSlot>,
  pad: PlacedWaterLilyPad,
  species: WaterLilySpecies,
  primary: ReadonlyVector3Tuple,
  secondary: ReadonlyVector3Tuple,
  formFactor: number,
  lod: 0 | 1 | 2,
  padIndex: number,
  baseElevation = 0,
): void {
  const segs = lod === 0 ? 48 : lod === 1 ? 26 : 16;
  const isVictoria = species === 'victoria';
  const isLotus = species === 'lotus';
  const hasNotch = species === 'nymphaea';
  const rings = isVictoria ? (lod === 0 ? 10 : 6) : (lod === 0 ? 7 : 4);
  const startV = padMesh.positions.length / 3;
  const startI = padMesh.indices.length;

  const rimHeight = isVictoria ? pad.radius * (0.15 + 0.11 * formFactor) : 0;
  const brightCenter = mixVectors(primary, [0.76, 0.90, 0.44], 0.24);
  const deepLeaf = scaleVector(primary, 0.76);
  const bronzeRim = mixVectors(secondary, [0.46, 0.18, 0.14], 0.48);

  for (let r = 0; r <= rings; r++) {
    const rawFrac = r / rings;
    for (let s = 0; s <= segs; s++) {
      const frac = s / segs;
      const ang = hasNotch ? pad.notchYaw + 0.16 + frac * (TAU - 0.32) : pad.notchYaw + frac * TAU;

      let rf = rawFrac;
      let py = baseElevation + 0.012;
      let col: Vector3Tuple;

      if (isVictoria) {
        const wallStart = 0.72;
        if (rawFrac <= wallStart) {
          const k = rawFrac / wallStart;
          rf = k;
          // Raised radial quilted pads & concentric cross-veins
          const quilted = 0.0085 * pad.radius * Math.sin(ang * 16 + padIndex) * Math.sin(k * Math.PI);
          const concentric = 0.005 * pad.radius * Math.sin(k * Math.PI * 7);
          py = baseElevation + 0.010 + k * k * 0.010 + quilted + concentric;
          col = mixVectors(brightCenter, primary, Math.pow(k, 0.65));
        } else {
          const wk = (rawFrac - wallStart) / (1 - wallStart);
          const notchDip =
            Math.max(
              Math.exp(-Math.pow(Math.sin((ang - pad.notchYaw) * 0.5) / 0.075, 2)),
              Math.exp(-Math.pow(Math.cos((ang - pad.notchYaw) * 0.5) / 0.075, 2)),
            ) * 0.44;
          // Subtle fine marginal rib prickles along the top lip
          const lipCrest = wk > 0.75 ? 0.004 * Math.abs(Math.sin(ang * 24)) : 0;
          rf = 1.0 + Math.sin(wk * Math.PI * 0.65) * 0.032 - wk * 0.012;
          py = baseElevation + 0.020 + (rimHeight + lipCrest) * Math.sin(wk * Math.PI * 0.52) * (1 - notchDip);
          col = mixVectors(primary, bronzeRim, clamp(0.36 + wk * 0.64, 0, 1));
        }
      } else if (isLotus) {
        const edgeWave = 1 + 0.038 * Math.sin(ang * 7 + padIndex) * rawFrac * rawFrac;
        rf = rawFrac * edgeWave;
        const dimple = -0.015 * pad.radius * Math.exp(-Math.pow(rawFrac / 0.16, 2));
        const cup = Math.pow(rawFrac, 1.85) * pad.radius * (0.12 + 0.09 * formFactor);
        const ripple = 0.016 * pad.radius * Math.sin(ang * 7 + padIndex) * Math.pow(rawFrac, 2.2);
        py = baseElevation + 0.018 + dimple + cup + ripple;
        col = mixVectors(brightCenter, mixVectors(primary, secondary, 0.35), Math.pow(rawFrac, 0.72));
      } else {
        const sinusProximity = Math.min(frac, 1 - frac);
        const sinusRound = 1 - 0.06 * Math.exp(-Math.pow(sinusProximity / 0.06, 2));
        const edgeWave = 1 + 0.024 * Math.sin(ang * 8 + padIndex) * rawFrac * rawFrac;
        rf = rawFrac * edgeWave * sinusRound;
        const cupRim = Math.pow(rawFrac, 2.6) * pad.radius * (0.045 + 0.055 * formFactor);
        const veinWave = 0.005 * pad.radius * Math.sin(ang * 12) * Math.sin(rawFrac * Math.PI);
        py = baseElevation + 0.010 + cupRim + veinWave;
        // Rich mottled emerald interior with subtle bronze-burgundy sun-tanned margin
        const mottle = 0.5 + 0.5 * Math.sin(ang * 5 + rawFrac * 7 + padIndex);
        const inner = mixVectors(deepLeaf, primary, 0.25 + 0.75 * Math.pow(rawFrac, 0.55));
        col = rawFrac > 0.78 ? mixVectors(inner, bronzeRim, ((rawFrac - 0.78) / 0.22) * (0.30 + 0.25 * mottle)) : inner;
      }

      const px = pad.x + Math.cos(ang) * pad.radius * rf;
      const pz = pad.z + Math.sin(ang) * pad.radius * rf;
      const uvR = clamp(rf, 0, 1) * 0.47;
      const u = 0.5 + uvR * Math.cos(ang);
      const v = 0.5 + uvR * Math.sin(ang);
      appendMeshVertex(padMesh, [px, py, pz], [0, 1, 0], u, v, col, 0.06 * rawFrac);
    }
  }

  appendQuadGridIndices(padMesh, startV, rings, segs);
  recomputeSmoothGridNormals(padMesh, startV, startI, rings, segs, {
    weldPeriodicColumn: !hasNotch,
  });
}

/** Multi-whorl cupped lotus / water-lily blossom with outer calyx sepals, rounded spoon petals & detailed stamen/seed receptacle. */
function appendLotusOrLilyBloom(
  lotusMesh: PlantMeshBuffers<PropMeshSlot>,
  sepalMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  scale: number,
  accent: ReadonlyVector3Tuple,
  sepalCol: ReadonlyVector3Tuple,
  species: WaterLilySpecies,
  lod: 0 | 1 | 2,
): void {
  const petalBright = mixVectors(accent, [1, 0.94, 0.96], species === 'victoria' ? 0.34 : 0.22);
  const petalBase =
    species === 'victoria' ? mixVectors(accent, [0.84, 0.24, 0.48], 0.68) : mixVectors(scaleVector(accent, 0.66), [0.82, 0.28, 0.48], 0.34);
  const pRows = lod === 0 ? 9 : 4;
  const pCols = lod === 0 ? 6 : 3;

  // 4 sculpted outer dark-green / burgundy calyx sepals cradling the petals!
  const sepalCount = 4;
  const calyxBase: Vector3Tuple = [center[0], center[1] - scale * 0.04, center[2]];
  for (let s = 0; s < sepalCount; s++) {
    const sa = (TAU * s) / sepalCount + 0.35;
    const sDir = normalizeVector([Math.cos(sa) * 0.94, 0.34, Math.sin(sa) * 0.94]);
    appendCuppedSpoonPetal(
      sepalMesh,
      calyxBase,
      sDir,
      scale * 1.12,
      scale * 0.48,
      0.16,
      0.08,
      scaleVector(sepalCol, 0.65),
      sepalCol,
      lod === 0 ? 5 : 3,
      lod === 0 ? 3 : 2,
    );
  }

  const whorls = species === 'victoria' ? 4 : 3;
  for (let w = 0; w < whorls; w++) {
    const pCount = species === 'victoria' ? 8 + w * 3 : 7 + w * 2;
    const tilt = lerp(0.32, species === 'lotus' ? 1.04 : 1.20, w / Math.max(1, whorls - 1));
    const len = scale * lerp(0.68, 1.14, w / Math.max(1, whorls - 1));
    const wid = len * (species === 'lotus' ? 0.72 : 0.60);
    const cup = species === 'lotus' ? 0.38 : 0.30;
    const colA = w <= 1 ? mixVectors(petalBase, [0.88, 0.32, 0.54], 0.52) : petalBase;
    const colB = w === whorls - 1 ? mixVectors(petalBright, [1, 0.96, 0.98], 0.24) : petalBright;

    for (let p = 0; p < pCount; p++) {
      const pa = (TAU * p) / pCount + w * 0.42;
      const dir = normalizeVector([Math.cos(pa) * Math.sin(tilt), Math.cos(tilt), Math.sin(pa) * Math.sin(tilt)]);
      appendCuppedSpoonPetal(lotusMesh, center, dir, len, wid, cup, 0.18, colA, colB, pRows, pCols);
    }
  }

  // Sculpted golden lotus perforated seed receptacle or dense golden stamen crown
  appendSeamlessLatheSolid(lotusMesh, {
    center: [center[0], center[1] + scale * 0.18, center[2]],
    axis: [0, 1, 0],
    height: scale * 0.34,
    rings: 7,
    sides: lod === 0 ? 16 : 8,
    radiusFn: t => scale * 0.23 * lerp(0.46, 1.04, Math.pow(t, 0.72)),
    colorFn: (t, a) => {
      const base = mixVectors([0.78, 0.64, 0.14], [0.98, 0.88, 0.26], t);
      if (species === 'lotus' && t > 0.84) {
        const seedPits = 0.5 + 0.5 * Math.cos(a * 7);
        return mixVectors(base, [0.42, 0.34, 0.10], seedPits * 0.62);
      }
      return base;
    },
    topCavityDepth: scale * 0.042,
  });

  // Individual golden stamen filaments ringing the receptacle at LOD 0
  if (lod === 0) {
    const stamenCount = 14;
    for (let k = 0; k < stamenCount; k++) {
      const sa = (TAU * k) / stamenCount;
      const sr = scale * 0.24;
      const stBase: Vector3Tuple = [center[0] + Math.cos(sa) * sr, center[1] + scale * 0.10, center[2] + Math.sin(sa) * sr];
      const stTip: Vector3Tuple = [center[0] + Math.cos(sa) * sr * 1.28, center[1] + scale * 0.36, center[2] + Math.sin(sa) * sr * 1.28];
      appendClosedPole(lotusMesh, {
        start: stBase,
        end: stTip,
        radiusStart: scale * 0.014,
        radiusEnd: scale * 0.022,
        sides: 4,
        segments: 1,
        colorStart: [0.94, 0.78, 0.14],
        colorEnd: [1.0, 0.90, 0.24],
        capStart: false,
        capEnd: true,
      });
    }
  }
}

export function generateWaterLilyBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const species = (params.subType as WaterLilySpecies | undefined) ?? 'victoria';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-lily-${species}`));

  const padMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const lotusMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const pads = resolveWaterLilyPads(params.width, params.depth, params.detailCount, rng);

  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i]!;
    // Sacred Lotus elevates alternating aerial umbrella pads on slender stalks above floating pads!
    let elevation = 0;
    if (species === 'lotus' && i > 0 && i % 2 === 1) {
      elevation = 0.08 + (i % 3) * 0.055;
      appendCappedBezierTube(padMesh, {
        curve: {
          p0: [pad.x * 0.92, 0.005, pad.z * 0.92],
          p1: [pad.x * 0.96, elevation * 0.45, pad.z * 0.96],
          p2: [pad.x, elevation * 0.82, pad.z],
          p3: [pad.x, elevation + 0.018, pad.z],
        },
        segments: 6,
        sides: 6,
        radiusStart: 0.009,
        radiusEnd: 0.0065,
        colorStart: secondary,
        colorEnd: primary,
        capStart: true,
        capEnd: false,
      });
    }
    appendSculptedLilyPad(padMesh, pad, species, primary, secondary, params.formFactor, recipe.lod, i, elevation);
  }

  if (params.accentFactor > 0.15 && pads.length > 0) {
    const hero = pads[0]!;
    const lotusScale = clamp(Math.max(params.height * 0.88, hero.radius * 0.50), 0.11, 0.34);
    const sepalCol = species === 'victoria' ? mixVectors(secondary, [0.42, 0.16, 0.14], 0.48) : secondary;

    if (species === 'lotus') {
      const stalkH = Math.max(0.26, params.height * 1.18);
      const stalkTop: Vector3Tuple = [hero.x + 0.04, stalkH, hero.z - 0.03];
      appendCappedBezierTube(padMesh, {
        curve: {
          p0: [hero.x, 0.015, hero.z],
          p1: [hero.x + 0.02, stalkH * 0.38, hero.z + 0.02],
          p2: [hero.x + 0.05, stalkH * 0.74, hero.z - 0.02],
          p3: stalkTop,
        },
        segments: 7,
        sides: 6,
        radiusStart: 0.011,
        radiusEnd: 0.008,
        colorStart: secondary,
        colorEnd: primary,
        capStart: false,
        capEnd: true,
      });
      appendLotusOrLilyBloom(lotusMesh, padMesh, stalkTop, lotusScale * 1.06, accent, sepalCol, species, recipe.lod);
    } else {
      appendLotusOrLilyBloom(lotusMesh, padMesh, [hero.x, 0.032, hero.z], lotusScale, accent, sepalCol, species, recipe.lod);
    }

    // Companion floating or stalked bud on a second non-overlapping pad
    if (pads.length > 2 && params.accentFactor > 0.45) {
      const mate = pads[2]!;
      const budH = lotusScale * 0.68;
      const budBaseY = species === 'lotus' ? Math.max(0.18, params.height * 0.78) : 0.022;
      if (species === 'lotus') {
        appendCappedBezierTube(padMesh, {
          curve: {
            p0: [mate.x, 0.015, mate.z],
            p1: [mate.x - 0.02, budBaseY * 0.42, mate.z + 0.02],
            p2: [mate.x - 0.03, budBaseY * 0.78, mate.z + 0.01],
            p3: [mate.x - 0.02, budBaseY, mate.z],
          },
          segments: 6,
          sides: 5,
          radiusStart: 0.008,
          radiusEnd: 0.006,
          colorStart: secondary,
          colorEnd: primary,
          capStart: false,
          capEnd: true,
        });
      }
      const budX = species === 'lotus' ? mate.x - 0.02 : mate.x;
      appendSeamlessLatheSolid(lotusMesh, {
        center: [budX, budBaseY + budH * 0.45, mate.z],
        axis: [0.06, 1, -0.05],
        height: budH,
        rings: 8,
        sides: 12,
        radiusFn: (t, a) => budH * 0.36 * Math.pow(Math.sin(t * Math.PI), 0.72) * (1 + 0.07 * Math.cos(a * 6)),
        colorFn: t => mixVectors(sepalCol, mixVectors(accent, [1, 0.96, 0.98], 0.35), clamp(t * 1.35 - 0.15, 0, 1)),
      });
    }
  }

  alignMeshesToGround([padMesh, lotusMesh]);
  return lotusMesh.positions.length > 0 ? [padMesh, lotusMesh] : [padMesh];
}

// ============================================================================
// 3. VINES & CLIMBERS (5 DISTINCT CLIMBING SPECIES — TWINING STEMS & LUSH DRAPES)
// ============================================================================

/** Cascading pendulous Wisteria flower raceme (conical hanging cluster of violet-to-lavender butterfly blossoms). */
function appendWisteriaRaceme(
  bloomMesh: PlantMeshBuffers<PropMeshSlot>,
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  length: number,
  topRadius: number,
  accentCol: ReadonlyVector3Tuple,
  stemCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  seedPhase: number,
): void {
  const endPos: Vector3Tuple = [
    origin[0] + Math.sin(seedPhase) * 0.032,
    origin[1] - length,
    origin[2] + Math.cos(seedPhase) * 0.032,
  ];
  appendClosedPole(stemMesh, {
    start: origin,
    end: endPos,
    radiusStart: 0.004,
    radiusEnd: 0.0014,
    sides: 4,
    segments: 3,
    colorStart: stemCol,
    colorEnd: scaleVector(stemCol, 1.15),
    capStart: false,
    capEnd: true,
    windStart: 0.25,
    windEnd: 0.85,
  });

  const florets = lod === 0 ? 22 : lod === 1 ? 12 : 6;
  const paleTop = mixVectors(accentCol, [0.98, 0.95, 1.0], 0.42);
  const deepTipBud = mixVectors(scaleVector(accentCol, 0.62), [0.36, 0.16, 0.58], 0.35);
  for (let f = 0; f < florets; f++) {
    const frac = f / Math.max(1, florets - 1);
    const a = f * GOLDEN_ANGLE + seedPhase;
    const coneR = topRadius * (1 - frac * 0.80) * (0.65 + 0.35 * Math.sin(Math.min(1, frac * 3.2) * Math.PI * 0.5));
    const fy = origin[1] - frac * length * 0.95;
    const fx = origin[0] + Math.cos(a) * coneR;
    const fz = origin[2] + Math.sin(a) * coneR;
    const flLen = topRadius * lerp(1.02, 0.52, frac);
    // Real Wisteria opens top-down: lush pale open lavender flowers near top, deeper tight violet buds at tip!
    const col = mixVectors(paleTop, deepTipBud, Math.pow(frac, 0.85));
    appendHighResBotanicalLeaf(bloomMesh, {
      origin: [fx, fy, fz],
      direction: normalizeVector([Math.cos(a) * 0.72, -0.68, Math.sin(a) * 0.72]),
      length: flLen,
      width: flLen * 0.74,
      shape: 'ovate',
      rows: lod === 0 ? 4 : 2,
      cols: lod === 0 ? 3 : 2,
      arch: 0.14,
      droop: 0.18,
      cup: 0.24,
      vFold: 0.05,
      colorBase: scaleVector(col, 0.82),
      colorTip: col,
      windBase: 0.3 + frac * 0.4,
      windTip: 0.45 + frac * 0.5,
    });
  }
}

/** Bougainvillea 3-bract papery vibrant floral cluster with tiny creamy tubular central floret. */
function appendBougainvilleaCluster(
  bloomMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  outDir: ReadonlyVector3Tuple,
  radius: number,
  bractCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const fwd = normalizeVector(outDir);
  const { right, up } = createOrthonormalBasis(fwd);
  const bractBright = mixVectors(bractCol, [1, 0.78, 0.92], 0.28);
  const bractDeep = scaleVector(bractCol, 0.74);

  for (let b = 0; b < 3; b++) {
    const a = (TAU * b) / 3 + 0.2;
    const dir = normalizeVector(
      addVectors(
        scaleVector(fwd, 0.60),
        addVectors(scaleVector(right, Math.cos(a) * 0.80), scaleVector(up, Math.sin(a) * 0.80)),
      ),
    );
    appendHighResBotanicalLeaf(bloomMesh, {
      origin: center,
      direction: dir,
      length: radius,
      width: radius * 0.82,
      shape: 'cordate',
      rows: lod === 0 ? 5 : 3,
      cols: lod === 0 ? 4 : 2,
      arch: 0.14,
      droop: 0.08,
      cup: 0.18,
      vFold: 0.09,
      colorBase: bractDeep,
      colorTip: bractBright,
      windBase: 0.35,
      windTip: 0.75,
    });
  }
  appendClosedPole(bloomMesh, {
    start: center,
    end: addVectors(center, scaleVector(fwd, radius * 0.46)),
    radiusStart: radius * 0.085,
    radiusEnd: radius * 0.12,
    sides: 5,
    segments: 1,
    colorStart: [0.96, 0.95, 0.82],
    colorEnd: [1, 0.99, 0.92],
    capStart: false,
    capEnd: true,
  });
}

/** Morning-glory flared 5-lobed funnel / trumpet blossom. */
function appendTrumpetBlossom(
  bloomMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  axisDir: ReadonlyVector3Tuple,
  length: number,
  mouthRadius: number,
  petalCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dir = normalizeVector(axisDir);
  const throatCol: Vector3Tuple = [0.98, 0.96, 0.84];
  const rimCol = mixVectors(petalCol, [0.92, 0.94, 1.0], 0.18);
  appendSeamlessLatheSolid(bloomMesh, {
    center: addVectors(origin, scaleVector(dir, length * 0.5)),
    axis: dir,
    height: length,
    rings: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 20 : 12,
    radiusFn: (t, a) => {
      if (t > 0.96) return mouthRadius * 0.02;
      const flare = Math.pow(t, 1.65);
      const star5 = 1 + 0.11 * Math.pow(t, 2) * Math.cos(a * 5);
      return lerp(mouthRadius * 0.14, mouthRadius, flare) * star5;
    },
    colorFn: (t, a) => {
      const starStripe = Math.pow(0.5 + 0.5 * Math.cos(a * 5), 3);
      const base = mixVectors(throatCol, rimCol, clamp((t - 0.15) / 0.75, 0, 1));
      return mixVectors(base, throatCol, starStripe * (1 - t * 0.55) * 0.52);
    },
    topCavityDepth: length * 0.54,
    wind: 0.45,
  });
}

/** Curly 3D helical tendril coil for climbing vines. */
function appendHelicalTendril(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  dir: ReadonlyVector3Tuple,
  length: number,
  color: ReadonlyVector3Tuple,
): void {
  const fwd = normalizeVector(dir);
  const { right, up } = createOrthonormalBasis(fwd);
  const steps = 11;
  let prev: Vector3Tuple = [origin[0], origin[1], origin[2]];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ang = t * TAU * 2.4;
    const coilR = length * 0.13 * Math.sin(t * Math.PI);
    const next = addVectors(
      origin,
      addVectors(
        scaleVector(fwd, length * t),
        addVectors(scaleVector(right, Math.cos(ang) * coilR), scaleVector(up, Math.sin(ang) * coilR)),
      ),
    );
    appendClosedPole(mesh, {
      start: prev,
      end: next,
      radiusStart: 0.0025 * (1 - t * 0.5),
      radiusEnd: 0.0025 * (1 - t * 0.6),
      sides: 3,
      segments: 1,
      colorStart: color,
      colorEnd: color,
      capStart: false,
      capEnd: i === steps,
    });
    prev = next;
  }
}

/** Secondary slender climbing stem braiding helically around a primary vine curve! */
function appendTwiningWrapStem(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  mainCurve: BezierPoints,
  wrapRadius: number,
  turns: number,
  phase: number,
  stemRadius: number,
  color: ReadonlyVector3Tuple,
): void {
  const steps = 14;
  let prev: Vector3Tuple | undefined;
  for (let i = 0; i <= steps; i++) {
    const t = 0.05 + (i / steps) * 0.88;
    const s = sampleBezierPoint(mainCurve, t);
    const { right, up } = createOrthonormalBasis(s.tangent);
    const a = phase + t * TAU * turns;
    const r = wrapRadius * (0.75 + 0.25 * Math.sin(t * Math.PI));
    const pt = addVectors(
      s.position,
      addVectors(scaleVector(right, Math.cos(a) * r), scaleVector(up, Math.sin(a) * r)),
    );
    if (prev) {
      appendClosedPole(stemMesh, {
        start: prev,
        end: pt,
        radiusStart: stemRadius * (1 - t * 0.45),
        radiusEnd: stemRadius * (1 - t * 0.52),
        sides: 4,
        segments: 1,
        colorStart: color,
        colorEnd: scaleVector(color, 1.08),
        capStart: i === 1,
        capEnd: i === steps,
        windStart: t * 0.35,
        windEnd: t * 0.40,
      });
    }
    prev = pt;
  }
}

export function generateVineBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const species = (params.subType as VineSpecies | undefined) ?? 'ivy';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-vine-${species}`));

  const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const leafMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const bloomMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const strandCount = clamp(
    Math.round(params.detailCount * (species === 'monstera-philodendron' ? 0.32 : species === 'ivy' ? 0.58 : 0.46)),
    species === 'monstera-philodendron' ? 2 : species === 'ivy' ? 5 : 3,
    species === 'monstera-philodendron' ? 5 : 7,
  );

  for (let s = 0; s < strandCount; s++) {
    const frac = strandCount === 1 ? 0.5 : s / (strandCount - 1);
    const spreadScale = species === 'ivy' ? 0.54 : 0.72;
    const xBase = (frac - 0.5) * params.width * spreadScale + (rng() - 0.5) * params.width * 0.10;
    const swaySign = s % 2 === 0 ? 1 : -1;
    const swayAmp = params.width * (species === 'ivy' ? 0.16 + 0.14 * params.irregularity : 0.22 + 0.18 * params.irregularity);
    const zOut = (rng() - 0.5) * params.depth * (species === 'ivy' ? 0.36 : 0.52);
    const topH = params.height * (0.84 + rng() * 0.20);
    const archOver = (frac - 0.5) * params.width * (species === 'ivy' ? 0.20 : 0.30) + swaySign * swayAmp * 0.55;
    const vineCurve: BezierPoints = {
      p0: [xBase, 0, zOut * 0.25],
      p1: [xBase + swaySign * swayAmp * 1.15, topH * 0.32, zOut + 0.16 * params.formFactor],
      p2: [xBase - swaySign * swayAmp * 0.95, topH * 0.70, -zOut * 0.65 + 0.24 * params.formFactor],
      p3: [xBase + archOver, topH, zOut * 0.45 + 0.14 * params.formFactor],
    };

    const stemR = species === 'monstera-philodendron' ? 0.022 : species === 'wisteria' ? 0.015 : 0.011;
    appendCappedBezierTube(stemMesh, {
      curve: vineCurve,
      segments: recipe.lod === 0 ? 18 : 9,
      sides: recipe.lod === 0 ? 7 : 5,
      radiusStart: stemR,
      radiusEnd: stemR * 0.28,
      colorStart: secondary,
      colorEnd: scaleVector(secondary, 1.12),
      // Subtle swollen botanical node rings along the climbing stem
      radiusProfile: t => 1 + 0.14 * Math.pow(Math.sin(t * Math.PI * 8), 8),
      windStart: 0.04,
      windEnd: 0.42,
    });

    // Braided/twining companion stem wrapping organically around the main vine!
    if (recipe.lod === 0 && (species === 'wisteria' || species === 'morning-glory' || species === 'ivy')) {
      appendTwiningWrapStem(
        stemMesh,
        vineCurve,
        stemR * (species === 'morning-glory' ? 2.4 : 1.8),
        species === 'morning-glory' ? 3.2 : 2.1,
        s * 1.7,
        stemR * 0.46,
        scaleVector(secondary, 0.88),
      );
    }

    // Organic lateral runner crossing over to weave the vine curtain together!
    if (recipe.lod < 2) {
      const rStart = sampleBezierPoint(vineCurve, 0.50 + (s % 2) * 0.18).position;
      const runDir = swaySign * (0.24 + rng() * 0.22) * params.width;
      const runnerCurve: BezierPoints = {
        p0: rStart,
        p1: [rStart[0] + runDir * 0.4, rStart[1] + 0.14, rStart[2] + 0.10],
        p2: [rStart[0] + runDir * 0.8, rStart[1] + 0.05, rStart[2] + 0.16],
        p3: [rStart[0] + runDir, rStart[1] - 0.16, rStart[2] + 0.12],
      };
      appendCappedBezierTube(stemMesh, {
        curve: runnerCurve,
        segments: 7,
        sides: 5,
        radiusStart: stemR * 0.62,
        radiusEnd: stemR * 0.22,
        colorStart: secondary,
        colorEnd: scaleVector(secondary, 1.15),
        capStart: false,
        capEnd: true,
        windStart: 0.22,
        windEnd: 0.65,
      });
      if (species === 'wisteria' && params.accentFactor > 0.15) {
        const hangPos = sampleBezierPoint(runnerCurve, 0.72).position;
        appendWisteriaRaceme(
          bloomMesh,
          stemMesh,
          hangPos,
          0.38 + rng() * 0.24 * params.accentFactor,
          0.075 + rng() * 0.024,
          accent,
          secondary,
          recipe.lod,
          s * 11.3,
        );
      } else if (species === 'ivy' && recipe.lod === 0) {
        // Dense overlapping trailing ivy leaves bridging gaps along every lateral runner shoot
        for (const rt of [0.22, 0.48, 0.74, 0.95]) {
          const rp = sampleBezierPoint(runnerCurve, rt).position;
          appendPalmateBotanicalLeaf(leafMesh, {
            origin: rp,
            direction: normalizeVector([swaySign * 0.42, -0.28, 0.85]),
            radius: 0.088 + rng() * 0.034,
            lobes: rt > 0.5 ? 5 : 3,
            rings: 4,
            angularSteps: 22,
            droop: 0.20,
            cup: 0.06,
            veinDepth: 0.036,
            colorCenter: primary,
            colorMargin: mixVectors(primary, accent, 0.26),
            veinColor: mixVectors(accent, [0.92, 0.98, 0.76], 0.52),
            windBase: 0.35,
            windTip: 0.72,
            roll: swaySign * 0.16,
            seedPhase: s * 5 + rt * 10,
          });
        }
      }
    }

    if (species === 'wisteria') {
      const nodes = recipe.lod === 0 ? 11 : 6;
      for (let i = 1; i <= nodes; i++) {
        const t = 0.12 + (i / (nodes + 1)) * 0.84;
        const p = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.62 + rng() * 0.95);
        const lDir = normalizeVector([Math.cos(yaw) * 0.82, 0.18 - 0.22 * params.formFactor, Math.sin(yaw) * 0.82 + 0.24]);

        appendCompoundPinnateLeaf(leafMesh, stemMesh, {
          origin: p,
          direction: lDir,
          length: 0.28 + rng() * 0.12,
          leafletPairs: recipe.lod === 0 ? 5 : 3,
          leafletLength: 0.078,
          leafletWidth: 0.035,
          leafletShape: 'ovate',
          rachisDroop: 0.34,
          rowsPerLeaflet: recipe.lod === 0 ? 4 : 2,
          colsPerLeaflet: recipe.lod === 0 ? 3 : 2,
          colorBase: scaleVector(primary, 0.84),
          colorTip: mixVectors(primary, [0.76, 0.92, 0.42], 0.25),
          rachisColor: secondary,
          seed: s * 5 + i,
        });

        if (params.accentFactor > 0.15 && t > 0.26 && (i % 2 === 0 || t > 0.62)) {
          const racemeOrigin: Vector3Tuple = [p[0] + sideSign * 0.06, p[1] - 0.01, p[2] + 0.07];
          appendWisteriaRaceme(
            bloomMesh,
            stemMesh,
            racemeOrigin,
            0.36 + rng() * 0.24 * params.accentFactor,
            0.072 + rng() * 0.022,
            accent,
            secondary,
            recipe.lod,
            s * 7 + i * 2.3,
          );
        }
      }
      continue;
    }

    if (species === 'bougainvillea') {
      const nodes = recipe.lod === 0 ? 12 : 6;
      for (let i = 1; i <= nodes; i++) {
        const t = i / (nodes + 1);
        const p = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.65 + rng() * 1.15);
        const lDir = normalizeVector([Math.cos(yaw) * 0.84, 0.12 - 0.20 * params.formFactor, Math.sin(yaw) * 0.84]);
        const colA = scaleVector(primary, 0.84 + rng() * 0.22);
        appendHighResBotanicalLeaf(leafMesh, {
          origin: p,
          direction: lDir,
          length: 0.098 + rng() * 0.035,
          width: 0.064 + rng() * 0.02,
          shape: 'ovate',
          rows: recipe.lod === 0 ? 5 : 3,
          cols: recipe.lod === 0 ? 4 : 2,
          arch: 0.12,
          droop: 0.20,
          cup: 0.06,
          vFold: 0.06,
          colorBase: colA,
          colorTip: mixVectors(colA, [0.76, 0.90, 0.42], 0.20),
          windBase: t * 0.35,
          windTip: t * 0.72,
        });

        // Curved woody Bougainvillea stem thorn at alternating nodes
        if (recipe.lod === 0 && i % 3 === 1) {
          appendClosedPole(stemMesh, {
            start: p,
            end: addVectors(p, [sideSign * 0.022, 0.012, 0.016]),
            radiusStart: 0.0028,
            radiusEnd: 0.0006,
            sides: 3,
            segments: 1,
            colorStart: secondary,
            colorEnd: scaleVector(secondary, 0.65),
            capStart: false,
            capEnd: true,
          });
        }

        if (params.accentFactor > 0.15 && rng() < 0.42 + params.accentFactor * 0.55) {
          const clusterCount = recipe.lod === 0 ? 3 : 1;
          for (let c = 0; c < clusterCount; c++) {
            const cDir = normalizeVector([
              lDir[0] + (rng() - 0.5) * 0.55,
              0.22 + rng() * 0.38,
              lDir[2] + 0.36 + (rng() - 0.5) * 0.38,
            ]);
            appendBougainvilleaCluster(
              bloomMesh,
              addVectors(p, scaleVector(cDir, 0.042 + c * 0.028)),
              cDir,
              0.056 + rng() * 0.024,
              accent,
              recipe.lod,
            );
          }
        }
      }
      continue;
    }

    if (species === 'monstera-philodendron') {
      const nodes = recipe.lod === 0 ? 7 : 4;
      for (let i = 1; i <= nodes; i++) {
        const t = 0.12 + (i / (nodes + 1)) * 0.84;
        const p = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.55 + rng() * 0.95);
        const petDir = normalizeVector([Math.cos(yaw) * 0.78, 0.38, Math.sin(yaw) * 0.78 + 0.25]);
        const petLen = 0.15 + rng() * 0.08;
        const leafOrigin = addVectors(p, scaleVector(petDir, petLen));

        appendCappedBezierTube(stemMesh, {
          curve: {
            p0: p,
            p1: addVectors(p, scaleVector(petDir, petLen * 0.45)),
            p2: addVectors(p, addVectors(scaleVector(petDir, petLen * 0.85), [0, 0.032, 0])),
            p3: leafOrigin,
          },
          segments: 5,
          sides: 5,
          radiusStart: 0.0095,
          radiusEnd: 0.0058,
          colorStart: secondary,
          colorEnd: primary,
          capStart: false,
          capEnd: true,
        });

        const leafDir = normalizeVector([petDir[0], -0.20 - 0.20 * params.formFactor, petDir[2]]);
        const colA = scaleVector(primary, 0.82 + rng() * 0.22);
        const colB = mixVectors(colA, accent, 0.32);
        appendHighResBotanicalLeaf(leafMesh, {
          origin: leafOrigin,
          direction: leafDir,
          length: 0.28 + rng() * 0.10,
          width: 0.24 + rng() * 0.08,
          shape: 'tropical-split',
          rows: recipe.lod === 0 ? 12 : 7,
          cols: recipe.lod === 0 ? 6 : 4,
          arch: 0.14,
          droop: 0.26,
          cup: 0.06,
          vFold: 0.08,
          colorBase: colA,
          colorTip: colB,
          midribColor: accent,
          windBase: t * 0.35,
          windTip: t * 0.75,
          splitSeed: s * 4.7 + i * 2.1,
        });

        if (recipe.lod < 2) {
          const rLen = 0.24 + rng() * 0.28;
          appendCappedBezierTube(stemMesh, {
            curve: {
              p0: p,
              p1: [p[0] + sideSign * 0.03, p[1] - rLen * 0.35, p[2] - 0.03],
              p2: [p[0] + sideSign * 0.01, p[1] - rLen * 0.72, p[2] - 0.05],
              p3: [p[0] + sideSign * 0.04, Math.max(0.02, p[1] - rLen), p[2] - 0.02],
            },
            segments: 5,
            sides: 4,
            radiusStart: 0.0055,
            radiusEnd: 0.0022,
            colorStart: [0.34, 0.24, 0.14],
            colorEnd: [0.24, 0.16, 0.09],
            capStart: false,
            capEnd: true,
          });
        }
      }
      continue;
    }

    if (species === 'morning-glory') {
      const nodes = recipe.lod === 0 ? 12 : 6;
      for (let i = 1; i <= nodes; i++) {
        const t = i / (nodes + 1);
        const p = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.65 + rng() * 1.1);
        const lDir = normalizeVector([Math.cos(yaw) * 0.82, -0.18 * params.formFactor + 0.10, Math.sin(yaw) * 0.82]);
        const colA = scaleVector(primary, 0.84 + rng() * 0.22);
        const leafOrigin = addVectors(p, scaleVector(lDir, 0.034));
        appendClosedPole(stemMesh, {
          start: p,
          end: leafOrigin,
          radiusStart: 0.0032,
          radiusEnd: 0.002,
          sides: 4,
          segments: 1,
          colorStart: secondary,
          colorEnd: colA,
          capStart: false,
          capEnd: true,
        });
        appendHighResBotanicalLeaf(leafMesh, {
          origin: leafOrigin,
          direction: lDir,
          length: 0.12 + rng() * 0.038,
          width: 0.11 + rng() * 0.035,
          shape: 'cordate',
          rows: recipe.lod === 0 ? 6 : 3,
          cols: recipe.lod === 0 ? 4 : 2,
          arch: 0.10,
          droop: 0.24,
          cup: 0.07,
          vFold: 0.06,
          colorBase: colA,
          colorTip: mixVectors(colA, [0.80, 0.94, 0.44], 0.22),
          windBase: t * 0.35,
          windTip: t * 0.72,
        });

        if (recipe.lod === 0 && i % 2 === 0) {
          appendHelicalTendril(stemMesh, p, [sideSign * 0.72, 0.45, 0.52], 0.13, secondary);
        }

        if (params.accentFactor > 0.18 && rng() < 0.30 + params.accentFactor * 0.45) {
          const fDir = normalizeVector([lDir[0] * 0.65, 0.35, Math.abs(lDir[2]) + 0.45]);
          appendTrumpetBlossom(
            bloomMesh,
            addVectors(p, scaleVector(fDir, 0.02)),
            fDir,
            0.088,
            0.060 + rng() * 0.016,
            accent,
            recipe.lod,
          );
        }
      }
      continue;
    }

    // Default: English Ivy (Hedera) — lush dense light-facing overlapping mosaic of 3- & 5-lobed palmate leaves + clinging aerial rootlets
    const leafRings = recipe.lod === 0 ? 18 : recipe.lod === 1 ? 10 : 6;
    for (let i = 1; i <= leafRings; i++) {
      const t = i / (leafRings + 1);
      const p = sampleBezierPoint(vineCurve, t).position;
      const sideSign = (i + s) % 2 === 0 ? 1 : -1;

      // Tiny clinging ivy aerial rootlets along back of stem
      if (recipe.lod === 0 && i % 2 === 0) {
        appendClosedPole(stemMesh, {
          start: p,
          end: [p[0] + sideSign * 0.012, p[1] - 0.014, p[2] - 0.024],
          radiusStart: 0.002,
          radiusEnd: 0.0008,
          sides: 3,
          segments: 1,
          colorStart: [0.34, 0.25, 0.16],
          colorEnd: [0.24, 0.18, 0.11],
          capStart: false,
          capEnd: true,
        });
      }

      // Paired staggered forward-facing leaves per node so the vine reads as a lush living ivy curtain
      const pairCount = recipe.lod === 0 ? 2 : 1;
      let lDir: Vector3Tuple = [0, 0, 1];
      for (let pair = 0; pair < pairCount; pair++) {
        const pSign = pair === 0 ? sideSign : -sideSign;
        const spreadX = pSign * (0.48 + rng() * 0.48);
        const forwardZ = 0.56 + rng() * 0.42;
        const leafPitchY = -0.22 * params.formFactor + (pair === 0 ? 0.06 : -0.10) + (rng() - 0.5) * 0.16;
        const curDir = normalizeVector([spreadX, leafPitchY, forwardZ]);
        if (pair === 0) lDir = curDir;

        const leafRad = pair === 0 ? 0.098 + rng() * 0.042 : 0.076 + rng() * 0.032;
        const colA = scaleVector(primary, (pair === 0 ? 0.78 : 0.68) + rng() * 0.26);
        const colB = mixVectors(colA, accent, 0.26);
        const nodePos: Vector3Tuple = pair === 0 ? p : [p[0], p[1] - 0.022, p[2] + 0.012];
        const leafOrigin = addVectors(nodePos, scaleVector(curDir, leafRad * 0.34));

        appendClosedPole(stemMesh, {
          start: nodePos,
          end: leafOrigin,
          radiusStart: 0.0038,
          radiusEnd: 0.0022,
          sides: 4,
          segments: 1,
          colorStart: secondary,
          colorEnd: colA,
          capStart: false,
          capEnd: true,
        });

        appendPalmateBotanicalLeaf(leafMesh, {
          origin: leafOrigin,
          direction: curDir,
          radius: leafRad,
          lobes: (i + pair) % 2 === 0 ? 5 : 3,
          rings: recipe.lod === 0 ? 4 : 3,
          angularSteps: recipe.lod === 0 ? 16 : 12,
          droop: 0.18,
          cup: 0.06,
          veinDepth: 0.036,
          colorCenter: colA,
          colorMargin: colB,
          veinColor: mixVectors(accent, [0.92, 0.98, 0.76], 0.50),
          windBase: t * 0.35,
          windTip: t * 0.72,
          roll: pSign * 0.18,
          seedPhase: s * 3.1 + i + pair * 1.7,
        });
      }

      if (params.accentFactor > 0.35 && rng() < params.accentFactor * 0.30) {
        const bloomNormal = normalizeVector(addVectors(lDir, [0, 0.45, 0]));
        appendSculptedStarFlower(bloomMesh, leafMesh, {
          center: addVectors(p, scaleVector(bloomNormal, 0.03)),
          normal: bloomNormal,
          radius: 0.038 + rng() * 0.012,
          petalCount: 5,
          petalColorBase: mixVectors(accent, [0.95, 0.94, 0.72], 0.40),
          petalColorTip: [0.98, 0.98, 0.92],
          centerColor: [0.92, 0.80, 0.24],
          sepalColor: primary,
          cup: 0.16,
          wind: t * 0.6,
          rows: recipe.lod === 0 ? 4 : 2,
          cols: recipe.lod === 0 ? 4 : 2,
        });
      }
    }
  }

  alignMeshesToGround([stemMesh, leafMesh, bloomMesh]);
  return bloomMesh.positions.length > 0 ? [stemMesh, leafMesh, bloomMesh] : [stemMesh, leafMesh];
}

// ============================================================================
// 4. LEAF LITTER (5 BOTANICAL VARIETIES — LOBED LEAVES, SAMARAS, ACORNS, PINECONES)
// ============================================================================

/** High-resolution deeply 7-sinuate-lobed Oak leaf (Quercus) with slender curved petiole & dappled weathered curl. */
function appendOakLeaf(
  leafMesh: PlantMeshBuffers<PropMeshSlot>,
  twigMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  length: number,
  width: number,
  curl: number,
  twist: number,
  colorBase: ReadonlyVector3Tuple,
  colorTip: ReadonlyVector3Tuple,
  stemCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  seed: number,
): void {
  const fwd = normalizeVector(direction);
  const worldUp: Vector3Tuple = Math.abs(fwd[1]) > 0.94 ? [0, 0, 1] : [0, 1, 0];
  const right = normalizeVector(crossProduct(worldUp, fwd));
  const up = normalizeVector(crossProduct(fwd, right));

  const petLen = length * 0.18;
  const bladeOrigin = addVectors(origin, scaleVector(fwd, petLen));
  if (lod < 2) {
    appendClosedPole(twigMesh, {
      start: origin,
      end: addVectors(bladeOrigin, scaleVector(fwd, length * 0.05)),
      radiusStart: 0.0024,
      radiusEnd: 0.0016,
      sides: 4,
      segments: 1,
      colorStart: stemCol,
      colorEnd: colorBase,
      capStart: true,
      capEnd: false,
    });
  }

  const rows = lod === 0 ? 12 : 7;
  const cols = lod === 0 ? 6 : 4;
  const startV = leafMesh.positions.length / 3;
  const startI = leafMesh.indices.length;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const baseEnv =
      Math.pow(Math.sin(Math.pow(v, 0.78) * Math.PI), 0.74) * lerp(0.55, 1.15, Math.sin(v * Math.PI * 0.72));
    const lobeWave = 0.66 + 0.42 * Math.sin(v * Math.PI * 6.5 - 0.65) * Math.sin(v * Math.PI);
    const halfW = width * 0.5 * clamp(baseEnv * lobeWave, 0.02, 1.18);
    const along = length * v;
    const archY = length * (0.07 * Math.sin(v * Math.PI) + curl * 0.095 * v * v);
    const lt = twist * v;
    const ct = Math.cos(lt);
    const st = Math.sin(lt);
    const rVec = addVectors(scaleVector(right, ct), scaleVector(up, st));
    const uVec = addVectors(scaleVector(up, ct), scaleVector(right, -st));

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const side = (u - 0.5) * 2;
      const absSide = Math.abs(side);
      const gentleCup = width * (0.045 + curl * 0.065) * side * side * Math.sin(v * Math.PI);
      const edgeRipple = width * 0.024 * absSide * Math.sin(v * Math.PI * 5 + side * 2 + seed);
      const pos = addVectors(
        bladeOrigin,
        addVectors(
          scaleVector(fwd, along),
          addVectors(scaleVector(rVec, side * halfW), scaleVector(uVec, archY + gentleCup + edgeRipple)),
        ),
      );
      let col = mixVectors(colorBase, colorTip, Math.pow(v, 0.85));
      // Subtle weathered dark forest aging spots
      const spot = Math.sin(v * 11 + seed) * Math.cos(side * 7 + seed * 1.7);
      if (spot > 0.62) col = scaleVector(col, 0.76);
      const midrib = Math.exp(-Math.pow(absSide / 0.14, 2)) * 0.28;
      appendMeshVertex(leafMesh, pos, uVec, u, v, mixVectors(col, stemCol, midrib), 0.05 + 0.10 * v);
    }
  }

  appendQuadGridIndices(leafMesh, startV, rows, cols);
  recomputeSmoothGridNormals(leafMesh, startV, startI, rows, cols, { weldPeriodicColumn: false });
}

/** Crisp 5-lobed Acer Maple leaf with slender petiole and gentle autumn curl. */
function appendMapleLeaf(
  leafMesh: PlantMeshBuffers<PropMeshSlot>,
  twigMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  radius: number,
  curl: number,
  roll: number,
  colorCenter: ReadonlyVector3Tuple,
  colorMargin: ReadonlyVector3Tuple,
  stemCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  seed: number,
): void {
  const fwd = normalizeVector(direction);
  const petLen = radius * 0.58;
  const bladeOrigin = addVectors(origin, scaleVector(fwd, petLen));
  if (lod < 2) {
    appendClosedPole(twigMesh, {
      start: origin,
      end: addVectors(bladeOrigin, scaleVector(fwd, radius * 0.14)),
      radiusStart: 0.0022,
      radiusEnd: 0.0014,
      sides: 4,
      segments: 1,
      colorStart: stemCol,
      colorEnd: colorCenter,
      capStart: true,
      capEnd: false,
    });
  }

  appendPalmateBotanicalLeaf(leafMesh, {
    origin: bladeOrigin,
    direction: fwd,
    radius,
    lobes: 5,
    rings: lod === 0 ? 6 : 4,
    angularSteps: lod === 0 ? 34 : 18,
    droop: -0.05 * curl,
    cup: 0.065 + curl * 0.05,
    veinDepth: 0.025,
    colorCenter,
    colorMargin,
    veinColor: mixVectors(colorCenter, [0.96, 0.84, 0.38], 0.35),
    windBase: 0.04,
    windTip: 0.14,
    roll,
    seedPhase: seed,
  });
}

/** Sculpted V-paired winged Acer Maple Samara ("helicopter seed") resting in maple/autumn leaf litter! */
function appendMapleSamara(
  wingMesh: PlantMeshBuffers<PropMeshSlot>,
  nutMesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  yaw: number,
  scale: number,
  wingCol: ReadonlyVector3Tuple,
  seedCol: ReadonlyVector3Tuple,
): void {
  for (const side of [-1, 1] as const) {
    const a = yaw + side * 0.58;
    const dir = normalizeVector([Math.cos(a), 0.14, Math.sin(a)]);
    const nutCenter = addVectors(origin, scaleVector(dir, scale * 0.14));
    // Plump oval basal seed nutlet
    appendSeamlessLatheSolid(nutMesh, {
      center: nutCenter,
      axis: dir,
      height: scale * 0.28,
      rings: 5,
      sides: 7,
      radiusFn: t => scale * 0.095 * Math.pow(Math.sin(t * Math.PI), 0.6),
      colorFn: t => mixVectors(seedCol, wingCol, t * 0.45),
    });
    // Papery asymmetric maple seed wing extending outward from the nutlet
    appendHighResBotanicalLeaf(wingMesh, {
      origin: nutCenter,
      direction: dir,
      length: scale * 0.86,
      width: scale * 0.28,
      shape: 'lanceolate',
      rows: 5,
      cols: 3,
      arch: 0.06,
      droop: 0.04,
      cup: 0.04,
      vFold: 0.02,
      colorBase: mixVectors(seedCol, wingCol, 0.5),
      colorTip: wingCol,
      windBase: 0.02,
      windTip: 0.08,
    });
  }
}

/** Sculpted 3D Oak Acorn: glossy oval nut + pointed tip + textured cross-hatched woody cupule cap + tiny stem. */
function appendAcorn(
  nutMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  axis: ReadonlyVector3Tuple,
  length: number,
  nutCol: ReadonlyVector3Tuple,
  capCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dir = normalizeVector(axis);
  const rad = length * 0.36;
  appendSeamlessLatheSolid(nutMesh, {
    center,
    axis: dir,
    height: length,
    rings: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 14 : 8,
    radiusFn: t => {
      if (t > 0.92) return rad * 0.08 * (1 - (t - 0.92) / 0.08);
      return rad * Math.pow(Math.sin(t * Math.PI), 0.56) * lerp(0.92, 0.78, t);
    },
    colorFn: t => mixVectors(scaleVector(nutCol, 0.78), scaleVector(nutCol, 1.15), clamp(t * 1.1, 0, 1)),
  });

  const capCenter = addVectors(center, scaleVector(dir, -length * 0.32));
  appendSeamlessLatheSolid(capMesh, {
    center: capCenter,
    axis: dir,
    height: length * 0.42,
    rings: lod === 0 ? 7 : 4,
    sides: lod === 0 ? 14 : 8,
    radiusFn: (t, a) => {
      const cup = rad * 1.12 * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.72);
      const scaleTex = 1 + 0.08 * Math.abs(Math.sin(a * 6 + t * 14));
      return cup * scaleTex;
    },
    colorFn: (t, a) => {
      const bump = 0.80 + 0.26 * Math.abs(Math.sin(a * 6 + t * 14));
      return scaleVector(capCol, bump);
    },
  });

  const stemStart = addVectors(center, scaleVector(dir, -length * 0.50));
  appendClosedPole(capMesh, {
    start: stemStart,
    end: addVectors(stemStart, scaleVector(dir, -length * 0.24)),
    radiusStart: rad * 0.14,
    radiusEnd: rad * 0.10,
    sides: 4,
    segments: 1,
    colorStart: capCol,
    colorEnd: scaleVector(capCol, 0.8),
    capStart: false,
    capEnd: true,
  });
}

/** Natural curved forked woodland twig resting inside leaf litter. */
function appendForkedTwig(
  twigMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  yaw: number,
  length: number,
  barkCol: ReadonlyVector3Tuple,
  rng: () => number,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const sideX = -dz;
  const sideZ = dx;
  const p0: Vector3Tuple = [center[0] - dx * length * 0.5, 0.014, center[2] - dz * length * 0.5];
  const p1: Vector3Tuple = [center[0] - dx * length * 0.12 + sideX * 0.03, 0.038 + rng() * 0.02, center[2] - dz * length * 0.12 + sideZ * 0.03];
  const p2: Vector3Tuple = [center[0] + dx * length * 0.18 - sideX * 0.02, 0.028 + rng() * 0.02, center[2] + dz * length * 0.18 - sideZ * 0.02];
  const p3: Vector3Tuple = [center[0] + dx * length * 0.5, 0.018 + rng() * 0.02, center[2] + dz * length * 0.5];
  const curve: BezierPoints = { p0, p1, p2, p3 };

  appendCappedBezierTube(twigMesh, {
    curve,
    segments: 6,
    sides: 5,
    radiusStart: 0.010,
    radiusEnd: 0.0042,
    colorStart: barkCol,
    colorEnd: scaleVector(barkCol, 0.84),
    capStart: true,
    capEnd: true,
  });

  const forkBase = sampleBezierPoint(curve, 0.48).position;
  const fSide = rng() > 0.5 ? 1 : -1;
  const fEnd: Vector3Tuple = [
    forkBase[0] + (dx * 0.55 + sideX * fSide * 0.72) * length * 0.42,
    forkBase[1] + 0.025,
    forkBase[2] + (dz * 0.55 + sideZ * fSide * 0.72) * length * 0.42,
  ];
  appendCappedBezierTube(twigMesh, {
    curve: { p0: forkBase, p1: mixVectors(forkBase, fEnd, 0.38), p2: mixVectors(forkBase, fEnd, 0.72), p3: fEnd },
    segments: 4,
    sides: 4,
    radiusStart: 0.0062,
    radiusEnd: 0.0028,
    colorStart: barkCol,
    colorEnd: scaleVector(barkCol, 0.8),
    capStart: false,
    capEnd: true,
  });
}

export function generateLeafLitterBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const species = (params.subType as LeafLitterSpecies | undefined) ?? 'autumn-mix';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-litter-${species}`));

  const litterMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const twigMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const maxR = params.width * 0.5;
  const curl = clamp(params.formFactor, 0.15, 1.0);

  if (species === 'pine-needles') {
    const bundleCount = clamp(Math.round(params.detailCount * (recipe.lod === 0 ? 5.6 : 3.0)), 32, 128);
    for (let i = 0; i < bundleCount; i++) {
      const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.45;
      const r = Math.sqrt((i + 0.4) / bundleCount) * maxR;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const mound = Math.pow(Math.max(0, 1 - r / Math.max(0.05, maxR)), 1.35) * params.height * 0.36;
      const baseY = 0.008 + mound + (i % 4) * 0.004;
      const baseYaw = rng() * TAU;
      const tone = i % 3 === 0 ? primary : i % 3 === 1 ? accent : mixVectors(primary, secondary, 0.5);
      const colA = scaleVector(tone, 0.78 + rng() * 0.28);
      const colB = mixVectors(colA, accent, 0.35);

      const perBundle = recipe.lod === 0 ? 3 : 2;
      for (let n = 0; n < perBundle; n++) {
        const nyaw = baseYaw + (n - 1) * 0.22 + (rng() - 0.5) * 0.10;
        const nLen = 0.14 + rng() * 0.09;
        appendHighResBotanicalLeaf(litterMesh, {
          origin: [cx, baseY + n * 0.003, cz],
          direction: normalizeVector([Math.cos(nyaw), 0.04 + (rng() - 0.4) * 0.08, Math.sin(nyaw)]),
          length: nLen,
          width: 0.011 + rng() * 0.005,
          shape: 'lanceolate',
          rows: 4,
          cols: 2,
          arch: 0.06,
          droop: 0.08,
          cup: 0.03,
          vFold: 0.03,
          colorBase: colA,
          colorTip: colB,
          windBase: 0.03,
          windTip: 0.10,
        });
      }
    }

    const coneCount = clamp(Math.round(3 + params.accentFactor * 4), 2, 7);
    const coneDark = scaleVector(secondary, 0.74);
    const coneTip = mixVectors(secondary, accent, 0.42);
    for (let c = 0; c < coneCount; c++) {
      const ca = c * GOLDEN_ANGLE + 0.6;
      const cr = (0.14 + rng() * 0.54) * maxR;
      const cyaw = rng() * TAU;
      const coneLen = 0.11 + rng() * 0.055;
      const coneR = coneLen * 0.38;
      appendPinecone(
        twigMesh,
        [Math.cos(ca) * cr, coneR * 0.85 + 0.012, Math.sin(ca) * cr],
        normalizeVector([Math.cos(cyaw), 0.18 + rng() * 0.16, Math.sin(cyaw)]),
        coneLen,
        coneR,
        coneDark,
        coneTip,
        recipe.lod,
      );
    }

    const twigCount = Math.max(2, Math.round(3 * params.accentFactor));
    for (let t = 0; t < twigCount; t++) {
      const ang = rng() * TAU;
      const dist = rng() * maxR * 0.55;
      appendForkedTwig(twigMesh, [Math.cos(ang) * dist, 0.015, Math.sin(ang) * dist], rng() * TAU, 0.28 + rng() * 0.22, secondary, rng);
    }

    alignMeshesToGround([litterMesh, twigMesh]);
    return [litterMesh, twigMesh];
  }

  // Broadleaf botanical litter modes: cohesive 3-lobe wind-blown overlapping drift + rich humus understory
  const densityMult = species === 'tropical-fronds' ? 2.6 : 4.8;
  const leafCount = clamp(
    Math.round(params.detailCount * (recipe.lod === 0 ? densityMult : recipe.lod === 1 ? densityMult * 0.68 : densityMult * 0.42)),
    26,
    112,
  );
  const driftCenters: ReadonlyArray<readonly [number, number, number]> = [
    [0, 0, maxR * 0.64],
    [maxR * 0.26, maxR * 0.18, maxR * 0.48],
    [-maxR * 0.24, -maxR * 0.15, maxR * 0.46],
  ];

  for (let i = 0; i < leafCount; i++) {
    const isUnderstory = i < Math.floor(leafCount * 0.42);
    const drift = driftCenters[i % driftCenters.length]!;
    const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.42;
    const localFrac = Math.pow(((i + 0.35) / leafCount), 0.56);
    const r = localFrac * drift[2] * (0.86 + 0.18 * Math.sin(a * 2 + 0.5) * params.irregularity);
    const cx = drift[0] + Math.cos(a) * r;
    const cz = drift[1] + Math.sin(a) * r;
    const distFromOrigin = Math.hypot(cx, cz);
    const yaw = rng() * TAU;
    const dir = normalizeVector([Math.cos(yaw), (rng() - 0.44) * 0.12 * curl, Math.sin(yaw)]);
    const moundFalloff = Math.pow(Math.max(0, 1 - distFromOrigin / Math.max(0.05, maxR * 0.85)), 1.25);
    const layerY = isUnderstory
      ? 0.004 + moundFalloff * params.height * 0.22 + (i % 3) * 0.003
      : 0.015 + moundFalloff * params.height * 0.50 + (i % 6) * 0.006;

    const palettePick = i % 5;
    const baseTone =
      palettePick === 0
        ? scaleVector(primary, 0.88)
        : palettePick === 1
          ? accent
          : palettePick === 2
            ? mixVectors(primary, accent, 0.46)
            : palettePick === 3
              ? mixVectors(primary, secondary, 0.45)
              : mixVectors(primary, [0.74, 0.14, 0.06], 0.38);
    // Understory decomposing leaves are darker/humus-stained for rich natural woodland bed depth!
    const colA = isUnderstory
      ? scaleVector(mixVectors(baseTone, secondary, 0.52), 0.54 + rng() * 0.16)
      : scaleVector(baseTone, 0.78 + rng() * 0.26);
    const colB = isUnderstory ? scaleVector(colA, 1.12) : mixVectors(colA, accent, 0.32);
    const effCurl = isUnderstory ? curl * 0.42 : curl;

    if (species === 'maple-palmate' || (species === 'autumn-mix' && i % 3 === 0)) {
      const rad = 0.110 + rng() * 0.056;
      appendMapleLeaf(
        litterMesh,
        twigMesh,
        [cx - Math.cos(yaw) * rad * 0.55, layerY, cz - Math.sin(yaw) * rad * 0.55],
        dir,
        rad,
        effCurl,
        (rng() - 0.5) * 0.32,
        colA,
        colB,
        secondary,
        recipe.lod,
        i * 1.9,
      );
    } else if (species === 'oak-acorns' || (species === 'autumn-mix' && i % 3 === 1)) {
      const len = 0.192 + rng() * 0.078;
      const wid = len * (0.58 + rng() * 0.14);
      appendOakLeaf(
        litterMesh,
        twigMesh,
        [cx - Math.cos(yaw) * len * 0.5, layerY, cz - Math.sin(yaw) * len * 0.5],
        dir,
        len,
        wid,
        effCurl,
        (rng() - 0.5) * 0.28,
        colA,
        colB,
        secondary,
        recipe.lod,
        i * 2.3,
      );
    } else if (species === 'tropical-fronds') {
      const len = 0.27 + rng() * 0.15;
      const isSplit = i % 2 === 0;
      const wid = isSplit ? len * 0.68 : len * 0.42;
      const petOrigin: Vector3Tuple = [cx - Math.cos(yaw) * len * 0.55, layerY, cz - Math.sin(yaw) * len * 0.55];
      const bladeOrigin = addVectors(petOrigin, scaleVector(dir, len * 0.16));
      if (recipe.lod < 2) {
        appendClosedPole(twigMesh, {
          start: petOrigin,
          end: bladeOrigin,
          radiusStart: 0.0042,
          radiusEnd: 0.0026,
          sides: 4,
          segments: 1,
          colorStart: secondary,
          colorEnd: colA,
          capStart: true,
          capEnd: false,
        });
      }
      appendHighResBotanicalLeaf(litterMesh, {
        origin: bladeOrigin,
        direction: dir,
        length: len,
        width: wid,
        shape: isSplit ? 'tropical-split' : 'cordate',
        rows: recipe.lod === 0 ? 10 : 6,
        cols: recipe.lod === 0 ? 6 : 4,
        arch: 0.08,
        droop: 0.05 * effCurl,
        cup: 0.055 * effCurl,
        vFold: 0.04,
        twist: (rng() - 0.5) * 0.26,
        colorBase: colA,
        colorTip: colB,
        windBase: 0.04,
        windTip: 0.14,
        splitSeed: i * 2.7,
      });
    } else {
      const len = 0.154 + rng() * 0.064;
      const wid = len * (0.64 + rng() * 0.14);
      const petOrigin: Vector3Tuple = [cx - Math.cos(yaw) * len * 0.5, layerY, cz - Math.sin(yaw) * len * 0.5];
      const bladeOrigin = addVectors(petOrigin, scaleVector(dir, len * 0.18));
      if (recipe.lod < 2) {
        appendClosedPole(twigMesh, {
          start: petOrigin,
          end: bladeOrigin,
          radiusStart: 0.0022,
          radiusEnd: 0.0014,
          sides: 4,
          segments: 1,
          colorStart: secondary,
          colorEnd: colA,
          capStart: true,
          capEnd: false,
        });
      }
      appendHighResBotanicalLeaf(litterMesh, {
        origin: bladeOrigin,
        direction: dir,
        length: len,
        width: wid,
        shape: 'serrated',
        rows: recipe.lod === 0 ? 8 : 5,
        cols: recipe.lod === 0 ? 5 : 3,
        arch: 0.07 * effCurl,
        droop: -0.04 * effCurl,
        cup: 0.06 * effCurl,
        vFold: 0.035,
        twist: (rng() - 0.5) * 0.25,
        colorBase: colA,
        colorTip: colB,
        windBase: 0.04,
        windTip: 0.14,
        splitSeed: i * 1.7,
      });
    }
  }

  // Winged 3D Maple Samara helicopter seeds nestled in maple-palmate (4-7) & autumn-mix (2-3)
  if (species === 'maple-palmate' || species === 'autumn-mix') {
    const samaraCount = species === 'maple-palmate' ? clamp(Math.round(4 + params.accentFactor * 4), 3, 7) : 3;
    const wingCol = mixVectors(accent, [0.84, 0.68, 0.34], 0.55);
    const seedCol = mixVectors(secondary, [0.56, 0.36, 0.18], 0.50);
    for (let k = 0; k < samaraCount; k++) {
      const sa = k * GOLDEN_ANGLE + 1.4;
      const sr = (0.16 + rng() * 0.56) * maxR;
      appendMapleSamara(
        litterMesh,
        twigMesh,
        [Math.cos(sa) * sr, 0.026 + (k % 3) * 0.006, Math.sin(sa) * sr],
        rng() * TAU,
        0.072 + rng() * 0.022,
        wingCol,
        seedCol,
      );
    }
  }

  // Sculpted 3D oak acorns nestled in oak-acorns (5-8) and autumn-mix (3)
  if (species === 'oak-acorns' || species === 'autumn-mix') {
    const acornCount = species === 'oak-acorns' ? clamp(Math.round(4 + params.accentFactor * 5), 3, 8) : 3;
    const nutCol = mixVectors(primary, [0.58, 0.34, 0.14], 0.55);
    const capCol = scaleVector(secondary, 0.82);
    for (let k = 0; k < acornCount; k++) {
      const aa = k * GOLDEN_ANGLE + 0.9;
      const ar = (0.14 + rng() * 0.52) * maxR;
      const ayaw = rng() * TAU;
      const aLen = 0.068 + rng() * 0.022;
      appendAcorn(
        twigMesh,
        twigMesh,
        [Math.cos(aa) * ar, aLen * 0.34 + 0.014, Math.sin(aa) * ar],
        normalizeVector([Math.cos(ayaw), 0.14 + rng() * 0.18, Math.sin(ayaw)]),
        aLen,
        nutCol,
        capCol,
        recipe.lod,
      );
    }
  }

  const twigCount = Math.max(2, Math.round(4 * params.accentFactor));
  for (let t = 0; t < twigCount; t++) {
    const ang = rng() * TAU;
    const dist = rng() * maxR * 0.55;
    appendForkedTwig(twigMesh, [Math.cos(ang) * dist, 0.015, Math.sin(ang) * dist], rng() * TAU, 0.26 + rng() * 0.24, secondary, rng);
  }

  alignMeshesToGround([litterMesh, twigMesh]);
  return twigMesh.positions.length > 0 ? [litterMesh, twigMesh] : [litterMesh];
}
