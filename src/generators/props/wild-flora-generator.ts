import {
  appendCappedBezierTube,
  appendClosedPole,
  appendFlatDiskCap,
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
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, WildFloraVariant } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

/** Sculpted forest mushroom: bulbous volva base + curved capped stipe + ruffled annulus ring + seamless dome cap + radial gills + 3D raised veil spots. */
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
  const stemCurve: BezierPoints = {
    p0: basePos,
    p1: [basePos[0] + leanX * 0.16, basePos[1] + height * 0.34, basePos[2] + leanZ * 0.16],
    p2: [basePos[0] + leanX * 0.72, basePos[1] + height * 0.74, basePos[2] + leanZ * 0.72],
    p3: top,
  };
  const stemR = capRadius * 0.25;

  // Bulbous clean volva base + graceful tapering stipe (100% capped, zero mud mound)
  appendCappedBezierTube(stemMesh, {
    curve: stemCurve,
    segments: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 12 : 8,
    radiusStart: stemR * 1.15,
    radiusEnd: stemR * 0.72,
    colorStart: scaleVector(stemCream, 0.84),
    colorEnd: stemCream,
    radiusProfile: t => {
      const bulb = 1 + 0.42 * Math.exp(-Math.pow((t - 0.08) / 0.14, 2));
      const collar = 1 + 0.06 * Math.sin(t * Math.PI * 5);
      return bulb * collar;
    },
    capStart: true,
    capEnd: true,
  });

  // Delicate ruffled annulus skirt ring hanging below the cap on the upper stipe
  if (lod < 2) {
    const ringSample = sampleBezierPoint(stemCurve, 0.72);
    const ringAxis = normalizeVector(ringSample.tangent);
    const ringH = capRadius * 0.22;
    appendSeamlessLatheSolid(stemMesh, {
      center: ringSample.position,
      axis: ringAxis,
      height: ringH,
      rings: lod === 0 ? 7 : 4,
      sides: lod === 0 ? 16 : 10,
      radiusFn: (t, a) => {
        const skirt = lerp(stemR * 1.48, stemR * 0.76, Math.pow(t, 0.72));
        const ruffle = 1 + (1 - t) * 0.16 * Math.sin(a * 7 + seedInt);
        return skirt * ruffle;
      },
      colorFn: t => mixVectors(scaleVector(stemCream, 0.92), scaleVector(spotWhite, 0.98), 0.35 + 0.45 * (1 - t)),
    });
  }

  // Smooth high-res domed cap + ribbed radial underside gills
  const rings = lod === 0 ? 14 : lod === 1 ? 9 : 6;
  const sides = lod === 0 ? 24 : lod === 1 ? 16 : 10;
  const startVertex = capMesh.positions.length / 3;
  const startIndex = capMesh.indices.length;
  const capH = capRadius * 0.66;
  const capDeep = scaleVector(capPrimary, 0.68);
  const capHighlight = mixVectors(capPrimary, [1, 0.95, 0.85], 0.14);
  const gillColor = scaleVector(stemCream, 0.84);
  const gillShadow = scaleVector(stemCream, 0.64);

  const sampleCapSurface = (domeFrac: number, a: number): Vector3Tuple => {
    const wobble = 1 + 0.038 * Math.sin(a * 3 + seedInt) + 0.02 * Math.cos(a * 5 - seedInt);
    const r = capRadius * Math.sin(domeFrac * Math.PI * 0.52) * wobble;
    const yOff = capH * Math.cos(domeFrac * Math.PI * 0.5) - capH * 0.16;
    return [top[0] + Math.cos(a) * r, top[1] + yOff, top[2] + Math.sin(a) * r];
  };

  for (let row = 0; row <= rings; row++) {
    const t = row / rings; // 0 = apex, 0.68 = curled cap margin, 1.0 = inner gill collar
    let r: number;
    let yOff: number;
    let isUnder = false;
    if (t <= 0.68) {
      const k = t / 0.68;
      r = capRadius * Math.sin(k * Math.PI * 0.52);
      yOff = capH * Math.cos(k * Math.PI * 0.5) - capH * 0.16;
    } else {
      isUnder = true;
      const k = (t - 0.68) / 0.32;
      r = capRadius * (1.0 - k * 0.76);
      yOff = -capH * 0.16 + Math.sin(k * Math.PI * 0.5) * capH * 0.18;
    }

    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const a = u * TAU;
      const wobble = 1 + 0.038 * Math.sin(a * 3 + seedInt) + 0.02 * Math.cos(a * 5 - seedInt);
      const gillRib = isUnder ? 0.008 * capRadius * Math.sin(a * 24) * Math.sin(((t - 0.68) / 0.32) * Math.PI) : 0;
      const p: Vector3Tuple = [
        top[0] + Math.cos(a) * r * wobble,
        top[1] + yOff + gillRib,
        top[2] + Math.sin(a) * r * wobble,
      ];
      const n: Vector3Tuple = isUnder
        ? normalizeVector([Math.cos(a) * 0.16, -1, Math.sin(a) * 0.16])
        : normalizeVector([Math.cos(a) * Math.sin((t / 0.68) * Math.PI * 0.45), Math.cos((t / 0.68) * Math.PI * 0.45), Math.sin(a) * Math.sin((t / 0.68) * Math.PI * 0.45)]);
      let col: Vector3Tuple;
      if (isUnder) {
        const gill = 0.5 + 0.5 * Math.sin(a * 24);
        col = mixVectors(gillShadow, gillColor, 0.35 + 0.65 * gill);
      } else {
        const k = t / 0.68;
        col = k < 0.35
          ? mixVectors(capHighlight, capPrimary, k / 0.35)
          : mixVectors(capPrimary, capDeep, (k - 0.35) / 0.65);
      }
      appendMeshVertex(capMesh, p, n, u, t, col, 0);
    }
  }
  appendQuadGridIndices(capMesh, startVertex, rings, sides);
  recomputeSmoothGridNormals(capMesh, startVertex, startIndex, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: [0, 1, 0],
  });

  // Sculpted 3D raised pearl-white Amanita veil spots nestled cleanly across the cap dome!
  if (spotIntensity > 0.15 && lod < 2) {
    const spotCount = Math.max(5, Math.round((lod === 0 ? 18 : 10) * clamp(spotIntensity, 0.25, 1)));
    for (let sp = 0; sp < spotCount; sp++) {
      const frac = (sp + 0.4) / spotCount;
      const domeK = 0.12 + Math.sqrt(frac) * 0.72;
      const ang = sp * GOLDEN_ANGLE + seedInt * 0.7;
      const spotPos = sampleCapSurface(domeK, ang);
      const spotNormal = normalizeVector([
        Math.cos(ang) * Math.sin(domeK * Math.PI * 0.5),
        Math.cos(domeK * Math.PI * 0.5),
        Math.sin(ang) * Math.sin(domeK * Math.PI * 0.5),
      ]);
      const spotR = capRadius * lerp(0.085, 0.048, domeK) * (0.8 + 0.35 * Math.abs(Math.sin(sp * 3.7 + seedInt)));
      appendSeamlessLatheSolid(stemMesh, {
        center: addVectors(spotPos, scaleVector(spotNormal, spotR * 0.08)),
        axis: spotNormal,
        height: spotR * 0.68,
        rings: 4,
        sides: 7,
        radiusFn: t => spotR * Math.sin(t * Math.PI) * (1 - 0.2 * t),
        colorFn: t => mixVectors(scaleVector(stemCream, 0.94), spotWhite, 0.45 + 0.55 * t),
      });
    }
  }
}

