import { appendClosedPole, appendFlatDiskCap } from '../../core/geometry/botanical-primitives';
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
import type { FlowerVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

function appendCurvedTube(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  r0: number,
  r1: number,
  rings: number,
  sides: number,
  baseColor: Vector3Tuple,
  tipColor: Vector3Tuple,
  windStart: number,
  windEnd: number,
): void {
  const start = mesh.positions.length / 3;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const next = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const prev = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(next, prev));
    const r = r0 + (r1 - r0) * t;
    const col = mixVectors(baseColor, tipColor, t);
    const wind = windStart + (windEnd - windStart) * t * t;
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const n = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      appendMeshVertex(mesh, addVectors(center, scaleVector(n, r)), n, s / sides, t, col, wind);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
  const startTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 0.05), sampleCubicBezier(curve, 0)));
  const endTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 1), sampleCubicBezier(curve, 0.95)));
  if (r0 > 1e-4) appendFlatDiskCap(mesh, curve[0], scaleVector(startTan, -1), r0, sides, scaleVector(baseColor, 0.88), windStart);
  if (r1 > 1e-4) appendFlatDiskCap(mesh, curve[3], endTan, r1, sides, tipColor, windEnd);
}

/**
 * Sculpted doubly-curved botanical petal or leaf blade with finite-difference surface normals.
 * Supports smooth rounded apical arcs (`tipRoundness`) and subtle heart notches (`tipNotch`)
 * so petals like Rose, Tulip, and Daisy have authentic rounded margins instead of pinched points.
 */
function appendBotanicalBlade(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: Vector3Tuple,
  forward: Vector3Tuple,
  upHint: Vector3Tuple,
  length: number,
  maxWidth: number,
  archUp: number,
  tipReflex: number,
  cupping: number,
  widthProfile: (v: number) => number,
  baseColor: Vector3Tuple,
  midColor: Vector3Tuple,
  tipColor: Vector3Tuple,
  segsL: number,
  segsW: number,
  windBase: number,
  windTip: number,
  tipRoundness = 0,
  tipNotch = 0,
  speckleColor?: Vector3Tuple,
): void {
  const fwd = normalizeVector(forward);
  const side = normalizeVector(crossProduct(fwd, upHint));
  const up = normalizeVector(crossProduct(side, fwd));
  const start = mesh.positions.length / 3;

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const s = (u - 0.5) * 2;
    const absS = Math.abs(s);
    const w = s * maxWidth * 0.5 * widthProfile(v);
    const roundPull = tipRoundness > 0 ? tipRoundness * Math.pow(v, 2.1) * (s * s) * length : 0;
    const notchPull = tipNotch > 0 ? tipNotch * Math.pow(v, 3.0) * (1 - absS) * length : 0;
    const along = Math.max(0, length * v - roundPull - notchPull);
    const arch = length * (archUp * Math.sin(Math.PI * Math.pow(v, 0.85)) - tipReflex * v * v * v);
    const cup = cupping * maxWidth * (Math.pow(absS, 1.65) - 0.34) * Math.sin(Math.PI * clamp(v, 0.04, 0.96));
    return addVectors(
      origin,
      addVectors(
        scaleVector(fwd, along),
        addVectors(scaleVector(side, w), scaleVector(up, arch + cup)),
      ),
    );
  };

  for (let i = 0; i <= segsL; i++) {
    const v = i / segsL;
    const col = v < 0.5
      ? mixVectors(baseColor, midColor, v * 2)
      : mixVectors(midColor, tipColor, (v - 0.5) * 2);
    const wind = windBase + (windTip - windBase) * v;
    for (let j = 0; j <= segsW; j++) {
      const u = j / segsW;
      const p = evalLocal(u, v);
      const du = 0.04;
      const dv = 0.04;
      const pU0 = evalLocal(clamp(u - du, 0, 1), v);
      const pU1 = evalLocal(clamp(u + du, 0, 1), v);
      const pV0 = evalLocal(u, clamp(v - dv, 0, 1));
      const pV1 = evalLocal(u, clamp(v + dv, 0, 1));
      const n = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)));
      const midrib = 1 - 0.07 * Math.exp(-Math.pow((u - 0.5) * 8, 2));
      let vertexCol = scaleVector(col, midrib);
      if (speckleColor && v > 0.16 && v < 0.62 && Math.abs(u - 0.5) < 0.34) {
        const dotWave = Math.sin(v * 34 + u * 22) * Math.cos(v * 26 - u * 28);
        if (dotWave > 0.45) {
          vertexCol = mixVectors(vertexCol, speckleColor, clamp((dotWave - 0.45) * 1.4, 0, 0.72));
        }
      }
      appendMeshVertex(mesh, p, n, u, v, vertexCol, wind);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, segsW);
}

