import type { ImpostorBakeConfig, ImpostorProjectionMode } from '../../model/assets/impostor';

export type Vec3Tuple = readonly [number, number, number];

export interface ImpostorViewFrameSpec {
  index: number;
  col: number;
  row: number;
  direction: Vec3Tuple;
  azimuthDeg: number;
  elevationDeg: number;
  uvOffset: readonly [number, number];
  uvScale: readonly [number, number];
}

export interface ImpostorBlendSample {
  col: number;
  row: number;
  weight: number;
}

export interface ImpostorAtlasManifest {
  schema: 'flora-gen-impostor';
  schemaVersion: 1;
  assetName: string;
  mode: ImpostorProjectionMode;
  gridCols: number;
  gridRows: number;
  frameCount: number;
  frameResolution: number;
  atlasWidth: number;
  atlasHeight: number;
  elevationDeg: number;
  boundingSphereRadius: number;
  worldCenterY: number;
  worldDimensions: Vec3Tuple;
  pivotNormalized: readonly [number, number];
  pixelArtMode: boolean;
  depthParallaxStrength: number;
  channels: {
    albedo: string;
    normal: string;
    depth: string;
  };
  frames: readonly ImpostorViewFrameSpec[];
}

function normalizeVec3(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z);
  if (length < 1e-8) return [0, 1, 0];
  return [x / length, y / length, z / length];
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/**
 * Maps an upper-hemisphere octahedral grid coordinate (u, v in [0, 1]) to a unit view direction (Y-up).
 * Uses the standard Ryan Brucks / ShaderBits hemisphere octahedral parameterization:
 * center (0.5, 0.5) = straight up (+Y); edges = horizon (y = 0).
 */
export function octahedralHemiUvToDirection(u: number, v: number): [number, number, number] {
  const ox = u * 2 - 1;
  const oz = v * 2 - 1;
  const x = (ox + oz) * 0.5;
  const z = (oz - ox) * 0.5;
  const y = Math.max(0, 1 - Math.abs(x) - Math.abs(z));
  return normalizeVec3(x, y, z);
}

/**
 * Inverse of octahedralHemiUvToDirection: maps any unit vector (clamped to y >= 0) to UV in [0, 1]^2.
 */
export function directionToOctahedralHemiUv(dir: Vec3Tuple): [number, number] {
  const [nx, nyRaw, nz] = normalizeVec3(dir[0], Math.max(0, dir[1]), dir[2]);
  const l1 = Math.abs(nx) + Math.abs(nyRaw) + Math.abs(nz);
  const px = l1 > 1e-8 ? nx / l1 : 0;
  const pz = l1 > 1e-8 ? nz / l1 : 0;
  const ox = px - pz;
  const oz = px + pz;
  return [
    Math.max(0, Math.min(1, ox * 0.5 + 0.5)),
    Math.max(0, Math.min(1, oz * 0.5 + 0.5)),
  ];
}

/**
 * Maps a full-sphere octahedral coordinate (u, v in [0, 1]) to a unit direction vector (Y-up).
 */
export function octahedralFullUvToDirection(u: number, v: number): [number, number, number] {
  let x = u * 2 - 1;
  let z = v * 2 - 1;
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) {
    const oldX = x;
    const oldZ = z;
    x = (1 - Math.abs(oldZ)) * (oldX >= 0 ? 1 : -1);
    z = (1 - Math.abs(oldX)) * (oldZ >= 0 ? 1 : -1);
  }
  return normalizeVec3(x, y, z);
}

/**
 * Inverse of octahedralFullUvToDirection: maps any unit direction to UV in [0, 1]^2.
 */
export function directionToOctahedralFullUv(dir: Vec3Tuple): [number, number] {
  const [nx, ny, nz] = normalizeVec3(dir[0], dir[1], dir[2]);
  const l1 = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
  let ox = l1 > 1e-8 ? nx / l1 : 0;
  let oz = l1 > 1e-8 ? nz / l1 : 0;
  if (ny < 0) {
    const oldX = ox;
    const oldZ = oz;
    ox = (1 - Math.abs(oldZ)) * (oldX >= 0 ? 1 : -1);
    oz = (1 - Math.abs(oldX)) * (oldZ >= 0 ? 1 : -1);
  }
  return [
    Math.max(0, Math.min(1, ox * 0.5 + 0.5)),
    Math.max(0, Math.min(1, oz * 0.5 + 0.5)),
  ];
}

