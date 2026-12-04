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
}

/** Sculpted doubly-curved botanical petal or leaf blade with finite-difference surface normals. */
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
): void {
  const fwd = normalizeVector(forward);
  const side = normalizeVector(crossProduct(fwd, upHint));
  const up = normalizeVector(crossProduct(side, fwd));
  const start = mesh.positions.length / 3;

  const evalLocal = (u: number, v: number): Vector3Tuple => {
    const w = (u - 0.5) * 2 * maxWidth * 0.5 * widthProfile(v);
    const along = length * v;
    const arch = length * (archUp * Math.sin(Math.PI * Math.pow(v, 0.85)) - tipReflex * v * v * v);
    const cup = cupping * maxWidth * (Math.pow(Math.abs(u - 0.5) * 2, 1.6) - 0.32) * Math.sin(Math.PI * clamp(v, 0.04, 0.96));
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
      // Subtle midrib darkening for botanical crispness
      const midrib = 1 - 0.08 * Math.exp(-Math.pow((u - 0.5) * 8, 2));
      appendMeshVertex(mesh, p, n, u, v, scaleVector(col, midrib), wind);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, segsW);
}

/** Domed receptacle / seed head / floret disc at the center of the flower. */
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
    const rad = radius * Math.sin(t * Math.PI * 0.55);
    const h = domeHeight * Math.cos(t * Math.PI * 0.5) - (t > 0.85 ? domeHeight * 0.25 * ((t - 0.85) / 0.15) : 0);
    // Phyllotaxis texture micro-bump on seed discs (daisy/sunflower)
    const col = mixVectors(innerColor, outerColor, Math.pow(t, 1.35));
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const seedBump = 1 + 0.04 * Math.sin(a * 13 + t * 24) * Math.sin(t * Math.PI);
      const radialDir = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const p = addVectors(
        center,
        addVectors(scaleVector(radialDir, rad * seedBump), scaleVector(frame.forward, h * seedBump)),
      );
      const n = normalizeVector(addVectors(scaleVector(frame.forward, Math.cos(t * Math.PI * 0.45)), scaleVector(radialDir, Math.sin(t * Math.PI * 0.45))));
      appendMeshVertex(mesh, p, n, 0.5 + 0.5 * t * Math.cos(a), 0.5 + 0.5 * t * Math.sin(a), col, windWeight);
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/** Calyx sepals wrapping underneath the flower head cleanly into the stem. */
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
): void {
  const frame = createOrthonormalBasis(headAxis);
  const segsL = lod === 0 ? 4 : 2;
  const segsW = lod === 0 ? 2 : 1;

  for (let i = 0; i < sepalCount; i++) {
    const a = (TAU * i) / sepalCount + 0.3;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const dir = normalizeVector(addVectors(scaleVector(radial, 0.85), scaleVector(frame.forward, -0.22)));
    appendBotanicalBlade(
      foliageMesh,
      addVectors(headBase, scaleVector(frame.forward, -radius * 0.08)),
      dir,
      frame.forward,
      radius * 0.62,
      radius * 0.24,
      0.10,
      0.24,
      -0.18,
      v => Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.7)) * (1 - 0.35 * v),
      scaleVector(stemColor, 0.82),
      stemColor,
      leafTipColor,
      segsL,
      segsW,
      windWeight,
      windWeight,
    );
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
  const segsL = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  const segsW = lod === 0 ? 4 : lod === 1 ? 2 : 1;

  // Calyx underneath receptacle
  appendCalyxSepals(
    foliageMesh,
    headPos,
    headAxis,
    rad * (variant === 'sunflower' ? 0.95 : 0.72),
    variant === 'sunflower' ? 12 : 5,
    stemColor,
    leafTipColor,
    lod,
    windWeight,
  );

  if (variant === 'daisy' || variant === 'sunflower') {
    const isSunflower = variant === 'sunflower';
    const discR = rad * (isSunflower ? 0.52 : 0.34);
    const discH = discR * (isSunflower ? 0.32 : 0.42);
    const discInner = isSunflower ? scaleVector(accentColor, 0.72) : scaleVector(accentColor, 0.85);
    const discOuter = isSunflower ? mixVectors(accentColor, petalPrimary, 0.28) : mixVectors(accentColor, [1, 0.9, 0.4], 0.25);

    appendFlowerDisc(
      petalsMesh,
      addVectors(headPos, scaleVector(frame.forward, discH * 0.15)),
      frame.forward,
      discR,
      discH,
      discInner,
      discOuter,
      lod === 0 ? 6 : 4,
      lod === 0 ? 14 : 9,
      windWeight,
    );

    const layers = isSunflower ? 2 : 2;
    const baseCount = Math.max(8, Math.round(petalCountInput * (lod === 2 ? 0.65 : 1)));
    for (let layer = 0; layer < layers; layer++) {
      const count = layer === 0 ? baseCount : Math.max(6, Math.round(baseCount * 0.85));
      for (let i = 0; i < count; i++) {
        const angle = (TAU * i) / count + layer * (Math.PI / count) + (rng() - 0.5) * 0.12 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        // Openness tilts petals from upright bud (0.12) to full radiant disc (1.0)
        const pitch = (1 - bloomOpen) * 1.15 + (layer === 0 ? 0.08 : -0.06) + (rng() - 0.5) * 0.10 * irregularity;
        const dir = normalizeVector(addVectors(scaleVector(radial, Math.cos(pitch)), scaleVector(frame.forward, Math.sin(pitch))));
        const petalOrigin = addVectors(headPos, addVectors(scaleVector(radial, discR * 0.84), scaleVector(frame.forward, layer === 0 ? 0.004 : -0.003)));
        const petalLen = rad * (isSunflower ? 0.66 : 0.82) * (0.90 + rng() * 0.20 * irregularity);
        const petalW = (TAU * discR) / count * (isSunflower ? 1.48 : 1.18);

        appendBotanicalBlade(
          petalsMesh,
          petalOrigin,
          dir,
          frame.forward,
          petalLen,
          petalW,
          0.08 * curvature,
          0.22 * curvature * bloomOpen,
          isSunflower ? 0.18 : 0.12,
          v => {
            if (isSunflower) return Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.72)) * (1.05 - 0.2 * v);
            return Math.pow(Math.sin(Math.PI * clamp(v, 0.01, 0.99)), 0.65);
          },
          mixVectors(petalShade, accentColor, isSunflower ? 0.24 : 0.10),
          petalPrimary,
          petalHighlight,
          segsL,
          segsW,
          windWeight,
          windWeight,
        );
      }
    }
    return;
  }

  if (variant === 'tulip') {
    // Classic 6 deeply-cupped chalice tepals in 2 overlapping 3-petal whorls
    const count = Math.max(6, Math.round(petalCountInput));
    const innerCount = Math.ceil(count / 2);
    const outerCount = count - innerCount;

    // Small yellow stamen crown tucked inside the chalice
    appendFlowerDisc(
      petalsMesh,
      addVectors(headPos, scaleVector(frame.forward, rad * 0.24)),
      frame.forward,
      rad * 0.16,
      rad * 0.28,
      scaleVector(accentColor, 0.8),
      accentColor,
      4,
      8,
      windWeight,
    );

    const drawWhorl = (whorlCount: number, isOuter: boolean) => {
      for (let i = 0; i < whorlCount; i++) {
        const angle = (TAU * i) / whorlCount + (isOuter ? Math.PI / whorlCount : 0) + (rng() - 0.5) * 0.08 * irregularity;
        const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
        // Tulip petals rise steeply upward and open gracefully with bloomOpen
        const spread = (isOuter ? 0.28 : 0.16) + bloomOpen * (isOuter ? 0.52 : 0.34);
        const dir = normalizeVector(addVectors(scaleVector(radial, spread), scaleVector(frame.forward, 1)));
        const origin = addVectors(headPos, scaleVector(radial, rad * (isOuter ? 0.15 : 0.08)));

        appendBotanicalBlade(
          petalsMesh,
          origin,
          dir,
          scaleVector(radial, -1),
          rad * (isOuter ? 1.58 : 1.48),
          rad * 0.92,
          0.26 * (1.15 - bloomOpen * 0.35),
          -0.10 * (1 - curvature * 0.8),
          0.42, // deep chalice cupping inward!
          v => Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.62)),
          mixVectors(petalShade, accentColor, 0.22),
          petalPrimary,
          petalHighlight,
          segsL + 1,
          Math.max(2, segsW),
          windWeight,
          windWeight,
        );
      }
    };
    drawWhorl(innerCount, false);
    drawWhorl(outerCount, true);
    return;
  }

  if (variant === 'rose') {
    // Authentic spiral-layered velvety rose: 4 concentric whorls curling outward from tight bud core
    const totalPetals = Math.max(14, Math.round(petalCountInput * 2.6 * (lod === 2 ? 0.65 : 1)));
    for (let i = 0; i < totalPetals; i++) {
      const progress = i / Math.max(1, totalPetals - 1); // 0 = tight center bud, 1 = outer ruffled petals
      const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.12 * irregularity;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      const tilt = 0.08 + progress * (0.28 + bloomOpen * 0.82);
      const dir = normalizeVector(addVectors(scaleVector(radial, Math.sin(tilt)), scaleVector(frame.forward, Math.cos(tilt))));
      const ringR = rad * (0.04 + progress * 0.26);
      const origin = addVectors(headPos, addVectors(scaleVector(radial, ringR), scaleVector(frame.forward, (1 - progress) * rad * 0.16)));

      const pLen = rad * (0.68 + progress * 0.72);
      const pWidth = rad * (0.52 + progress * 0.66);
      // Inner heart petals are deeper crimson velvet; outer petals lighten slightly toward edges
      const baseCol = mixVectors(accentColor, petalShade, progress * 0.75);
      const midCol = mixVectors(petalShade, petalPrimary, 0.25 + progress * 0.75);
      const tipCol = mixVectors(petalPrimary, petalHighlight, progress * 0.85);

      appendBotanicalBlade(
        petalsMesh,
        origin,
        dir,
        scaleVector(radial, -1),
        pLen,
        pWidth,
        0.22 * (1 - progress * 0.4),
        0.34 * progress * curvature, // characteristic reflexed curled-back rose petal lip!
        0.34 * (1 - progress * 0.35),
        v => Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.52)), 0.75),
        baseCol,
        midCol,
        tipCol,
        segsL,
        Math.max(2, segsW),
        windWeight,
        windWeight,
      );
    }
    return;
  }

  // Lily: dramatic 6-petal trumpet star with deeply recurved tips & protruding anther stamens!
  const count = Math.max(6, Math.round(petalCountInput));
  const throatColor = mixVectors(petalShade, leafTipColor, 0.35);
  for (let i = 0; i < count; i++) {
    const isOuter = i % 2 === 1;
    const angle = (TAU * i) / count + (rng() - 0.5) * 0.08 * irregularity;
    const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
    const flare = 0.35 + bloomOpen * 0.75 + (isOuter ? 0.10 : 0);
    const dir = normalizeVector(addVectors(scaleVector(radial, flare), scaleVector(frame.forward, 0.75)));
    const origin = addVectors(headPos, scaleVector(radial, rad * 0.08));

    appendBotanicalBlade(
      petalsMesh,
      origin,
      dir,
      frame.forward,
      rad * 1.38,
      rad * (isOuter ? 0.56 : 0.64),
      0.16,
      0.62 * curvature * bloomOpen, // signature graceful recurved lily tips!
      0.22,
      v => Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.68)),
      throatColor,
      petalPrimary,
      petalHighlight,
      segsL + 1,
      Math.max(2, segsW),
      windWeight,
      windWeight,
    );
  }

  // 6 graceful protruding stamen filaments + bright terracotta-orange pollen anthers
  const stamenCount = lod === 2 ? 3 : 6;
  const filamentColor = mixVectors(petalHighlight, leafTipColor, 0.35);
  for (let s = 0; s < stamenCount; s++) {
    const angle = (TAU * s) / stamenCount + 0.25;
    const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
    const tip = addVectors(
      headPos,
      addVectors(scaleVector(frame.forward, rad * 0.95), scaleVector(radial, rad * 0.36 * bloomOpen)),
    );
    const mid = addVectors(
      headPos,
      addVectors(scaleVector(frame.forward, rad * 0.55), scaleVector(radial, rad * 0.12)),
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
    // Oval pollen anther cap
    const antherA = addVectors(tip, scaleVector(radial, -rad * 0.07));
    const antherB = addVectors(tip, scaleVector(radial, rad * 0.07));
    appendCurvedTube(
      petalsMesh,
      [antherA, tip, tip, antherB],
      rad * 0.045,
      rad * 0.042,
      2,
      5,
      accentColor,
      scaleVector(accentColor, 1.15),
      windWeight,
      windWeight,
    );
  }
}

