import { appendFlatDiskCap, recomputeSmoothGridNormals } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis, sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  alignMeshesToGround,
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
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
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { GrassVariant, NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

interface BladeSpec {
  readonly base: Vector3Tuple;
  readonly yaw: number;
  readonly height: number;
  readonly bladeWidth: number;
  readonly reach: number;
  readonly droop: number;
  readonly twist: number;
  readonly kink: number;
  readonly keelDepth: number;
  readonly lateralSway: number;
  readonly baseColor: Vector3Tuple;
  readonly midColor: Vector3Tuple;
  readonly tipColor: Vector3Tuple;
  readonly windMax: number;
  readonly startTilt?: number;
}

interface TillerCrown {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly weight: number;
  readonly angle: number;
}

/**
 * Outward-wound quad grid indices so FrontSide solids (culms, sheaths, cigars, glumes)
 * are never backface-culled regardless of tangent orientation.
 */
function appendOutwardQuadGridIndices(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  startVertex: number,
  rows: number,
  cols: number,
): void {
  const stride = cols + 1;
  let flip = false;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const a = startVertex + row * stride + col;
      const b = a + 1;
      const c = a + stride;
      const pa: Vector3Tuple = [mesh.positions[a * 3]!, mesh.positions[a * 3 + 1]!, mesh.positions[a * 3 + 2]!];
      const pb: Vector3Tuple = [mesh.positions[b * 3]!, mesh.positions[b * 3 + 1]!, mesh.positions[b * 3 + 2]!];
      const pc: Vector3Tuple = [mesh.positions[c * 3]!, mesh.positions[c * 3 + 1]!, mesh.positions[c * 3 + 2]!];
      const faceN = crossProduct(subtractVectors(pb, pa), subtractVectors(pc, pa));
      if (Math.hypot(faceN[0], faceN[1], faceN[2]) > 1e-10) {
        const expectedN: Vector3Tuple = [mesh.normals[a * 3]!, mesh.normals[a * 3 + 1]!, mesh.normals[a * 3 + 2]!];
        flip = dotProduct(faceN, expectedN) < 0;
        row = rows;
        break;
      }
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const a = startVertex + row * stride + col;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (flip) {
        mesh.indices.push(a, c, b, b, c, d);
      } else {
        mesh.indices.push(a, b, c, b, d, c);
      }
    }
  }
}

/**
 * Parallel-transported outward-wound tubular stalk with optional swollen grass culm nodes
 * and smooth welded periodic seam normals.
 */
function appendJointedCulm(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  baseRadius: number,
  tipRadius: number,
  rings: number,
  sides: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  windMax: number,
  nodePositions: readonly number[] = [],
  fluteDepth = 0,
): void {
  const start = mesh.positions.length / 3;
  const indexStart = mesh.indices.length;

  const firstTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 0.04), sampleCubicBezier(curve, 0)));
  let frame = createOrthonormalBasis(firstTan);
  const darkNode = scaleVector(baseColor, 0.72);

  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.035));
    const tangent = normalizeVector(subtractVectors(ahead, behind));

    // Parallel transport frame to prevent twist pops along arching stalks
    const projectedRight = subtractVectors(frame.right, scaleVector(tangent, dotProduct(frame.right, tangent)));
    const rightLen = Math.hypot(projectedRight[0], projectedRight[1], projectedRight[2]);
    const right = rightLen > 1e-5 ? scaleVector(projectedRight, 1 / rightLen) : createOrthonormalBasis(tangent).right;
    const up = normalizeVector(crossProduct(tangent, right));
    frame = { forward: tangent, right, up };

    let nodeBump = 0;
    for (const np of nodePositions) {
      const dist = Math.abs(t - np);
      if (dist < 0.045) {
        nodeBump = Math.max(nodeBump, Math.exp(-Math.pow(dist / 0.018, 2)));
      }
    }

    const baseR = lerp(baseRadius, tipRadius, Math.pow(t, 0.85));
    const radius = baseR * (1 + nodeBump * 0.28);
    const stemCol = mixVectors(baseColor, tipColor, t);
    const color = nodeBump > 0.05 ? mixVectors(stemCol, darkNode, nodeBump * 0.65) : stemCol;
    const wind = Math.pow(t, 1.72) * windMax;

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * (side % sides)) / sides;
      const flute = fluteDepth > 0 ? 1 + Math.cos(angle * 8) * fluteDepth : 1;
      const radial = addVectors(scaleVector(frame.right, Math.cos(angle)), scaleVector(frame.up, Math.sin(angle)));
      appendMeshVertex(
        mesh,
        addVectors(center, scaleVector(radial, radius * flute)),
        radial,
        side / sides,
        t * 2.4,
        color,
        wind,
      );
    }
  }

  appendOutwardQuadGridIndices(mesh, start, rings, sides);
  recomputeSmoothGridNormals(mesh, start, indexStart, rings, sides, { weldPeriodicColumn: true });

  const endTan = normalizeVector(subtractVectors(sampleCubicBezier(curve, 1), sampleCubicBezier(curve, 0.95)));
  appendFlatDiskCap(mesh, curve[0], scaleVector(firstTan, -1), baseRadius, sides, scaleVector(baseColor, 0.82), 0);
  appendFlatDiskCap(mesh, curve[3], endTan, tipRadius, sides, tipColor, windMax);
}

/**
 * Natural overlapping clasping basal leaf sheaths wrapping each tiller crown at y = 0.
 * Replaces solid cylindrical collars with slender tapered papery sheaths hugging the blade bases
 * so tufts emerge organically from the ground with zero blocky pots or artificial mud discs.
 */
function appendTillerSheathCollar(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  crown: TillerCrown,
  collarHeight: number,
  sheathBaseColor: ReadonlyVector3Tuple,
  sheathTopColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const sheathCount = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const segsL = lod === 0 ? 4 : 3;
  const phase = random() * TAU;

  for (let s = 0; s < sheathCount; s++) {
    const ang = phase + (TAU * s) / sheathCount + (random() - 0.5) * 0.34;
    const radialDist = crown.radius * lerp(0.16, 0.44, random());
    const bx = crown.x + Math.cos(ang) * radialDist;
    const bz = crown.z + Math.sin(ang) * radialDist;
    const h = collarHeight * lerp(0.76, 1.32, random());
    const w = clamp(crown.radius * lerp(0.42, 0.66, random()), 0.010, 0.052);
    const shade = lerp(0.84, 1.12, random());
    const midCol = mixVectors(sheathBaseColor, sheathTopColor, 0.55);

    appendGrassBlade(
      culmMesh,
      {
        base: [bx, 0, bz],
        yaw: ang + (random() - 0.5) * 0.25,
        height: h,
        bladeWidth: w,
        reach: Math.max(crown.radius * lerp(0.45, 0.95, random()), h * lerp(0.28, 0.56, random())),
        droop: lerp(0.16, 0.44, random()),
        twist: (random() - 0.5) * 0.42,
        kink: 0,
        keelDepth: 0.48,
        lateralSway: (random() - 0.5) * 0.25,
        baseColor: scaleVector(sheathBaseColor, shade * 0.9),
        midColor: scaleVector(midCol, shade),
        tipColor: scaleVector(sheathTopColor, shade * 1.05),
        windMax: 0.14,
        startTilt: 0.10,
      },
      segsL,
      2,
    );
  }
}

/**
 * Sculpted V-folded monocot grass blade following a cubic Bezier centerline
 * with parallel-vein keel groove, subtle lateral S-sway, and natural acuminate tip.
 */
function appendGrassBlade(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  spec: BladeSpec,
  lengthSegments: number,
  widthSegments: number,
): void {
  const dirX = Math.cos(spec.yaw);
  const dirZ = Math.sin(spec.yaw);
  const sideBase: Vector3Tuple = [-dirZ, 0, dirX];
  const tilt = spec.startTilt ?? 0.22;

  const tipY = Math.max(0.015, spec.height * (1 - spec.droop * 0.86));
  const peakY = spec.height * lerp(1.04, 0.78, spec.droop * 0.65);
  const swayMid = spec.lateralSway * spec.height * 0.22;
  const swayTip = spec.lateralSway * spec.height * 0.34;

  const curve: CubicBezierCurve = [
    spec.base,
    [
      spec.base[0] + dirX * spec.reach * tilt + sideBase[0] * swayMid * 0.35,
      spec.base[1] + spec.height * lerp(0.44, 0.60, 1 - spec.droop * 0.36),
      spec.base[2] + dirZ * spec.reach * tilt + sideBase[2] * swayMid * 0.35,
    ],
    [
      spec.base[0] + dirX * spec.reach * 0.72 + sideBase[0] * swayMid,
      spec.base[1] + peakY,
      spec.base[2] + dirZ * spec.reach * 0.72 + sideBase[2] * swayMid,
    ],
    [
      spec.base[0] + dirX * spec.reach + sideBase[0] * swayTip,
      spec.base[1] + tipY,
      spec.base[2] + dirZ * spec.reach + sideBase[2] * swayTip,
    ],
  ];

  const start = mesh.positions.length / 3;

  for (let row = 0; row <= lengthSegments; row++) {
    const v = row / lengthSegments;
    let center = sampleCubicBezier(curve, v);
    const ahead = sampleCubicBezier(curve, Math.min(1, v + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, v - 0.035));
    const tangent = normalizeVector(subtractVectors(ahead, behind));

    // Natural dry-straw crease bend on upper blade when kink > 0
    if (spec.kink > 0.01 && v > 0.56) {
      const bendProgress = (v - 0.56) / 0.44;
      center = [
        center[0] + dirX * spec.kink * bendProgress * spec.height * 0.22,
        Math.max(0.015, center[1] - spec.kink * bendProgress * bendProgress * spec.height * 0.30),
        center[2] + dirZ * spec.kink * bendProgress * spec.height * 0.22,
      ];
    }

    const twistAngle = spec.twist * Math.pow(v, 1.15);
    const rawSide = crossProduct(tangent, [0, 1, 0]);
    const rawSideLen = Math.hypot(rawSide[0], rawSide[1], rawSide[2]);
    const flatSide = rawSideLen < 0.02 ? sideBase : scaleVector(rawSide, 1 / rawSideLen);
    const baseNormal = normalizeVector(crossProduct(flatSide, tangent));
    const cosTwist = Math.cos(twistAngle);
    const sinTwist = Math.sin(twistAngle);
    const sideAxis = addVectors(scaleVector(flatSide, cosTwist), scaleVector(baseNormal, sinTwist));
    const normalAxis = addVectors(scaleVector(baseNormal, cosTwist), scaleVector(flatSide, -sinTwist));

    // Authentic monocot ribbon profile: slightly clasping sheath -> full readable body -> graceful taper without sub-pixel dot breaks
    const sheathFactor = lerp(0.84, 1.0, clamp(v / 0.16, 0, 1));
    const taperFactor = row === lengthSegments
      ? 0.06
      : lerp(0.26, 1.0, Math.pow(clamp(1 - v, 0, 1), 0.70));
    const halfWidth = spec.bladeWidth * 0.5 * sheathFactor * taperFactor;

    const baseColor = v < 0.44
      ? mixVectors(spec.baseColor, spec.midColor, v / 0.44)
      : mixVectors(spec.midColor, spec.tipColor, (v - 0.44) / 0.56);
    const wind = Math.pow(v, 1.65) * spec.windMax;

    for (let col = 0; col <= widthSegments; col++) {
      const u = col / widthSegments;
      const offsetNorm = (u - 0.5) * 2; // -1..+1
      // V-keel fold deepens near the base for structural rigidity and flattens softly toward tip
      const keelStrength = spec.keelDepth * lerp(1.15, 0.45, v);
      const keelOffset = (Math.abs(offsetNorm) - 0.38) * keelStrength * halfWidth;
      const position = addVectors(
        center,
        addVectors(scaleVector(sideAxis, offsetNorm * halfWidth), scaleVector(normalAxis, keelOffset)),
      );

      // Subtle paler midrib highlight at center keel and slightly richer blade wings
      const centerProx = 1 - Math.abs(offsetNorm);
      const midribBoost = 1 + 0.07 * centerProx * (1 - v * 0.45) - 0.05 * (1 - centerProx);
      const tiltedNormal = normalizeVector(
        addVectors(normalAxis, scaleVector(sideAxis, -offsetNorm * keelStrength * 0.52)),
      );
      appendMeshVertex(mesh, position, tiltedNormal, u, v * 2.4, scaleVector(baseColor, midribBoost), wind);
    }
  }

  appendQuadGridIndices(mesh, start, lengthSegments, widthSegments);
}