/** Domed receptacle / seed head / floret disc base at the center of composite flowers. */
function appendFlowerDisc(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  radius: number,
  domeHeight: number,
  innerColor: Vector3Tuple,
  outerColor: Vector3Tuple,
  rings: number,
  sides: number,
  windWeight: number,
): void {
  const frame = createOrthonormalBasis(axis);
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const rad = radius * Math.sin(t * Math.PI * 0.54);
    const h = domeHeight * Math.cos(t * Math.PI * 0.5) - (t > 0.85 ? domeHeight * 0.28 * ((t - 0.85) / 0.15) : 0);
    const col = mixVectors(innerColor, outerColor, Math.pow(t, 1.45));
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const seedBump = 1 + 0.045 * Math.sin(a * 13 + t * 24) * Math.sin(t * Math.PI);
      const radialDir = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const p = addVectors(
        center,
        addVectors(scaleVector(radialDir, rad * seedBump), scaleVector(frame.forward, h * seedBump)),
      );
      const n = normalizeVector(addVectors(scaleVector(frame.forward, Math.cos(t * Math.PI * 0.42)), scaleVector(radialDir, Math.sin(t * Math.PI * 0.42))));
      appendMeshVertex(mesh, p, n, 0.5 + 0.5 * t * Math.cos(a), 0.5 + 0.5 * t * Math.sin(a), col, windWeight);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/**
 * Populates a composite flower disc (Sunflower / Daisy) with authentic 3D Fibonacci phyllotaxis
 * florets / achenes arranged along golden-angle spirals so the disc reads as deeply textured and botanical.
 */
function appendPhyllotaxisFlorets(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: Vector3Tuple,
  axis: Vector3Tuple,
  discRadius: number,
  domeHeight: number,
  floretCount: number,
  isSunflower: boolean,
  coreColor: Vector3Tuple,
  pollenRingColor: Vector3Tuple,
  windWeight: number,
): void {
  const frame = createOrthonormalBasis(axis);
  for (let i = 0; i < floretCount; i++) {
    const frac = (i + 0.5) / floretCount;
    const rNorm = Math.sqrt(frac);
    const theta = i * GOLDEN_ANGLE;
    const radialDir = addVectors(scaleVector(frame.right, Math.cos(theta)), scaleVector(frame.up, Math.sin(theta)));
    const radPos = discRadius * 0.94 * rNorm;
    const domeY = domeHeight * Math.cos(rNorm * Math.PI * 0.48);
    const basePos = addVectors(
      center,
      addVectors(scaleVector(radialDir, radPos), scaleVector(frame.forward, domeY)),
    );

    // Sunflower outer disc florets erupt into a vibrant golden-pollen ring surrounding matte dark center achenes
    const isPollenRing = isSunflower && rNorm > 0.64 && rNorm < 0.94;
    const floretColor = isSunflower
      ? isPollenRing
        ? mixVectors(pollenRingColor, coreColor, 0.22 + 0.18 * Math.sin(i * 1.7))
        : scaleVector(coreColor, 0.72 + 0.26 * ((i * 7) % 5) / 4)
      : mixVectors(coreColor, pollenRingColor, clamp(rNorm * 0.85, 0, 1));
    const tipColor = isPollenRing
      ? mixVectors(pollenRingColor, [1.0, 0.88, 0.22], 0.35)
      : scaleVector(floretColor, 1.18);

    const pipR = discRadius * (isSunflower ? (isPollenRing ? 0.064 : 0.056) : 0.095);
    const pipH = discRadius * (isSunflower ? (isPollenRing ? 0.13 : 0.072) : 0.105);
    const upDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.92), scaleVector(radialDir, rNorm * 0.38)));
    const tipPos = addVectors(basePos, scaleVector(upDir, pipH));
    const pipFrame = createOrthonormalBasis(upDir);

    const tipIdx = mesh.positions.length / 3;
    appendMeshVertex(mesh, tipPos, upDir, 0.5, 1, tipColor, windWeight);
    const sides = 4;
    const ringStart = mesh.positions.length / 3;
    for (let s = 0; s < sides; s++) {
      const a = (TAU * s) / sides + theta;
      const dir = addVectors(scaleVector(pipFrame.right, Math.cos(a)), scaleVector(pipFrame.up, Math.sin(a)));
      const p = addVectors(basePos, scaleVector(dir, pipR));
      const n = normalizeVector(addVectors(scaleVector(dir, 0.75), scaleVector(upDir, 0.65)));
      appendMeshVertex(mesh, p, n, s / sides, 0, floretColor, windWeight);
    }
    for (let s = 0; s < sides; s++) {
      mesh.indices.push(ringStart + s, ringStart + ((s + 1) % sides), tipIdx);
    }
  }
}