/**
 * Builds the ordered list of camera directions and atlas UV frames for any impostor layout.
 */
export function buildImpostorFrameLayout(config: ImpostorBakeConfig): ImpostorViewFrameSpec[] {
  const cols = Math.max(1, Math.round(config.gridCols));
  const rows = Math.max(1, Math.round(config.gridRows));
  const totalFrames = cols * rows;
  const frames: ImpostorViewFrameSpec[] = [];
  const uvScale: [number, number] = [round4(1 / cols), round4(1 / rows)];

  if (config.mode === 'turntable-25d') {
    const elevRad = (config.elevationDeg * Math.PI) / 180;
    const cosE = Math.cos(elevRad);
    const sinE = Math.sin(elevRad);
    for (let index = 0; index < totalFrames; index++) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const azimuthRad = (index / totalFrames) * Math.PI * 2;
      // Frame 0 faces +Z (front camera), rotating clockwise in azimuth around +Y
      const dir: [number, number, number] = normalizeVec3(
        Math.sin(azimuthRad) * cosE,
        sinE,
        Math.cos(azimuthRad) * cosE,
      );
      frames.push({
        index,
        col,
        row,
        direction: [round4(dir[0]), round4(dir[1]), round4(dir[2])],
        azimuthDeg: round4((index / totalFrames) * 360),
        elevationDeg: round4(config.elevationDeg),
        uvOffset: [round4(col / cols), round4(row / rows)],
        uvScale,
      });
    }
    return frames;
  }

  for (let row = 0; row < rows; row++) {
    const v = rows > 1 ? row / (rows - 1) : 0.5;
    for (let col = 0; col < cols; col++) {
      const u = cols > 1 ? col / (cols - 1) : 0.5;
      const dir =
        config.mode === 'octahedral-full'
          ? octahedralFullUvToDirection(u, v)
          : octahedralHemiUvToDirection(u, v);
      const elevDeg = (Math.asin(Math.max(-1, Math.min(1, dir[1]))) * 180) / Math.PI;
      const azDeg = ((Math.atan2(dir[0], dir[2]) * 180) / Math.PI + 360) % 360;
      frames.push({
        index: row * cols + col,
        col,
        row,
        direction: [round4(dir[0]), round4(dir[1]), round4(dir[2])],
        azimuthDeg: round4(azDeg),
        elevationDeg: round4(elevDeg),
        uvOffset: [round4(col / cols), round4(row / rows)],
        uvScale,
      });
    }
  }

  return frames;
}

/**
 * Computes barycentric 3-cell blend weights for smooth octahedral interpolation (sum of weights === 1).
 */
export function computeOctahedralBlendWeights(
  direction: Vec3Tuple,
  gridSize: number,
  mode: 'octahedral-hemi' | 'octahedral-full',
): [ImpostorBlendSample, ImpostorBlendSample, ImpostorBlendSample] {
  const maxIndex = Math.max(1, Math.round(gridSize) - 1);
  const [u, v] =
    mode === 'octahedral-full'
      ? directionToOctahedralFullUv(direction)
      : directionToOctahedralHemiUv(direction);

  const gx = u * maxIndex;
  const gy = v * maxIndex;
  const x0 = Math.min(maxIndex - 1, Math.max(0, Math.floor(gx)));
  const y0 = Math.min(maxIndex - 1, Math.max(0, Math.floor(gy)));
  const fx = Math.max(0, Math.min(1, gx - x0));
  const fy = Math.max(0, Math.min(1, gy - y0));

  if (fx >= fy) {
    // Lower-right triangle: (x0, y0), (x0+1, y0), (x0+1, y0+1)
    return [
      { col: x0, row: y0, weight: 1 - fx },
      { col: x0 + 1, row: y0, weight: fx - fy },
      { col: x0 + 1, row: y0 + 1, weight: fy },
    ];
  }

  // Upper-left triangle: (x0, y0), (x0, y0+1), (x0+1, y0+1)
  return [
    { col: x0, row: y0, weight: 1 - fy },
    { col: x0, row: y0 + 1, weight: fy - fx },
    { col: x0 + 1, row: y0 + 1, weight: fx },
  ];
}

/**
 * Computes the orthonormal camera tangent basis (right, up) used when baking a frame from `direction`.
 * Matches Three.js `lookAt(0,0,0)` with world +Y up (and pole fallback at |y| > 0.996).
 */