/**
 * Generates organic clustered tiller crowns inside the tuft footprint
 * so blades emerge from natural overlapping botanical rosettes instead of uniform polka dots.
 */
function buildTillerCrowns(
  count: number,
  tuftRadius: number,
  compactness: number,
  random: () => number,
): TillerCrown[] {
  const crowns: TillerCrown[] = [];
  for (let i = 0; i < count; i++) {
    const isCenter = i === 0;
    const rank = isCenter ? 0 : Math.sqrt(i / Math.max(1, count - 1));
    const angle = i * GOLDEN_ANGLE + (random() - 0.5) * 0.55;
    const dist = isCenter ? 0 : tuftRadius * compactness * rank * lerp(0.75, 1.12, random());
    const radius = tuftRadius * lerp(0.28, 0.16, rank) * lerp(0.84, 1.18, random());
    crowns.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      radius: Math.max(0.025, radius),
      weight: isCenter ? 1.35 : lerp(1.1, 0.72, rank),
      angle,
    });
  }
  return crowns;
}

/**
 * Adds a 3D organic plump fusiform grain/spikelet solid (oat, wheat, dune grass, sedge)
 * with outward-wound smooth normals.
 */
function appendFusiformGrain(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  direction: ReadonlyVector3Tuple,
  length: number,
  maxRadius: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  windWeight: number,
  lod: 0 | 1 | 2,
): void {
  const rings = lod === 0 ? 5 : 3;
  const sides = lod === 0 ? 6 : 4;
  const dir = normalizeVector(direction);
  const frame = createOrthonormalBasis(dir);
  const start = mesh.positions.length / 3;
  const indexStart = mesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const f = row / rings;
    // Plump lower-mid belly tapering cleanly to a fine glume apex
    const env = Math.sin(Math.pow(clamp(f, 0.004, 0.996), 0.78) * Math.PI);
    const r = row === 0 || row === rings ? Math.max(0.0005, maxRadius * 0.06) : maxRadius * env;
    const center = addVectors(origin, scaleVector(dir, f * length));
    const col = mixVectors(baseColor, tipColor, f);

    for (let side = 0; side <= sides; side++) {
      const ang = (TAU * (side % sides)) / sides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      // Slightly flattened lateral glume cross-section
      const squash = 1 - 0.18 * Math.cos(ang * 2);
      const pos = addVectors(center, scaleVector(radial, r * squash));
      appendMeshVertex(mesh, pos, radial, side / sides, f, col, windWeight);
    }
  }
  appendOutwardQuadGridIndices(mesh, start, rings, sides);
  recomputeSmoothGridNormals(mesh, start, indexStart, rings, sides, { weldPeriodicColumn: true });
}

/**
 * Adds a curved, tapering double-sided silky featherlet ribbon used inside Pampas plumes,
 * Foxtail bottlebrushes, Bluestem seed tufts, and bursting Cattail fluff.
 */
function appendCurvedFeatherlet(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  forward: ReadonlyVector3Tuple,
  outward: ReadonlyVector3Tuple,
  length: number,
  width: number,
  droopAmount: number,
  baseColor: ReadonlyVector3Tuple,
  tipColor: ReadonlyVector3Tuple,
  windBase: number,
  windTip: number,
  segsL: number,
  keel = 0.28,
): void {
  const fwd = normalizeVector(forward);
  const rawSide = crossProduct(fwd, outward);
  const sideLen = Math.hypot(rawSide[0], rawSide[1], rawSide[2]);
  const side = sideLen > 1e-5 ? scaleVector(rawSide, 1 / sideLen) : createOrthonormalBasis(fwd).right;
  const up = normalizeVector(crossProduct(side, fwd));

  const start = mesh.positions.length / 3;
  const widthCols = segsL >= 3 ? 2 : 1;

  for (let row = 0; row <= segsL; row++) {
    const v = row / segsL;
    const archOut = Math.sin(v * Math.PI) * length * 0.16;
    const gravityDrop = v * v * droopAmount * length;
    const center: Vector3Tuple = [
      origin[0] + fwd[0] * length * v + up[0] * archOut,
      origin[1] + fwd[1] * length * v + up[1] * archOut - gravityDrop,
      origin[2] + fwd[2] * length * v + up[2] * archOut,
    ];
    // Plume feather silhouette: soft base -> full silky midsection -> wispy fine tip
    const profile = Math.sin(Math.pow(clamp(v, 0.02, 0.995), 0.58) * Math.PI);
    const halfW = width * 0.5 * profile * (1 - v * 0.35);
    const col = mixVectors(baseColor, tipColor, Math.pow(v, 0.72));
    const wind = lerp(windBase, windTip, v);

    for (let c = 0; c <= widthCols; c++) {
      const u = c / widthCols;
      const off = (u - 0.5) * 2;
      const cup = (Math.abs(off) - 0.5) * keel * halfW;
      const pos = addVectors(center, addVectors(scaleVector(side, off * halfW), scaleVector(up, cup)));
      const nrm = normalizeVector(addVectors(up, scaleVector(side, -off * keel * 0.45)));
      appendMeshVertex(mesh, pos, nrm, u, v, col, wind);
    }
  }
  appendQuadGridIndices(mesh, start, segsL, widthCols);
}

/**
 * Airy, lush, cascading 3D Pampas plume (Cortaderia selloana) built from a bowing central panicle rachis,
 * soft inner volume core, and 18-24 spiraling whorls of gracefully drooping silky double-angled featherlets.
 */
function appendSilkyPampasPlume(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  plumeLength: number,
  plumeRadius: number,
  plumeColor: ReadonlyVector3Tuple,
  warmCoreColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const tiers = lod === 0 ? 22 : lod === 1 ? 13 : 7;
  const branchletsPerTier = lod === 0 ? 9 : lod === 1 ? 6 : 4;
  const segsL = lod === 0 ? 3 : 2;
  const ivoryTip = [
    Math.min(1, plumeColor[0] * 1.10 + 0.04),
    Math.min(1, plumeColor[1] * 1.10 + 0.04),
    Math.min(1, plumeColor[2] * 1.10 + 0.04),
  ] as Vector3Tuple;
  const shadowCore = mixVectors(warmCoreColor, plumeColor, 0.35);

  // Subtle slender panicle axis continuing up inside the plume
  const rachisRings = lod === 0 ? 6 : 4;
  const rachisSides = lod === 0 ? 5 : 4;
  const rachisStart = culmMesh.positions.length / 3;
  const rachisIdxStart = culmMesh.indices.length;
  for (let row = 0; row <= rachisRings; row++) {
    const f = row / rachisRings;
    const t = lerp(0.56, 0.98, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const r = Math.max(0.0012, plumeRadius * 0.08 * (1 - f * 0.72));
    const wind = Math.pow(t, 1.65) * windMax;
    for (let s = 0; s <= rachisSides; s++) {
      const a = (TAU * (s % rachisSides)) / rachisSides;
      const rad = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      appendMeshVertex(culmMesh, addVectors(center, scaleVector(rad, r)), rad, s / rachisSides, f, shadowCore, wind);
    }
  }
  appendOutwardQuadGridIndices(culmMesh, rachisStart, rachisRings, rachisSides);
  recomputeSmoothGridNormals(culmMesh, rachisStart, rachisIdxStart, rachisRings, rachisSides, { weldPeriodicColumn: true });

  // Soft silky overlapping cascading plume branchlets spiraling up the pyramidal panicle
  for (let tier = 0; tier < tiers; tier++) {
    const progress = tier / Math.max(1, tiers - 1);
    const t = lerp(0.54, 0.995, progress);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.035));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));

    // Authentic Cortaderia pyramidal-teardrop envelope: fuller lower-middle, tapering softly to wispy spire
    const envelope = Math.sin(Math.pow(progress, 0.62) * Math.PI * 0.94 + 0.16) * (1 - progress * 0.24);
    const tierWind = Math.pow(t, 1.68) * windMax;
    const countHere = Math.max(3, Math.round(branchletsPerTier * lerp(0.82, 1.12, envelope)));

    for (let b = 0; b < countHere; b++) {
      const azimuth = tier * GOLDEN_ANGLE + (b * TAU) / countHere + (random() - 0.5) * 0.42;
      const radial = addVectors(scaleVector(frame.right, Math.cos(azimuth)), scaleVector(frame.up, Math.sin(azimuth)));
      // Lower whorls flare wider and droop gracefully; upper whorls tuck upward into a delicate point
      const splay = lerp(0.95, 0.26, Math.pow(progress, 0.85)) * lerp(0.84, 1.18, random());
      const forward = normalizeVector(addVectors(scaleVector(frame.forward, lerp(0.75, 1.15, progress)), scaleVector(radial, splay)));
      const featherLen = plumeLength * lerp(0.16, 0.36, envelope) * lerp(0.82, 1.22, random());
      const featherW = plumeRadius * lerp(0.19, 0.34, envelope) * lerp(0.80, 1.18, random());
      const droop = lerp(0.52, 0.16, progress) * lerp(0.75, 1.25, random());
      const shadeJitter = lerp(0.90, 1.07, random());
      const fBase = scaleVector(mixVectors(shadowCore, plumeColor, 0.25 + progress * 0.45), shadeJitter);
      const fTip = scaleVector(mixVectors(plumeColor, ivoryTip, 0.42 + progress * 0.45), shadeJitter);

      appendCurvedFeatherlet(
        plumeMesh,
        addVectors(origin, scaleVector(radial, plumeRadius * 0.06 * envelope)),
        forward,
        radial,
        featherLen,
        featherW,
        droop,
        fBase,
        fTip,
        tierWind,
        tierWind + 0.09 * windMax,
        segsL,
        0.34,
      );

      // Add a crossed silky sub-plume fin on LOD 0 lower/mid tiers for lush 3D cloud depth from every angle
      if (lod === 0 && progress < 0.84 && b % 2 === 0) {
        const perp = normalizeVector(crossProduct(frame.forward, radial));
        const subDir = normalizeVector(addVectors(scaleVector(forward, 0.86), scaleVector(perp, (random() - 0.5) * 0.48)));
        appendCurvedFeatherlet(
          plumeMesh,
          addVectors(origin, scaleVector(radial, plumeRadius * 0.10 * envelope)),
          subDir,
          perp,
          featherLen * 0.78,
          featherW * 0.84,
          droop * 1.15,
          fBase,
          fTip,
          tierWind,
          tierWind + 0.10 * windMax,
          2,
          0.26,
        );
      }
    }
  }
}

/**
 * Curved fuzzy Foxtail / Pennisetum bottlebrush plume (for Capim-do-Texas and Capim-Rubro)
 * built from a dense core of imbricated spikelets + hundreds of spiraling silky bristles.
 */
function appendFoxtailBottlebrush(
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  brushRadius: number,
  coreColor: ReadonlyVector3Tuple,
  bristleColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const rings = lod === 0 ? 12 : lod === 1 ? 7 : 4;
  const sides = lod === 0 ? 10 : lod === 1 ? 7 : 5;
  const start = surfaceMesh.positions.length / 3;
  const indexStart = surfaceMesh.indices.length;

  // Inner cylindrical spikelet core along t = 0.64..0.99
  for (let row = 0; row <= rings; row++) {
    const f = row / rings;
    const t = lerp(0.64, 0.99, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const env = Math.sin(Math.pow(clamp(f, 0.01, 0.99), 0.72) * Math.PI);
    const r = Math.max(0.001, brushRadius * 0.48 * env);
    const col = mixVectors(scaleVector(coreColor, 0.78), coreColor, f);
    const wind = Math.pow(t, 1.7) * windMax;

    for (let s = 0; s <= sides; s++) {
      const ang = (TAU * (s % sides)) / sides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      appendMeshVertex(surfaceMesh, addVectors(center, scaleVector(radial, r)), radial, s / sides, f * 2, col, wind);
    }
  }
  appendOutwardQuadGridIndices(surfaceMesh, start, rings, sides);
  recomputeSmoothGridNormals(surfaceMesh, start, indexStart, rings, sides, { weldPeriodicColumn: true });

  // Dense radiating whorls of silky curved bottlebrush bristles
  const tiers = lod === 0 ? 18 : lod === 1 ? 10 : 6;
  const bristlesPerTier = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const tipTint = [
    Math.min(1, bristleColor[0] * 1.12 + 0.04),
    Math.min(1, bristleColor[1] * 1.12 + 0.04),
    Math.min(1, bristleColor[2] * 1.12 + 0.04),
  ] as Vector3Tuple;

  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / Math.max(1, tiers - 1);
    const t = lerp(0.64, 0.995, f);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.035));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const env = Math.sin(Math.pow(clamp(f, 0.04, 0.96), 0.7) * Math.PI);
    const wind = Math.pow(t, 1.72) * windMax;

    for (let b = 0; b < bristlesPerTier; b++) {
      const az = tier * GOLDEN_ANGLE + (b * TAU) / bristlesPerTier + (random() - 0.5) * 0.35;
      const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
      const fwd = normalizeVector(addVectors(scaleVector(frame.forward, lerp(0.55, 0.92, f)), scaleVector(radial, lerp(0.95, 0.42, f))));
      const len = brushRadius * lerp(1.3, 2.35, env) * lerp(0.84, 1.18, random());
      const width = brushRadius * lerp(0.32, 0.54, env);
      appendCurvedFeatherlet(
        plumeMesh,
        addVectors(origin, scaleVector(radial, brushRadius * 0.28 * env)),
        fwd,
        radial,
        len,
        width,
        0.18,
        mixVectors(coreColor, bristleColor, 0.45),
        tipTint,
        wind,
        wind + 0.07 * windMax,
        2,
        0.25,
      );
    }
  }
}