/** High-resolution pinnate fern frond: capped arching rachis + curved serrated botanical pinnae. */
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
  origin: Vector3Tuple = [0, 0.012, 0],
  seedPhase = 0,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const sideX = -dz;
  const sideZ = dx;

  const rachis: BezierPoints = {
    p0: origin,
    p1: [origin[0] + dx * length * 0.22, origin[1] + archHeight * 0.74, origin[2] + dz * length * 0.22],
    p2: [origin[0] + dx * length * 0.68, origin[1] + archHeight * (1.04 - droop * 0.22), origin[2] + dz * length * 0.68],
    p3: [origin[0] + dx * length, Math.max(0.04, origin[1] + archHeight * (0.90 - droop * 0.76)), origin[2] + dz * length],
  };

  appendCappedBezierTube(mesh, {
    curve: rachis,
    segments: lod === 0 ? 10 : 6,
    sides: 5,
    radiusStart: Math.max(0.0045, length * 0.011),
    radiusEnd: Math.max(0.0014, length * 0.0026),
    colorStart: scaleVector(baseCol, 0.86),
    colorEnd: midCol,
    windStart: 0.04,
    windEnd: 0.85,
  });

  const pairs = lod === 0 ? 14 : lod === 1 ? 9 : 5;
  const pinnaRows = lod === 0 ? 5 : 3;
  const pinnaCols = lod === 0 ? 4 : 2;
  for (let i = 1; i <= pairs; i++) {
    const t = 0.12 + (i / (pairs + 1)) * 0.84;
    const sample = sampleBezierPoint(rachis, t);
    const fwd = normalizeVector(sample.tangent);
    const env = Math.sin(Math.PI * Math.pow(clamp((t - 0.08) / 0.92, 0.02, 0.98), 0.76));
    const pinnaLen = length * 0.23 * env;
    const pinnaW = pinnaLen * 0.36;
    const colA = mixVectors(baseCol, midCol, t);
    const colB = mixVectors(midCol, tipCol, t);

    for (const s of [-1, 1] as const) {
      const pDir = normalizeVector([
        sideX * s * 0.84 + fwd[0] * 0.44,
        fwd[1] * 0.22 + 0.10,
        sideZ * s * 0.84 + fwd[2] * 0.44,
      ]);
      appendHighResBotanicalLeaf(mesh, {
        origin: sample.position,
        direction: pDir,
        length: pinnaLen,
        width: pinnaW,
        shape: 'serrated',
        rows: pinnaRows,
        cols: pinnaCols,
        arch: 0.08,
        droop: 0.16 + t * 0.10,
        cup: 0.06,
        vFold: 0.07,
        colorBase: colA,
        colorTip: colB,
        windBase: t * t * 0.55,
        windTip: t * t * 0.92,
        splitSeed: seedPhase + i * 1.3 + s,
      });
    }
  }
}

/** Coiled young fern fiddlehead (crosier) unfurling from the center crown. */
function appendFiddlehead(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  yaw: number,
  height: number,
  baseCol: Vector3Tuple,
  tipCol: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const steps = lod === 0 ? 16 : 10;
  const sides = lod === 0 ? 6 : 4;
  const pts: Vector3Tuple[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (t < 0.55) {
      const k = t / 0.55;
      pts.push([dx * height * 0.12 * k, height * (0.04 + 0.72 * k), dz * height * 0.12 * k]);
    } else {
      // Logarithmic spiral coil at the fiddlehead tip
      const k = (t - 0.55) / 0.45;
      const spiralAngle = k * TAU * 1.45;
      const spiralR = height * 0.14 * (1 - k * 0.72);
      const centerX = dx * height * 0.24;
      const centerY = height * 0.76;
      const centerZ = dz * height * 0.24;
      pts.push([
        centerX - dx * Math.cos(spiralAngle) * spiralR,
        centerY + Math.sin(spiralAngle) * spiralR,
        centerZ - dz * Math.cos(spiralAngle) * spiralR,
      ]);
    }
  }
  const baseR = Math.max(0.005, height * 0.036);
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    appendClosedPole(mesh, {
      start: pts[i]!,
      end: pts[i + 1]!,
      radiusStart: lerp(baseR, baseR * 0.35, t0),
      radiusEnd: lerp(baseR, baseR * 0.35, t1),
      sides,
      segments: 1,
      colorStart: mixVectors(baseCol, tipCol, t0),
      colorEnd: mixVectors(baseCol, tipCol, t1),
      capStart: i === 0,
      capEnd: i === pts.length - 2,
      chamferRatio: 0.08,
      windStart: t0 * 0.4,
      windEnd: t1 * 0.45,
    });
  }
}

