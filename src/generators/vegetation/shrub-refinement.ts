import { appendMeshVertex } from '../../core/geometry/mesh';
import {
  addVectors,
  clamp,
  crossProduct,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ShrubRecipe, ShrubType } from '../../model/assets/shrub';
import type { PlantMesh, Vec } from './cartoon-geometry';

/** Keep the primary shoots and replace redundant distal splits with longer leafy shoots. */
export function refinedBranchCount(type: ShrubType, level: number): number {
  if (level === 1) return type === 'hydrangea' ? 3 : type === 'upright' ? 4 : 5;
  return level === 2 ? 2 : 1;
}

export function refinedAttachment(level: number, index: number, count: number, baseFill: number): number {
  const fraction = (index + 0.5) / count;
  return level === 1 ? 0.035 + 0.91 * Math.pow(fraction, 1 + baseFill * 0.8) : 0.16 + 0.78 * fraction;
}

export function refinedLeafDetail(recipe: ShrubRecipe, leafLength: number, cartoonDetail: number): number {
  const isHighDetail = recipe.refinement?.detail === 'high';
  if (recipe.lod > 0) return 1;
  if (recipe.parameters.type === 'hydrangea') return isHighDetail ? 8 : 4;
  if (recipe.style === 'cartoon') return Math.max(2, Math.round(cartoonDetail / (isHighDetail ? 4 : 7)));
  if (recipe.style === 'toon') return isHighDetail ? 3 : 2;
  return isHighDetail ? 4 : leafLength < 0.095 ? 2 : 3;
}

export function refinedLeafPigment(tint: number, position: Vec, height: number): number {
  const exposure = clamp(position[1] / Math.max(height, 0.001));
  // Muted interior leaves, younger and warmer outer tips; no per-face noise.
  return tint * (0.80 + 0.20 * exposure);
}

export type HydrangeaFloretDetail = 'simple' | 'standard' | 'high';

/**
 * Botanical Hydrangea macrophylla sterile floret:
 * 4 (occasionally 5) broad, softly rounded obovate sepals with gentle cupping,
 * violet-periwinkle center eye blush, frosty outer rim, and a raised cobalt-blue central fertile bud.
 */