/** Calyx sepals / involucral phyllaries wrapping cleanly underneath the flower receptacle. */
function appendCalyxSepals(
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  headBase: Vector3Tuple,
  headAxis: Vector3Tuple,
  radius: number,
  sepalCount: number,
  stemColor: Vector3Tuple,
  leafTipColor: Vector3Tuple,
  lod: 0 | 1 | 2,
  windWeight: number,
  layers = 1,
): void {
  const frame = createOrthonormalBasis(headAxis);
  const segsL = lod === 0 ? 4 : 2;
  const segsW = lod === 0 ? 2 : 1;

  for (let layer = 0; layer < layers; layer++) {
    const layerRatio = layers > 1 ? layer / (layers - 1) : 0;
    const count = layer === 0 ? sepalCount : Math.max(5, Math.round(sepalCount * 0.8));
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count + 0.3 + layer * (Math.PI / count);
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const dir = normalizeVector(addVectors(scaleVector(radial, 0.88 - layerRatio * 0.14), scaleVector(frame.forward, -0.18 - layerRatio * 0.24)));
      appendBotanicalBlade(
        foliageMesh,
        addVectors(headBase, scaleVector(frame.forward, -radius * (0.06 + layerRatio * 0.10))),
        dir,
        frame.forward,
        radius * (0.64 + layerRatio * 0.14),
        radius * (0.26 - layerRatio * 0.04),
        0.10,
        0.26 + layerRatio * 0.10,
        -0.16,
        v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.72)) * (1 - 0.32 * v),
        scaleVector(stemColor, 0.80),
        stemColor,
        leafTipColor,
        segsL,
        segsW,
        windWeight,
        windWeight,
      );
    }
  }
}