/**
 * Branching airy wild-meadow oat/savannah panicle with fine pedicels,
 * plump 3D fusiform spikelet grains, and delicate golden awns.
 */
function appendOatPanicle(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  panicleSpan: number,
  grainColor: ReadonlyVector3Tuple,
  stalkColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const whorls = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const branchesPerWhorl = lod === 0 ? 3 : 2;
  const grainTip = [
    Math.min(1, grainColor[0] * 1.16 + 0.04),
    Math.min(1, grainColor[1] * 1.14 + 0.03),
    Math.min(1, grainColor[2] * 1.08),
  ] as Vector3Tuple;
  const grainBase = mixVectors(stalkColor, grainColor, 0.62);

  for (let w = 0; w < whorls; w++) {
    const f = w / Math.max(1, whorls - 1);
    const t = lerp(0.68, 0.99, f);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.035));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.035));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const branchCount = w === whorls - 1 ? 1 : branchesPerWhorl;
    const wind = Math.pow(t, 1.72) * windMax;

    for (let b = 0; b < branchCount; b++) {
      const az = w * GOLDEN_ANGLE + (b * TAU) / branchCount + (random() - 0.5) * 0.48;
      const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
      const reach = panicleSpan * lerp(1.0, 0.28, f) * lerp(0.75, 1.25, random());
      const outDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.46), scaleVector(radial, 0.88)));
      const pedicelEnd: Vector3Tuple = [
        origin[0] + outDir[0] * reach,
        origin[1] + outDir[1] * reach - reach * lerp(0.28, 0.08, f),
        origin[2] + outDir[2] * reach,
      ];

      // Hair-fine pedicel twig connecting the main culm to the drooping oat spikelet
      const pedCurve: CubicBezierCurve = [
        origin,
        addVectors(origin, scaleVector(outDir, reach * 0.45)),
        [
          origin[0] + outDir[0] * reach * 0.82,
          origin[1] + outDir[1] * reach * 0.72 - reach * 0.10,
          origin[2] + outDir[2] * reach * 0.82,
        ],
        pedicelEnd,
      ];
      appendJointedCulm(
        culmMesh,
        pedCurve,
        0.0016,
        0.0009,
        lod === 0 ? 3 : 2,
        4,
        stalkColor,
        grainBase,
        wind,
      );

      // Drooping plump oat spikelet pair + delicate silky awn
      const grainDir = normalizeVector([
        outDir[0] * 0.65,
        -0.75 - random() * 0.35,
        outDir[2] * 0.65,
      ]);
      const grainLen = panicleSpan * lerp(0.46, 0.30, f) * lerp(0.85, 1.18, random());
      const grainRad = grainLen * 0.24;
      appendFusiformGrain(
        surfaceMesh,
        pedicelEnd,
        grainDir,
        grainLen,
        grainRad,
        grainBase,
        grainTip,
        wind,
        lod,
      );

      // Delicate silky golden awn extending from the spikelet tip
      const awnStart = addVectors(pedicelEnd, scaleVector(grainDir, grainLen * 0.72));
      const awnDir = normalizeVector(addVectors(grainDir, [0, -0.35, 0]));
      appendCurvedFeatherlet(
        plumeMesh,
        awnStart,
        awnDir,
        radial,
        grainLen * 1.15,
        grainRad * 0.62,
        0.22,
        grainColor,
        grainTip,
        wind,
        wind + 0.06 * windMax,
        2,
        0.15,
      );
    }
  }
}

/**
 * Silvery cottony prairie bluestem (Schizachyrium) nodding seed tufts clustered along upper raceme nodes.
 */
function appendBluestemSeedTufts(
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  tuftScale: number,
  silverColor: ReadonlyVector3Tuple,
  copperBase: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const nodes = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const hairsPerNode = lod === 0 ? 6 : 4;
  const brightSilver = [
    Math.min(1, silverColor[0] * 1.12 + 0.05),
    Math.min(1, silverColor[1] * 1.12 + 0.05),
    Math.min(1, silverColor[2] * 1.12 + 0.05),
  ] as Vector3Tuple;

  for (let n = 0; n < nodes; n++) {
    const f = n / Math.max(1, nodes - 1);
    const t = lerp(0.64, 0.99, f);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.04));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.04));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const wind = Math.pow(t, 1.72) * windMax;

    for (let h = 0; h < hairsPerNode; h++) {
      const az = n * GOLDEN_ANGLE + (h * TAU) / hairsPerNode + (random() - 0.5) * 0.4;
      const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
      const fwd = normalizeVector(addVectors(scaleVector(frame.forward, 0.62), scaleVector(radial, 0.78)));
      appendCurvedFeatherlet(
        plumeMesh,
        origin,
        fwd,
        radial,
        tuftScale * lerp(1.1, 0.68, f) * lerp(0.82, 1.2, random()),
        tuftScale * lerp(0.36, 0.24, f),
        0.24,
        mixVectors(copperBase, silverColor, 0.55),
        brightSilver,
        wind,
        wind + 0.08 * windMax,
        2,
        0.28,
      );
    }
  }
}

/**
 * Dense cylindrical coastal beach-grass (Ammophila) wheat-like panicle head.
 */
function appendDuneSpike(
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  spikeRadius: number,
  wheatColor: ReadonlyVector3Tuple,
  baseColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const tiers = lod === 0 ? 11 : lod === 1 ? 7 : 4;
  const grainsPerTier = lod === 0 ? 4 : 3;
  const brightWheat = [
    Math.min(1, wheatColor[0] * 1.12 + 0.03),
    Math.min(1, wheatColor[1] * 1.10 + 0.02),
    Math.min(1, wheatColor[2] * 1.06),
  ] as Vector3Tuple;

  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / Math.max(1, tiers - 1);
    const t = lerp(0.72, 0.995, f);
    const origin = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const env = Math.sin(Math.pow(clamp(f, 0.05, 0.95), 0.72) * Math.PI);
    const wind = Math.pow(t, 1.7) * windMax;

    for (let g = 0; g < grainsPerTier; g++) {
      const az = tier * GOLDEN_ANGLE + (g * TAU) / grainsPerTier + (random() - 0.5) * 0.25;
      const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
      const dir = normalizeVector(addVectors(scaleVector(frame.forward, 0.90), scaleVector(radial, 0.34)));
      const gLen = spikeRadius * lerp(2.2, 3.6, env);
      const gRad = spikeRadius * lerp(0.46, 0.74, env);
      appendFusiformGrain(
        surfaceMesh,
        addVectors(origin, scaleVector(radial, spikeRadius * 0.22 * env)),
        dir,
        gLen,
        gRad,
        mixVectors(baseColor, wheatColor, 0.58),
        brightWheat,
        wind,
        lod,
      );
      if (lod === 0 && g % 2 === 0) {
        appendCurvedFeatherlet(
          plumeMesh,
          addVectors(origin, scaleVector(dir, gLen * 0.6)),
          dir,
          radial,
          gLen * 0.75,
          gRad * 0.7,
          0.08,
          wheatColor,
          brightWheat,
          wind,
          wind + 0.05 * windMax,
          2,
          0.18,
        );
      }
    }
  }
}

/**
 * Velvety matte Typha wetland cattail spike:
 * - Female plush dark-cocoa cylinder (`surface` with cattail-velvet PBR)
 * - Brief bare rachis collar + slender tapering golden-tan male pollen tip (`surface`)
 * - Optional bursting ivory-cotton seed fluff clouds (`petals`) for mature autumn cattails.
 */
function appendBotanicalCattail(
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  plumeMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: CubicBezierCurve,
  spikeRadius: number,
  cigarColor: ReadonlyVector3Tuple,
  pollenTipColor: ReadonlyVector3Tuple,
  windMax: number,
  lod: 0 | 1 | 2,
  burstingFluff: boolean,
  random: () => number,
): void {
  const rings = lod === 0 ? 16 : lod === 1 ? 10 : 6;
  const sides = lod === 0 ? 16 : lod === 1 ? 10 : 6;
  const darkVelvet = scaleVector(cigarColor, 0.68);
  const brightVelvet = scaleVector(cigarColor, 1.15);

  const cigarStart = surfaceMesh.positions.length / 3;
  const cigarIdxStart = surfaceMesh.indices.length;
  const burstPhase = random() * TAU;

  for (let row = 0; row <= rings; row++) {
    const f = row / rings;
    const t = lerp(0.69, 0.89, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));

    // Rounded velvet shoulders with subtle organic barrel fullness
    const shoulder = Math.min(1, Math.sin(clamp(f, 0.008, 0.992) * Math.PI) * 3.4);
    const swell = 0.94 + 0.09 * Math.sin(f * Math.PI);
    const baseR = row === 0 || row === rings ? spikeRadius * 0.22 : spikeRadius * Math.pow(shoulder, 0.36) * swell;
    const wind = Math.pow(t, 1.7) * windMax;

    for (let side = 0; side <= sides; side++) {
      const ang = (TAU * (side % sides)) / sides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      const splitPinch = burstingFluff && f > 0.28 && f < 0.84
        ? 1 + 0.12 * Math.max(0, Math.cos(ang - burstPhase)) * Math.sin(((f - 0.28) / 0.56) * Math.PI)
        : 1;
      const velvetShade = 0.86 + 0.14 * Math.sin(f * Math.PI) + 0.05 * Math.cos(ang * 3 + f * 7);
      const col = scaleVector(mixVectors(darkVelvet, brightVelvet, Math.sin(f * Math.PI)), velvetShade);
      appendMeshVertex(
        surfaceMesh,
        addVectors(center, scaleVector(radial, baseR * splitPinch)),
        radial,
        side / sides,
        f * 2.2,
        col,
        wind,
      );
    }
  }
  appendOutwardQuadGridIndices(surfaceMesh, cigarStart, rings, sides);
  recomputeSmoothGridNormals(surfaceMesh, cigarStart, cigarIdxStart, rings, sides, { weldPeriodicColumn: true });

  // Distinctly slender warm golden-tan male pollen spike rising above a subtle 2% rachis collar
  const tipRings = lod === 0 ? 7 : 4;
  const tipSides = Math.max(6, Math.floor(sides * 0.65));
  const tipStart = surfaceMesh.positions.length / 3;
  const tipIdxStart = surfaceMesh.indices.length;
  for (let row = 0; row <= tipRings; row++) {
    const f = row / tipRings;
    const t = lerp(0.902, 1.0, f);
    const center = sampleCubicBezier(curve, t);
    const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
    const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
    const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
    const pollenProfile = row === tipRings
      ? 0.0008
      : spikeRadius * 0.26 * Math.sin(Math.pow(clamp(f, 0.06, 0.98), 0.55) * Math.PI * 0.92 + 0.15) * (1 - f * 0.65);
    const col = mixVectors(scaleVector(pollenTipColor, 0.84), pollenTipColor, f);
    const wind = Math.pow(t, 1.75) * windMax;

    for (let side = 0; side <= tipSides; side++) {
      const ang = (TAU * (side % tipSides)) / tipSides;
      const radial = addVectors(scaleVector(frame.right, Math.cos(ang)), scaleVector(frame.up, Math.sin(ang)));
      appendMeshVertex(
        surfaceMesh,
        addVectors(center, scaleVector(radial, pollenProfile)),
        radial,
        side / tipSides,
        f,
        col,
        wind,
      );
    }
  }
  appendOutwardQuadGridIndices(surfaceMesh, tipStart, tipRings, tipSides);
  recomputeSmoothGridNormals(surfaceMesh, tipStart, tipIdxStart, tipRings, tipSides, { weldPeriodicColumn: true });

  // Optional bursting ivory-cotton seed fluff clouds emerging asymmetrically from split pockets
  if (burstingFluff) {
    const puffTiers = lod === 0 ? 14 : lod === 1 ? 8 : 5;
    const tuftsPerTier = lod === 0 ? 8 : 5;
    const cottonBase = srgbHexToLinear('#ded2bc');
    const cottonTip = srgbHexToLinear('#fcfaf4');

    for (let pt = 0; pt < puffTiers; pt++) {
      const f = pt / Math.max(1, puffTiers - 1);
      const t = lerp(0.71, 0.88, f);
      const center = sampleCubicBezier(curve, t);
      const ahead = sampleCubicBezier(curve, Math.min(1, t + 0.03));
      const behind = sampleCubicBezier(curve, Math.max(0, t - 0.03));
      const frame = createOrthonormalBasis(subtractVectors(ahead, behind));
      const puffEnv = Math.pow(Math.sin(clamp(f, 0.06, 0.94) * Math.PI), 0.72);
      const wind = Math.pow(t, 1.72) * windMax;

      for (let k = 0; k < tuftsPerTier; k++) {
        // Concentrated billowing cotton cloud splitting cleanly along one plush flank of the dark velvet cigar
        const spread = (k / Math.max(1, tuftsPerTier - 1) - 0.5) * 2.35 + (random() - 0.5) * 0.42;
        const az = burstPhase + spread;
        const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
        const outDir = normalizeVector(
          addVectors(scaleVector(radial, 0.90), scaleVector(frame.forward, (random() - 0.38) * 0.62)),
        );
        const fluffLen = spikeRadius * lerp(1.85, 3.85, puffEnv) * lerp(0.78, 1.24, random());
        const fluffW = spikeRadius * lerp(1.05, 1.85, puffEnv) * lerp(0.85, 1.18, random());
        appendCurvedFeatherlet(
          plumeMesh,
          addVectors(center, scaleVector(radial, spikeRadius * 0.68)),
          outDir,
          frame.forward,
          fluffLen,
          fluffW,
          0.26,
          cottonBase,
          cottonTip,
          wind,
          wind + 0.16 * windMax,
          3,
          0.38,
        );
      }
    }
  }
}