export function appendHydrangeaFloret(
  mesh: PlantMesh,
  center: Vec,
  axis: Vec,
  diameter: number,
  color: Vec,
  rotation: number,
  detail: boolean | HydrangeaFloretDetail,
): void {
  const mode: HydrangeaFloretDetail =
    typeof detail === 'boolean' ? (detail ? 'high' : 'standard') : detail;
  const normal = normalizeVector(axis, 1e-9);
  const right = normalizeVector(crossProduct(normal, Math.abs(normal[1]) > 0.93 ? [1, 0, 0] : [0, 1, 0]), 1e-9);
  const up = normalizeVector(crossProduct(normal, right), 1e-9);

  // Subtle natural variation: ~15% of hydrangea florets have 5 sepals instead of 4
  const sepalCount = Math.abs(Math.sin(rotation * 13.7)) > 0.92 ? 5 : 4;
  // Even width segments keep a clean central midrib vertex (u = 0.5) for crisp veining and rounded apex
  const segsL = mode === 'high' ? 5 : mode === 'standard' ? 4 : 2;
  const segsW = mode === 'high' ? 4 : mode === 'standard' ? 4 : 2;

  // Rich violet-periwinkle throat eye and delicate frosty sky-blue sepal rim (matches real Hydrangea macrophylla)
  const eyeColor: Vec = [
    Math.min(1, color[0] * 0.52 + 0.14),
    color[1] * 0.28 + 0.02,
    Math.min(1, color[2] * 0.72 + 0.10),
  ];
  const rimGlow: Vec = [
    Math.min(1, color[0] * 1.06 + 0.045),
    Math.min(1, color[1] * 1.07 + 0.045),
    Math.min(1, color[2] * 1.04 + 0.040),
  ];
  const centerBeadCol: Vec = [
    Math.min(1, color[0] * 0.22 + 0.03),
    Math.min(1, color[1] * 0.34 + 0.06),
    Math.min(1, color[2] * 0.84 + 0.14),
  ];
  const beadTipCol: Vec = [
    Math.min(1, color[0] * 0.52 + 0.14),
    Math.min(1, color[1] * 0.68 + 0.16),
    Math.min(1, color[2] * 0.98 + 0.12),
  ];

  for (let sepal = 0; sepal < sepalCount; sepal++) {
    const angle = rotation + (sepal * Math.PI * 2) / sepalCount;
    const direction = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    const side = normalizeVector(crossProduct(normal, direction), 1e-9);
    // Real hydrangea florets have subtle natural asymmetry between opposite sepal pairs
    const pairScale = sepal % 2 === 0 ? 1.06 : 0.94;
    const overlapLift = (sepal % 2 === 0 ? 1 : -1) * 0.011 * diameter;
    const widthFactor = sepalCount === 5 ? 0.84 : 1.0;

    const evalSepal = (u: number, v: number): Vec => {
      const s = (u - 0.5) * 2; // -1..1 across sepal width
      // Distinct teardrop base notch transitioning into broad, softly rounded butterfly shoulders
      const baseExpand = smoothstep01(0.05, 0.48, v);
      const roundedTip = Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.max(0, (v - 0.52) / 0.48), 2.1)));
      const halfWidth = diameter * (0.026 + 0.250 * baseExpand) * roundedTip * widthFactor * pairScale;

      // Slight apex curve along s so outer margin arches smoothly into a subtle rounded point
      const tipCurve = 1 - 0.065 * s * s * smoothstep01(0.55, 1, v);
      const reach = diameter * (0.024 + 0.49 * pairScale * Math.pow(v, 0.92) * tipCurve);
      // Soft butterfly bowl: starts low at the center eye so the cobalt bead stays proud, then cups gently
      const arch = diameter * (0.004 + 0.086 * Math.sin(v * Math.PI * 0.72) - 0.024 * v * v);
      const cup = diameter * 0.048 * (s * s - 0.32) * Math.sin(v * Math.PI);
      const wave = diameter * 0.014 * Math.sin(s * Math.PI * 1.6 + sepal * 1.7) * Math.pow(v, 1.6);
      const hTotal = arch + cup + wave + overlapLift * smoothstep01(0.18, 0.58, v);

      return addVectors(
        center,
        addVectors(
          scaleVector(direction, reach),
          addVectors(scaleVector(side, s * halfWidth), scaleVector(normal, hTotal)),
        ),
      );
    };

    const start = mesh.positions.length / 3;
    for (let row = 0; row <= segsL; row++) {
      // Pack rows slightly denser toward the rounded outer lip for a silky smooth silhouette
      const v = Math.pow(row / segsL, 0.82);
      const eyeFade = smoothstep01(0.0, 0.42, v);
      const rimFade = smoothstep01(0.68, 1.0, v);
      const throatAo = 0.78 + 0.22 * smoothstep01(0.0, 0.30, v);

      for (let col = 0; col <= segsW; col++) {
        const u = col / segsW;
        const pos = evalSepal(u, v);
        const pU0 = evalSepal(clamp(u - 0.05), v);
        const pU1 = evalSepal(clamp(u + 0.05), v);
        const pV0 = evalSepal(u, clamp(v - 0.05));
        const pV1 = evalSepal(u, clamp(v + 0.05));
        let vNormal = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)), 1e-9);
        if (vNormal[0] * normal[0] + vNormal[1] * normal[1] + vNormal[2] * normal[2] < 0) {
          vNormal = scaleVector(vNormal, -1);
        }

        // Violet-indigo center eye & radiating midrib vein, transitioning to vivid blue and delicate frosty edge
        const s = (u - 0.5) * 2;
        const midribGlow = Math.exp(-s * s * 6.5) * (1 - smoothstep01(0.18, 0.68, v)) * 0.36;
        const veinEye = Math.min(1, (1 - eyeFade) * 0.85 + midribGlow);
        const edgeShade = 1 - 0.07 * s * s * smoothstep01(0.15, 0.75, v);
        const midCol: Vec = [
          (color[0] * (1 - veinEye) + eyeColor[0] * veinEye) * throatAo * edgeShade,
          (color[1] * (1 - veinEye) + eyeColor[1] * veinEye) * throatAo * edgeShade,
          (color[2] * (1 - veinEye) + eyeColor[2] * veinEye) * throatAo * edgeShade,
        ];
        const finalCol: Vec = [
          midCol[0] + (rimGlow[0] - midCol[0]) * rimFade * 0.38,
          midCol[1] + (rimGlow[1] - midCol[1]) * rimFade * 0.38,
          midCol[2] + (rimGlow[2] - midCol[2]) * rimFade * 0.38,
        ];

        appendMeshVertex(mesh, pos, vNormal, u, v, finalCol, 0.05 + v * 0.34);
      }
    }

    for (let row = 0; row < segsL; row++) {
      for (let col = 0; col < segsW; col++) {
        const a = start + row * (segsW + 1) + col;
        const b = a + 1;
        const c = a + (segsW + 1);
        const d = c + 1;
        mesh.indices.push(a, c, b, b, c, d);
      }
    }
  }

  // Central raised cobalt-blue fertile flower bud / stamen bead standing proud in the floret eye
  const budRadius = diameter * 0.072;
  const budHeight = diameter * 0.092;
  const top = appendMeshVertex(
    mesh,
    addVectors(center, scaleVector(normal, budHeight)),
    normal,
    0.5,
    0.92,
    beadTipCol,
    0.10,
  );
  const sides = mode === 'simple' ? 4 : 5;
  const ring: number[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = rotation + (i * Math.PI * 2) / sides;
    const radial = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    ring.push(
      appendMeshVertex(
        mesh,
        addVectors(
          center,
          addVectors(scaleVector(radial, budRadius), scaleVector(normal, budHeight * 0.28)),
        ),
        normalizeVector(addVectors(radial, scaleVector(normal, 0.65)), 1e-9),
        0.5,
        0.88,
        centerBeadCol,
        0.04,
      ),
    );
  }
  for (let i = 0; i < sides; i++) {
    mesh.indices.push(top, ring[i]!, ring[(i + 1) % sides]!);
  }
}