export function computeFrameCameraBasis(direction: Vec3Tuple): {
  dir: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
} {
  const dir = normalizeVec3(direction[0], direction[1], direction[2]);
  const refUp: [number, number, number] = Math.abs(dir[1]) > 0.996 ? [0, 0, dir[1] > 0 ? -1 : 1] : [0, 1, 0];
  // right = normalize(cross(refUp, dir))
  const rx = refUp[1] * dir[2] - refUp[2] * dir[1];
  const ry = refUp[2] * dir[0] - refUp[0] * dir[2];
  const rz = refUp[0] * dir[1] - refUp[1] * dir[0];
  const right = normalizeVec3(rx, ry, rz);
  // up = cross(dir, right)
  const ux = dir[1] * right[2] - dir[2] * right[1];
  const uy = dir[2] * right[0] - dir[0] * right[2];
  const uz = dir[0] * right[1] - dir[1] * right[0];
  const up = normalizeVec3(ux, uy, uz);
  return { dir, right, up };
}

/**
 * Quantizes any world camera direction into the nearest 2.5D turntable spritesheet frame index.
 */
export function selectTurntableFrameIndex(direction: Vec3Tuple, frameCount: number): number {
  const count = Math.max(1, Math.round(frameCount));
  const azimuth = Math.atan2(direction[0], direction[2]);
  const normalized = ((azimuth / (Math.PI * 2)) % 1 + 1) % 1;
  return Math.round(normalized * count) % count;
}

/**
 * Computes smooth dual-frame blend weights between the two bracketing turntable directions
 * so 2.5D spritesheets turn seamlessly without visible angular snapping delays.
 */
export function computeTurntableBlendWeights(
  direction: Vec3Tuple,
  gridCols: number,
  gridRows: number,
  smoothBlend: boolean,
): [ImpostorBlendSample, ImpostorBlendSample] {
  const cols = Math.max(1, Math.round(gridCols));
  const rows = Math.max(1, Math.round(gridRows));
  const count = cols * rows;
  const azimuth = Math.atan2(direction[0], direction[2]);
  const normalized = ((azimuth / (Math.PI * 2)) % 1 + 1) % 1;

  if (!smoothBlend || count <= 1) {
    const idx = Math.round(normalized * count) % count;
    return [
      { col: idx % cols, row: Math.floor(idx / cols), weight: 1 },
      { col: idx % cols, row: Math.floor(idx / cols), weight: 0 },
    ];
  }

  const exact = normalized * count;
  const idx0 = Math.floor(exact) % count;
  const idx1 = (idx0 + 1) % count;
  const frac = exact - Math.floor(exact);
  // Subtle smoothstep eases the midpoint transition without lingering on one side
  const w1 = frac * frac * (3 - 2 * frac);
  const w0 = 1 - w1;
  return [
    { col: idx0 % cols, row: Math.floor(idx0 / cols), weight: w0 },
    { col: idx1 % cols, row: Math.floor(idx1 / cols), weight: w1 },
  ];
}

export function buildImpostorManifest(params: {
  assetName: string;
  config: ImpostorBakeConfig;
  boundingSphereRadius: number;
  worldCenterY: number;
  worldDimensions: Vec3Tuple;
}): ImpostorAtlasManifest {
  const frames = buildImpostorFrameLayout(params.config);
  const cols = Math.max(1, Math.round(params.config.gridCols));
  const rows = Math.max(1, Math.round(params.config.gridRows));
  const frameRes = Math.max(32, Math.round(params.config.frameResolution));

  return {
    schema: 'flora-gen-impostor',
    schemaVersion: 1,
    assetName: params.assetName,
    mode: params.config.mode,
    gridCols: cols,
    gridRows: rows,
    frameCount: frames.length,
    frameResolution: frameRes,
    atlasWidth: cols * frameRes,
    atlasHeight: rows * frameRes,
    elevationDeg: round4(params.config.elevationDeg),
    boundingSphereRadius: round4(params.boundingSphereRadius),
    worldCenterY: round4(params.worldCenterY),
    worldDimensions: [
      round4(params.worldDimensions[0]),
      round4(params.worldDimensions[1]),
      round4(params.worldDimensions[2]),
    ],
    pivotNormalized: [0.5, 0],
    pixelArtMode: params.config.pixelArtMode,
    depthParallaxStrength: round4(params.config.depthParallaxStrength),
    channels: {
      albedo: `${params.assetName}-albedo.png`,
      normal: `${params.assetName}-normal.png`,
      depth: `${params.assetName}-depth.png`,
    },
    frames,
  };
}