/**
 * Adds a dainty 3-leaflet heart-shaped (obcordate) garden clover tucked inside clover-meadow-lawn.
 */
function appendLawnClover(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  height: number,
  leafSpan: number,
  leafColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const leanAng = random() * TAU;
  const lean = height * lerp(0.18, 0.42, random());
  const top: Vector3Tuple = [
    basePos[0] + Math.cos(leanAng) * lean,
    basePos[1] + height,
    basePos[2] + Math.sin(leanAng) * lean,
  ];
  const petioleCurve: CubicBezierCurve = [
    [basePos[0], basePos[1], basePos[2]],
    [basePos[0] + Math.cos(leanAng) * lean * 0.25, basePos[1] + height * 0.45, basePos[2] + Math.sin(leanAng) * lean * 0.25],
    [basePos[0] + Math.cos(leanAng) * lean * 0.75, basePos[1] + height * 0.85, basePos[2] + Math.sin(leanAng) * lean * 0.75],
    top,
  ];
  appendJointedCulm(culmMesh, petioleCurve, 0.0018, 0.0011, lod === 0 ? 4 : 2, 4, scaleVector(leafColor, 0.72), leafColor, 0.35);

  const yaw0 = random() * TAU;
  const richClover = scaleVector(leafColor, 0.86);
  const paleChevron = mixVectors(leafColor, srgbHexToLinear('#c6dc92'), 0.46);
  const segsL = lod === 0 ? 5 : 3;
  const segsW = lod === 0 ? 4 : 2;

  for (let l = 0; l < 3; l++) {
    const az = yaw0 + (l * TAU) / 3 + (random() - 0.5) * 0.16;
    const fwd = normalizeVector([Math.cos(az), 0.18 + (random() - 0.5) * 0.14, Math.sin(az)]);
    const side = normalizeVector([-Math.sin(az), 0, Math.cos(az)]);
    const up = normalizeVector(crossProduct(side, fwd));
    const start = foliageMesh.positions.length / 3;

    for (let row = 0; row <= segsL; row++) {
      const v = row / segsL;
      // Obcordate (rounded heart-notched) clover leaflet: slender petiolule -> plump upper lobes -> crisp apical notch
      const widthEnv = Math.pow(Math.sin(Math.pow(clamp(v, 0.02, 0.99), 0.72) * Math.PI), 0.82) * lerp(0.45, 1.22, v);
      const halfW = leafSpan * 0.46 * widthEnv;
      const arch = Math.sin(v * Math.PI) * leafSpan * 0.12 - v * v * leafSpan * 0.12;
      const chevronMask = Math.exp(-Math.pow((v - 0.50) / 0.10, 2));
      const col = mixVectors(richClover, paleChevron, chevronMask * 0.55);

      for (let c = 0; c <= segsW; c++) {
        const u = c / segsW;
        const off = (u - 0.5) * 2;
        const notchPull = v > 0.70 ? (1 - Math.abs(off)) * leafSpan * 0.24 * ((v - 0.70) / 0.30) : 0;
        const distAlong = v * leafSpan - notchPull;
        const cup = (Math.abs(off) - 0.35) * halfW * 0.28;
        const pos = addVectors(
          top,
          addVectors(
            addVectors(scaleVector(fwd, distAlong), scaleVector(side, off * halfW)),
            scaleVector(up, arch + cup),
          ),
        );
        appendMeshVertex(foliageMesh, pos, up, u, v, col, 0.42);
      }
    }
    appendQuadGridIndices(foliageMesh, start, segsL, segsW);
  }
}

/**
 * Adds a starry white lawn daisy (Bellis perennis) gently tilted outward so petals sparkle from 3/4 views.
 */
function appendLawnDaisy(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  petalMesh: PlantMeshBuffers<PropMeshSlot>,
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  height: number,
  bloomRadius: number,
  petalColor: ReadonlyVector3Tuple,
  stemColor: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const radialYaw = Math.hypot(basePos[0], basePos[2]) > 0.01
    ? Math.atan2(basePos[2], basePos[0]) + (random() - 0.5) * 0.65
    : random() * TAU;
  const lean = height * lerp(0.22, 0.44, random());
  const headPos: Vector3Tuple = [
    basePos[0] + Math.cos(radialYaw) * lean,
    basePos[1] + height,
    basePos[2] + Math.sin(radialYaw) * lean,
  ];
  const stemCurve: CubicBezierCurve = [
    [basePos[0], basePos[1], basePos[2]],
    [basePos[0] + Math.cos(radialYaw) * lean * 0.25, basePos[1] + height * 0.48, basePos[2] + Math.sin(radialYaw) * lean * 0.25],
    [basePos[0] + Math.cos(radialYaw) * lean * 0.76, basePos[1] + height * 0.88, basePos[2] + Math.sin(radialYaw) * lean * 0.76],
    headPos,
  ];
  appendJointedCulm(culmMesh, stemCurve, 0.0022, 0.0015, lod === 0 ? 4 : 2, 4, scaleVector(stemColor, 0.75), stemColor, 0.48);

  // Tilt daisy face ~26-34 deg outward so white ray florets and golden button catch light from 3/4 angles
  const tiltAmt = lerp(0.45, 0.68, random());
  const headUp = normalizeVector([Math.cos(radialYaw) * tiltAmt, 1, Math.sin(radialYaw) * tiltAmt]);
  const frame = createOrthonormalBasis(headUp);
  const discR = bloomRadius * 0.34;
  const goldCenter = srgbHexToLinear('#f0b61c');
  const warmAmber = srgbHexToLinear('#cc8212');

  // Sunny domed yellow button disc
  const domeRings = lod === 0 ? 4 : 3;
  const domeSides = lod === 0 ? 10 : 6;
  const domeStart = surfaceMesh.positions.length / 3;
  const domeIdxStart = surfaceMesh.indices.length;
  for (let row = 0; row <= domeRings; row++) {
    const f = row / domeRings;
    const phi = f * Math.PI * 0.52;
    const r = Math.max(0.0004, discR * Math.sin(phi));
    const h = discR * 0.46 * Math.cos(phi);
    const col = mixVectors(goldCenter, warmAmber, f * 0.52);
    for (let s = 0; s <= domeSides; s++) {
      const a = (TAU * (s % domeSides)) / domeSides;
      const rad = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
      const pos = addVectors(headPos, addVectors(scaleVector(rad, r), scaleVector(headUp, h)));
      const nrm = normalizeVector(addVectors(scaleVector(rad, Math.sin(phi)), scaleVector(headUp, Math.cos(phi))));
      appendMeshVertex(surfaceMesh, pos, nrm, 0.5 + 0.5 * Math.cos(a) * f, 0.5 + 0.5 * Math.sin(a) * f, col, 0.55);
    }
  }
  appendOutwardQuadGridIndices(surfaceMesh, domeStart, domeRings, domeSides);
  recomputeSmoothGridNormals(surfaceMesh, domeStart, domeIdxStart, domeRings, domeSides, { weldPeriodicColumn: true });

  // Starry creamy-white ray florets
  const petalCount = lod === 0 ? 14 : lod === 1 ? 10 : 6;
  const brightIvory = srgbHexToLinear('#fbfaf5');
  const petalTip = mixVectors(petalColor, brightIvory, 0.55);
  const petalBase = mixVectors(petalTip, goldCenter, 0.16);

  for (let p = 0; p < petalCount; p++) {
    const a = (TAU * p) / petalCount + (random() - 0.5) * 0.12;
    const radial = addVectors(scaleVector(frame.right, Math.cos(a)), scaleVector(frame.up, Math.sin(a)));
    const fwd = normalizeVector(addVectors(scaleVector(radial, 0.96), scaleVector(headUp, 0.14)));
    appendCurvedFeatherlet(
      petalMesh,
      addVectors(headPos, scaleVector(radial, discR * 0.78)),
      fwd,
      headUp,
      bloomRadius * 0.78,
      bloomRadius * 0.30,
      0.08,
      petalBase,
      petalTip,
      0.55,
      0.62,
      2,
      0.16,
    );
  }
}

/**
 * Starry papyrus / wetland umbrella sedge (Cyperus) bract crown + branching russet seed umbels.
 */