function appendSingleFlowerHead(
  petalsMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  variant: FlowerVariant,
  headPos: Vector3Tuple,
  headAxis: Vector3Tuple,
  diameter: number,
  petalCountInput: number,
  bloomOpen: number,
  curvature: number,
  irregularity: number,
  petalPrimary: Vector3Tuple,
  petalShade: Vector3Tuple,
  petalHighlight: Vector3Tuple,
  accentColor: Vector3Tuple,
  stemColor: Vector3Tuple,
  leafTipColor: Vector3Tuple,
  rng: () => number,
  lod: 0 | 1 | 2,
  windWeight: number,
): void {
  const frame = createOrthonormalBasis(headAxis);
  const rad = diameter * 0.5;
  const segsL = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const segsW = lod === 0 ? 5 : lod === 1 ? 3 : 2;

  // Calyx / involucral phyllaries underneath receptacle
  appendCalyxSepals(
    foliageMesh,
    headPos,
    headAxis,
    rad * (variant === 'sunflower' ? 0.98 : variant === 'rose' ? 0.78 : 0.70),
    variant === 'sunflower' ? 14 : 5,
    stemColor,
    leafTipColor,
    lod,
    windWeight,
    variant === 'sunflower' ? 2 : 1,
  );

  if (variant === 'daisy' || variant === 'sunflower') {
    const isSunflower = variant === 'sunflower';
    const discR = rad * (isSunflower ? 0.48 : 0.31);
    const discH = discR * (isSunflower ? 0.22 : 0.38);
    const discInner = isSunflower ? scaleVector(accentColor, 0.58) : scaleVector(accentColor, 0.86);
    const discOuter = isSunflower ? scaleVector(accentColor, 0.82) : mixVectors(accentColor, [1.0, 0.88, 0.24], 0.28);

    // Green fleshy cup backing the sunflower receptacle
    if (isSunflower) {
      appendFlowerDisc(
        foliageMesh,
        addVectors(headPos, scaleVector(frame.forward, -discH * 0.15)),
        scaleVector(frame.forward, -1),
        discR * 1.06,
        discH * 1.1,
        scaleVector(stemColor, 0.78),
        stemColor,
        lod === 0 ? 5 : 3,
        lod === 0 ? 14 : 9,
        windWeight,
      );
    }

    appendFlowerDisc(
      petalsMesh,
      addVectors(headPos, scaleVector(frame.forward, discH * 0.08)),
      frame.forward,
      discR,
      discH,
      discInner,
      discOuter,
      lod === 0 ? 5 : 3,
      lod === 0 ? 14 : 9,
      windWeight,
    );

    // 3D Fibonacci phyllotaxis seed achenes + golden pollen floret ring
    const floretCount = isSunflower
      ? (lod === 0 ? 84 : lod === 1 ? 38 : 16)
      : (lod === 0 ? 34 : lod === 1 ? 18 : 8);
    const pollenColor = isSunflower
      ? mixVectors(petalPrimary, [0.96, 0.72, 0.12], 0.42)
      : mixVectors(accentColor, [1.0, 0.90, 0.32], 0.35);
    appendPhyllotaxisFlorets(
      petalsMesh,
      addVectors(headPos, scaleVector(frame.forward, discH * 0.08)),
      frame.forward,
      discR,
      discH,
      floretCount,
      isSunflower,
      discInner,
      pollenColor,
      windWeight,
    );

    const layers = 2;
    const baseCount = Math.max(8, Math.round(petalCountInput * (lod === 2 ? 0.65 : 1)));
    for (let layer = 0; layer < layers; layer++) {
      const count = layer === 0 ? baseCount : Math.max(6, Math.round(baseCount * 0.88));
      for (let i = 0; i < count; i++) {
        const angle = (TAU * i) / count + layer * (Math.PI / count) + (rng() - 0.5) * 0.10 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        const pitch = (1 - bloomOpen) * 1.15 + (layer === 0 ? 0.10 : -0.05) + (rng() - 0.5) * 0.08 * irregularity;
        const dir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(frame.forward, Math.sin(pitch))));
        const petalOrigin = addVectors(headPos, addVectors(scaleVector(radial, discR * 0.86), scaleVector(frame.forward, layer === 0 ? 0.005 : -0.004)));
        const petalLen = rad * (isSunflower ? 0.72 : 0.84) * (0.92 + rng() * 0.16 * irregularity);
        const petalW = (TAU * discR) / count * (isSunflower ? 1.82 : 1.24);
        const warmBase = isSunflower
          ? mixVectors(petalShade, [0.85, 0.38, 0.02], 0.36)
          : mixVectors(petalShade, accentColor, 0.08);
        const sunTip = isSunflower
          ? mixVectors(petalPrimary, [1.0, 0.88, 0.18], 0.22)
          : petalHighlight;

        appendBotanicalBlade(
          petalsMesh,
          petalOrigin,
          dir,
          frame.forward,
          petalLen,
          petalW,
          0.10 * curvature,
          0.20 * curvature * bloomOpen,
          isSunflower ? 0.16 : 0.10,
          v => {
            if (isSunflower) {
              // Broad elliptic-lanceolate Helianthus ligule tapering smoothly to a soft tip
              return 0.28 + 0.72 * Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.74)) * (1.06 - 0.16 * v);
            }
            // Broad rounded ligulate daisy ray petal
            return 0.36 + 0.64 * Math.pow(Math.sin(Math.PI * clamp(v, 0.02, 0.98)), 0.55);
          },
          warmBase,
          petalPrimary,
          sunTip,
          segsL,
          segsW,
          windWeight,
          windWeight,
          isSunflower ? 0.10 : 0.16,
        );
      }
    }
    return;
  }

  if (variant === 'tulip') {
    // Classic 6 plush, broad, softly rounded cupped chalice tepals in 2 alternating 3-petal whorls
    const count = Math.max(6, Math.round(petalCountInput));
    const innerCount = Math.ceil(count / 2);
    const outerCount = count - innerCount;

    // Central 3-lobed tulip ovary + 6 upright dark-anthered stamens nestled inside the chalice
    const ovaryTop = addVectors(headPos, scaleVector(frame.forward, rad * 0.58));
    appendCurvedTube(
      foliageMesh,
      [headPos, mixVectors(headPos, ovaryTop, 0.4), mixVectors(headPos, ovaryTop, 0.8), ovaryTop],
      rad * 0.09,
      rad * 0.065,
      3,
      5,
      scaleVector(leafTipColor, 0.85),
      mixVectors(leafTipColor, [0.92, 0.94, 0.52], 0.45),
      windWeight,
      windWeight,
    );
    const stamenCount = lod === 2 ? 3 : 6;
    const antherCol = mixVectors(accentColor, [0.16, 0.08, 0.12], 0.48);
    for (let s = 0; s < stamenCount; s++) {
      const a = (TAU * s) / stamenCount;
      const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const sBase = addVectors(headPos, scaleVector(radial, rad * 0.10));
      const sTip = addVectors(headPos, addVectors(scaleVector(radial, rad * 0.15), scaleVector(frame.forward, rad * 0.54)));
      appendCurvedTube(
        petalsMesh,
        [sBase, mixVectors(sBase, sTip, 0.45), mixVectors(sBase, sTip, 0.8), sTip],
        rad * 0.022,
        rad * 0.036,
        2,
        4,
        accentColor,
        antherCol,
        windWeight,
        windWeight,
      );
    }

    const drawWhorl = (whorlCount: number, isOuter: boolean) => {
      for (let i = 0; i < whorlCount; i++) {
        const angle = (TAU * i) / whorlCount + (isOuter ? Math.PI / whorlCount : 0) + (rng() - 0.5) * 0.07 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        const spread = (isOuter ? 0.30 : 0.18) + bloomOpen * (isOuter ? 0.46 : 0.30);
        const dir = normalizeVector(addVectors(scaleVector(radial, spread), scaleVector(frame.forward, 1)));
        const origin = addVectors(headPos, scaleVector(radial, rad * (isOuter ? 0.14 : 0.07)));

        appendBotanicalBlade(
          petalsMesh,
          origin,
          dir,
          scaleVector(radial, -1),
          rad * (isOuter ? 1.56 : 1.48),
          rad * 0.98,
          0.28 * (1.12 - bloomOpen * 0.32),
          -0.08 * (1 - curvature * 0.8),
          0.44, // Deep plush tulip goblet cupping!
          v => {
            if (v < 0.62) return 0.28 + 0.72 * Math.sin((v / 0.62) * Math.PI * 0.5);
            const t = (v - 0.62) / 0.38;
            return 0.56 + 0.44 * Math.cos(t * Math.PI * 0.5);
          },
          mixVectors(petalShade, accentColor, 0.24),
          petalPrimary,
          petalHighlight,
          segsL + 1,
          Math.max(2, segsW),
          windWeight,
          windWeight,
          0.22, // Smoothly rounded tulip tepal crown!
        );
      }
    };
    drawWhorl(innerCount, false);
    drawWhorl(outerCount, true);
    return;
  }

  if (variant === 'rose') {
    // High-centered spiral velvety garden rose: swollen green rose hip + tight conical inner spiral
    // surrounded by lush broad rounded petals with gently reflexed outer upper margins.
    appendFlowerDisc(
      foliageMesh,
      addVectors(headPos, scaleVector(frame.forward, -rad * 0.06)),
      scaleVector(frame.forward, -1),
      rad * 0.32,
      rad * 0.34,
      scaleVector(stemColor, 0.84),
      stemColor,
      4,
      8,
      windWeight,
    );

    const totalPetals = Math.max(18, Math.round(petalCountInput * 3.0 * (lod === 2 ? 0.65 : 1)));
    for (let i = 0; i < totalPetals; i++) {
      const progress = i / Math.max(1, totalPetals - 1); // 0 = tight spiral heart, 1 = outer cupped/reflexed petals
      const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.10 * irregularity;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      // Inner petals stand steep and curled inward to form the rose's signature high-centered spiral cone;
      // outer petals open into a lush goblet while keeping rounded, softly rolled lips.
      const tilt = 0.05 + Math.pow(progress, 1.18) * (0.20 + bloomOpen * 0.54);
      const dir = normalizeVector(addVectors(scaleVector(radial, Math.sin(tilt)), scaleVector(frame.forward, Math.cos(tilt))));
      const ringR = rad * (0.03 + progress * 0.28);
      const origin = addVectors(
        headPos,
        addVectors(scaleVector(radial, ringR), scaleVector(frame.forward, (1 - progress * 0.85) * rad * 0.14)),
      );

      const pLen = rad * (0.86 + progress * 0.58);
      const pWidth = rad * (0.68 + progress * 0.64);
      const baseCol = mixVectors(accentColor, petalShade, progress * 0.72);
      const midCol = mixVectors(petalShade, petalPrimary, 0.22 + progress * 0.78);
      const tipCol = mixVectors(petalPrimary, petalHighlight, progress * 0.65);

      appendBotanicalBlade(
        petalsMesh,
        origin,
        dir,
        scaleVector(radial, -1),
        pLen,
        pWidth,
        0.24 * (1 - progress * 0.35),
        (progress < 0.28 ? -0.14 : 0.20 * (progress - 0.18) * curvature), // Tight inward inner curl -> soft cupped outer lip!
        0.44 * (1 - progress * 0.24),
        v => {
          // Broad obovate-orbicular rose petal silhouette that stays wide across the rounded crown!
          if (v < 0.58) return 0.28 + 0.72 * Math.sin((v / 0.58) * Math.PI * 0.5);
          const t = (v - 0.58) / 0.42;
          return 0.64 + 0.36 * Math.cos(t * Math.PI * 0.5);
        },
        baseCol,
        midCol,
        tipCol,
        segsL,
        Math.max(3, segsW),
        windWeight,
        windWeight,
        0.24, // Plush rounded velvet rose crown — zero pointy triangles!
        progress > 0.35 ? 0.045 : 0, // Subtle heart dimple on outer rose petals
      );
    }
    return;
  }

  // Lily (Lilium): dramatic 6-tepal trumpet star with deeply recurved tips, subtle midrib freckles,
  // central 3-lobed pale-green pistil, and 6 protruding stamens with horizontal terracotta anthers!
  const count = Math.max(6, Math.round(petalCountInput));
  const throatColor = mixVectors(petalShade, leafTipColor, 0.42);
  const freckleColor = mixVectors(accentColor, [0.48, 0.12, 0.08], 0.45);
  for (let i = 0; i < count; i++) {
    const isOuter = i % 2 === 1;
    const angle = (TAU * i) / count + (rng() - 0.5) * 0.08 * irregularity;
    const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
    const flare = 0.32 + bloomOpen * 0.72 + (isOuter ? 0.10 : 0);
    const dir = normalizeVector(addVectors(scaleVector(radial, flare), scaleVector(frame.forward, 0.80)));
    const origin = addVectors(headPos, scaleVector(radial, rad * 0.07));

    appendBotanicalBlade(
      petalsMesh,
      origin,
      dir,
      frame.forward,
      rad * 1.42,
      rad * (isOuter ? 0.58 : 0.66),
      0.18,
      0.64 * curvature * bloomOpen, // Signature graceful recurved Lilium tepal tips!
      0.24,
      v => Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.66)),
      throatColor,
      petalPrimary,
      petalHighlight,
      segsL + 1,
      Math.max(2, segsW),
      windWeight,
      windWeight,
      0.06,
      0,
      freckleColor,
    );
  }

  // Central protruding pistil + 3-lobed pale-green stigma
  const stigmaTip = addVectors(headPos, scaleVector(frame.forward, rad * 1.08));
  const stigmaMid = addVectors(headPos, scaleVector(frame.forward, rad * 0.56));
  const pistilCol = mixVectors(leafTipColor, [0.86, 0.94, 0.58], 0.45);
  appendCurvedTube(
    foliageMesh,
    [headPos, stigmaMid, mixVectors(stigmaMid, stigmaTip, 0.65), stigmaTip],
    rad * 0.024,
    rad * 0.020,
    3,
    5,
    throatColor,
    pistilCol,
    windWeight,
    windWeight,
  );
  appendFlowerDisc(
    foliageMesh,
    stigmaTip,
    frame.forward,
    rad * 0.062,
    rad * 0.048,
    pistilCol,
    scaleVector(pistilCol, 0.82),
    2,
    6,
    windWeight,
  );

  // 6 graceful protruding stamen filaments + distinct T-shaped terracotta-orange pollen anthers
  const stamenCount = lod === 2 ? 3 : 6;
  const filamentColor = mixVectors(petalHighlight, leafTipColor, 0.35);
  for (let s = 0; s < stamenCount; s++) {
    const angle = (TAU * s) / stamenCount + 0.25;
    const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
    const tangent = addVectors(scaleVector(frame.right, -Math.sin(angle)), scaleVector(frame.up, Math.cos(angle)));
    const tip = addVectors(
      headPos,
      addVectors(scaleVector(frame.forward, rad * 0.94), scaleVector(radial, rad * 0.36 * bloomOpen)),
    );
    const mid = addVectors(
      headPos,
      addVectors(scaleVector(frame.forward, rad * 0.54), scaleVector(radial, rad * 0.12)),
    );
    appendCurvedTube(
      petalsMesh,
      [headPos, mid, mixVectors(mid, tip, 0.6), tip],
      rad * 0.018,
      rad * 0.012,
      3,
      4,
      throatColor,
      filamentColor,
      windWeight,
      windWeight,
    );
    // Cross-mounted oblong Lilium versatile pollen anther
    const antherDir = normalizeVector(addVectors(scaleVector(tangent, 0.72), scaleVector(radial, 0.68)));
    const antherA = addVectors(tip, scaleVector(antherDir, -rad * 0.095));
    const antherB = addVectors(tip, scaleVector(antherDir, rad * 0.095));
    appendCurvedTube(
      petalsMesh,
      [antherA, tip, tip, antherB],
      rad * 0.040,
      rad * 0.038,
      2,
      5,
      accentColor,
      scaleVector(accentColor, 1.15),
      windWeight,
      windWeight,
    );
  }
}