export type AzaleaFlowerDetail = 'simple' | 'standard' | 'high';

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Botanical Rhododendron/Azalea blossom:
 * short crimson funnel throat splitting deeply into 5 broad, slightly overlapping,
 * softly ruffled rounded-obovate petals + graceful upturned curved stamens.
 */
export function appendAzaleaBlossom(
  mesh: PlantMesh,
  center: Vec,
  axis: Vec,
  diameter: number,
  color: Vec,
  rotation: number,
  detail: AzaleaFlowerDetail,
): void {
  const forward = normalizeVector(axis, 1e-9);
  const worldUp: Vec = Math.abs(forward[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  const rawRight = normalizeVector(crossProduct(forward, worldUp), 1e-9);
  const rawUp = normalizeVector(crossProduct(rawRight, forward), 1e-9);
  const cosRot = Math.cos(rotation * 0.25);
  const sinRot = Math.sin(rotation * 0.25);
  const right = addVectors(scaleVector(rawRight, cosRot), scaleVector(rawUp, sinRot));
  const up = addVectors(scaleVector(rawUp, cosRot), scaleVector(rawRight, -sinRot));

  const deepCrimson: Vec = [
    color[0] * 0.42 + 0.14,
    color[1] * 0.12,
    color[2] * 0.26 + 0.04,
  ];
  const throatMid: Vec = [
    color[0] * 0.72 + 0.06,
    color[1] * 0.42,
    color[2] * 0.56 + 0.02,
  ];
  const marginGlow: Vec = [
    Math.min(1, color[0] * 1.12 + 0.05),
    Math.min(1, color[1] * 1.14 + 0.04),
    Math.min(1, color[2] * 1.12 + 0.05),
  ];

  // 1. Short flared tubular funnel neck connecting cleanly to pedicel
  const tubeSides = 5;
  const tubeBase = mesh.positions.length / 3;
  const tubeRings: readonly (readonly [number, number, number])[] = [
    [0.042, 0.0, 0.0],
    [0.108, 0.155, 0.14],
  ];
  for (let r = 0; r < tubeRings.length; r++) {
    const [radFactor, lenFactor, vCoord] = tubeRings[r]!;
    const col = r === 0 ? deepCrimson : throatMid;
    for (let s = 0; s <= tubeSides; s++) {
      const a = Math.PI * 0.5 + ((s % tubeSides) * Math.PI * 2) / tubeSides;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const pos = addVectors(
        center,
        addVectors(scaleVector(forward, diameter * lenFactor), scaleVector(radial, diameter * radFactor)),
      );
      const nrm = normalizeVector(addVectors(scaleVector(radial, 0.85), scaleVector(forward, -0.35)), 1e-9);
      appendMeshVertex(mesh, pos, nrm, s / tubeSides, vCoord, col, r * 0.08);
    }
  }
  for (let s = 0; s < tubeSides; s++) {
    const a0 = tubeBase + s;
    const a1 = a0 + 1;
    const b0 = tubeBase + (tubeSides + 1) + s;
    const b1 = b0 + 1;
    mesh.indices.push(a0, a1, b0, a1, b1, b0);
  }

  // 2. Five distinct, broad, slightly overlapping rounded-obovate flared petals
  const segsL = detail === 'high' ? 5 : detail === 'standard' ? 4 : 3;
  const segsW = detail === 'simple' ? 2 : 4;

  for (let p = 0; p < 5; p++) {
    // p = 0 is the upper banner petal (rich crimson speckles), p = 1, 4 are upper wings, p = 2, 3 are lower lobes
    const angle = Math.PI * 0.5 + (p * Math.PI * 2) / 5;
    const radial = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    const side = normalizeVector(crossProduct(forward, radial), 1e-9);
    const isBanner = p === 0;
    const isUpperWing = p === 1 || p === 4;
    const overlapZ = (p % 2 === 0 ? 1 : -1) * 0.006 * diameter;
    const petalLenScale = isBanner ? 1.08 : isUpperWing ? 1.02 : 0.96;

    const evalPetal = (u: number, v: number): Vec => {
      const s = (u - 0.5) * 2; // -1..1 across petal width
      // Seamless fused funnel throat in the lower third, opening into 5 distinct plump rounded azalea lobes
      const baseExpand = smoothstep01(0.0, 0.32, v);
      const roundedTip = Math.sqrt(Math.max(0.06, 1 - Math.pow(Math.max(0, (v - 0.64) / 0.36), 2.3)));
      const tipNotch = 1 - 0.04 * Math.exp(-s * s * 14) * smoothstep01(0.75, 1, v);
      const halfWidth = diameter * (0.068 + 0.118 * baseExpand) * roundedTip * tipNotch;

      const reach = diameter * (0.075 + 0.455 * petalLenScale * Math.pow(v, 0.90));
      const flareZ = diameter * (0.145 + 0.235 * Math.sin(v * Math.PI * 0.62) - 0.055 * v * v);
      const cup = diameter * 0.022 * (s * s - 0.28) * Math.sin(v * Math.PI);
      const ruffle = diameter * 0.012 * Math.sin(s * Math.PI * 2.0 + p * 1.35) * Math.pow(v, 1.8);
      const zTotal = flareZ + cup + ruffle + overlapZ * smoothstep01(0.18, 0.50, v);

      return addVectors(
        center,
        addVectors(
          scaleVector(radial, reach),
          addVectors(scaleVector(side, s * halfWidth), scaleVector(forward, zTotal)),
        ),
      );
    };

    const start = mesh.positions.length / 3;
    for (let row = 0; row <= segsL; row++) {
      const v = row / segsL;
      const throatBlend = smoothstep01(0.0, 0.34, v);
      const edgeBlend = smoothstep01(0.58, 1.0, v);
      const baseCol: Vec = [
        deepCrimson[0] + (color[0] - deepCrimson[0]) * throatBlend,
        deepCrimson[1] + (color[1] - deepCrimson[1]) * throatBlend,
        deepCrimson[2] + (color[2] - deepCrimson[2]) * throatBlend,
      ];
      const rowCol: Vec = [
        baseCol[0] + (marginGlow[0] - baseCol[0]) * edgeBlend * 0.48,
        baseCol[1] + (marginGlow[1] - baseCol[1]) * edgeBlend * 0.48,
        baseCol[2] + (marginGlow[2] - baseCol[2]) * edgeBlend * 0.48,
      ];

      for (let col = 0; col <= segsW; col++) {
        const u = col / segsW;
        const pos = evalPetal(u, v);
        const pU0 = evalPetal(clamp(u - 0.05), v);
        const pU1 = evalPetal(clamp(u + 0.05), v);
        const pV0 = evalPetal(u, clamp(v - 0.05));
        const pV1 = evalPetal(u, clamp(v + 0.05));
        let nrm = normalizeVector(crossProduct(subtractVectors(pU1, pU0), subtractVectors(pV1, pV0)), 1e-9);
        if (nrm[0] * forward[0] + nrm[1] * forward[1] + nrm[2] * forward[2] < 0) {
          nrm = scaleVector(nrm, -1);
        }

        // Characteristic ruby-crimson blotch focused on the upper banner petal (and subtly on upper wings)
        const sAbs = Math.abs(u * 2 - 1);
        const blotchStrength =
          (isBanner ? 0.50 : isUpperWing ? 0.14 : 0) *
          (1 - smoothstep01(0.14, 0.66, sAbs)) *
          smoothstep01(0.04, 0.24, v) *
          (1 - smoothstep01(0.40, 0.68, v));
        const vertCol: Vec = [
          rowCol[0] * (1 - blotchStrength) + deepCrimson[0] * blotchStrength,
          rowCol[1] * (1 - blotchStrength) + deepCrimson[1] * blotchStrength,
          rowCol[2] * (1 - blotchStrength) + deepCrimson[2] * blotchStrength,
        ];

        // Map upper banner petal through the freckled central UV band and lower petals through clean velvety UVs
        const uvV = isBanner ? v : isUpperWing ? 0.18 + v * 0.82 : 0.56 + v * 0.44;
        appendMeshVertex(mesh, pos, nrm, u, uvV, vertCol, 0.08 + v * 0.42);
      }
    }

    for (let row = 0; row < segsL; row++) {
      for (let col = 0; col < segsW; col++) {
        const a = start + row * (segsW + 1) + col;
        const b = a + 1;
        const c = a + (segsW + 1);
        const d = c + 1;
        mesh.indices.push(a, c, b, b, c, d);
      }
    }
  }

  // 3. Long, delicate, gracefully upturned crimson-pink stamens + central pistil emerging from the throat
  if (detail !== 'simple') {
    const stamenCount = detail === 'high' ? 6 : 5;
    const filamentCol: Vec = [
      Math.min(1, color[0] * 0.92 + 0.12),
      color[1] * 0.22,
      color[2] * 0.42 + 0.04,
    ];
    const antherCol: Vec = [0.58, 0.06, 0.22];

    for (let s = 0; s < stamenCount; s++) {
      const fanFrac = stamenCount > 1 ? s / (stamenCount - 1) - 0.5 : 0; // -0.5..0.5
      const isPistil = s === Math.floor(stamenCount / 2);
      const len = diameter * (isPistil ? 0.48 : 0.37 + 0.05 * Math.cos(fanFrac * Math.PI));
      const spreadX = fanFrac * diameter * 0.18;
      const archUp = diameter * (isPistil ? 0.16 : 0.12 + 0.03 * Math.abs(fanFrac));
      const halfW = diameter * (isPistil ? 0.0075 : 0.0055);
      const steps = 4;
      const baseIdx = mesh.positions.length / 3;

      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const fwd = diameter * 0.09 + len * t;
        // Dip gently in the throat then sweep gracefully upward at the tip like real Rhododendron stamens
        const yOff = archUp * (Math.pow(t, 2.3) - 0.26 * Math.sin(t * Math.PI));
        const xOff = spreadX * Math.pow(t, 1.15);
        const centerPt = addVectors(
          center,
          addVectors(
            scaleVector(forward, fwd),
            addVectors(scaleVector(right, xOff), scaleVector(up, yOff)),
          ),
        );
        const w = k === steps ? halfW * 1.6 : halfW * (1 - 0.30 * t);
        const col = k === steps ? antherCol : filamentCol;
        // Sample clean bright UV zone (v = 0.90) so filaments stay pure rose-crimson without dark throat speckles
        appendMeshVertex(mesh, addVectors(centerPt, scaleVector(right, -w)), forward, 0.5, 0.90, col, t * 0.35);
        appendMeshVertex(mesh, addVectors(centerPt, scaleVector(right, w)), forward, 0.5, 0.90, col, t * 0.35);
      }

      for (let k = 0; k < steps; k++) {
        const i0 = baseIdx + k * 2;
        mesh.indices.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
      }
    }
  }
}

/**
 * Unopened pointed crimson-magenta Azalea flower bud nestled beside open terminal blooms.
 */
export function appendAzaleaBud(
  mesh: PlantMesh,
  center: Vec,
  axis: Vec,
  diameter: number,
  color: Vec,
): void {
  const forward = normalizeVector(axis, 1e-9);
  const right = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0]), 1e-9);
  const up = normalizeVector(crossProduct(right, forward), 1e-9);

  const budLen = diameter * 0.38;
  const maxR = diameter * 0.095;
  const sides = 5;
  const rings: readonly (readonly [number, number, number])[] = [
    [0.025, 0.0, 0.0],
    [0.95, 0.34, 0.35],
    [0.65, 0.72, 0.72],
    [0.012, 1.0, 1.0],
  ];
  const baseCol: Vec = [color[0] * 0.62 + 0.08, color[1] * 0.25, color[2] * 0.42];
  const tipCol: Vec = [Math.min(1, color[0] * 0.95 + 0.04), color[1] * 0.68, color[2] * 0.82];
  const start = mesh.positions.length / 3;

  for (let r = 0; r < rings.length; r++) {
    const [rFrac, lFrac, v] = rings[r]!;
    const col: Vec = [
      baseCol[0] + (tipCol[0] - baseCol[0]) * v,
      baseCol[1] + (tipCol[1] - baseCol[1]) * v,
      baseCol[2] + (tipCol[2] - baseCol[2]) * v,
    ];
    for (let s = 0; s <= sides; s++) {
      const a = ((s % sides) * Math.PI * 2) / sides;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const pos = addVectors(
        center,
        addVectors(scaleVector(forward, budLen * lFrac), scaleVector(radial, maxR * rFrac)),
      );
      const nrm = normalizeVector(addVectors(radial, scaleVector(forward, lFrac > 0.5 ? 0.45 : -0.2)), 1e-9);
      appendMeshVertex(mesh, pos, nrm, s / sides, v, col, lFrac * 0.25);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = start + r * (sides + 1) + s;
      const b = a + 1;
      const c = a + (sides + 1);
      const d = c + 1;
      mesh.indices.push(a, c, b, b, c, d);
    }
  }
}