/** Layered semicircular bracket shelf fungus (orelha-de-pau) hugging rotting woodland timber. */
function appendBracketFungus(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  outDir: ReadonlyVector3Tuple,
  radius: number,
  innerCol: ReadonlyVector3Tuple,
  rimCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const fwd = normalizeVector([outDir[0], 0.08, outDir[2]]);
  const right = normalizeVector(crossProduct([0, 1, 0], fwd));
  const up = normalizeVector(crossProduct(fwd, right));
  const rings = lod === 0 ? 6 : 4;
  const cols = lod === 0 ? 14 : 8;
  const startV = mesh.positions.length / 3;
  const startI = mesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const rFrac = row / rings;
    const archY = Math.sin(rFrac * Math.PI * 0.85) * radius * 0.14 - rFrac * rFrac * radius * 0.10;
    const band = 0.5 + 0.5 * Math.sin(rFrac * Math.PI * 5);
    const col = rFrac > 0.82 ? rimCol : mixVectors(innerCol, rimCol, 0.18 + 0.32 * band);
    for (let c = 0; c <= cols; c++) {
      const a = ((c / cols) - 0.5) * Math.PI * 1.12;
      const fanR = radius * rFrac * (0.94 + 0.08 * Math.sin(a * 5));
      const pos = addVectors(
        origin,
        addVectors(
          scaleVector(fwd, Math.cos(a) * fanR),
          addVectors(scaleVector(right, Math.sin(a) * fanR * 1.24), scaleVector(up, archY)),
        ),
      );
      appendMeshVertex(mesh, pos, up, c / cols, rFrac, col, 0);
    }
  }
  appendQuadGridIndices(mesh, startV, rings, cols);
  recomputeSmoothGridNormals(mesh, startV, startI, rings, cols, { weldPeriodicColumn: false });
}

/** Organic volumetric moss pillow tuft conforming cleanly to wood logs and branches. */
function appendMossPillow(
  mossMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  radiusX: number,
  height: number,
  radiusZ: number,
  mossCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  seed: number,
): void {
  const deepMoss = scaleVector(mossCol, 0.70);
  const brightMoss = mixVectors(mossCol, [0.75, 0.92, 0.32], 0.26);
  appendSeamlessLatheSolid(mossMesh, {
    center: [center[0], center[1] + height * 0.24, center[2]],
    axis: [0, 1, 0],
    height: height * 1.15,
    rings: lod === 0 ? 7 : 4,
    sides: lod === 0 ? 12 : 8,
    radiusFn: (t, a) => {
      const dome = Math.sin(Math.pow(t, 0.62) * Math.PI);
      const lobe = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.10 * Math.cos(a * 5 - seed * 1.3);
      const ellipse = Math.hypot(Math.cos(a) * radiusX, Math.sin(a) * radiusZ);
      return ellipse * dome * lobe;
    },
    colorFn: (t, a) => {
      const tuft = 0.5 + 0.5 * Math.sin(a * 7 + t * 9 + seed);
      return mixVectors(deepMoss, brightMoss, clamp(0.28 + t * 0.52 + tuft * 0.20, 0, 1));
    },
  });
}