/** Appends a pinnate compound rose leaf (petiole + 1 terminal + 2 pairs of lateral oval-serrated leaflets). */
function appendCompoundRoseLeaf(
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  attach: Vector3Tuple,
  leafYaw: number,
  leafLen: number,
  stemBase: Vector3Tuple,
  stemMid: Vector3Tuple,
  leafTip: Vector3Tuple,
  lod: 0 | 1 | 2,
  windBase: number,
  windTip: number,
): void {
  const dir = normalizeVector([Math.cos(leafYaw), 0.34, Math.sin(leafYaw)]);
  const side = normalizeVector(crossProduct(dir, [0, 1, 0]));
  const rachisEnd = addVectors(attach, scaleVector(dir, leafLen * 0.68));
  const lowerNode = addVectors(attach, scaleVector(dir, leafLen * 0.28));
  const upperNode = addVectors(attach, scaleVector(dir, leafLen * 0.48));

  appendCurvedTube(
    foliageMesh,
    [attach, lowerNode, upperNode, rachisEnd],
    leafLen * 0.022,
    leafLen * 0.011,
    4,
    5,
    stemBase,
    stemMid,
    windBase,
    windTip,
  );

  const leafletSegsL = lod === 0 ? 6 : 3;
  const leafletSegsW = lod === 0 ? 4 : 2;
  const leafletProfile = (v: number): number => {
    const base = Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.76));
    const serr = 0.93 + 0.07 * Math.sin(v * Math.PI * 14);
    return base * serr;
  };

  // Terminal leaflet
  appendBotanicalBlade(
    foliageMesh,
    rachisEnd,
    normalizeVector(addVectors(dir, [0, -0.14, 0])),
    [0, 1, 0],
    leafLen * 0.54,
    leafLen * 0.38,
    0.12,
    0.26,
    0.16,
    leafletProfile,
    stemBase,
    stemMid,
    leafTip,
    leafletSegsL,
    leafletSegsW,
    windBase,
    windTip,
    0.08,
  );

  // Two opposite pairs of lateral serrated leaflets (upper larger, lower smaller — classic Rosa leaf)
  const nodePairs: readonly [Vector3Tuple, number][] = lod === 2
    ? [[upperNode, 0.44]]
    : [
        [upperNode, 0.44],
        [lowerNode, 0.34],
      ];
  for (const [node, scale] of nodePairs) {
    for (const s of [-1, 1] as const) {
      const latDir = normalizeVector(addVectors(scaleVector(dir, 0.45), addVectors(scaleVector(side, s * 0.86), [0, -0.12, 0])));
      appendBotanicalBlade(
        foliageMesh,
        node,
        latDir,
        [0, 1, 0],
        leafLen * scale,
        leafLen * scale * 0.68,
        0.10,
        0.24,
        0.16,
        leafletProfile,
        stemBase,
        stemMid,
        leafTip,
        leafletSegsL,
        leafletSegsW,
        windBase,
        windTip,
        0.08,
      );
    }
  }
}