/** A tapered petiole bridges the attachment and leaf blade, rather than floating the blade. */
export function appendShrubPetiole(
  mesh: PlantMesh,
  position: Vec,
  direction: Vec,
  normal: Vec,
  length: number,
  width: number,
  color: Vec,
): Vec {
  const end = addVectors(position, scaleVector(direction, length));
  const side = normalizeVector(crossProduct(direction, normal), 1e-9);
  const halfWidth = Math.min(width * 0.045, length * 0.16);
  const base = mesh.positions.length / 3;
  const points: Vec[] = [
    addVectors(position, scaleVector(side, -halfWidth)),
    addVectors(position, scaleVector(side, halfWidth)),
    addVectors(end, scaleVector(side, halfWidth * 0.5)),
    addVectors(end, scaleVector(side, -halfWidth * 0.5)),
  ];
  const faceNormal = normalizeVector(crossProduct(subtractVectors(points[1]!, points[0]!), subtractVectors(points[2]!, points[0]!)), 1e-9);
  for (const [index, point] of points.entries()) {
    appendMeshVertex(mesh, point, faceNormal, 0.5, index < 2 ? 0 : 0.15, scaleVector(color, 0.68), index < 2 ? 0 : 0.08);
  }
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  return end;
}

/** Three bands of deterministic occupancy targets. No mass is emitted; these are search targets only. */
export function shrubFillTargets(recipe: ShrubRecipe, phase: number): Vec[] {
  const { parameters, refinement } = recipe;
  if (!refinement || refinement.crownFill === 0) return [];

  const count = Math.max(
    1,
    Math.round(parameters.stemCount * refinement.crownFill * (parameters.type === 'hydrangea' ? 0.65 : 1.4)),
  );
  const targets: Vec[] = [];
  const levels =
    parameters.type === 'spreading'
      ? [0.14, 0.31, 0.54]
      : parameters.type === 'upright'
        ? [0.23, 0.51, 0.79]
        : [0.19, 0.48, 0.77];

  for (const [band, height] of levels.entries()) {
    for (let i = 0; i < count; i++) {
      const angle = phase + band * 0.78 + (i * Math.PI * 2) / count;
      if (parameters.type === 'hedge') {
        const x = ((i + 0.5) / count - 0.5) * parameters.width * 0.91;
        const z = (i % 2 === 0 ? -1 : 1) * parameters.depth * 0.40;
        targets.push([x, height * parameters.height, z]);
      } else {
        const radius =
          parameters.type === 'upright'
            ? 0.84
            : parameters.type === 'spreading'
              ? 0.90
              : band === 1
                ? 0.88
                : 0.72;
        targets.push([
          Math.cos(angle) * parameters.width * 0.5 * radius,
          height * parameters.height,
          Math.sin(angle) * parameters.depth * 0.5 * radius,
        ]);
      }
    }
  }
  return targets;
}