/** Ribbed hemispherical cactus dome cap closing main trunk & every saguaro arm seamlessly. */
function appendCactusDomeCap(
  bodyMesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  axis: ReadonlyVector3Tuple,
  radius: number,
  ribCount: number,
  ribDepth: number,
  ribSides: number,
  color: ReadonlyVector3Tuple,
): void {
  const up = normalizeVector(axis);
  const { right, up: bitangent } = createOrthonormalBasis(up);
  const startV = bodyMesh.positions.length / 3;
  const startI = bodyMesh.indices.length;
  const rings = 5;

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const rad = radius * Math.cos(v * Math.PI * 0.5);
    const lift = radius * 0.72 * Math.sin(v * Math.PI * 0.5);
    for (let s = 0; s <= ribSides; s++) {
      const a = (TAU * (s % ribSides)) / ribSides;
      const rib = 1 + ribDepth * (1 - v * 0.9) * Math.cos(a * ribCount);
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(bitangent, Math.sin(a)));
      const pos = addVectors(addVectors(center, scaleVector(up, lift)), scaleVector(radial, rad * rib));
      const shade = 0.88 + 0.14 * (0.5 + 0.5 * Math.cos(a * ribCount));
      appendMeshVertex(bodyMesh, pos, normalizeVector(addVectors(radial, scaleVector(up, v + 0.25))), s / ribSides, v, scaleVector(color, shade), 0);
    }
  }
  appendQuadGridIndices(bodyMesh, startV, rings, ribSides);
  recomputeSmoothGridNormals(bodyMesh, startV, startI, rings, ribSides, {
    weldPeriodicColumn: true,
    northPoleNormal: up,
  });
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
      appendFernFrond(foliageMesh, yaw, fLen, fH, droop, secondary, primary, accent, recipe.lod, [0, 0.015, 0], i * 3.1);
    }
    // 3-5 coiled young fiddlehead crosiers unfurling in the heart of the fern rosette
    if (recipe.lod < 2) {
      const crosierCount = recipe.lod === 0 ? 5 : 3;
      const fiddleCol = mixVectors(primary, accent, 0.45);
      for (let c = 0; c < crosierCount; c++) {
        appendFiddlehead(foliageMesh, c * GOLDEN_ANGLE + 0.4, params.height * (0.34 + rng() * 0.18), secondary, fiddleCol, recipe.lod);
      }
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

    // Main ribbed columnar trunk with closed base and ribbed hemispherical dome apex
    const mainCurve: BezierPoints = {
      p0: [0, 0, 0],
      p1: [0.04 * params.irregularity, h * 0.35, -0.03 * params.irregularity],
      p2: [-0.03 * params.irregularity, h * 0.72, 0.04 * params.irregularity],
      p3: [0, h, 0],
    };
    appendCappedBezierTube(bodyMesh, {
      curve: mainCurve,
      segments: recipe.lod === 0 ? 14 : 8,
      sides: ribSides,
      radiusStart: baseR * 0.92,
      radiusEnd: baseR * 0.78,
      colorStart: secondary,
      colorEnd: primary,
      radiusProfile: (_t, a) => 1 + 0.14 * Math.cos(a * ribCount),
      capStart: true,
      capEnd: false,
    });
    appendCactusDomeCap(bodyMesh, [0, h, 0], [0, 1, 0], baseR * 0.78, ribCount, 0.12, ribSides, primary);

    // Subtle pale spine areole beads along main ribs at LOD 0
    if (recipe.lod === 0) {
      const spineCol = mixVectors(accent, [0.92, 0.88, 0.72], 0.65);
      for (let rib = 0; rib < ribCount; rib++) {
        const a = (TAU * rib) / ribCount;
        for (let row = 1; row <= 6; row++) {
          const t = row / 7;
          const pt = sampleBezierPoint(mainCurve, t).position;
          const rad = lerp(baseR * 0.92, baseR * 0.78, t) * 1.14;
          const sx = pt[0] + Math.cos(a) * rad;
          const sz = pt[2] + Math.sin(a) * rad;
          appendClosedPole(bodyMesh, {
            start: [sx, pt[1], sz],
            end: [sx + Math.cos(a) * baseR * 0.11, pt[1] + 0.008, sz + Math.sin(a) * baseR * 0.11],
            radiusStart: 0.004,
            radiusEnd: 0.001,
            sides: 3,
            segments: 1,
            colorStart: spineCol,
            colorEnd: spineCol,
            capStart: false,
            capEnd: true,
          });
        }
      }
    }

    const appendSaguaroBlossom = (tipPos: Vector3Tuple, tiltDir: Vector3Tuple, bloomScale: number) => {
      appendSculptedStarFlower(bloomMesh, bodyMesh, {
        center: addVectors(tipPos, scaleVector(normalizeVector(tiltDir), bloomScale * 0.16)),
        normal: normalizeVector(tiltDir),
        radius: bloomScale * 0.95,
        petalCount: recipe.lod === 0 ? 10 : 7,
        petalColorBase: mixVectors(accent, [0.96, 0.92, 0.65], 0.30),
        petalColorTip: mixVectors(accent, [1.0, 0.99, 0.94], 0.55),
        centerColor: [0.96, 0.78, 0.14],
        sepalColor: primary,
        reflex: -0.08,
        cup: 0.22,
        wind: 0.08,
        rows: recipe.lod === 0 ? 5 : 3,
        cols: recipe.lod === 0 ? 4 : 2,
      });
    };

    if (params.accentFactor > 0.25) {
      const apexY = h + baseR * 0.52;
      const crownCount = recipe.lod === 0 ? 3 : 2;
      for (let k = 0; k < crownCount; k++) {
        const ca = (TAU * k) / crownCount + 0.5;
        const pos: Vector3Tuple = [Math.cos(ca) * baseR * 0.42, apexY, Math.sin(ca) * baseR * 0.42];
        appendSaguaroBlossom(pos, [Math.cos(ca) * 0.42, 0.90, Math.sin(ca) * 0.42], Math.max(0.11, baseR * 0.72));
      }
    }

    // Classic curved saguaro arms — EVERY arm tip cleanly capped with a ribbed dome!
    const armCount = Math.max(0, Math.min(5, Math.round(params.detailCount)));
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
      const armSides = Math.max(8, ribSides - 6);
      appendCappedBezierTube(bodyMesh, {
        curve: armCurve,
        segments: recipe.lod === 0 ? 10 : 6,
        sides: armSides,
        radiusStart: baseR * 0.62,
        radiusEnd: baseR * 0.56,
        colorStart: secondary,
        colorEnd: primary,
        radiusProfile: (_t, ang) => 1 + 0.13 * Math.cos(ang * 8),
        capStart: false,
        capEnd: false,
      });
      const tipSample = sampleBezierPoint(armCurve, 1);
      appendCactusDomeCap(bodyMesh, tipSample.position, tipSample.tangent, baseR * 0.56, 8, 0.11, armSides, primary);

      if (params.accentFactor > 0.25) {
        appendSaguaroBlossom(
          addVectors(tipSample.position, scaleVector(normalizeVector(tipSample.tangent), baseR * 0.38)),
          [Math.cos(a) * 0.28, 0.96, Math.sin(a) * 0.28],
          Math.max(0.10, baseR * 0.64),
        );
      }
    }

    alignMeshesToGround([bodyMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [bodyMesh, bloomMesh] : [bodyMesh];
  }

  if (variant === 'fallen-log') {
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const fungusMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const len = params.width;
    const rad = Math.min(0.45, params.height * 0.50);
    const logCurve: BezierPoints = {
      p0: [-len * 0.5, rad * 0.88, -0.08 * params.irregularity],
      p1: [-len * 0.16, rad * 0.92, 0.14 * params.irregularity],
      p2: [len * 0.20, rad * 0.86, -0.10 * params.irregularity],
      p3: [len * 0.5, rad * 0.72, 0.08 * params.irregularity],
    };
    appendCappedBezierTube(barkMesh, {
      curve: logCurve,
      segments: recipe.lod === 0 ? 14 : 8,
      sides: recipe.lod === 0 ? 16 : 10,
      radiusStart: rad * 1.08,
      radiusEnd: rad * 0.78,
      colorStart: primary,
      colorEnd: scaleVector(primary, 0.88),
      radiusProfile: (_t, a) => 1 + 0.065 * params.irregularity * Math.cos(a * 7),
      capStart: false,
      capEnd: false,
    });

    // Warm concentric heartwood cut end-caps closing both ends flush
    const startSample = sampleBezierPoint(logCurve, 0);
    const endSample = sampleBezierPoint(logCurve, 1);
    appendFlatDiskCap(barkMesh, startSample.position, scaleVector(normalizeVector(startSample.tangent), -1), rad * 1.06, 16, secondary, 0);
    appendFlatDiskCap(barkMesh, endSample.position, normalizeVector(endSample.tangent), rad * 0.77, 16, secondary, 0);

    // Broken branch stubs with cleanly capped cut faces
    const stubCount = Math.max(1, Math.min(6, Math.round(params.detailCount)));
    for (let i = 0; i < stubCount; i++) {
      const t = 0.18 + (i / stubCount) * 0.65;
      const p = sampleBezierPoint(logCurve, t).position;
      const a = (i % 2 === 0 ? 1 : -1) * (0.4 + rng() * 0.6);
      const stubEnd: Vector3Tuple = [p[0] + (rng() - 0.5) * 0.25, p[1] + rad * (1.15 + rng() * 0.65), p[2] + Math.sin(a) * rad * 1.15];
      appendClosedPole(barkMesh, {
        start: p,
        end: stubEnd,
        radiusStart: rad * 0.30,
        radiusEnd: rad * 0.16,
        sides: 8,
        segments: 4,
        colorStart: primary,
        colorEnd: secondary,
        chamferRatio: 0.14,
      });
    }

    // Volumetric velvety moss pillows + layered bracket shelf fungi along the log
    if (params.accentFactor > 0.15) {
      const patches = Math.max(3, Math.round(8 * params.accentFactor));
      for (let m = 0; m < patches; m++) {
        const t = 0.12 + (m / patches) * 0.76;
        const p = sampleBezierPoint(logCurve, t).position;
        appendMossPillow(
          mossMesh,
          [p[0], p[1] + rad * 0.66, p[2] + (rng() - 0.5) * rad * 0.25],
          rad * (0.62 + rng() * 0.35),
          rad * (0.28 + rng() * 0.16),
          rad * (0.48 + rng() * 0.25),
          accent,
          recipe.lod,
          m * 2.7,
        );
      }
      // Sculpted woodland bracket shelf fungi (orelhas-de-pau) clustering along the shaded flank
      const shelfCount = recipe.lod === 0 ? 6 : 3;
      const shelfInner = mixVectors(secondary, [0.76, 0.50, 0.24], 0.55);
      const shelfRim: Vector3Tuple = [0.95, 0.90, 0.76];
      for (let sh = 0; sh < shelfCount; sh++) {
        const t = 0.22 + (sh / Math.max(1, shelfCount - 1)) * 0.56;
        const p = sampleBezierPoint(logCurve, t).position;
        const side = sh % 2 === 0 ? 1 : -1;
        const origin: Vector3Tuple = [p[0], p[1] + (rng() - 0.3) * rad * 0.35, p[2] + side * rad * 0.84];
        appendBracketFungus(fungusMesh, origin, [(rng() - 0.5) * 0.3, 0.1, side], rad * (0.34 + rng() * 0.24), shelfInner, shelfRim, recipe.lod);
      }
    }

    const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
    if (mossMesh.positions.length > 0) out.push(mossMesh);
    if (fungusMesh.positions.length > 0) out.push(fungusMesh);
    alignMeshesToGround(out, [barkMesh]);
    return out;
  }

  if (variant === 'stump') {
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const fungusMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const h = params.height;
    const baseR = params.width * 0.36;
    const topR = baseR * 0.68;
    const sides = recipe.lod === 0 ? 20 : 12;
    const rings = recipe.lod === 0 ? 9 : 5;
    const rootCount = Math.max(4, Math.min(9, Math.round(params.detailCount)));

    // Flared buttressed stump cylinder
    const startV = barkMesh.positions.length / 3;
    const startI = barkMesh.indices.length;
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
    appendQuadGridIndices(barkMesh, startV, rings, sides);
    recomputeSmoothGridNormals(barkMesh, startV, startI, rings, sides, { weldPeriodicColumn: true });

    // Cut wood top face with warm concentric heartwood rings
    const ringSteps = 5;
    const capStart = barkMesh.positions.length / 3;
    for (let r = 0; r <= ringSteps; r++) {
      const t = r / ringSteps;
      const ringTone = 0.74 + 0.26 * Math.sin(t * Math.PI * 6);
      const col = scaleVector(secondary, ringTone);
      for (let s = 0; s <= sides; s++) {
        const a = (TAU * (s % sides)) / sides;
        const px = Math.cos(a) * topR * t;
        const pz = Math.sin(a) * topR * t;
        appendMeshVertex(barkMesh, [px, h + 0.008 * (1 - t), pz], [0, 1, 0], 0.5 + 0.5 * t * Math.cos(a), 0.5 + 0.5 * t * Math.sin(a), col, 0);
      }
    }
    appendQuadGridIndices(barkMesh, capStart, ringSteps, sides);

    // Radiating capped surface roots gripping y = 0 cleanly
    for (let i = 0; i < rootCount; i++) {
      const a = (TAU * i) / rootCount + (rng() - 0.5) * 0.22;
      const reach = params.width * (0.48 + rng() * 0.22);
      const rootCurve: BezierPoints = {
        p0: [Math.cos(a) * baseR * 0.52, h * 0.42, Math.sin(a) * baseR * 0.52],
        p1: [Math.cos(a) * reach * 0.48, h * 0.22, Math.sin(a) * reach * 0.48],
        p2: [Math.cos(a) * reach * 0.80, 0.07, Math.sin(a) * reach * 0.80],
        p3: [Math.cos(a) * reach, 0.018, Math.sin(a) * reach],
      };
      appendCappedBezierTube(barkMesh, {
        curve: rootCurve,
        segments: 7,
        sides: 7,
        radiusStart: baseR * 0.26,
        radiusEnd: baseR * 0.06,
        colorStart: primary,
        colorEnd: scaleVector(primary, 0.78),
        capStart: false,
        capEnd: true,
      });
    }

    // Lush fern sprouts + woodland bracket shelf fungi at stump base
    if (params.accentFactor > 0.2) {
      const sprouts = Math.max(2, Math.round(5 * params.accentFactor));
      for (let s = 0; s < sprouts; s++) {
        const a = s * GOLDEN_ANGLE;
        appendFernFrond(
          foliageMesh,
          a,
          baseR * 1.15,
          h * 0.68,
          0.42,
          scaleVector(accent, 0.72),
          accent,
          mixVectors(accent, [0.9, 1, 0.6], 0.25),
          recipe.lod,
          [Math.cos(a) * baseR * 0.85, 0.02, Math.sin(a) * baseR * 0.85],
          s * 2.1,
        );
      }
      const shelfInner = mixVectors(secondary, [0.76, 0.50, 0.24], 0.55);
      for (let sh = 0; sh < 3; sh++) {
        const sa = sh * 0.45 + 1.1;
        const shY = h * (0.28 + sh * 0.16);
        appendBracketFungus(
          fungusMesh,
          [Math.cos(sa) * baseR * 0.82, shY, Math.sin(sa) * baseR * 0.82],
          [Math.cos(sa), 0.1, Math.sin(sa)],
          baseR * (0.42 - sh * 0.06),
          shelfInner,
          [0.95, 0.90, 0.76],
          recipe.lod,
        );
      }
    }

    const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
    if (foliageMesh.positions.length > 0) out.push(foliageMesh);
    if (fungusMesh.positions.length > 0) out.push(fungusMesh);
    alignMeshesToGround(out, [barkMesh]);
    return out;
  }

  if (variant === 'water-lily') {
    // High-res multi-ring curved botanical lily pads with V-sinus notch + multi-whorl cupped lotus blossom
    const padMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const lotusMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const padCount = Math.max(3, Math.min(12, Math.round(params.detailCount)));
    const segs = recipe.lod === 0 ? 28 : recipe.lod === 1 ? 18 : 12;
    const rings = recipe.lod === 0 ? 5 : 3;

    for (let i = 0; i < padCount; i++) {
      const isHero = i === 0;
      const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.4;
      const dist = isHero ? 0 : params.width * (0.24 + rng() * 0.34);
      const padR = params.depth * (isHero ? 0.25 : 0.14 + rng() * 0.12);
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      const notchYaw = rng() * TAU;

      const startV = padMesh.positions.length / 3;
      const startI = padMesh.indices.length;
      for (let r = 0; r <= rings; r++) {
        const rf = r / rings;
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const ang = notchYaw + 0.18 + frac * (TAU - 0.36);
          const edgeWave = 1 + 0.025 * Math.sin(ang * 9 + i) * rf * rf;
          const rad = padR * rf * edgeWave;
          const cupRim = Math.pow(rf, 2.4) * (0.016 + 0.028 * params.formFactor);
          const veinWave = 0.004 * Math.sin(ang * 14) * Math.sin(rf * Math.PI);
          const px = cx + Math.cos(ang) * rad;
          const pz = cz + Math.sin(ang) * rad;
          const py = 0.012 + cupRim + veinWave;
          const col = mixVectors(secondary, primary, Math.pow(rf, 0.7));
          appendMeshVertex(padMesh, [px, py, pz], [0, 1, 0], 0.5 + 0.48 * rf * Math.cos(ang), 0.5 + 0.48 * rf * Math.sin(ang), col, 0.08 * rf);
        }
      }
      appendQuadGridIndices(padMesh, startV, rings, segs);
      recomputeSmoothGridNormals(padMesh, startV, startI, rings, segs, { weldPeriodicColumn: false });
    }

    if (params.accentFactor > 0.15) {
      const lotusScale = Math.max(0.11, params.height * 0.88);
      const layers = 3;
      const petalBright = mixVectors(accent, [1, 0.98, 0.98], 0.32);
      const petalDeep = scaleVector(accent, 0.72);
      const pRows = recipe.lod === 0 ? 6 : 3;
      const pCols = recipe.lod === 0 ? 4 : 2;
      for (let layer = 0; layer < layers; layer++) {
        const pCount = layer === 0 ? 6 : layer === 1 ? 8 : 10;
        const tilt = 0.30 + layer * 0.40;
        const len = lotusScale * (0.76 + layer * 0.22);
        const w = len * 0.58;
        for (let p = 0; p < pCount; p++) {
          const pa = (TAU * p) / pCount + layer * 0.35;
          const dir = normalizeVector([Math.cos(pa) * Math.sin(tilt), Math.cos(tilt), Math.sin(pa) * Math.sin(tilt)]);
          appendHighResBotanicalLeaf(lotusMesh, {
            origin: [0, 0.028, 0],
            direction: dir,
            length: len,
            width: w,
            shape: 'ovate',
            rows: pRows,
            cols: pCols,
            arch: 0.16,
            droop: layer === 2 ? 0.12 : -0.06,
            cup: 0.24,
            vFold: 0.04,
            colorBase: petalDeep,
            colorTip: petalBright,
            midribColor: petalDeep,
            windBase: 0.06,
            windTip: 0.18,
          });
        }
      }

      // Golden central lotus seed receptacle (seamless obconical pod)
      appendSeamlessLatheSolid(lotusMesh, {
        center: [0, 0.028 + lotusScale * 0.16, 0],
        axis: [0, 1, 0],
        height: lotusScale * 0.30,
        rings: 6,
        sides: recipe.lod === 0 ? 14 : 8,
        radiusFn: t => lotusScale * 0.22 * lerp(0.52, 1.0, Math.pow(t, 0.7)),
        colorFn: t => mixVectors([0.82, 0.68, 0.16], [0.98, 0.86, 0.22], t),
        topCavityDepth: lotusScale * 0.03,
        wind: 0.10,
      });
    }

    alignMeshesToGround([padMesh, lotusMesh]);
    return lotusMesh.positions.length > 0 ? [padMesh, lotusMesh] : [padMesh];
  }

  if (variant === 'vine') {
    // Climbing & trailing vine curtain: capped winding woody stems + 3-lobed sculpted ivy leaves + coiled tendrils + 5-petal blossoms
    const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
    const leafMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const bloomMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
    const strandCount = Math.max(3, Math.min(10, Math.round(params.detailCount * 0.55)));
    const leafRings = recipe.lod === 0 ? 12 : recipe.lod === 1 ? 8 : 5;

    for (let s = 0; s < strandCount; s++) {
      const xBase = strandCount === 1 ? 0 : ((s / (strandCount - 1)) - 0.5) * params.width * 0.88;
      const sway = (rng() - 0.5) * params.width * 0.30 * params.irregularity;
      const zOut = (rng() - 0.5) * params.depth * 0.45;
      const vineCurve: BezierPoints = {
        p0: [xBase, 0, zOut * 0.3],
        p1: [xBase + sway, params.height * 0.35, zOut + 0.08 * params.formFactor],
        p2: [xBase - sway * 0.8, params.height * 0.72, -zOut * 0.5 + 0.12 * params.formFactor],
        p3: [xBase + sway * 0.4, params.height * (0.85 + rng() * 0.18), zOut * 0.6],
      };
      appendCappedBezierTube(stemMesh, {
        curve: vineCurve,
        segments: 12,
        sides: 6,
        radiusStart: 0.015,
        radiusEnd: 0.0055,
        colorStart: secondary,
        colorEnd: scaleVector(secondary, 1.15),
        windStart: 0.05,
        windEnd: 0.42,
      });

      for (let i = 1; i <= leafRings; i++) {
        const t = i / (leafRings + 1);
        const p = sampleBezierPoint(vineCurve, t).position;
        const sideSign = (i + s) % 2 === 0 ? 1 : -1;
        const yaw = sideSign * (0.7 + rng() * 1.1);
        const lDir = normalizeVector([Math.cos(yaw) * 0.78, -0.28 * params.formFactor + 0.12, Math.sin(yaw) * 0.78]);
        const leafRad = 0.065 + rng() * 0.038;
        const colA = scaleVector(primary, 0.80 + rng() * 0.28);
        const colB = mixVectors(colA, [0.85, 0.96, 0.52], 0.22);

        // Short petiole connecting stem cleanly to the 3-lobed palmate ivy leaf
        const leafOrigin = addVectors(p, scaleVector(lDir, leafRad * 0.35));
        appendClosedPole(stemMesh, {
          start: p,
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
          direction: lDir,
          radius: leafRad,
          lobes: 3,
          rings: recipe.lod === 0 ? 5 : 3,
          angularSteps: recipe.lod === 0 ? 22 : 12,
          droop: 0.22,
          cup: 0.07,
          veinDepth: 0.035,
          colorCenter: colA,
          colorMargin: colB,
          windBase: t * 0.4,
          windTip: t * 0.75,
          roll: sideSign * 0.18,
          seedPhase: s * 3.1 + i,
        });

        if (params.accentFactor > 0.2 && rng() < params.accentFactor * 0.34) {
          const bloomNormal = normalizeVector(addVectors(lDir, [0, 0.45, 0]));
          appendSculptedStarFlower(bloomMesh, leafMesh, {
            center: addVectors(p, scaleVector(bloomNormal, 0.032)),
            normal: bloomNormal,
            radius: 0.046 + rng() * 0.014,
            petalCount: 5,
            petalColorBase: mixVectors(accent, [0.95, 0.80, 0.22], 0.28),
            petalColorTip: mixVectors(accent, [1, 0.98, 0.98], 0.32),
            centerColor: [0.96, 0.82, 0.18],
            sepalColor: primary,
            cup: 0.16,
            wind: t * 0.65,
            rows: recipe.lod === 0 ? 4 : 2,
            cols: recipe.lod === 0 ? 4 : 2,
          });
        }
      }
    }

    alignMeshesToGround([stemMesh, leafMesh, bloomMesh]);
    return bloomMesh.positions.length > 0 ? [stemMesh, leafMesh, bloomMesh] : [stemMesh, leafMesh];
  }

  if (variant === 'fallen-branch') {
    // Weathered bifurcated woodland branch resting horizontally with capped organic forks, moss pillows & tiny shelf fungi
    const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
    const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
    const len = params.width;
    const baseR = clamp(params.height * 0.24, 0.025, 0.12);
    const mainCurve: BezierPoints = {
      p0: [-len * 0.5, baseR, -0.06 * params.irregularity],
      p1: [-len * 0.15, baseR * 1.4 + params.formFactor * 0.12, 0.14 * params.irregularity],
      p2: [len * 0.18, baseR * 1.1, -0.12 * params.irregularity],
      p3: [len * 0.5, baseR * 0.45, 0.08 * params.irregularity],
    };
    appendCappedBezierTube(barkMesh, {
      curve: mainCurve,
      segments: recipe.lod === 0 ? 14 : 8,
      sides: recipe.lod === 0 ? 10 : 7,
      radiusStart: baseR,
      radiusEnd: baseR * 0.28,
      colorStart: primary,
      colorEnd: scaleVector(primary, 0.86),
      radiusProfile: (_t, a) => 1 + 0.06 * params.irregularity * Math.cos(a * 6),
      capStart: true,
      capEnd: true,
    });

    const forks = Math.max(2, Math.min(8, Math.round(params.detailCount)));
    for (let i = 0; i < forks; i++) {
      const t = 0.22 + (i / forks) * 0.62;
      const p0 = sampleBezierPoint(mainCurve, t).position;
      const side = i % 2 === 0 ? 1 : -1;
      const fLen = len * (0.20 + rng() * 0.22);
      const pEnd: Vector3Tuple = [
        p0[0] + fLen * (0.55 + rng() * 0.3),
        Math.max(0.02, p0[1] + (rng() - 0.25) * params.height * 0.7),
        p0[2] + side * fLen * (0.55 + rng() * 0.35),
      ];
      appendCappedBezierTube(barkMesh, {
        curve: { p0, p1: mixVectors(p0, pEnd, 0.35), p2: mixVectors(p0, pEnd, 0.7), p3: pEnd },
        segments: 6,
        sides: 6,
        radiusStart: baseR * (0.55 - t * 0.25),
        radiusEnd: baseR * 0.12,
        colorStart: primary,
        colorEnd: secondary,
        capStart: false,
        capEnd: true,
      });
    }

    if (params.accentFactor > 0.2) {
      const patches = Math.max(2, Math.round(6 * params.accentFactor));
      for (let m = 0; m < patches; m++) {
        const t = 0.18 + (m / patches) * 0.64;
        const p = sampleBezierPoint(mainCurve, t).position;
        appendMossPillow(
          mossMesh,
          [p[0], p[1] + baseR * 0.56, p[2]],
          baseR * (0.95 + rng() * 0.45),
          baseR * (0.48 + rng() * 0.22),
          baseR * (0.72 + rng() * 0.32),
          accent,
          recipe.lod,
          m * 3.5,
        );
      }
    }

    alignMeshesToGround([barkMesh, mossMesh], [barkMesh]);
    return mossMesh.positions.length > 0 ? [barkMesh, mossMesh] : [barkMesh];
  }

  // Leaf-litter: scattered woodland carpet of high-res 3D curled ovate/cordate autumn leaves + capped arching twigs
  const litterMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const twigMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const leafCount = Math.max(18, Math.round(params.detailCount * (recipe.lod === 0 ? 3.5 : recipe.lod === 1 ? 2.2 : 1.4)));
  const maxR = params.width * 0.5;

  for (let i = 0; i < leafCount; i++) {
    const a = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.4;
    const r = Math.sqrt((i + 0.5) / leafCount) * maxR;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const yaw = rng() * TAU;
    const dir = normalizeVector([Math.cos(yaw), (rng() - 0.35) * 0.22 * params.formFactor, Math.sin(yaw)]);
    const len = 0.10 + rng() * 0.085;
    const wid = len * (0.58 + rng() * 0.28);
    const moundFalloff = Math.pow(Math.max(0, 1 - r / Math.max(0.01, maxR)), 1.4);
    const layerY = 0.010 + moundFalloff * params.height * 0.52 + (i % 5) * 0.007;
    const baseCol = i % 3 === 0 ? primary : i % 3 === 1 ? accent : mixVectors(primary, secondary, 0.5);
    const colA = scaleVector(baseCol, 0.78 + rng() * 0.28);
    const colB = mixVectors(colA, accent, 0.35);

    appendHighResBotanicalLeaf(litterMesh, {
      origin: [cx - Math.cos(yaw) * len * 0.45, layerY, cz - Math.sin(yaw) * len * 0.45],
      direction: dir,
      length: len,
      width: wid,
      shape: i % 2 === 0 ? 'ovate' : 'cordate',
      rows: recipe.lod === 0 ? 5 : 3,
      cols: recipe.lod === 0 ? 4 : 2,
      arch: 0.14 * params.formFactor,
      droop: -0.18 * params.formFactor, // curled autumn leaf tips!
      cup: 0.20 * params.formFactor,
      vFold: 0.08,
      twist: (rng() - 0.5) * 0.45,
      colorBase: colA,
      colorTip: colB,
      windBase: 0.05,
      windTip: 0.16,
      splitSeed: i * 1.7,
    });
  }

  // Capped arching woodland twigs across the leaf pile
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
    appendCappedBezierTube(twigMesh, {
      curve: { p0, p1: mixVectors(p0, pMid, 0.6), p2: mixVectors(pMid, p1, 0.6), p3: p1 },
      segments: 5,
      sides: 5,
      radiusStart: 0.011,
      radiusEnd: 0.0055,
      colorStart: secondary,
      colorEnd: scaleVector(secondary, 0.8),
      capStart: true,
      capEnd: true,
    });
  }

  alignMeshesToGround([litterMesh, twigMesh]);
  return twigMesh.positions.length > 0 ? [litterMesh, twigMesh] : [litterMesh];
}