export function generateFlowerPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as FlowerVariant;
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petalsMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const petalPrimary = srgbHexToLinear(params.primaryColor);
  const petalShade = scaleVector(petalPrimary, 0.72);
  const petalHighlight = mixVectors(petalPrimary, [1, 1, 1], 0.14);
  const stemBase = scaleVector(srgbHexToLinear(params.secondaryColor), 0.72);
  const stemMid = srgbHexToLinear(params.secondaryColor);
  const leafTip = mixVectors(stemMid, [0.75, 0.88, 0.42], 0.24);
  const accentColor = srgbHexToLinear(params.accentColor);

  const stemCount = Math.max(1, Math.min(5, Math.round(params.depth)));
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `flower-${variant}`));
  const stemRings = recipe.lod === 0 ? 10 : recipe.lod === 1 ? 7 : 4;
  const stemSides = recipe.lod === 0 ? 7 : recipe.lod === 1 ? 5 : 4;

  for (let s = 0; s < stemCount; s++) {
    const isHero = s === 0;
    const a = (TAU * s) / Math.max(1, stemCount) + (rng() - 0.5) * 0.45;
    const spreadDist = isHero ? 0 : params.width * (0.28 + rng() * 0.35);
    const heightScale = isHero ? 1 : 0.74 + rng() * 0.22;
    const stemH = params.height * heightScale;
    const headDiam = params.width * (isHero ? 1 : 0.78 + rng() * 0.18);

    const leanAngle = isHero
      ? (variant === 'sunflower' || variant === 'lily' ? Math.PI * 0.25 + (rng() - 0.5) * 0.35 : rng() * TAU)
      : a;
    const leanMag = stemH * (0.08 + params.irregularity * 0.18 + (isHero ? 0 : 0.12));
    const basePos: Vector3Tuple = [Math.cos(a) * spreadDist * 0.32, 0, Math.sin(a) * spreadDist * 0.32];
    const p1: Vector3Tuple = [
      basePos[0] + Math.cos(leanAngle) * leanMag * 0.25,
      stemH * 0.34,
      basePos[2] + Math.sin(leanAngle) * leanMag * 0.25,
    ];
    const p2: Vector3Tuple = [
      basePos[0] + Math.cos(leanAngle) * leanMag * 0.72,
      stemH * 0.74,
      basePos[2] + Math.sin(leanAngle) * leanMag * 0.72,
    ];
    const topPos: Vector3Tuple = [
      basePos[0] + Math.cos(leanAngle) * leanMag,
      stemH,
      basePos[2] + Math.sin(leanAngle) * leanMag,
    ];

    const stemCurve: CubicBezierCurve = [basePos, p1, p2, topPos];
    const stemR = Math.max(0.0045, headDiam * (variant === 'sunflower' ? 0.062 : 0.044));
    appendCurvedTube(foliageMesh, stemCurve, stemR * 1.25, stemR * 0.78, stemRings, stemSides, stemBase, stemMid, 0, 0.85);

    // Authentic curved crimson-tinted prickles (thorns) along rose stems at LOD 0-1
    if (variant === 'rose' && recipe.lod < 2) {
      const thornCount = recipe.lod === 0 ? 7 : 4;
      const thornCol = mixVectors(stemBase, [0.46, 0.14, 0.12], 0.55);
      for (let th = 0; th < thornCount; th++) {
        const thT = 0.14 + (th / thornCount) * 0.68;
        const thBase = sampleCubicBezier(stemCurve, thT);
        const thAng = th * GOLDEN_ANGLE + a;
        const thTip: Vector3Tuple = [
          thBase[0] + Math.cos(thAng) * stemR * 2.8,
          thBase[1] - stemR * 1.1,
          thBase[2] + Math.sin(thAng) * stemR * 2.8,
        ];
        appendClosedPole(foliageMesh, {
          start: thBase,
          end: thTip,
          radiusStart: stemR * 0.48,
          radiusEnd: stemR * 0.06,
          sides: 4,
          segments: 2,
          colorStart: stemMid,
          colorEnd: thornCol,
          capStart: false,
          capEnd: true,
          windStart: thT * 0.5,
          windEnd: thT * 0.5,
        });
      }
    }

    // Species-specific leaves attached cleanly along each stem
    const leafCount = variant === 'tulip' ? 3 : variant === 'sunflower' ? 6 : variant === 'lily' ? 6 : 4;
    for (let l = 0; l < leafCount; l++) {
      const t = variant === 'tulip' ? 0.06 + l * 0.09 : 0.16 + (l / leafCount) * 0.56;
      const attach = sampleCubicBezier(stemCurve, t);
      const leafYaw = l * GOLDEN_ANGLE + a + 0.5;
      const leafLen = stemH * (variant === 'tulip' ? 0.64 : variant === 'sunflower' ? 0.32 : variant === 'rose' ? 0.30 : 0.32) * (1 - t * 0.24);

      if (variant === 'rose') {
        appendCompoundRoseLeaf(
          foliageMesh,
          attach,
          leafYaw,
          leafLen,
          stemBase,
          stemMid,
          leafTip,
          recipe.lod,
          t * 0.5,
          clamp(t + 0.35, 0, 1),
        );
        continue;
      }

      const leafOut: Vector3Tuple = [Math.cos(leafYaw), variant === 'tulip' ? 0.80 : 0.42, Math.sin(leafYaw)];
      const leafW = leafLen * (variant === 'tulip' ? 0.26 : variant === 'sunflower' ? 0.76 : variant === 'lily' ? 0.20 : 0.44);

      appendBotanicalBlade(
        foliageMesh,
        attach,
        leafOut,
        [0, 1, 0],
        leafLen,
        leafW,
        variant === 'tulip' ? 0.14 : 0.18,
        variant === 'tulip' ? 0.22 : 0.34,
        0.20,
        v => {
          if (variant === 'sunflower') {
            // Short slender petiole transitioning into a broad cordate serrated Helianthus leaf
            if (v < 0.22) return 0.10 + (v / 0.22) * 0.14;
            const u = (v - 0.22) / 0.78;
            const cordate = Math.sin(Math.PI * Math.pow(clamp(u, 0.01, 0.99), 0.58)) * (1.12 - 0.22 * u);
            const serr = 0.95 + 0.05 * Math.sin(u * Math.PI * 14);
            return cordate * serr;
          }
          if (variant === 'tulip') {
            return Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.99), 0.65));
          }
          if (v < 0.14) return 0.10 + (v / 0.14) * 0.15;
          const u = (v - 0.14) / 0.86;
          return Math.sin(Math.PI * Math.pow(clamp(u, 0.01, 0.99), 0.72));
        },
        stemBase,
        stemMid,
        leafTip,
        recipe.lod === 0 ? 7 : 4,
        recipe.lod === 0 ? 4 : 2,
        t * 0.5,
        clamp(t + 0.35, 0, 1),
      );
    }

    // Face flower head naturally slightly forward/upward toward the viewer & sky
    const headTilt: Vector3Tuple =
      variant === 'sunflower'
        ? [Math.cos(leanAngle) * 0.78, 0.64, Math.sin(leanAngle) * 0.78]
        : variant === 'lily'
          ? [Math.cos(leanAngle) * 0.58, 0.82, Math.sin(leanAngle) * 0.58]
          : [Math.cos(leanAngle) * 0.24, 1.0, Math.sin(leanAngle) * 0.24];

    appendSingleFlowerHead(
      petalsMesh,
      foliageMesh,
      variant,
      topPos,
      normalizeVector(headTilt),
      headDiam,
      params.detailCount,
      isHero ? params.accentFactor : clamp(params.accentFactor * (0.72 + rng() * 0.32), 0.15, 1),
      params.formFactor,
      params.irregularity,
      petalPrimary,
      petalShade,
      petalHighlight,
      accentColor,
      stemMid,
      leafTip,
      rng,
      recipe.lod,
      0.88,
    );
  }

  alignMeshesToGround([foliageMesh, petalsMesh]);
  return [foliageMesh, petalsMesh];
}