function appendPapyrusUmbrella(
  culmMesh: PlantMeshBuffers<PropMeshSlot>,
  foliageMesh: PlantMeshBuffers<PropMeshSlot>,
  surfaceMesh: PlantMeshBuffers<PropMeshSlot>,
  topPos: ReadonlyVector3Tuple,
  stemTangent: ReadonlyVector3Tuple,
  crownRadius: number,
  bractColor: ReadonlyVector3Tuple,
  umbelColor: ReadonlyVector3Tuple,
  windWeight: number,
  lod: 0 | 1 | 2,
  random: () => number,
): void {
  const frame = createOrthonormalBasis(stemTangent);
  const bractCount = lod === 0 ? 14 : lod === 1 ? 10 : 6;
  const bractBase = scaleVector(bractColor, 0.76);
  const bractTip = mixVectors(bractColor, srgbHexToLinear('#9ec254'), 0.25);

  for (let b = 0; b < bractCount; b++) {
    const az = (TAU * b) / bractCount + (random() - 0.5) * 0.16;
    const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
    const dir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(frame.forward, lerp(0.18, -0.10, b % 2))));
    const len = crownRadius * lerp(0.82, 1.16, random());
    const width = crownRadius * lerp(0.085, 0.125, random());
    appendCurvedFeatherlet(
      foliageMesh,
      topPos,
      dir,
      frame.forward,
      len,
      width,
      lerp(0.32, 0.56, random()),
      bractBase,
      bractTip,
      windWeight,
      windWeight + 0.12,
      lod === 0 ? 3 : 2,
      0.34,
    );
  }

  // Delicate rising russet seed spikelet rays emerging from the center of the umbrella whorl
  const rayCount = lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const russetTip = scaleVector(umbelColor, 1.18);
  for (let r = 0; r < rayCount; r++) {
    const az = r * GOLDEN_ANGLE + (random() - 0.5) * 0.4;
    const radial = addVectors(scaleVector(frame.right, Math.cos(az)), scaleVector(frame.up, Math.sin(az)));
    const rayLen = crownRadius * lerp(0.36, 0.62, random());
    const rayDir = normalizeVector(addVectors(scaleVector(frame.forward, 0.74), scaleVector(radial, 0.68)));
    const rayEnd = addVectors(topPos, scaleVector(rayDir, rayLen));

    const rayCurve: CubicBezierCurve = [
      [topPos[0], topPos[1], topPos[2]],
      addVectors(topPos, scaleVector(rayDir, rayLen * 0.45)),
      addVectors(topPos, scaleVector(rayDir, rayLen * 0.80)),
      rayEnd,
    ];
    appendJointedCulm(culmMesh, rayCurve, 0.0014, 0.0009, 2, 4, bractBase, umbelColor, windWeight);

    // Tiny cluster of 2-3 russet sedge spikelets at each ray tip
    const clusterN = lod === 0 ? 3 : 2;
    for (let s = 0; s < clusterN; s++) {
      const sAng = az + (s - 1) * 0.55;
      const sRad = addVectors(scaleVector(frame.right, Math.cos(sAng)), scaleVector(frame.up, Math.sin(sAng)));
      const sDir = normalizeVector(addVectors(scaleVector(rayDir, 0.65), scaleVector(sRad, 0.75)));
      appendFusiformGrain(
        surfaceMesh,
        rayEnd,
        sDir,
        crownRadius * 0.14,
        crownRadius * 0.036,
        scaleVector(umbelColor, 0.82),
        russetTip,
        windWeight + 0.05,
        lod,
      );
    }
  }
}