export function generateFlowerPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const variant = params.variant as FlowerVariant;
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petalsMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const petalPrimary = srgbHexToLinear(params.primaryColor);
  const petalShade = scaleVector(petalPrimary, 0.72);
  const petalHighlight = mixVectors(petalPrimary, [1, 1, 1], 0.18);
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

    // Sculpted basal & cauline leaves with slender petioles attached cleanly along the stem
    const leafCount = variant === 'tulip' ? 3 : variant === 'sunflower' ? 6 : 4;
    for (let l = 0; l < leafCount; l++) {
      const t = variant === 'tulip' ? 0.06 + l * 0.09 : 0.16 + (l / leafCount) * 0.56;
      const attach = sampleCubicBezier(stemCurve, t);
      const leafYaw = l * GOLDEN_ANGLE + a + 0.5;
      const leafOut: Vector3Tuple = [Math.cos(leafYaw), variant === 'tulip' ? 0.78 : 0.44, Math.sin(leafYaw)];
      const leafLen = stemH * (variant === 'tulip' ? 0.62 : variant === 'sunflower' ? 0.30 : 0.32) * (1 - t * 0.26);
      const leafW = leafLen * (variant === 'tulip' ? 0.26 : variant === 'sunflower' ? 0.68 : variant === 'lily' ? 0.22 : 0.44);

      appendBotanicalBlade(
        foliageMesh,
        attach,
        leafOut,
        [0, 1, 0],
        leafLen,
        leafW,
        variant === 'tulip' ? 0.14 : 0.20,
        variant === 'tulip' ? 0.22 : 0.36,
        0.22,
        v => {
          if (variant === 'sunflower') {
            // Short slender petiole (0..0.22) transitioning smoothly into a rounded cordate leaf
            if (v < 0.22) return 0.10 + (v / 0.22) * 0.14;
            const u = (v - 0.22) / 0.78;
            return Math.sin(Math.PI * Math.pow(clamp(u, 0.01, 0.99), 0.68)) * (1.06 - 0.14 * u);
          }
          if (variant === 'tulip') {
            return Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.99), 0.65));
          }
          if (v < 0.16) return 0.10 + (v / 0.16) * 0.15;
          const u = (v - 0.16) / 0.84;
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
