import * as Three from 'three';
import { aquaticCatalog, parseAquaticRecipe } from '../../model/assets/aquatic';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import type { AssetMetadata, VectorTuple } from '../../model/assets/contract';
import { createAssetRandom } from '../../model/assets/seed';

type Slot = 'leaf' | 'stem' | 'root' | 'rim' | 'petal' | 'center' | 'eye';
export type AquaticTexture = 'radial' | 'quilt' | 'parallel' | 'petal' | 'eye';
export type AquaticTextureProvider = (kind: AquaticTexture, channel?: 'color' | 'normal') => Three.Texture | undefined;

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;
const UP_AXIS = new Three.Vector3(0, 1, 0);

const tuple = (vector: Three.Vector3): VectorTuple => [vector.x, vector.y, vector.z];
const point = (x: number, y: number, z: number): Three.Vector3 => new Three.Vector3(x, y, z);

/** Batches ordinary meshes by material, preserving UVs and normals for OBJ/GLB. */
class MeshBatch {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];

  add(source: Three.BufferGeometry, transform: Three.Matrix4): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.applyMatrix4(transform);
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const uvs = geometry.getAttribute('uv');
    for (let i = 0; i < positions.count; i++) {
      this.positions.push(positions.getX(i), positions.getY(i), positions.getZ(i));
      this.normals.push(normals.getX(i), normals.getY(i), normals.getZ(i));
      this.uvs.push(uvs?.getX(i) ?? 0, uvs?.getY(i) ?? 0);
    }
    geometry.dispose();
    if (geometry !== source) source.dispose();
  }

  build(): Three.BufferGeometry | undefined {
    if (!this.positions.length) return undefined;
    const geometry = new Three.BufferGeometry();
    geometry.setAttribute('position', new Three.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Three.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Three.Float32BufferAttribute(this.uvs, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function surface(rows: number, columns: number, sample: (u: number, v: number) => Three.Vector3): Three.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns;
      const v = row / rows;
      const p = sample(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Radial fan: no collapsed center quads, notch has open boundary. */
function pad(
  radius: number,
  segments: number,
  rings: number,
  notch: number,
  curl: number,
  raised: boolean,
  variation = 0,
): Three.BufferGeometry {
  const positions = [0, 0, 0];
  const uvs = [0.5, 0.5];
  const indices: number[] = [];
  for (let ring = 1; ring <= rings; ring++) {
    for (let i = 0; i <= segments; i++) {
      const a = notch / 2 + ((TAU - notch) * i) / segments;
      const t = ring / rings;
      const organicWave = (0.02 + 0.026 * variation) * Math.sin(a * 9) * t;
      const r = radius * t * (1 + organicWave);
      const lift = raised
        ? radius * (0.14 + 0.24 * curl) * Math.pow(t, 1.75) + radius * 0.028 * Math.sin(a * 7) * t * t
        : radius * curl * 0.02 * t * Math.sin(a * 9) + radius * 0.012 * t * t;
      const ripple = radius * variation * 0.009 * Math.sin(a * 13) * Math.sin(t * Math.PI * 3) * t;
      positions.push(Math.cos(a) * r, lift + ripple, Math.sin(a) * r);
      uvs.push(0.5 + 0.49 * t * Math.cos(a), 0.5 + 0.49 * t * Math.sin(a));
    }
  }
  for (let i = 0; i < segments; i++) indices.push(0, i + 2, i + 1);
  for (let ring = 1; ring < rings; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = 1 + (ring - 1) * (segments + 1) + i;
      const b = a + segments + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

interface FloatingPadPlacement {
  x: number;
  z: number;
  radius: number;
  angle: number;
  y: number;
}

/** Deterministic circle-packing relaxation so floating Victoria & Nymphaea pads never interpenetrate. */
function resolveFloatingPadOverlaps(pads: FloatingPadPlacement[], minGapRatio: number): void {
  const iterations = 18;
  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < pads.length; i++) {
      for (let j = i + 1; j < pads.length; j++) {
        const a = pads[i]!;
        const b = pads[j]!;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius + Math.min(a.radius, b.radius) * minGapRatio;
        if (dist < minDist) {
          if (dist < 1e-5) {
            const fallbackAngle = (i + j + 1) * GOLDEN_ANGLE;
            dx = Math.cos(fallbackAngle);
            dz = Math.sin(fallbackAngle);
            dist = 1;
          }
          const push = (minDist - dist) * 0.52;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  // Recenter pad cluster around the waterline origin
  if (pads.length > 0) {
    let sumX = 0;
    let sumZ = 0;
    for (const item of pads) {
      sumX += item.x;
      sumZ += item.z;
    }
    const cx = sumX / pads.length;
    const cz = sumZ / pads.length;
    for (const item of pads) {
      item.x -= cx;
      item.z -= cz;
    }
  }
}

/** Places a floating blossom in an open pocket outside all pad discs so petals never clip through rims. */
function findOpenWaterPocket(
  pads: readonly FloatingPadPlacement[],
  flowerRadius: number,
  preferredAngle: number,
): { x: number; z: number } {
  let bestX = Math.cos(preferredAngle) * flowerRadius * 1.4;
  let bestZ = Math.sin(preferredAngle) * flowerRadius * 1.4;
  let bestScore = -Infinity;

  const candidateRings = [0.22, 0.45, 0.72, 1.0, 1.28, 1.56];
  const maxPadExtent = pads.reduce((max, item) => Math.max(max, Math.hypot(item.x, item.z) + item.radius), flowerRadius);

  for (const ringFrac of candidateRings) {
    const r = maxPadExtent * ringFrac;
    for (let s = 0; s < 16; s++) {
      const a = preferredAngle + (TAU * s) / 16;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      let minClearance = Infinity;
      for (const item of pads) {
        const clearance = Math.hypot(cx - item.x, cz - item.z) - (item.radius + flowerRadius * 0.78);
        if (clearance < minClearance) minClearance = clearance;
      }
      // Prefer pockets that are completely clear of rims while staying cozy near the center
      const score = minClearance >= 0 ? 10 - r * 0.8 + Math.min(minClearance, flowerRadius * 0.4) : minClearance * 4 - r * 0.4;
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
    }
  }
  return { x: bestX, z: bestZ };
}

export function generateAquaticAsset(input: AquaticRecipe, textureProvider?: AquaticTextureProvider) {
  const recipe = parseAquaticRecipe(input);
  const p = recipe.parameters;
  const random = createAssetRandom(recipe.seed);
  const { species, lod } = recipe;
  const habit = aquaticCatalog[species].habit;
  const botany = recipe.generatorVersion === 2 ? recipe.botany : undefined;

  const segments = (botany ? [48, 24, 12] : [32, 16, 8])[lod]!;
  const rings = (botany ? [6, 3, 1] : [4, 2, 1])[lod]!;

  const group = new Three.Group();
  group.name = 'Aquatic_' + species;
  const batches = new Map<Slot, MeshBatch>();

  const colors: Record<Slot, string> = {
    leaf: p.leafColor,
    stem: species === 'hyacinth' ? '#4a8138' : species === 'lotus' ? '#4d7344' : species === 'cattail' ? '#4b6d34' : '#3d5c32',
    root: species === 'hyacinth' ? '#2c2235' : '#4a3524',
    rim: species === 'cattail' ? p.flowerColor : species === 'victoria' ? '#6d2525' : '#5a3622',
    petal: p.flowerColor,
    center: species === 'cattail' ? '#b89448' : '#e8b524',
    eye: '#ffffff',
  };

  function add(
    slot: Slot,
    geometry: Three.BufferGeometry,
    position = point(0, 0, 0),
    angle = 0,
    scale = point(1, 1, 1),
  ): void {
    let batch = batches.get(slot);
    if (!batch) {
      batch = new MeshBatch();
      batches.set(slot, batch);
    }
    const q = new Three.Quaternion().setFromAxisAngle(UP_AXIS, angle);
    batch.add(geometry, new Three.Matrix4().compose(position, q, scale));
  }

  function addOriented(
    slot: Slot,
    geometry: Three.BufferGeometry,
    position: Three.Vector3,
    quaternion: Three.Quaternion,
    scale = point(1, 1, 1),
  ): void {
    let batch = batches.get(slot);
    if (!batch) {
      batch = new MeshBatch();
      batches.set(slot, batch);
    }
    batch.add(geometry, new Three.Matrix4().compose(position, quaternion, scale));
  }

  function tube(slot: Slot, start: Three.Vector3, end: Three.Vector3, radius: number, bulge = 1): void {
    const delta = end.clone().sub(start);
    if (delta.lengthSq() < 1e-12) return;
    const radialSegs = Math.max(4, Math.floor(segments / 4));
    const geometry = new Three.CylinderGeometry(radius * 0.72, radius, delta.length(), radialSegs, 1);
    const q = new Three.Quaternion().setFromUnitVectors(UP_AXIS, delta.clone().normalize());
    addOriented(slot, geometry, start.clone().lerp(end, 0.5), q, point(bulge, 1, bulge));
  }

  /** Smooth multi-segment curved stem/petiole so underwater and emergent stalks flow organically instead of straight V-sticks. */
  function curvedTube(
    slot: Slot,
    start: Three.Vector3,
    control: Three.Vector3,
    end: Three.Vector3,
    baseRadius: number,
    tipRadius: number,
    stepsOverride?: number,
  ): void {
    const steps = stepsOverride ?? (lod === 0 ? 5 : lod === 1 ? 3 : 2);
    const radialSegs = Math.max(4, lod === 0 ? 7 : lod === 1 ? 5 : 4);
    let prev = start.clone();
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const inv = 1 - t;
      const next = point(
        inv * inv * start.x + 2 * inv * t * control.x + t * t * end.x,
        inv * inv * start.y + 2 * inv * t * control.y + t * t * end.y,
        inv * inv * start.z + 2 * inv * t * control.z + t * t * end.z,
      );
      const r0 = baseRadius + (tipRadius - baseRadius) * ((s - 1) / steps);
      const r1 = baseRadius + (tipRadius - baseRadius) * t;
      const delta = next.clone().sub(prev);
      if (delta.lengthSq() > 1e-12) {
        const geometry = new Three.CylinderGeometry(r1, r0, delta.length() * 1.03, radialSegs, 1);
        const q = new Three.Quaternion().setFromUnitVectors(UP_AXIS, delta.clone().normalize());
        addOriented(slot, geometry, prev.clone().lerp(next, 0.5), q);
      }
      prev = next;
    }
  }

  /** Submerged creeping horizontal rootstock/rhizome anchoring rooted aquatic species. */
  function addSubmergedRhizome(spanRadius: number, thickness: number, yBase: number): void {
    const lobeCount = lod === 0 ? 4 : 2;
    for (let i = 0; i < lobeCount; i++) {
      const a = (TAU * i) / lobeCount + 0.3;
      const p0 = point(Math.cos(a) * spanRadius * 0.12, yBase + thickness * 0.4, Math.sin(a) * spanRadius * 0.12);
      const p1 = point(Math.cos(a + 0.25) * spanRadius * 0.65, yBase + thickness * 0.75, Math.sin(a + 0.25) * spanRadius * 0.65);
      const p2 = point(Math.cos(a + 0.1) * spanRadius * 1.05, yBase + thickness * 0.25, Math.sin(a + 0.1) * spanRadius * 1.05);
      curvedTube('root', p0, p1, p2, thickness, thickness * 0.45, lod === 0 ? 3 : 2);
    }
  }

  /** Arching V-keeled emergent sword leaf (used for lush Typha cattail clumps). */
  function swordBlade(
    origin: Three.Vector3,
    azimuth: number,
    height: number,
    width: number,
    outwardLean: number,
    twist: number,
    slot: Slot = 'leaf',
  ): void {
    const rows = lod === 0 ? 10 : lod === 1 ? 5 : 3;
    const cols = lod === 0 ? 4 : 2;
    const geometry = surface(rows, cols, (u, v) => {
      const s = (u - 0.5) * 2;
      // Wide sheathing base tapering gracefully into a crisp sword apex
      const widthProfile = Math.pow(Math.max(0.015, 1 - Math.pow(v, 1.55)), 0.62) * (0.72 + 0.28 * Math.sin(Math.min(1, v * 3.2) * Math.PI * 0.5));
      const localX = s * width * 0.5 * widthProfile;
      // Crisp V-keel channel for structural marsh-blade realism
      const keel = (1 - Math.abs(s)) * width * 0.18 * (1 - v * 0.65);
      const archForward = outwardLean * Math.pow(v, 1.85);
      const twistAngle = twist * v * v;
      const rx = localX * Math.cos(twistAngle) - keel * Math.sin(twistAngle);
      const rz = archForward + localX * Math.sin(twistAngle) + keel * Math.cos(twistAngle);
      const y = height * v - outwardLean * 0.24 * Math.pow(v, 2.6);
      return point(rx, y, rz);
    });
    add(slot, geometry, origin, azimuth);
  }

  /** Broad, glossy rounded orbicular/kidney-shaped cupped leaf for Pontederia/Eichhornia water hyacinth. */
  function hyacinthLeafBlade(
    origin: Three.Vector3,
    azimuth: number,
    pitch: number,
    length: number,
    width: number,
  ): void {
    const rows = lod === 0 ? 7 : lod === 1 ? 4 : 2;
    const cols = lod === 0 ? 6 : 3;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const geometry = surface(rows, cols, (u, v) => {
      const s = (u - 0.5) * 2;
      // Broad cordate/reniform outline: wide glossy spoon with rounded tip
      const widthEnv = Math.sin(Math.PI * Math.pow(v, 0.72));
      const shoulderBoost = 1 + 0.24 * Math.sin(Math.PI * Math.min(1, v * 1.45));
      const x = s * width * 0.5 * Math.max(0.04, widthEnv * shoulderBoost);
      const along = length * v;
      // Spoon-like transverse cup + gentle longitudinal recurve at tip
      const cup = width * (0.14 + 0.1 * p.curl) * s * s * Math.sin(Math.PI * v);
      const arch = length * 0.08 * Math.sin(Math.PI * v) - length * 0.07 * v * v;
      const lift = cup + arch;
      return point(x, along * sinP + lift * cosP, along * cosP - lift * sinP);
    });
    add('leaf', geometry, origin, azimuth);
  }

  /** Sculpted 3D botanical petal surface supporting rounded spoon-cupped or crisp star-pointed apices. */
  function sculptedPetal(options: {
    length: number;
    width: number;
    pitch: number;
    cup: number;
    recurve: number;
    tipRoundness: number;
    baseWidth?: number;
    arch?: number;
    phase?: number;
    rows?: number;
    cols?: number;
  }): Three.BufferGeometry {
    const rows = options.rows ?? (lod === 0 ? 7 : lod === 1 ? 4 : 2);
    const cols = options.cols ?? (lod === 0 ? 4 : 2);
    const baseW = options.baseWidth ?? 0.24;
    const arch = options.arch ?? 0;
    const phase = options.phase ?? 0;
    const cosP = Math.cos(options.pitch);
    const sinP = Math.sin(options.pitch);
    return surface(rows, cols, (u, v) => {
      const s = (u - 0.5) * 2;
      let profile: number;
      if (options.tipRoundness > 0) {
        const basal = Math.min(1, baseW + (1 - baseW) * Math.pow(Math.min(1, v / 0.42), 0.72));
        const apical = Math.pow(Math.max(0, 1 - v * v), options.tipRoundness);
        profile = Math.max(0.02, basal * apical);
      } else {
        profile = Math.max(0.02, Math.sin(Math.PI * Math.pow(v, 0.76)));
      }
      const x = s * options.width * 0.5 * profile;
      const envelope = Math.sin(Math.PI * Math.pow(v, 0.72));
      const localCup = options.cup * s * s * envelope;
      const ripple = botany ? botany.variation * options.width * 0.035 * Math.sin(v * 15 + phase + u * 5) * envelope : 0;
      const along = options.length * v;
      const lift = arch * Math.sin(Math.PI * v) - options.recurve * v * v * options.length + localCup + ripple;
      return point(x, along * sinP + lift * cosP, along * cosP - lift * sinP);
    });
  }

  /** Victoria amazonica: grand multi-whorl rosette with burgundy calyx, recurved outer petals, cupped inner crown, and golden staminode ring. */
  function victoriaFlower(origin: Three.Vector3, size: number): void {
    const opening = botany ? botany.opening : 1;
    const baseLayers = botany ? Math.max(1, botany.petalLayers - lod) : lod === 0 ? 4 : lod === 1 ? 2 : 1;
    const totalWhorls = lod === 0 ? baseLayers + 1 : baseLayers;
    for (let s = 0; s < 4; s++) {
      const a = (TAU * s) / 4 + 0.35;
      const sepal = sculptedPetal({
        length: size * 0.54,
        width: size * 0.28,
        pitch: -0.06,
        cup: size * 0.04,
        recurve: 0.16,
        tipRoundness: 0.36,
        baseWidth: 0.32,
        rows: lod === 0 ? 5 : 2,
        cols: 2,
      });
      add('rim', sepal, origin.clone().add(point(0, -size * 0.015, 0)), a);
    }
    for (let w = 0; w < totalWhorls; w++) {
      const ratio = totalWhorls === 1 ? 0.5 : w / (totalWhorls - 1);
      const petalCount = Math.max(6, Math.round((16 - w * 1.6) / (lod === 0 ? 1 : lod === 1 ? 1.5 : 2.4)));
      const petalLen = size * (0.58 - 0.24 * ratio) * (0.82 + 0.22 * opening);
      const petalW = size * (0.25 - 0.06 * ratio);
      const pitch = 0.08 + ratio * 1.12 + (1 - opening) * 0.32;
      const recurve = ratio < 0.45 ? 0.22 * (1 - ratio * 2) : -0.16 * (ratio - 0.45);
      const cup = size * (0.03 + 0.06 * ratio + 0.03 * p.curl);
      for (let i = 0; i < petalCount; i++) {
        const a = (TAU * i) / petalCount + w * 0.43;
        const jitter = botany ? 1 + botany.variation * 0.08 * Math.sin(i * 3.7 + w) : 1;
        const geom = sculptedPetal({
          length: petalLen * jitter,
          width: petalW,
          pitch,
          cup,
          recurve,
          tipRoundness: 0.46,
          baseWidth: 0.28,
          arch: size * 0.04 * (1 - ratio),
          phase: i * 1.7 + w,
        });
        add('petal', geom, origin.clone().add(point(0, size * 0.025 * ratio, 0)), a);
      }
    }
    add('center', new Three.CylinderGeometry(size * 0.14, size * 0.09, size * 0.09, Math.max(8, Math.floor(segments / 2))), origin.clone().add(point(0, size * 0.075, 0)));
    if (lod < 2) {
      const staminodes = lod === 0 ? 30 : 14;
      for (let i = 0; i < staminodes; i++) {
        const a = (TAU * i) / staminodes;
        const r = size * 0.145;
        const base = origin.clone().add(point(Math.cos(a) * r * 0.75, size * 0.06, Math.sin(a) * r * 0.75));
        const tip = origin.clone().add(point(Math.cos(a) * r * 1.08, size * 0.22, Math.sin(a) * r * 1.08));
        tube('center', base, tip, size * 0.009);
      }
    }
  }

  /** Nymphaea lotus: crisp floating star-burst water lily nestled right on the waterline with 4 green sepals and radiating pointed petals. */
  function nymphaeaFlower(origin: Three.Vector3, size: number): void {
    const opening = botany ? botany.opening : 1;
    const whorls = botany ? Math.max(1, botany.petalLayers - lod) : lod === 0 ? 3 : lod === 1 ? 2 : 1;
    for (let s = 0; s < 4; s++) {
      const a = (TAU * s) / 4 + 0.785;
      const sepal = sculptedPetal({
        length: size * 0.58,
        width: size * 0.18,
        pitch: 0.04,
        cup: size * 0.018,
        recurve: 0.04,
        tipRoundness: 0,
        rows: lod === 0 ? 5 : 2,
        cols: 2,
      });
      add('leaf', sepal, origin.clone().add(point(0, -size * 0.008, 0)), a);
    }
    for (let w = 0; w < whorls; w++) {
      const ratio = whorls === 1 ? 0.4 : w / (whorls - 1);
      const petalCount = Math.max(6, Math.round((12 - w) / (lod === 0 ? 1 : lod === 1 ? 1.4 : 2.1)));
      const petalLen = size * (0.58 - 0.16 * ratio) * (0.84 + 0.2 * opening);
      const petalW = size * (0.21 - 0.04 * ratio);
      const pitch = 0.14 + ratio * 0.78 + (1 - opening) * 0.3;
      const cup = size * (0.028 + 0.035 * ratio + 0.02 * p.curl);
      for (let i = 0; i < petalCount; i++) {
        const a = (TAU * i) / petalCount + w * 0.26;
        const jitter = botany ? 1 + botany.variation * 0.07 * Math.sin(i * 4.1 + w) : 1;
        const geom = sculptedPetal({
          length: petalLen * jitter,
          width: petalW,
          pitch,
          cup,
          recurve: 0.03 * (1 - ratio),
          tipRoundness: 0,
          arch: size * 0.025,
          phase: i * 2.1 + w,
        });
        add('petal', geom, origin.clone().add(point(0, size * 0.015 * ratio, 0)), a);
      }
    }
    add('center', new Three.CylinderGeometry(size * 0.12, size * 0.08, size * 0.06, Math.max(8, Math.floor(segments / 2))), origin.clone().add(point(0, size * 0.05, 0)));
    if (lod < 2) {
      const stamens = lod === 0 ? 28 : 14;
      for (let i = 0; i < stamens; i++) {
        const a = (TAU * i) / stamens;
        const ring = i % 2 === 0 ? 1 : 0.76;
        const r = size * 0.13 * ring;
        const base = origin.clone().add(point(Math.cos(a) * r * 0.65, size * 0.045, Math.sin(a) * r * 0.65));
        const tip = origin.clone().add(point(Math.cos(a) * r * 1.12, size * (0.18 + 0.05 * ring), Math.sin(a) * r * 1.12));
        tube('center', base, tip, size * 0.008);
      }
    }
  }

  /** Nelumbo nucifera: elevated sacred goblet of broad spoon-cupped rounded petals cradling the pitted seed receptacle. */
  function lotusFlower(origin: Three.Vector3, size: number): void {
    const opening = botany ? botany.opening : 1;
    const whorls = botany ? Math.max(1, botany.petalLayers - lod) : lod === 0 ? 3 : lod === 1 ? 2 : 1;
    for (let s = 0; s < 4; s++) {
      const a = (TAU * s) / 4 + 0.4;
      const bract = sculptedPetal({
        length: size * 0.32,
        width: size * 0.18,
        pitch: 0.18,
        cup: size * 0.04,
        recurve: 0.12,
        tipRoundness: 0.44,
        baseWidth: 0.34,
        rows: lod === 0 ? 4 : 2,
        cols: 2,
      });
      add('stem', bract, origin.clone().add(point(0, -size * 0.02, 0)), a);
    }
    for (let w = 0; w < whorls; w++) {
      const ratio = whorls === 1 ? 0.5 : w / (whorls - 1);
      const petalCount = Math.max(5, Math.round((9 - w * 0.8) / (lod === 0 ? 1 : lod === 1 ? 1.3 : 1.8)));
      const petalLen = size * (0.64 - 0.12 * ratio) * (0.84 + 0.2 * opening);
      const petalW = size * (0.39 - 0.05 * ratio);
      const pitch = 0.24 + ratio * 0.92 + (1 - opening) * 0.3;
      const cup = size * (0.095 + 0.045 * ratio + 0.04 * p.curl);
      const recurve = ratio < 0.35 ? 0.14 : -0.18 * (ratio - 0.2);
      for (let i = 0; i < petalCount; i++) {
        const a = (TAU * i) / petalCount + w * 0.46;
        const jitter = botany ? 1 + botany.variation * 0.07 * Math.sin(i * 3.1 + w) : 1;
        const geom = sculptedPetal({
          length: petalLen * jitter,
          width: petalW,
          pitch,
          cup,
          recurve,
          tipRoundness: 0.4,
          baseWidth: 0.26,
          arch: size * 0.065,
          phase: i * 1.9 + w,
        });
        add('petal', geom, origin.clone().add(point(0, size * 0.025 * ratio, 0)), a);
      }
    }
    const crown = origin.clone().add(point(0, size * 0.18, 0));
    add('center', new Three.CylinderGeometry(size * 0.165, size * 0.075, size * 0.17, Math.max(8, Math.floor(segments / 2))), crown);
    if (lod < 2) {
      const seeds = lod === 0 ? 21 : 9;
      for (let seed = 0; seed < seeds; seed++) {
        const a = seed * GOLDEN_ANGLE;
        const r = size * 0.128 * Math.sqrt((seed + 0.5) / seeds);
        add('rim', new Three.SphereGeometry(size * 0.014, 6, 3), crown.clone().add(point(Math.cos(a) * r, size * 0.086, Math.sin(a) * r)), 0, point(1, 0.32, 1));
      }
      const stamens = lod === 0 ? 26 : 12;
      for (let i = 0; i < stamens; i++) {
        const a = (TAU * i) / stamens;
        const r = size * 0.19;
        const base = origin.clone().add(point(Math.cos(a) * r * 0.68, size * 0.08, Math.sin(a) * r * 0.68));
        const tip = origin.clone().add(point(Math.cos(a) * r * 1.02, size * 0.26, Math.sin(a) * r * 1.02));
        tube('center', base, tip, size * 0.0085);
      }
    }
  }

  /** Sculpted pointed unopened rose-pink lotus bud on a secondary stalk. */
  function lotusBud(origin: Three.Vector3, size: number): void {
    const budPetals = lod === 0 ? 6 : 4;
    for (let i = 0; i < budPetals; i++) {
      const a = (TAU * i) / budPetals + 0.2;
      const geom = sculptedPetal({
        length: size * 0.55,
        width: size * 0.26,
        pitch: 1.24,
        cup: size * 0.085,
        recurve: -0.28,
        tipRoundness: 0.25,
        baseWidth: 0.32,
        arch: size * 0.04,
        rows: lod === 0 ? 5 : 3,
        cols: lod === 0 ? 3 : 2,
      });
      add('petal', geom, origin, a);
    }
  }

  /** Pontederia/Eichhornia crassipes: outward-facing bilateral 6-tepal funnel blossom with dorsal peacock-eye banner tepal. */
  function hyacinthBlossom(spikeAnchor: Three.Vector3, azimuth: number, size: number): void {
    const forward = point(Math.cos(azimuth) * 0.9, 0.42, Math.sin(azimuth) * 0.9).normalize();
    const right = point(-Math.sin(azimuth), 0, Math.cos(azimuth)).normalize();
    const up = new Three.Vector3().crossVectors(right, forward).normalize();
    const throat = spikeAnchor.clone().addScaledVector(forward, size * 0.34);
    const tubeMesh = new Three.CylinderGeometry(size * 0.115, size * 0.058, size * 0.36, Math.max(6, Math.floor(segments / 4)), 1);
    const tubeQuat = new Three.Quaternion().setFromUnitVectors(UP_AXIS, forward);
    addOriented('petal', tubeMesh, spikeAnchor.clone().lerp(throat, 0.5), tubeQuat);

    const tepalDefs: Array<{ roll: number; len: number; width: number; flare: number; slot: Slot }> = [
      { roll: 0, len: size * 0.64, width: size * 0.48, flare: 0.72, slot: 'eye' },
      { roll: 1.02, len: size * 0.52, width: size * 0.33, flare: 0.64, slot: 'petal' },
      { roll: -1.02, len: size * 0.52, width: size * 0.33, flare: 0.64, slot: 'petal' },
      { roll: 2.05, len: size * 0.48, width: size * 0.3, flare: 0.6, slot: 'petal' },
      { roll: -2.05, len: size * 0.48, width: size * 0.3, flare: 0.6, slot: 'petal' },
      { roll: Math.PI, len: size * 0.46, width: size * 0.27, flare: 0.56, slot: 'petal' },
    ];
    for (let i = 0; i < tepalDefs.length; i++) {
      const def = tepalDefs[i]!;
      const radial = up.clone().multiplyScalar(Math.cos(def.roll)).addScaledVector(right, Math.sin(def.roll)).normalize();
      const tepalZ = radial.clone().multiplyScalar(Math.sin(def.flare)).addScaledVector(forward, Math.cos(def.flare)).normalize();
      const tepalX = new Three.Vector3().crossVectors(forward, radial).normalize();
      const tepalY = new Three.Vector3().crossVectors(tepalZ, tepalX).normalize();
      const basis = new Three.Matrix4().makeBasis(tepalX, tepalY, tepalZ);
      const q = new Three.Quaternion().setFromRotationMatrix(basis);
      const geom = sculptedPetal({
        length: def.len,
        width: def.width,
        pitch: 0.06,
        cup: size * (def.slot === 'eye' ? 0.036 : 0.028),
        recurve: def.slot === 'eye' ? 0.14 : 0.18,
        tipRoundness: 0.38,
        baseWidth: 0.28,
        arch: size * 0.028,
        phase: azimuth + i,
        rows: lod === 0 ? 5 : lod === 1 ? 3 : 2,
        cols: lod === 0 ? 4 : 2,
      });
      addOriented(def.slot, geom, throat, q);
    }
    if (lod < 2) {
      const stamenCount = lod === 0 ? 6 : 3;
      for (let s = 0; s < stamenCount; s++) {
        const spreadAngle = (s / (stamenCount - 1) - 0.5) * 1.1;
        const reach = size * (s % 2 === 0 ? 0.25 : 0.17);
        const tip = throat
          .clone()
          .addScaledVector(forward, reach)
          .addScaledVector(right, Math.sin(spreadAngle) * size * 0.068)
          .addScaledVector(up, size * 0.058);
        tube('center', throat, tip, size * 0.0085);
        if (lod === 0) add('center', new Three.SphereGeometry(size * 0.017, 5, 3), tip);
      }
    } else {
      add('center', new Three.SphereGeometry(size * 0.055, 5, 3), throat.clone().addScaledVector(forward, size * 0.08));
    }
  }

  const count = Math.max(1, Math.ceil(p.count / (lod === 0 ? 1 : lod === 1 ? 1.6 : 2.8)));
  let flowerFocus: VectorTuple | undefined;

  if (species === 'victoria' || species === 'nymphaea' || species === 'lotus') {
    const rhizomeSpan = Math.min(p.spread * 0.18, p.leafSize * 0.34);
    addSubmergedRhizome(rhizomeSpan, Math.max(0.012, p.leafSize * 0.026), -p.depth);

    const placements: FloatingPadPlacement[] = [];
    for (let i = 0; i < count; i++) {
      const spreadFactor = species === 'victoria' ? 0.54 : species === 'lotus' ? 0.44 : 0.46;
      const a = i * GOLDEN_ANGLE + random() * 0.24;
      const r = (i === 0 && species !== 'victoria' ? 0.08 : Math.sqrt((i + 0.35) / count)) * p.spread * spreadFactor;
      const radius = p.leafSize * (0.43 + random() * 0.1);
      const y = species === 'lotus' ? p.height * (0.38 + (i / Math.max(1, count - 1)) * 0.46 + random() * 0.1) : 0.014 + random() * 0.006;
      placements.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, radius, angle: a, y });
    }

    if (species === 'victoria' || species === 'nymphaea') {
      resolveFloatingPadOverlaps(placements, species === 'victoria' ? 0.08 : 0.04);
    }

    for (let i = 0; i < placements.length; i++) {
      const item = placements[i]!;
      const center = point(item.x, item.y, item.z);
      const rootAnchor = point(
        Math.cos(item.angle) * rhizomeSpan * 0.45,
        -p.depth,
        Math.sin(item.angle) * rhizomeSpan * 0.45,
      );
      // Organic S-curved petiole instead of rigid straight stick
      const swayDir = item.angle + (i % 2 === 0 ? 0.55 : -0.55);
      const swayMag = Math.min(item.radius * 0.45, p.depth * 0.35);
      const midControl = point(
        rootAnchor.x * 0.35 + center.x * 0.65 + Math.cos(swayDir) * swayMag,
        -p.depth * 0.44 + center.y * 0.42,
        rootAnchor.z * 0.35 + center.z * 0.65 + Math.sin(swayDir) * swayMag,
      );
      curvedTube('stem', rootAnchor, midControl, center, item.radius * 0.028, item.radius * 0.018);

      // For Nymphaea, orient sinus notch naturally toward the rhizome; for Lotus, add subtle sun-tilt
      const padAngle = species === 'nymphaea' ? Math.atan2(-item.z, -item.x) + (random() - 0.5) * 0.6 : item.angle;
      const padGeom = pad(
        item.radius,
        segments,
        rings,
        species === 'nymphaea' ? 0.68 : 0,
        p.curl,
        species === 'lotus',
        botany?.variation ?? 0,
      );
      if (species === 'lotus') {
        const tiltAxis = point(-Math.sin(item.angle), 0, Math.cos(item.angle)).normalize();
        const tiltAngle = 0.08 + random() * 0.14;
        const q = new Three.Quaternion()
          .setFromAxisAngle(UP_AXIS, padAngle)
          .premultiply(new Three.Quaternion().setFromAxisAngle(tiltAxis, tiltAngle));
        addOriented('leaf', padGeom, center, q);
      } else {
        add('leaf', padGeom, center, padAngle);
      }

      if (species === 'victoria') {
        const lip = item.radius * (botany ? botany.rimHeight : 0.06 + 0.15 * p.curl);
        if (botany) {
          add(
            'rim',
            surface(4, segments, (u, v) => {
              const angle = u * TAU;
              const rr = item.radius * (1 + 0.024 * Math.sin(angle * 9)) * (1 - 0.018 * Math.sin(v * Math.PI) + 0.012 * v);
              const notch = 1 - 0.68 * Math.pow(Math.max(0, Math.cos(angle * 2)), 40);
              return point(Math.cos(angle) * rr, v * lip * notch + item.radius * 0.012 * Math.sin(angle * 9), Math.sin(angle) * rr);
            }),
            center,
            padAngle,
          );
          add(
            'leaf',
            surface(2, segments, (u, v) => {
              const angle = u * TAU;
              const rr = item.radius * (1 + 0.024 * Math.sin(angle * 9)) * (1 + 0.012 - 0.027 * v);
              const notch = 1 - 0.68 * Math.pow(Math.max(0, Math.cos(angle * 2)), 40);
              return point(Math.cos(angle) * rr, lip * notch - item.radius * 0.012 * v + item.radius * 0.012 * Math.sin(angle * 9), Math.sin(angle) * rr);
            }),
            center,
            padAngle,
          );
        } else {
          add(
            'rim',
            surface(1, segments, (u, v) =>
              point(Math.cos(u * TAU) * item.radius * (1 - v * 0.025), v * lip, Math.sin(u * TAU) * item.radius * (1 - v * 0.025)),
            ),
            center,
            padAngle,
          );
        }
        if (botany && lod < 2) {
          const spokes = lod === 0 ? 18 : 10;
          const thickness = item.radius * 0.009 * botany.veinStrength;
          const at = (angle: number, r: number) =>
            center.clone().add(point(Math.cos(angle) * item.radius * r, -item.radius * (0.025 + 0.012 * (1 - r)), Math.sin(angle) * item.radius * r));
          for (let vein = 0; vein < spokes; vein++) {
            const angle = padAngle + (TAU * vein) / spokes;
            tube('rim', at(angle, 0), at(angle, 0.96), thickness);
            for (let ring = 1; ring <= (lod === 0 ? 5 : 2); ring++) {
              const start = 0.14 + ring * 0.125;
              const end = Math.min(0.96, start + 0.17);
              tube('rim', at(angle, start), at(angle + (TAU / spokes) * 0.5, end), thickness * 0.5);
              tube('rim', at(angle, start), at(angle - (TAU / spokes) * 0.5, end), thickness * 0.5);
              if (lod === 0) tube('rim', at(angle, start), at(angle + TAU / spokes, start), thickness * 0.36);
            }
          }
        } else if (lod === 0) {
          for (let vein = 0; vein < 12; vein++) {
            const b = (TAU * vein) / 12;
            tube(
              'rim',
              center.clone().add(point(0, -item.radius * 0.012, 0)),
              center.clone().add(point(Math.cos(b) * item.radius * 0.94, -item.radius * 0.012, Math.sin(b) * item.radius * 0.94)),
              item.radius * 0.006,
            );
          }
        }
      }
    }

    if (p.bloom > 0) {
      const bloomSize = p.flowerSize * p.bloom;
      let flowerCenter: Three.Vector3;
      if (species === 'lotus') {
        flowerCenter = point(p.spread * 0.14, p.height * 1.04, -p.spread * 0.11);
      } else {
        const pocket = findOpenWaterPocket(placements, bloomSize * 0.62, -0.65);
        // Floating water lily & Victoria blooms nestle gracefully right on the water surface
        const floatY = species === 'nymphaea' ? 0.024 + p.height * 0.14 * p.bloom : 0.032 + p.height * 0.22 * p.bloom;
        flowerCenter = point(pocket.x, floatY, pocket.z);
      }
      const stalkControl = point(flowerCenter.x * 0.55, -p.depth * 0.35 + flowerCenter.y * 0.35, flowerCenter.z * 0.55);
      curvedTube('stem', point(0, -p.depth, 0), stalkControl, flowerCenter, bloomSize * 0.042, bloomSize * 0.028);

      if (species === 'victoria') {
        victoriaFlower(flowerCenter, bloomSize);
      } else if (species === 'nymphaea') {
        nymphaeaFlower(flowerCenter, bloomSize);
      } else {
        lotusFlower(flowerCenter, bloomSize);
        if (lod < 2 && p.bloom > 0.35) {
          const budCenter = point(-p.spread * 0.18, p.height * 0.78, p.spread * 0.15);
          const budCtrl = point(budCenter.x * 0.45, p.height * 0.24, budCenter.z * 0.45);
          curvedTube('stem', point(0, -p.depth, 0), budCtrl, budCenter, bloomSize * 0.032, bloomSize * 0.02);
          lotusBud(budCenter, bloomSize * 0.62);
        }
      }
      flowerFocus = tuple(flowerCenter);
    }
  } else if (species === 'hyacinth') {
    // Buoyant half-submerged crown rosette of glossy emerald spongy bulbous petioles & rounded kidney leaves
    const crownRadius = p.spread * 0.11;
    add('stem', new Three.SphereGeometry(crownRadius * 0.62, Math.max(8, Math.floor(segments / 4)), 5), point(0, 0.005, 0), 0, point(1, 0.52, 1));

    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count + random() * 0.22;
      const tier = i % 2 === 0 ? 1 : 0.78;
      // Spongy inflated float sits half-submerged along the waterline, angling gracefully outward
      const floatCenter = point(Math.cos(a) * p.spread * 0.15 * tier, p.height * (0.045 + 0.025 * (1 - tier)), Math.sin(a) * p.spread * 0.15 * tier);
      const tiltAxis = point(-Math.sin(a), 0, Math.cos(a)).normalize();
      const floatTilt = new Three.Quaternion()
        .setFromAxisAngle(UP_AXIS, a)
        .premultiply(new Three.Quaternion().setFromAxisAngle(tiltAxis, 0.62 + 0.25 * tier));
      const bulbRadius = p.leafSize * (0.175 + random() * 0.03);
      addOriented(
        'stem',
        new Three.SphereGeometry(bulbRadius, Math.max(8, Math.floor(segments / 3)), lod === 0 ? 8 : 5),
        floatCenter,
        floatTilt,
        point(0.86, 1.38, 0.92),
      );

      // Curved petiole rising from the spongy float to the glossy rounded kidney leaf blade
      const leafOrigin = point(
        Math.cos(a) * p.spread * (0.23 * tier),
        p.height * (0.17 + 0.14 * (1 - tier) + random() * 0.05),
        Math.sin(a) * p.spread * (0.23 * tier),
      );
      const petioleCtrl = floatCenter.clone().lerp(leafOrigin, 0.5).add(point(0, p.height * 0.04, 0));
      curvedTube('stem', floatCenter, petioleCtrl, leafOrigin, bulbRadius * 0.34, bulbRadius * 0.18, lod === 0 ? 3 : 2);

      const bladeLen = p.leafSize * (0.94 + random() * 0.18);
      const bladeWidth = bladeLen * 0.92;
      const bladePitch = 0.42 + (1 - tier) * 0.34 + random() * 0.14;
      hyacinthLeafBlade(leafOrigin, a, bladePitch, bladeLen, bladeWidth);

      // Hanging dark purplish-black feathery plumose roots curving beneath the waterline
      const rootStart = point(Math.cos(a) * p.spread * 0.08, -0.004, Math.sin(a) * p.spread * 0.08);
      const rootLen = p.depth * (0.72 + random() * 0.32);
      const rootEnd = point(
        Math.cos(a + 0.18) * p.spread * 0.18,
        -rootLen,
        Math.sin(a + 0.18) * p.spread * 0.18,
      );
      const rootCtrl = point(
        Math.cos(a - 0.15) * p.spread * 0.12,
        -rootLen * 0.48,
        Math.sin(a - 0.15) * p.spread * 0.12,
      );
      curvedTube('root', rootStart, rootCtrl, rootEnd, p.leafSize * 0.015, p.leafSize * 0.004, lod === 0 ? 4 : 2);

      if (botany && lod < 2) {
        const fibers = Math.max(2, Math.round(botany.rootDensity * (lod === 0 ? 11 : 4)));
        for (let fiber = 0; fiber < fibers; fiber++) {
          const t = (fiber + 1) / (fibers + 1);
          const inv = 1 - t;
          const base = point(
            inv * inv * rootStart.x + 2 * inv * t * rootCtrl.x + t * t * rootEnd.x,
            inv * inv * rootStart.y + 2 * inv * t * rootCtrl.y + t * t * rootEnd.y,
            inv * inv * rootStart.z + 2 * inv * t * rootCtrl.z + t * t * rootEnd.z,
          );
          const fAngle = a + fiber * GOLDEN_ANGLE;
          const fReach = p.depth * (0.09 + 0.06 * (1 - t));
          tube('root', base, base.clone().add(point(Math.cos(fAngle) * fReach, -fReach * 0.92, Math.sin(fAngle) * fReach)), p.leafSize * 0.0035);
        }
      }
    }

    if (p.bloom > 0) {
      const spikeTop = point(0, p.height * 1.02, 0);
      curvedTube('stem', point(0, 0.005, 0), point(p.spread * 0.02, p.height * 0.52, -p.spread * 0.02), spikeTop, p.leafSize * 0.044, p.leafSize * 0.026);
      const flowers = Math.max(3, Math.round((12 - lod * 4) * p.bloom));
      for (let i = 0; i < flowers; i++) {
        const frac = flowers === 1 ? 0.5 : i / (flowers - 1);
        const a = i * GOLDEN_ANGLE;
        const anchor = point(Math.cos(a) * p.leafSize * 0.032, p.height * (0.44 + 0.52 * frac), Math.sin(a) * p.leafSize * 0.032);
        const scale = 1.14 - 0.28 * frac;
        hyacinthBlossom(anchor, a, p.flowerSize * scale);
      }
      flowerFocus = [0, p.height * 0.74, 0];
    }
  } else if (species === 'duckweed') {
    // Organic mother+daughter 2-to-3 frond Lemna minor colonies drifted in cozy floating mats with fine curved rootlets
    const colonyCount = Math.max(1, Math.ceil(count * 0.48));
    const frondSegs = Math.max(7, Math.floor(segments / 4));
    for (let c = 0; c < colonyCount; c++) {
      // Cluster into 3-4 organic drifting patches rather than a robotic spiral
      const patchIdx = c % 4;
      const patchAngle = patchIdx * 1.62 + 0.35;
      const patchDist = p.spread * (patchIdx === 0 ? 0.08 : 0.24);
      const localAngle = c * GOLDEN_ANGLE + random() * 0.5;
      const localR = Math.sqrt(((c / 4) + 0.4) / Math.max(1, colonyCount / 4)) * p.spread * 0.25;
      const cx = Math.cos(patchAngle) * patchDist + Math.cos(localAngle) * localR;
      const cz = Math.sin(patchAngle) * patchDist + Math.sin(localAngle) * localR;
      const cy = 0.001 + random() * p.height * 0.08;
      const motherRadius = p.leafSize * (0.48 + random() * 0.14);
      const rot = random() * TAU;

      // Plump convex mother frond
      add('leaf', pad(motherRadius, frondSegs, lod === 0 ? 2 : 1, 0, Math.max(0.25, p.curl * 1.4), true, botany?.variation ?? 0), point(cx, cy, cz), rot, point(1.12, 0.35, 0.84));

      // 1-2 budding daughter fronds nestled right against the mother frond's edge
      const daughters = lod === 2 ? 1 : c % 3 === 0 ? 2 : 1;
      for (let d = 0; d < daughters; d++) {
        const dAngle = rot + (d === 0 ? 0.55 : -0.95) + (random() - 0.5) * 0.3;
        const dRadius = motherRadius * (d === 0 ? 0.76 : 0.58);
        const offset = (motherRadius + dRadius) * 0.78;
        const dx = cx + Math.cos(dAngle) * offset;
        const dz = cz + Math.sin(dAngle) * offset;
        add('leaf', pad(dRadius, frondSegs, 1, 0, Math.max(0.2, p.curl * 1.2), true, botany?.variation ?? 0), point(dx, cy + 0.0003, dz), dAngle + 0.4, point(1.08, 0.32, 0.82));
      }

      // Single delicate gently S-curved fine rootlet under the colony
      if (lod < 2) {
        const rootLen = p.depth * (0.42 + random() * 0.48);
        const driftX = (random() - 0.5) * rootLen * 0.32;
        const driftZ = (random() - 0.5) * rootLen * 0.32;
        curvedTube(
          'root',
          point(cx, cy, cz),
          point(cx + driftX * 1.15, cy - rootLen * 0.52, cz + driftZ * 1.15),
          point(cx + driftX * 0.55, cy - rootLen, cz + driftZ * 0.55),
          p.leafSize * 0.016,
          p.leafSize * 0.006,
          lod === 0 ? 3 : 2,
        );
      }
    }
  } else if (species === 'cattail') {
    addSubmergedRhizome(p.spread * 0.28, p.leafSize * 0.28, -p.depth);

    // Dense natural basal clump of arching V-keeled sword leaves (2 leaves per count unit at LOD0/1)
    const bladesPerClump = lod === 2 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const a = i * GOLDEN_ANGLE + random() * 0.25;
      const r = Math.sqrt((i + 0.2) / count) * p.spread * 0.34;
      const base = point(Math.cos(a) * r, -p.depth, Math.sin(a) * r);

      for (let b = 0; b < bladesPerClump; b++) {
        const bladeAngle = a + (b === 0 ? 0 : 0.48 + random() * 0.4);
        const bladeHeight = (p.height * (0.64 + random() * 0.44) + p.depth) * (b === 0 ? 1 : 0.82);
        const lean = p.spread * (0.28 + random() * 0.34) * (0.55 + 0.65 * p.curl);
        const twist = (random() - 0.5) * 0.85;
        swordBlade(base, bladeAngle, bladeHeight, p.leafSize * (0.88 + random() * 0.28), lean, twist);
      }

      if (i % 3 === 0 && p.bloom > 0) {
        const stalkH = p.height * (0.84 + random() * 0.22);
        const leanX = Math.cos(a) * p.spread * 0.1;
        const leanZ = Math.sin(a) * p.spread * 0.1;
        const stalkTop = point(base.x + leanX, stalkH, base.z + leanZ);
        const stalkCtrl = point(base.x + leanX * 0.35, stalkH * 0.42 - p.depth * 0.2, base.z + leanZ * 0.35);
        curvedTube('stem', base, stalkCtrl, stalkTop, p.leafSize * 0.19, p.leafSize * 0.11);

        const spikeHeight = stalkH * 0.19 * p.bloom;
        const cigarRadius = p.flowerSize * 0.46;
        const capBodyLen = Math.max(cigarRadius * 0.6, spikeHeight - cigarRadius * 1.9);
        const stalkDir = stalkTop.clone().sub(stalkCtrl).normalize();
        const stalkQuat = new Three.Quaternion().setFromUnitVectors(UP_AXIS, stalkDir);

        // Rich velvety espresso-brown female cattail cigar aligned with the slight stalk lean
        const cigarCenter = stalkTop.clone().addScaledVector(stalkDir, -spikeHeight * 0.56);
        const cylSegs = Math.max(8, Math.floor(segments / 3));
        addOriented('rim', new Three.CylinderGeometry(cigarRadius * 0.96, cigarRadius, capBodyLen, cylSegs), cigarCenter, stalkQuat);
        addOriented('rim', new Three.SphereGeometry(cigarRadius * 0.96, cylSegs, lod === 0 ? 6 : 4), cigarCenter.clone().addScaledVector(stalkDir, capBodyLen * 0.5), stalkQuat);
        addOriented('rim', new Three.SphereGeometry(cigarRadius, cylSegs, lod === 0 ? 6 : 4), cigarCenter.clone().addScaledVector(stalkDir, -capBodyLen * 0.5), stalkQuat);

        // Classic Typha bare gap + slender golden-tan upper male pollen spike
        const maleLen = spikeHeight * 0.42;
        const maleBase = stalkTop.clone().addScaledVector(stalkDir, cigarRadius * 0.45);
        tube('stem', stalkTop.clone().addScaledVector(stalkDir, -cigarRadius * 0.2), maleBase.clone().addScaledVector(stalkDir, maleLen * 0.9), p.leafSize * 0.065);
        addOriented('center', new Three.ConeGeometry(cigarRadius * 0.27, maleLen, Math.max(6, Math.floor(segments / 4))), maleBase.clone().addScaledVector(stalkDir, maleLen * 0.48), stalkQuat);

        if (!flowerFocus) flowerFocus = tuple(cigarCenter);
      }
    }
  } else {
    // Myriophyllum spicatum: lush, lightweight, current-swayed submerged feathery pine-like shoots (strictly below y = 0)
    addSubmergedRhizome(p.spread * 0.26, p.leafSize * 0.14, -p.depth);

    const maxTopY = -Math.max(0.025, p.depth * 0.08);
    const nodesPerStem = lod === 0 ? 12 : lod === 1 ? 7 : 4;
    const leavesPerWhorl = lod === 0 ? 5 : lod === 1 ? 4 : 3;
    const pinnaePairs = lod === 0 ? 3 : lod === 1 ? 2 : 0;

    for (let i = 0; i < count; i++) {
      const a = i * GOLDEN_ANGLE + random() * 0.3;
      const r = Math.sqrt((i + 0.15) / count) * p.spread * 0.34;
      const base = point(Math.cos(a) * r, -p.depth, Math.sin(a) * r);
      const stemHeight = Math.min(p.height * (0.76 + random() * 0.24), p.depth - Math.abs(maxTopY));
      const topY = Math.min(maxTopY, -p.depth + stemHeight);
      const driftAngle = a + 0.55;
      const ctrl = point(
        base.x + Math.cos(driftAngle) * p.spread * 0.16,
        (base.y + topY) * 0.5,
        base.z + Math.sin(driftAngle) * p.spread * 0.16,
      );
      const top = point(
        base.x + Math.cos(a) * p.spread * 0.14 + Math.cos(driftAngle) * p.spread * 0.08,
        topY,
        base.z + Math.sin(a) * p.spread * 0.14 + Math.sin(driftAngle) * p.spread * 0.08,
      );
      curvedTube('stem', base, ctrl, top, p.leafSize * 0.068, p.leafSize * 0.036, lod === 0 ? 5 : 3);

      for (let node = 1; node <= nodesPerStem; node++) {
        const t = 0.12 + (node / (nodesPerStem + 0.6)) * 0.86;
        const inv = 1 - t;
        const origin = point(
          inv * inv * base.x + 2 * inv * t * ctrl.x + t * t * top.x,
          Math.min(maxTopY - 0.004, inv * inv * base.y + 2 * inv * t * ctrl.y + t * t * top.y),
          inv * inv * base.z + 2 * inv * t * ctrl.z + t * t * top.z,
        );
        // Denser, fuller whorls toward the sunlit upper crown
        const whorlScale = 0.72 + 0.42 * Math.sin(t * Math.PI * 0.85);
        for (let leaf = 0; leaf < leavesPerWhorl; leaf++) {
          const dir = (TAU * leaf) / leavesPerWhorl + node * 0.52;
          const rachisLen = p.leafSize * 1.18 * whorlScale;
          const rachisRise = Math.min(rachisLen * 0.34, Math.max(0.002, (maxTopY - origin.y) * 0.75));
          // Lightweight 2-row feathery rachis ribbon (keeps LOD0 ~9k tris instead of 176k!)
          const rachisGeom = surface(lod === 0 ? 3 : 2, 1, (u, v) => {
            const w = (u - 0.5) * p.leafSize * 0.11 * (1 - v * 0.72);
            return point(w, rachisRise * v - rachisLen * 0.08 * v * v, rachisLen * v);
          });
          add('leaf', rachisGeom, origin, dir);

          for (let pin = 1; pin <= pinnaePairs; pin++) {
            const pt = pin / (pinnaePairs + 0.8);
            const pinOrigin = origin.clone().add(point(Math.sin(dir) * rachisLen * pt, rachisRise * pt, Math.cos(dir) * rachisLen * pt));
            const pinLen = p.leafSize * (0.48 - 0.08 * pt) * whorlScale;
            const pinW = p.leafSize * 0.065;
            const pinRise = Math.min(pinLen * 0.18, Math.max(0.001, (maxTopY - pinOrigin.y) * 0.6));
            const pinGeomLeft = surface(2, 1, (u, v) => point((u - 0.5) * pinW * (1 - v * 0.8), pinRise * v, pinLen * v));
            const pinGeomRight = surface(2, 1, (u, v) => point((u - 0.5) * pinW * (1 - v * 0.8), pinRise * v, pinLen * v));
            add('leaf', pinGeomLeft, pinOrigin, dir + 0.78);
            add('leaf', pinGeomRight, pinOrigin, dir - 0.78);
          }
        }
      }
    }
  }

  let triangles = 0;
  const textures = new Set<Three.Texture>();
  for (const [slot, batch] of batches) {
    const geometry = batch.build();
    if (!geometry) continue;
    const textureKind: AquaticTexture | undefined =
      slot === 'leaf'
        ? species === 'victoria'
          ? 'quilt'
          : species === 'lotus' || species === 'nymphaea'
            ? 'radial'
            : 'parallel'
        : slot === 'petal'
          ? 'petal'
          : slot === 'eye'
            ? 'eye'
            : undefined;
    const map = textureKind ? textureProvider?.(textureKind) : undefined;
    if (map) textures.add(map);
    const normal = botany && textureKind && lod < 2 && botany.surfaceRelief > 0 ? textureProvider?.(textureKind, 'normal') : undefined;
    if (normal) textures.add(normal);

    const isFloatingPad = slot === 'leaf' && (species === 'nymphaea' || species === 'victoria' || species === 'duckweed');
    const isWetLeaf = slot === 'leaf' && species !== 'lotus' && !isFloatingPad;
    const isVelvetCattail = slot === 'rim' && species === 'cattail';
    const linearColor = new Three.Color(colors[slot]).convertSRGBToLinear();
    const material = new Three.MeshStandardMaterial({
      color: linearColor,
      map: map ?? null,
      normalMap: normal ?? null,
      normalScale: new Three.Vector2(botany?.surfaceRelief ?? 0, botany?.surfaceRelief ?? 0),
      roughness: isVelvetCattail
        ? 0.94
        : slot === 'leaf'
          ? isFloatingPad
            ? Math.max(0.64, botany?.leafRoughness ?? 0.64)
            : botany?.leafRoughness ?? (isWetLeaf ? 0.50 : 0.74)
          : slot === 'petal' || slot === 'eye'
            ? 0.72
            : slot === 'root'
              ? 0.88
              : 0.7,
      envMapIntensity: isVelvetCattail ? 0.08 : isFloatingPad ? 0.09 : isWetLeaf ? 0.16 : 0.14,
      side: Three.DoubleSide,
      flatShading: lod === 2,
    });
    material.name = slot;
    const mesh = new Three.Mesh(geometry, material);
    mesh.name = slot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    triangles += geometry.getAttribute('position').count / 3;
  }

  const bounds = new Three.Box3().setFromObject(group);
  const metadata: AssetMetadata = {
    dimensions: tuple(bounds.getSize(point(0, 0, 0))),
    pivot: [0, 0, 0],
    bounds: { min: tuple(bounds.min), max: tuple(bounds.max) },
    connectors: [
      { id: 'waterline', type: 'surface', position: [0, 0, 0], rotation: [0, 0, 0], compatibleTags: ['water', 'pond'] },
      ...(habit === 'free-floating'
        ? []
        : [
            {
              id: 'substrate',
              type: 'surface' as const,
              position: [0, -p.depth, 0] as VectorTuple,
              rotation: [0, 0, 0] as VectorTuple,
              compatibleTags: ['sediment'],
            },
          ]),
    ],
    supportSurfaces: [],
    collisionBounds: [],
    materialSlots: group.children.map(child => child.name),
    lodLevels: [0, 1, 2],
    styleTags: ['aquatic', species, habit],
    exportSettings: { unitScale: 1 },
  };

  return {
    group,
    recipe,
    triangles,
    metadata,
    flowerFocus,
    setWind(_time: number, _strength: number, _direction: number) {
      /* Static V1; current animation is driven by pond uniforms. */
    },
    dispose() {
      for (const child of group.children) {
        if (child instanceof Three.Mesh) {
          child.geometry.dispose();
          (child.material as Three.Material).dispose();
        }
      }
      for (const texture of textures) texture.dispose();
    },
  };
}