export function generateGrassPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as GrassVariant;
  const subType = recipe.parameters.subType ?? '';
  const seed = deriveAssetSeed(recipe.seed, `grass:${variant}:${subType}`);
  const random = createAssetRandom(seed);

  const culmMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const plumeMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const surfaceMesh = createPlantMeshBuffers<PropMeshSlot>('surface');

  const tipColorBase = srgbHexToLinear(recipe.parameters.primaryColor);
  const baseColorBase = srgbHexToLinear(recipe.parameters.secondaryColor);
  const accentColorBase = srgbHexToLinear(recipe.parameters.accentColor);
  const midColorBase = mixVectors(baseColorBase, tipColorBase, 0.56);
  const dryThatchBase = mixVectors(srgbHexToLinear('#8d6e3a'), baseColorBase, 0.35);
  const dryThatchTip = mixVectors(srgbHexToLinear('#cdb070'), tipColorBase, 0.22);

  const tuftRadius = Math.max(0.14, recipe.parameters.width * 0.5);
  const targetHeight = Math.max(0.14, recipe.parameters.height);
  // Grass blade width parameter is stored in centimeters (0.6..5.5 cm)
  const rawBladeWidth = clamp(recipe.parameters.depth, 0.6, 6.0) * 0.01;
  const irregularity = clamp(recipe.parameters.irregularity, 0.05, 1);
  const formFactor = clamp(recipe.parameters.formFactor, 0.05, 1);
  const accentFactor = clamp(recipe.parameters.accentFactor, 0, 1);
  const requestedBlades = Math.round(clamp(recipe.parameters.detailCount, 16, 160));

  const lodScale = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.62 : 0.36;
  const lengthSegments = recipe.lod === 0 ? 8 : recipe.lod === 1 ? 5 : 3;
  const widthSegments = recipe.lod === 0 ? 3 : 2;

  // =========================================================================
  // 1. LAWN (esmeralda-turf | festuca-blue | clover-meadow-lawn)
  // =========================================================================
  if (variant === 'lawn') {
    const isFestuca = subType === 'festuca-blue';
    const isCloverLawn = subType === 'clover-meadow-lawn';
    const tillerCount = isFestuca ? 1 : recipe.lod === 0 ? 8 : recipe.lod === 1 ? 5 : 3;
    const crowns = buildTillerCrowns(tillerCount, tuftRadius, isFestuca ? 0.18 : 0.46, random);

    for (const crown of crowns) {
      appendTillerSheathCollar(
        culmMesh,
        crown,
        targetHeight * (isFestuca ? 0.20 : 0.16),
        scaleVector(baseColorBase, 0.74),
        mixVectors(baseColorBase, dryThatchBase, 0.28),
        recipe.lod,
        random,
      );
    }

    const totalBlades = Math.max(28, Math.round(requestedBlades * (isFestuca ? 1.28 : 1.38) * lodScale));
    const effectiveWidth = isFestuca ? rawBladeWidth * 0.72 : Math.max(rawBladeWidth, 0.015);

    for (let i = 0; i < totalBlades; i++) {
      const crown = crowns[i % crowns.length]!;
      const localRank = Math.sqrt(((Math.floor(i / crowns.length) + 0.5) * crowns.length) / totalBlades);
      const localAng = i * GOLDEN_ANGLE + (random() - 0.5) * 0.7;
      const spreadR = crown.radius * (isFestuca ? 0.85 : 1.18) * localRank * lerp(0.72, 1.18, random());
      const bx = crown.x + Math.cos(localAng) * spreadR;
      const bz = crown.z + Math.sin(localAng) * spreadR;
      const globalRadial = clamp(Math.hypot(bx, bz) / Math.max(0.05, tuftRadius), 0, 1);

      const yaw = isFestuca
        ? Math.atan2(bz, bx) + (random() - 0.5) * 0.35
        : localAng + (random() - 0.5) * (0.55 + irregularity * 1.1);

      // Festuca creates a crisp radiating porcupine dome; Esmeralda mixes fresh clipped shoots + taller arching blades
      const shootTier = random();
      const heightMul = isFestuca
        ? lerp(1.08, 0.66, globalRadial * 0.75) * lerp(0.88, 1.14, random())
        : shootTier < 0.32
          ? lerp(0.48, 0.72, random())
          : lerp(0.76, 1.14, random()) * lerp(1.06, 0.78, globalRadial * 0.6);

      const bladeHeight = Math.max(0.06, targetHeight * heightMul);
      const droop = isFestuca
        ? clamp(lerp(0.10, 0.44, globalRadial) * lerp(0.55, 1.15, formFactor), 0.06, 0.62)
        : clamp(lerp(0.24, 0.78, formFactor) * lerp(0.65, 1.22, globalRadial) * lerp(0.8, 1.2, random()), 0.10, 0.92);
      const reach = isFestuca
        ? bladeHeight * lerp(0.22, 0.96, globalRadial) * lerp(0.85, 1.15, random())
        : bladeHeight * (0.34 + droop * 0.56) * lerp(0.78, 1.24, random());

      const tint = lerp(0.84, 1.15, random());
      const dryAccent = random() < 0.08 ? 0.45 : 0.04;
      appendGrassBlade(
        foliageMesh,
        {
          base: [bx, 0, bz],
          yaw,
          height: bladeHeight,
          bladeWidth: effectiveWidth * lerp(0.78, 1.22, random()),
          reach,
          droop,
          twist: (random() - 0.5) * (isFestuca ? 0.35 : 0.85) * (0.4 + irregularity),
          kink: 0,
          keelDepth: isFestuca ? 0.62 : 0.42,
          lateralSway: (random() - 0.5) * (isFestuca ? 0.25 : 0.75),
          baseColor: scaleVector(baseColorBase, lerp(0.82, 1.06, random())),
          midColor: scaleVector(midColorBase, tint),
          tipColor: mixVectors(scaleVector(tipColorBase, tint), dryThatchTip, dryAccent),
          windMax: isFestuca ? 0.52 : 0.74,
          startTilt: isFestuca ? lerp(0.14, 0.52, globalRadial) : 0.24,
        },
        lengthSegments,
        widthSegments,
      );
    }

    // Subtle curled dry thatch strands tucked right at the collar base
    const thatchCount = Math.max(6, Math.round(14 * lodScale));
    for (let t = 0; t < thatchCount; t++) {
      const crown = crowns[t % crowns.length]!;
      const ang = t * GOLDEN_ANGLE + random() * 0.8;
      const r = crown.radius * lerp(0.6, 1.15, random());
      appendGrassBlade(
        culmMesh,
        {
          base: [crown.x + Math.cos(ang) * r, 0, crown.z + Math.sin(ang) * r],
          yaw: ang + (random() - 0.5) * 0.6,
          height: targetHeight * lerp(0.24, 0.44, random()),
          bladeWidth: effectiveWidth * 0.82,
          reach: targetHeight * lerp(0.35, 0.65, random()),
          droop: lerp(0.78, 0.96, random()),
          twist: (random() - 0.5) * 1.4,
          kink: 0.35,
          keelDepth: 0.32,
          lateralSway: (random() - 0.5) * 1.1,
          baseColor: dryThatchBase,
          midColor: mixVectors(dryThatchBase, dryThatchTip, 0.5),
          tipColor: dryThatchTip,
          windMax: 0.22,
        },
        Math.max(3, lengthSegments - 3),
        2,
      );
    }

    // Subtype-specific accents: Clovers + Lawn Daisies OR delicate Festuca/Ryegrass seed spikes
    if (isCloverLawn) {
      const cloverCount = Math.max(6, Math.round(lerp(10, 18, Math.max(0.35, accentFactor)) * lodScale));
      const cloverGreen = mixVectors(tipColorBase, srgbHexToLinear('#2d6e22'), 0.55);
      for (let c = 0; c < cloverCount; c++) {
        const ang = c * GOLDEN_ANGLE + (random() - 0.5) * 0.5;
        const rad = tuftRadius * 0.72 * Math.sqrt((c + 0.4) / cloverCount);
        appendLawnClover(
          culmMesh,
          foliageMesh,
          [Math.cos(ang) * rad, 0, Math.sin(ang) * rad],
          targetHeight * lerp(0.36, 0.64, random()),
          clamp(targetHeight * 0.135, 0.024, 0.056),
          scaleVector(cloverGreen, lerp(0.86, 1.10, random())),
          recipe.lod,
          random,
        );
      }

      if (accentFactor > 0.05) {
        const daisyCount = Math.max(4, Math.round(lerp(6, 12, accentFactor) * lodScale));
        for (let d = 0; d < daisyCount; d++) {
          const ang = d * GOLDEN_ANGLE + 1.1 + (random() - 0.5) * 0.45;
          const rad = tuftRadius * 0.66 * Math.sqrt((d + 0.3) / daisyCount);
          appendLawnDaisy(
            culmMesh,
            plumeMesh,
            surfaceMesh,
            [Math.cos(ang) * rad, 0, Math.sin(ang) * rad],
            targetHeight * lerp(0.76, 1.14, random()),
            clamp(targetHeight * 0.155, 0.034, 0.072),
            accentColorBase,
            midColorBase,
            recipe.lod,
            random,
          );
        }
      }
    } else if (accentFactor > 0.08) {
      const stalkCount = Math.max(2, Math.round(lerp(3, isFestuca ? 10 : 6, accentFactor) * lodScale));
      const stalkRings = recipe.lod === 0 ? 7 : 4;
      for (let s = 0; s < stalkCount; s++) {
        const ang = s * GOLDEN_ANGLE + (random() - 0.5) * 0.5;
        const rBase = tuftRadius * 0.42 * Math.sqrt((s + 0.5) / stalkCount);
        const h = targetHeight * lerp(1.18, 1.56, random());
        const lean = h * lerp(0.22, 0.46, formFactor);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const culmCurve: CubicBezierCurve = [
          [dx * rBase, 0, dz * rBase],
          [dx * (rBase + lean * 0.24), h * 0.46, dz * (rBase + lean * 0.24)],
          [dx * (rBase + lean * 0.72), h * 0.94, dz * (rBase + lean * 0.72)],
          [dx * (rBase + lean), h * 0.92, dz * (rBase + lean)],
        ];
        appendJointedCulm(
          culmMesh,
          culmCurve,
          0.0022,
          0.0011,
          stalkRings,
          5,
          baseColorBase,
          accentColorBase,
          0.88,
          [0.36, 0.62],
        );
        appendDuneSpike(
          surfaceMesh,
          plumeMesh,
          culmCurve,
          clamp(targetHeight * 0.018, 0.005, 0.011),
          accentColorBase,
          midColorBase,
          0.92,
          recipe.lod,
          random,
        );
      }
    }
  }

  // =========================================================================
  // 2. MEADOW (wild-meadow-oats | fountain-foxtail | purple-fountain)
  // =========================================================================
  else if (variant === 'meadow') {
    const isFoxtail = subType === 'fountain-foxtail';
    const isPurpleFountain = subType === 'purple-fountain';
    const isBottlebrush = isFoxtail || isPurpleFountain;

    const crowns = buildTillerCrowns(recipe.lod === 0 ? 6 : 4, tuftRadius, 0.52, random);
    const sheathDark = isPurpleFountain ? srgbHexToLinear('#32131c') : dryThatchBase;
    const sheathLight = isPurpleFountain ? mixVectors(baseColorBase, srgbHexToLinear('#6d3842'), 0.45) : dryThatchTip;

    for (const crown of crowns) {
      appendTillerSheathCollar(
        culmMesh,
        crown,
        targetHeight * 0.16,
        sheathDark,
        sheathLight,
        recipe.lod,
        random,
      );
    }

    const totalBlades = Math.max(24, Math.round(requestedBlades * 1.12 * lodScale));
    const effectiveWidth = Math.max(rawBladeWidth, targetHeight * 0.016);

    for (let i = 0; i < totalBlades; i++) {
      const crown = crowns[i % crowns.length]!;
      const localRank = Math.sqrt(((Math.floor(i / crowns.length) + 0.5) * crowns.length) / totalBlades);
      const localAng = i * GOLDEN_ANGLE + (random() - 0.5) * 0.65;
      const spreadR = crown.radius * 0.96 * localRank;
      const bx = crown.x + Math.cos(localAng) * spreadR;
      const bz = crown.z + Math.sin(localAng) * spreadR;
      const globalRadial = clamp(Math.hypot(bx, bz) / Math.max(0.05, tuftRadius), 0, 1);

      const yaw = Math.atan2(bz, bx) + (random() - 0.5) * (0.48 + irregularity * 0.72);
      const heightMul = isBottlebrush
        ? lerp(0.96, 0.62, globalRadial * 0.7) * lerp(0.84, 1.16, random())
        : lerp(1.04, 0.68, globalRadial * 0.72) * lerp(0.82, 1.18, random());
      const bladeHeight = Math.max(0.14, targetHeight * heightMul);

      const droop = isBottlebrush
        ? clamp(lerp(0.56, 0.95, formFactor) * lerp(0.78, 1.16, globalRadial), 0.36, 0.97)
        : clamp(lerp(0.32, 0.86, formFactor) * lerp(0.70, 1.18, globalRadial), 0.16, 0.94);
      const reach = bladeHeight * (isBottlebrush ? 0.58 + droop * 0.58 : 0.36 + droop * 0.58) * lerp(0.82, 1.22, random());

      const tint = lerp(0.84, 1.16, random());
      const bTip = isPurpleFountain
        ? mixVectors(scaleVector(tipColorBase, tint), accentColorBase, random() * 0.28)
        : mixVectors(scaleVector(tipColorBase, tint), accentColorBase, random() * 0.14);

      appendGrassBlade(
        foliageMesh,
        {
          base: [bx, 0, bz],
          yaw,
          height: bladeHeight,
          bladeWidth: effectiveWidth * lerp(0.76, 1.22, random()),
          reach,
          droop,
          twist: (random() - 0.5) * 0.95 * (0.4 + irregularity),
          kink: 0,
          keelDepth: 0.44,
          lateralSway: (random() - 0.5) * 0.72,
          baseColor: scaleVector(baseColorBase, lerp(0.84, 1.08, random())),
          midColor: scaleVector(midColorBase, tint),
          tipColor: bTip,
          windMax: 0.95,
          startTilt: isBottlebrush ? 0.28 : 0.20,
        },
        lengthSegments,
        widthSegments,
      );
    }

    // Curled golden-dry lower skirt thatch around the meadow collar
    const thatchCount = Math.max(8, Math.round(16 * lodScale));
    for (let t = 0; t < thatchCount; t++) {
      const crown = crowns[t % crowns.length]!;
      const ang = t * GOLDEN_ANGLE + random() * 0.6;
      appendGrassBlade(
        culmMesh,
        {
          base: [crown.x + Math.cos(ang) * crown.radius * 0.8, 0, crown.z + Math.sin(ang) * crown.radius * 0.8],
          yaw: ang + (random() - 0.5) * 0.5,
          height: targetHeight * lerp(0.20, 0.38, random()),
          bladeWidth: effectiveWidth * 0.78,
          reach: targetHeight * lerp(0.32, 0.54, random()),
          droop: lerp(0.80, 0.96, random()),
          twist: (random() - 0.5) * 1.3,
          kink: 0.3,
          keelDepth: 0.34,
          lateralSway: (random() - 0.5) * 0.9,
          baseColor: sheathDark,
          midColor: mixVectors(sheathDark, sheathLight, 0.5),
          tipColor: sheathLight,
          windMax: 0.24,
        },
        Math.max(3, lengthSegments - 3),
        2,
      );
    }

    // Jointed floral culms + sheathing flag leaves + Panicles / Bottlebrush Foxtail plumes
    if (accentFactor > 0.05) {
      const stalkRings = recipe.lod === 0 ? 10 : recipe.lod === 1 ? 6 : 4;
      const stalkSides = recipe.lod === 0 ? 6 : 4;
      const stalkCount = Math.max(
        3,
        Math.round(lerp(4, isBottlebrush ? 11 : 12, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.68 : 0.45)),
      );

      for (let s = 0; s < stalkCount; s++) {
        const crown = crowns[s % crowns.length]!;
        const ang = s * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
        const rBase = crown.radius * 0.45 * random();
        const bx = crown.x + Math.cos(ang) * rBase;
        const bz = crown.z + Math.sin(ang) * rBase;
        const culmHeight = targetHeight * lerp(0.98, 1.30, random());
        const lean = culmHeight * lerp(0.24, 0.56, formFactor) * lerp(0.75, 1.22, random());
        const tipNod = culmHeight * lerp(0.10, isBottlebrush ? 0.34 : 0.22, formFactor);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const culmCurve: CubicBezierCurve = [
          [bx, 0, bz],
          [bx + dx * lean * 0.22, culmHeight * 0.46, bz + dz * lean * 0.22],
          [bx + dx * lean * 0.72, culmHeight * 0.98, bz + dz * lean * 0.72],
          [bx + dx * lean, Math.max(0.16, culmHeight - tipNod), bz + dz * lean],
        ];
        const stemR = clamp(targetHeight * 0.0044, 0.0032, 0.0072);
        const stalkTop = mixVectors(tipColorBase, accentColorBase, 0.48);

        appendJointedCulm(
          culmMesh,
          culmCurve,
          stemR,
          stemR * 0.42,
          stalkRings,
          stalkSides,
          baseColorBase,
          stalkTop,
          0.95,
          [0.24, 0.48, 0.68],
        );

        // Sheathing cauline flag leaf emerging from the mid-culm node
        if (recipe.lod < 2) {
          const nodePos = sampleCubicBezier(culmCurve, 0.46);
          appendGrassBlade(
            foliageMesh,
            {
              base: nodePos,
              yaw: ang + (random() - 0.5) * 0.8,
              height: culmHeight * 0.22,
              bladeWidth: effectiveWidth * 0.72,
              reach: culmHeight * 0.28,
              droop: 0.78,
              twist: (random() - 0.5) * 0.8,
              kink: 0,
              keelDepth: 0.36,
              lateralSway: (random() - 0.5) * 0.5,
              baseColor: midColorBase,
              midColor: tipColorBase,
              tipColor: mixVectors(tipColorBase, accentColorBase, 0.25),
              windMax: 0.82,
            },
            4,
            2,
          );
        }

        if (isBottlebrush) {
          const brushR = clamp(targetHeight * 0.028, 0.022, 0.044);
          appendFoxtailBottlebrush(
            surfaceMesh,
            plumeMesh,
            culmCurve,
            brushR,
            isPurpleFountain ? mixVectors(baseColorBase, accentColorBase, 0.52) : mixVectors(stalkTop, accentColorBase, 0.7),
            accentColorBase,
            1.0,
            recipe.lod,
            random,
          );
        } else {
          appendOatPanicle(
            culmMesh,
            surfaceMesh,
            plumeMesh,
            culmCurve,
            clamp(targetHeight * 0.11, 0.06, 0.16),
            accentColorBase,
            stalkTop,
            1.0,
            recipe.lod,
            random,
          );
        }
      }
    }
  }

  // =========================================================================
  // 3. DRY TUFT (savannah-golden | prairie-bluestem | coastal-dune)
  // =========================================================================
  else if (variant === 'dry-tuft') {
    const isBluestem = subType === 'prairie-bluestem';
    const isCoastalDune = subType === 'coastal-dune';
    const windBiasYaw = 0.42; // Coherent coastal breeze sweep for Ammophila dune grass

    const crowns = buildTillerCrowns(recipe.lod === 0 ? 5 : 4, tuftRadius, 0.48, random);
    const collarDark = scaleVector(baseColorBase, 0.68);
    const collarLight = mixVectors(baseColorBase, tipColorBase, 0.45);
    for (const crown of crowns) {
      appendTillerSheathCollar(
        culmMesh,
        crown,
        targetHeight * 0.20,
        collarDark,
        collarLight,
        recipe.lod,
        random,
      );
    }

    const totalBlades = Math.max(24, Math.round(requestedBlades * 1.15 * lodScale));
    const effectiveWidth = Math.max(rawBladeWidth, targetHeight * 0.017);

    for (let i = 0; i < totalBlades; i++) {
      const crown = crowns[i % crowns.length]!;
      const localRank = Math.sqrt(((Math.floor(i / crowns.length) + 0.5) * crowns.length) / totalBlades);
      const localAng = i * GOLDEN_ANGLE + (random() - 0.5) * 0.65;
      const bx = crown.x + Math.cos(localAng) * crown.radius * localRank;
      const bz = crown.z + Math.sin(localAng) * crown.radius * localRank;
      const globalRadial = clamp(Math.hypot(bx, bz) / Math.max(0.05, tuftRadius), 0, 1);

      // Coastal dune grass sweeps coherently with the ocean wind; savannah/bluestem radiate naturally
      const naturalYaw = Math.atan2(bz, bx) + (random() - 0.5) * (0.45 + irregularity * 0.9);
      const yaw = isCoastalDune
        ? lerp(windBiasYaw, naturalYaw, 0.24) + (random() - 0.5) * 0.55
        : naturalYaw;

      const heightMul = isBluestem
        ? lerp(1.08, 0.72, globalRadial * 0.65) * lerp(0.84, 1.16, random())
        : lerp(1.04, 0.66, globalRadial * 0.74) * lerp(0.78, 1.20, random());
      const bladeHeight = Math.max(0.12, targetHeight * heightMul);

      const droop = isBluestem
        ? clamp(lerp(0.24, 0.64, formFactor) * lerp(0.68, 1.15, globalRadial), 0.14, 0.78)
        : isCoastalDune
          ? clamp(lerp(0.55, 0.92, formFactor) * lerp(0.82, 1.14, globalRadial), 0.38, 0.96)
          : clamp(lerp(0.42, 0.88, formFactor) * lerp(0.72, 1.18, globalRadial), 0.22, 0.95);
      const reach = isCoastalDune
        ? bladeHeight * (0.56 + droop * 0.52) * lerp(0.85, 1.2, random())
        : isBluestem
          ? bladeHeight * (0.24 + droop * 0.44) * lerp(0.8, 1.2, random())
          : bladeHeight * (0.38 + droop * 0.56) * lerp(0.78, 1.22, random());

      const kink = !isBluestem && random() < 0.32 + irregularity * 0.25 ? lerp(0.18, 0.55, random()) : 0;
      const tint = lerp(0.82, 1.16, random());
      const warmRusset = isBluestem && random() < 0.35
        ? srgbHexToLinear('#c44e22')
        : tipColorBase;

      appendGrassBlade(
        foliageMesh,
        {
          base: [bx, 0, bz],
          yaw,
          height: bladeHeight,
          bladeWidth: effectiveWidth * lerp(0.76, 1.24, random()),
          reach,
          droop,
          twist: (random() - 0.5) * 1.05 * (0.4 + irregularity),
          kink,
          keelDepth: isCoastalDune ? 0.58 : 0.46,
          lateralSway: (random() - 0.5) * 0.85,
          baseColor: scaleVector(baseColorBase, lerp(0.78, 1.06, random())),
          midColor: scaleVector(mixVectors(baseColorBase, warmRusset, 0.56), tint),
          tipColor: mixVectors(scaleVector(warmRusset, tint), accentColorBase, random() * 0.28),
          windMax: 0.96,
          startTilt: isCoastalDune ? 0.36 : 0.20,
        },
        lengthSegments,
        widthSegments,
      );
    }

    // Tangled dry curled straw collar blades wrapping the bunchgrass base
    const collarBlades = Math.max(12, Math.round(24 * lodScale));
    for (let t = 0; t < collarBlades; t++) {
      const crown = crowns[t % crowns.length]!;
      const ang = t * GOLDEN_ANGLE + random() * 0.5;
      appendGrassBlade(
        culmMesh,
        {
          base: [crown.x + Math.cos(ang) * crown.radius * 0.85, 0, crown.z + Math.sin(ang) * crown.radius * 0.85],
          yaw: isCoastalDune ? windBiasYaw + (random() - 0.5) * 1.4 : ang + (random() - 0.5) * 0.7,
          height: targetHeight * lerp(0.24, 0.44, random()),
          bladeWidth: effectiveWidth * 0.84,
          reach: targetHeight * lerp(0.36, 0.64, random()),
          droop: lerp(0.76, 0.96, random()),
          twist: (random() - 0.5) * 1.5,
          kink: lerp(0.22, 0.55, random()),
          keelDepth: 0.40,
          lateralSway: (random() - 0.5) * 1.15,
          baseColor: collarDark,
          midColor: collarLight,
          tipColor: mixVectors(collarLight, accentColorBase, 0.45),
          windMax: 0.34,
        },
        Math.max(4, lengthSegments - 3),
        2,
      );
    }

    if (accentFactor > 0.05) {
      const stalkRings = recipe.lod === 0 ? 9 : recipe.lod === 1 ? 6 : 4;
      const stalkSides = recipe.lod === 0 ? 6 : 4;
      const stalkCount = Math.max(
        3,
        Math.round(lerp(4, 11, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.68 : 0.45)),
      );

      for (let s = 0; s < stalkCount; s++) {
        const crown = crowns[s % crowns.length]!;
        const naturalAng = s * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
        const ang = isCoastalDune ? lerp(windBiasYaw, naturalAng, 0.22) + (random() - 0.5) * 0.45 : naturalAng;
        const bx = crown.x + Math.cos(naturalAng) * crown.radius * 0.4;
        const bz = crown.z + Math.sin(naturalAng) * crown.radius * 0.4;
        const culmHeight = targetHeight * lerp(0.98, 1.28, random());
        const lean = culmHeight * lerp(isBluestem ? 0.16 : 0.24, isCoastalDune ? 0.58 : 0.46, formFactor);
        const tipNod = culmHeight * lerp(0.06, 0.20, formFactor);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const culmCurve: CubicBezierCurve = [
          [bx, 0, bz],
          [bx + dx * lean * 0.26, culmHeight * 0.45, bz + dz * lean * 0.26],
          [bx + dx * lean * 0.72, culmHeight * 0.94, bz + dz * lean * 0.72],
          [bx + dx * lean, Math.max(0.14, culmHeight - tipNod), bz + dz * lean],
        ];
        const stemR = clamp(targetHeight * 0.0046, 0.003, 0.0068);
        const stalkTop = mixVectors(tipColorBase, accentColorBase, 0.5);

        appendJointedCulm(
          culmMesh,
          culmCurve,
          stemR,
          stemR * 0.45,
          stalkRings,
          stalkSides,
          baseColorBase,
          stalkTop,
          0.95,
          [0.26, 0.52, 0.72],
        );

        if (isBluestem) {
          appendBluestemSeedTufts(
            plumeMesh,
            culmCurve,
            clamp(targetHeight * 0.075, 0.04, 0.095),
            accentColorBase,
            tipColorBase,
            1.0,
            recipe.lod,
            random,
          );
        } else if (isCoastalDune) {
          appendDuneSpike(
            surfaceMesh,
            plumeMesh,
            culmCurve,
            clamp(targetHeight * 0.015, 0.009, 0.020),
            accentColorBase,
            tipColorBase,
            0.96,
            recipe.lod,
            random,
          );
        } else {
          appendOatPanicle(
            culmMesh,
            surfaceMesh,
            plumeMesh,
            culmCurve,
            clamp(targetHeight * 0.10, 0.055, 0.14),
            accentColorBase,
            stalkTop,
            1.0,
            recipe.lod,
            random,
          );
        }
      }
    }
  }

  // =========================================================================
  // 4. PAMPAS (white-silver-pampas | pink-rose-pampas | golden-autumn-pampas)
  // =========================================================================
  else if (variant === 'pampas') {
    const isRosea = subType === 'pink-rose-pampas';
    const isAutumn = subType === 'golden-autumn-pampas';
    const windBiasYaw = random() * TAU;

    const crowns = buildTillerCrowns(recipe.lod === 0 ? (isRosea ? 8 : 7) : 5, tuftRadius, 0.36, random);
    for (const crown of crowns) {
      appendTillerSheathCollar(
        culmMesh,
        crown,
        targetHeight * (isAutumn ? 0.16 : 0.14),
        scaleVector(dryThatchBase, 0.78),
        dryThatchTip,
        recipe.lod,
        random,
      );
    }

    // Thick, lush, cascading fountain skirt of bold, readable arching sword-ribbons (never thin dotted hairlines!)
    const bladeMult = isRosea ? 1.32 : isAutumn ? 1.06 : 1.18;
    const totalBlades = Math.max(32, Math.round(requestedBlades * bladeMult * lodScale));
    const effectiveWidth = Math.max(rawBladeWidth * (isAutumn ? 1.02 : 1.15), targetHeight * (isAutumn ? 0.014 : 0.0155));

    for (let i = 0; i < totalBlades; i++) {
      const crown = crowns[i % crowns.length]!;
      const localRank = Math.sqrt(((Math.floor(i / crowns.length) + 0.5) * crowns.length) / totalBlades);
      const localAng = i * GOLDEN_ANGLE + (random() - 0.5) * 0.55;
      const bx = crown.x + Math.cos(localAng) * crown.radius * localRank;
      const bz = crown.z + Math.sin(localAng) * crown.radius * localRank;
      const globalRadial = clamp(Math.hypot(bx, bz) / Math.max(0.08, tuftRadius * 0.55), 0, 1);

      const radialYaw = Math.atan2(bz, bx) + (random() - 0.5) * (0.38 + irregularity * 0.55);
      const yaw = isAutumn ? lerp(radialYaw, windBiasYaw, 0.18) : radialYaw;
      // Inner rising blades + outer cascading waterfall skirt
      const isOuterSkirt = globalRadial > 0.58;
      const bladeHeight = Math.max(
        0.24,
        targetHeight * lerp(isRosea ? 0.78 : 0.74, 0.48, globalRadial * 0.75) * lerp(0.84, 1.16, random()),
      );
      const droop = clamp(
        lerp(isAutumn ? 0.68 : 0.58, 0.97, formFactor) * lerp(0.76, 1.18, globalRadial) * lerp(0.88, 1.12, random()),
        0.42,
        0.98,
      );
      const reach = bladeHeight * (isOuterSkirt ? 0.82 + droop * 0.48 : 0.56 + droop * 0.52) * lerp(0.82, 1.18, random());
      const tint = lerp(0.85, 1.14, random());

      appendGrassBlade(
        foliageMesh,
        {
          base: [bx, 0, bz],
          yaw,
          height: bladeHeight,
          bladeWidth: effectiveWidth * lerp(0.82, 1.24, random()),
          reach,
          droop,
          twist: (random() - 0.5) * 0.92 * (0.4 + irregularity),
          kink: isAutumn && isOuterSkirt && random() > 0.55 ? lerp(0.18, 0.36, random()) : 0,
          keelDepth: 0.52,
          lateralSway: (random() - 0.5) * 0.65,
          baseColor: scaleVector(baseColorBase, lerp(0.82, 1.06, random())),
          midColor: scaleVector(midColorBase, tint),
          tipColor: mixVectors(scaleVector(tipColorBase, tint), dryThatchTip, isAutumn ? 0.38 : isOuterSkirt ? 0.24 : 0.10),
          windMax: 0.92,
          startTilt: isOuterSkirt ? 0.34 : 0.20,
        },
        lengthSegments,
        widthSegments,
      );
    }

    // Authentic golden-tan dried basal thatch skirt curling at the base of the Cortaderia fountain
    const thatchCount = Math.max(14, Math.round((isAutumn ? 42 : isRosea ? 24 : 28) * lodScale));
    for (let t = 0; t < thatchCount; t++) {
      const ang = t * GOLDEN_ANGLE + (random() - 0.5) * 0.4;
      const r = tuftRadius * 0.34 * lerp(0.65, 1.15, random());
      const h = targetHeight * lerp(0.20, isAutumn ? 0.42 : 0.36, random());
      appendGrassBlade(
        culmMesh,
        {
          base: [Math.cos(ang) * r, 0, Math.sin(ang) * r],
          yaw: ang + (random() - 0.5) * 0.45,
          height: h,
          bladeWidth: effectiveWidth * 0.88,
          reach: h * lerp(1.15, 1.55, random()),
          droop: lerp(0.82, 0.98, random()),
          twist: (random() - 0.5) * 1.4,
          kink: lerp(0.2, 0.45, random()),
          keelDepth: 0.44,
          lateralSway: (random() - 0.5) * 1.0,
          baseColor: scaleVector(dryThatchBase, 0.84),
          midColor: dryThatchBase,
          tipColor: dryThatchTip,
          windMax: 0.28,
          startTilt: 0.38,
        },
        Math.max(4, lengthSegments - 3),
        2,
      );
    }

    // Towering silky pyramidal plumes gracefully arcing outward in a natural bouquet
    if (accentFactor > 0.05) {
      const stalkRings = recipe.lod === 0 ? 10 : recipe.lod === 1 ? 6 : 4;
      const stalkSides = recipe.lod === 0 ? 6 : 4;
      const basePlumeCount = Math.round(lerp(4, 9, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.72 : 0.5));
      const plumeCount = Math.max(3, basePlumeCount + (isRosea ? 2 : isAutumn ? -1 : 0));
      const warmCore = mixVectors(dryThatchTip, accentColorBase, 0.58);

      for (let p = 0; p < plumeCount; p++) {
        const isHero = p === 0;
        const naturalAng = p * GOLDEN_ANGLE + (random() - 0.5) * 0.42;
        const ang = isAutumn ? lerp(naturalAng, windBiasYaw, 0.34) : naturalAng;
        const rBase = isHero ? 0.02 : tuftRadius * 0.20 * Math.sqrt(p / Math.max(1, plumeCount - 1));
        const culmHeight = targetHeight * (isHero ? (isRosea ? 1.18 : 1.12) : lerp(0.82, isRosea ? 1.12 : 1.08, random()));
        const lean = culmHeight * (isHero ? (isAutumn ? 0.18 : 0.11) : lerp(isAutumn ? 0.24 : 0.18, isAutumn ? 0.46 : 0.38, formFactor)) * lerp(0.80, 1.20, random());
        const nod = culmHeight * lerp(isAutumn ? 0.06 : 0.03, isAutumn ? 0.16 : 0.11, formFactor);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const culmCurve: CubicBezierCurve = [
          [dx * rBase, 0, dz * rBase],
          [dx * (rBase + lean * 0.20), culmHeight * 0.40, dz * (rBase + lean * 0.20)],
          [dx * (rBase + lean * 0.68), culmHeight * 0.82, dz * (rBase + lean * 0.68)],
          [dx * (rBase + lean), culmHeight - nod, dz * (rBase + lean)],
        ];
        const stemR = clamp(targetHeight * 0.0056, 0.0045, 0.013);
        appendJointedCulm(
          culmMesh,
          culmCurve,
          stemR,
          stemR * 0.42,
          stalkRings,
          stalkSides,
          baseColorBase,
          mixVectors(tipColorBase, dryThatchTip, 0.45),
          0.92,
          [0.24, 0.44],
        );

        const plumeLength = culmHeight * lerp(isRosea ? 0.39 : 0.36, isRosea ? 0.49 : 0.46, accentFactor);
        const plumeRadius = plumeLength * lerp(isRosea ? 0.25 : 0.22, isRosea ? 0.33 : 0.30, accentFactor);
        appendSilkyPampasPlume(
          culmMesh,
          plumeMesh,
          culmCurve,
          plumeLength,
          plumeRadius,
          accentColorBase,
          warmCore,
          1.0,
          recipe.lod,
          random,
        );
      }
    }
  }

  // =========================================================================
  // 5. CATTAIL / MARSH RUSH (broadleaf-cattail | bursting-fluff-cattail | marsh-rush-papyrus)
  // =========================================================================
  else {
    const isBursting = subType === 'bursting-fluff-cattail';
    const isPapyrus = subType === 'marsh-rush-papyrus';

    if (isPapyrus) {
      // Marsh Rush / Umbrella Papyrus (Cyperus): dark chestnut basal sheaths + graceful fluted cylindrical culms + starry bract umbrellas
      const crowns = buildTillerCrowns(recipe.lod === 0 ? 5 : 3, tuftRadius, 0.44, random);
      const scaleDark = srgbHexToLinear('#4a2f1a');
      const scaleLight = srgbHexToLinear('#8b6236');

      for (const crown of crowns) {
        appendTillerSheathCollar(
          culmMesh,
          crown,
          targetHeight * 0.14,
          scaleDark,
          scaleLight,
          recipe.lod,
          random,
        );
      }

      // Pointed papery chestnut basal bracts hugging the rhizome crown
      const basalBracts = Math.max(10, Math.round(20 * lodScale));
      for (let b = 0; b < basalBracts; b++) {
        const crown = crowns[b % crowns.length]!;
        const ang = b * GOLDEN_ANGLE + random() * 0.5;
        appendGrassBlade(
          culmMesh,
          {
            base: [crown.x + Math.cos(ang) * crown.radius * 0.6, 0, crown.z + Math.sin(ang) * crown.radius * 0.6],
            yaw: ang,
            height: targetHeight * lerp(0.14, 0.28, random()),
            bladeWidth: clamp(targetHeight * 0.024, 0.020, 0.044),
            reach: targetHeight * lerp(0.06, 0.16, random()),
            droop: 0.28,
            twist: (random() - 0.5) * 0.35,
            kink: 0,
            keelDepth: 0.42,
            lateralSway: 0,
            baseColor: scaleDark,
            midColor: scaleLight,
            tipColor: mixVectors(scaleLight, midColorBase, 0.35),
            windMax: 0.18,
          },
          4,
          2,
        );
      }

      // Graceful cylindrical fluted green rush/papyrus culms topped with starry umbrella whorls
      const stemCount = Math.max(12, Math.round(lerp(18, 34, clamp(requestedBlades / 90, 0.2, 1)) * lodScale));
      const stemRings = recipe.lod === 0 ? 10 : recipe.lod === 1 ? 6 : 4;
      const stemSides = recipe.lod === 0 ? 7 : 5;

      for (let s = 0; s < stemCount; s++) {
        const crown = crowns[s % crowns.length]!;
        const ang = s * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
        const rLocal = crown.radius * 0.72 * Math.sqrt((s + 0.5) / stemCount);
        const bx = crown.x + Math.cos(ang) * rLocal;
        const bz = crown.z + Math.sin(ang) * rLocal;
        const globalRadial = clamp(Math.hypot(bx, bz) / Math.max(0.08, tuftRadius), 0, 1);

        const culmHeight = targetHeight * lerp(1.06, 0.58, globalRadial * 0.55) * lerp(0.84, 1.14, random());
        const lean = culmHeight * lerp(0.16, 0.46, Math.max(formFactor, 0.35)) * lerp(0.65, 1.25, globalRadial);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const culmCurve: CubicBezierCurve = [
          [bx, 0, bz],
          [bx + dx * lean * 0.18, culmHeight * 0.42, bz + dz * lean * 0.18],
          [bx + dx * lean * 0.65, culmHeight * 0.86, bz + dz * lean * 0.65],
          [bx + dx * lean, culmHeight * (1 - 0.08 * globalRadial), bz + dz * lean],
        ];
        const stemR = clamp(targetHeight * 0.0068, 0.0048, 0.013) * lerp(0.82, 1.18, random());
        const tint = lerp(0.86, 1.12, random());

        appendJointedCulm(
          foliageMesh,
          culmCurve,
          stemR,
          stemR * 0.62,
          stemRings,
          stemSides,
          scaleVector(baseColorBase, tint),
          scaleVector(tipColorBase, tint),
          0.74,
          [],
          0.08,
        );

        // Crown ~65% of tall culms with iconic starry umbrella whorls of radiating linear bracts + russet umbels
        if (accentFactor > 0.05 && (s % 3 !== 2 || accentFactor > 0.7)) {
          const topPos = culmCurve[3];
          const topTan = normalizeVector(subtractVectors(culmCurve[3], sampleCubicBezier(culmCurve, 0.90)));
          const umbRadius = clamp(targetHeight * lerp(0.11, 0.18, accentFactor) * lerp(0.82, 1.18, random()), 0.10, 0.34);
          appendPapyrusUmbrella(
            culmMesh,
            foliageMesh,
            surfaceMesh,
            topPos,
            topTan,
            umbRadius,
            scaleVector(tipColorBase, tint),
            accentColorBase,
            0.78,
            recipe.lod,
            random,
          );
        }
      }
    } else {
      // Broadleaf Cattail & Bursting Fluff Cattail (Typha latifolia)
      // Organized into 5 overlapping distichous leaf fans emerging from clasping rhizome sheaths!
      const fanCount = recipe.lod === 0 ? 5 : 4;
      const crowns = buildTillerCrowns(fanCount, tuftRadius, 0.54, random);
      const sheathBase = scaleVector(baseColorBase, 0.72);
      const sheathTop = isBursting
        ? mixVectors(dryThatchBase, midColorBase, 0.35)
        : mixVectors(baseColorBase, midColorBase, 0.5);

      for (const crown of crowns) {
        appendTillerSheathCollar(
          culmMesh,
          crown,
          targetHeight * 0.17,
          sheathBase,
          sheathTop,
          recipe.lod,
          random,
        );
      }

      const effectiveWidth = Math.max(rawBladeWidth, targetHeight * 0.022);
      const leavesPerFan = Math.max(5, Math.round((requestedBlades / fanCount) * 1.05 * lodScale));

      for (let f = 0; f < crowns.length; f++) {
        const crown = crowns[f]!;
        const fanPlaneYaw = crown.angle + (random() - 0.5) * 0.85;
        const planeX = Math.cos(fanPlaneYaw);
        const planeZ = Math.sin(fanPlaneYaw);

        for (let k = 0; k < leavesPerFan; k++) {
          // Alternating distichous fan arrangement (left/right paired sword blades flaring outward)
          const sideSign = k % 2 === 0 ? 1 : -1;
          const layerFrac = Math.floor(k / 2) / Math.max(1, Math.ceil(leavesPerFan / 2) - 1);
          const offset = sideSign * crown.radius * lerp(0.18, 0.86, layerFrac);
          const bx = crown.x + planeX * offset + (random() - 0.5) * 0.025;
          const bz = crown.z + planeZ * offset + (random() - 0.5) * 0.025;

          const yaw = Math.atan2(planeZ * sideSign, planeX * sideSign) + (random() - 0.5) * (0.48 + irregularity * 0.45);
          const bladeHeight = Math.max(
            0.22,
            targetHeight * lerp(0.98, 0.62, layerFrac * 0.68) * lerp(0.86, 1.14, random()),
          );
          const droop = clamp(
            lerp(0.14, 0.58, Math.max(formFactor, 0.28)) * lerp(0.60, 1.38, layerFrac) * lerp(0.84, 1.18, random()),
            0.08,
            0.74,
          );
          const reach = bladeHeight * (0.18 + droop * 0.56) * lerp(0.82, 1.24, random());
          const isWeatheredOuter = layerFrac > 0.72 && (isBursting ? random() < 0.65 : random() < 0.25);

          const tint = lerp(0.86, 1.14, random());
          const bBase = isWeatheredOuter ? mixVectors(baseColorBase, dryThatchBase, 0.55) : scaleVector(baseColorBase, lerp(0.86, 1.06, random()));
          const bMid = isWeatheredOuter ? mixVectors(midColorBase, dryThatchTip, 0.42) : scaleVector(midColorBase, tint);
          const bTip = isWeatheredOuter
            ? mixVectors(dryThatchTip, srgbHexToLinear('#9a6c34'), 0.48)
            : mixVectors(scaleVector(tipColorBase, tint), dryThatchTip, isBursting ? 0.34 : 0.10);

          appendGrassBlade(
            foliageMesh,
            {
              base: [bx, 0, bz],
              yaw,
              height: bladeHeight,
              bladeWidth: effectiveWidth * lerp(0.84, 1.18, random()),
              reach,
              droop,
              twist: sideSign * lerp(0.32, 0.95, random()) * (0.5 + irregularity * 0.6),
              kink: isWeatheredOuter && isBursting ? lerp(0.18, 0.45, random()) : 0,
              keelDepth: 0.26,
              lateralSway: (random() - 0.5) * 0.45,
              baseColor: bBase,
              midColor: bMid,
              tipColor: bTip,
              windMax: 0.62,
              startTilt: lerp(0.12, 0.32, layerFrac),
            },
            lengthSegments,
            widthSegments,
          );
        }
      }

      // Tall cylindrical Typha flower stalks with velvety matte cocoa cigars + slender golden-tan male tips
      if (accentFactor > 0.05) {
        const stalkRings = recipe.lod === 0 ? 10 : recipe.lod === 1 ? 6 : 4;
        const stalkSides = recipe.lod === 0 ? 7 : 5;
        const stalkCount = Math.max(
          3,
          Math.round(lerp(3, 9, accentFactor) * (recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.72 : 0.5)),
        );
        const pollenTipColor = isBursting ? srgbHexToLinear('#c6aa74') : srgbHexToLinear('#d6b968');

        for (let s = 0; s < stalkCount; s++) {
          const crown = crowns[s % crowns.length]!;
          const ang = s * GOLDEN_ANGLE + (random() - 0.5) * 0.45;
          const bx = crown.x + Math.cos(ang) * crown.radius * 0.32;
          const bz = crown.z + Math.sin(ang) * crown.radius * 0.32;
          const culmHeight = targetHeight * lerp(0.86, 1.14, random());
          const lean = culmHeight * lerp(0.06, 0.18, Math.max(formFactor, 0.25)) * lerp(0.75, 1.25, random());
          const dx = Math.cos(ang);
          const dz = Math.sin(ang);

          const culmCurve: CubicBezierCurve = [
            [bx, 0, bz],
            [bx + dx * lean * 0.22, culmHeight * 0.36, bz + dz * lean * 0.22],
            [bx + dx * lean * 0.68, culmHeight * 0.74, bz + dz * lean * 0.68],
            [bx + dx * lean, culmHeight, bz + dz * lean],
          ];
          const stemR = clamp(targetHeight * 0.0054, 0.0052, 0.011);
          // End the green stalk cleanly inside the base of the male pollen spike so no bright green stick pokes out!
          const stalkSubCurve: CubicBezierCurve = [
            culmCurve[0],
            sampleCubicBezier(culmCurve, 0.30),
            sampleCubicBezier(culmCurve, 0.62),
            sampleCubicBezier(culmCurve, 0.91),
          ];
          appendJointedCulm(
            culmMesh,
            stalkSubCurve,
            stemR,
            stemR * 0.56,
            stalkRings,
            stalkSides,
            baseColorBase,
            tipColorBase,
            0.62,
          );

          const cigarR = clamp(targetHeight * 0.0165, 0.016, 0.031);
          appendBotanicalCattail(
            surfaceMesh,
            plumeMesh,
            culmCurve,
            cigarR,
            accentColorBase,
            pollenTipColor,
            0.65,
            recipe.lod,
            isBursting && s % 3 !== 2,
            random,
          );
        }
      }
    }
  }

  const meshes: PlantMeshBuffers<PropMeshSlot>[] = [];
  if (culmMesh.positions.length > 0 && culmMesh.indices.length > 0) meshes.push(culmMesh);
  if (foliageMesh.positions.length > 0 && foliageMesh.indices.length > 0) meshes.push(foliageMesh);
  if (plumeMesh.positions.length > 0 && plumeMesh.indices.length > 0) meshes.push(plumeMesh);
  if (surfaceMesh.positions.length > 0 && surfaceMesh.indices.length > 0) meshes.push(surfaceMesh);

  alignMeshesToGround(meshes, [foliageMesh, culmMesh]);
  return meshes;
}
