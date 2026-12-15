/**
 * Fast pure TypeScript headless 3D software rasterizer for Node.js.
 * Extracts triangles from any Three.js botanical `THREE.Group` (including procedural
 * `DataTexture` PBR albedo + alpha cutout maps, vertex colors, material colors, and smooth normals)
 * and renders orthographic or telephoto views directly into RGBA buffers:
 * - Lit or unlit Albedo + Alpha
 * - Optional World-Space Normal buffer (RGB = N * 0.5 + 0.5)
 * - Optional Linear Depth buffer (0 = back, 1 = front)
 * - Optional horizontal Y-slab clipping for 2.5D Sprite Stacking
 * - Optional smooth canopy wind sway for looping animated Game Sprites
 */

import * as THREE from 'three';

export interface RasterTextureSample {
  readonly data: Uint8Array | Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly wrapRepeat: boolean;
  readonly flipY: boolean;
}

export interface PreparedMeshPart {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array | null;
  readonly colors: Float32Array | null;
  readonly indices: Uint32Array;
  readonly baseR: number;
  readonly baseG: number;
  readonly baseB: number;
  readonly opacity: number;
  readonly alphaTest: number;
  readonly doubleSide: boolean;
  readonly texture: RasterTextureSample | null;
}

export interface PreparedRasterScene {
  readonly parts: readonly PreparedMeshPart[];
  readonly boundsMin: readonly [number, number, number];
  readonly boundsMax: readonly [number, number, number];
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly boundingSphereRadius: number;
  readonly triangleCount: number;
}

export interface RasterCameraSpec {
  readonly width: number;
  readonly height: number;
  /** Unit vector pointing FROM target TOWARD camera in world space. */
  readonly viewDirection: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  /** Half-extent in world units for orthographic projection (or reference framing for telephoto). */
  readonly orthoHalfExtent: number;
  readonly projection?: 'orthographic' | 'telephoto';
  readonly fovDeg?: number;
  /** Optional world-space Y slab clip [minY, maxY] for Sprite Stacking slices. */
  readonly clipYRange?: readonly [number, number];
  /** Optional canopy wind sway (radians) applied smoothly proportional to height above ground. */
  readonly windSway?: { readonly swayXRad: number; readonly swayZRad: number };
  /** Whether to apply studio sun + hemisphere lighting to albedo output (default true). */
  readonly litAlbedo?: boolean;
  /** Render world normal map buffer in addition to albedo. */
  readonly renderNormals?: boolean;
  /** Render linear depth buffer in addition to albedo. */
  readonly renderDepth?: boolean;
  /** Force double-sided rendering (useful for sprite-stacking cross sections). */
  readonly forceDoubleSide?: boolean;
}

export interface RasterFrameOutput {
  readonly width: number;
  readonly height: number;
  readonly albedo: Uint8ClampedArray;
  readonly normal?: Uint8ClampedArray;
  readonly depth?: Uint8ClampedArray;
}

function linearToSrgbByte(linear: number): number {
  const c = Math.max(0, Math.min(1, linear));
  const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(srgb * 255)));
}

function extractTextureSample(map: THREE.Texture | null | undefined): RasterTextureSample | null {
  if (!map) return null;
  const img = map.image as { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number } | undefined;
  if (!img || !img.data || !img.width || !img.height) return null;
  if (img.data.length < img.width * img.height * 4) return null;
  return {
    data: img.data,
    width: img.width,
    height: img.height,
    wrapRepeat: map.wrapS === THREE.RepeatWrapping || map.wrapT === THREE.RepeatWrapping,
    flipY: map.flipY !== false,
  };
}

/**
 * Flattens a Three.js botanical hierarchy (including `Mesh` and `InstancedMesh`) into
 * world-space triangle arrays ready for fast multi-view software rasterization.
 */
export function prepareSceneForHeadlessRaster(group: THREE.Object3D): PreparedRasterScene {
  group.updateMatrixWorld(true);
  const parts: PreparedMeshPart[] = [];

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let totalTriangles = 0;

  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const instMatrix = new THREE.Matrix4();
  const combinedMatrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();

  group.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
    const geom = mesh.geometry as THREE.BufferGeometry;
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count < 3) return;

    const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const colAttr = geom.getAttribute('color') as THREE.BufferAttribute | undefined;
    const indexAttr = geom.getIndex();

    const matRaw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const mat = matRaw as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
    const color = mat && 'color' in mat && mat.color ? mat.color : new THREE.Color(0xffffff);
    const opacity = mat && typeof mat.opacity === 'number' ? mat.opacity : 1;
    const alphaTest = mat && typeof mat.alphaTest === 'number' ? mat.alphaTest : 0;
    const doubleSide = mat ? mat.side === THREE.DoubleSide : true;
    const map = mat && 'map' in mat ? mat.map : null;
    const texture = extractTextureSample(map);
    const useVertexColors = Boolean(mat?.vertexColors && colAttr);

    const isInstanced = (mesh as THREE.InstancedMesh).isInstancedMesh === true;
    const instanced = mesh as THREE.InstancedMesh;
    const instanceCount = isInstanced ? Math.max(0, instanced.count) : 1;
    if (instanceCount === 0) return;

    const vCount = posAttr.count;
    const srcIndexCount = indexAttr ? indexAttr.count : vCount;
    const triCountPerInst = Math.floor(srcIndexCount / 3);
    if (triCountPerInst <= 0) return;

    const totalVerts = vCount * instanceCount;
    const totalIndices = triCountPerInst * 3 * instanceCount;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = uvAttr ? new Float32Array(totalVerts * 2) : null;
    const colors = useVertexColors && colAttr ? new Float32Array(totalVerts * 3) : null;
    const indices = new Uint32Array(totalIndices);

    for (let inst = 0; inst < instanceCount; inst++) {
      if (isInstanced) {
        instanced.getMatrixAt(inst, instMatrix);
        combinedMatrix.multiplyMatrices(mesh.matrixWorld, instMatrix);
      } else {
        combinedMatrix.copy(mesh.matrixWorld);
      }
      normalMatrix.getNormalMatrix(combinedMatrix);

      const vOffset = inst * vCount;
      for (let i = 0; i < vCount; i++) {
        tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(combinedMatrix);
        const o3 = (vOffset + i) * 3;
        positions[o3] = tmpPos.x;
        positions[o3 + 1] = tmpPos.y;
        positions[o3 + 2] = tmpPos.z;

        if (tmpPos.x < minX) minX = tmpPos.x;
        if (tmpPos.y < minY) minY = tmpPos.y;
        if (tmpPos.z < minZ) minZ = tmpPos.z;
        if (tmpPos.x > maxX) maxX = tmpPos.x;
        if (tmpPos.y > maxY) maxY = tmpPos.y;
        if (tmpPos.z > maxZ) maxZ = tmpPos.z;

        if (normAttr) {
          tmpNorm.fromBufferAttribute(normAttr, i).applyMatrix3(normalMatrix).normalize();
          normals[o3] = tmpNorm.x;
          normals[o3 + 1] = tmpNorm.y;
          normals[o3 + 2] = tmpNorm.z;
        } else {
          normals[o3] = 0;
          normals[o3 + 1] = 1;
          normals[o3 + 2] = 0;
        }

        if (uvs && uvAttr) {
          const o2 = (vOffset + i) * 2;
          uvs[o2] = uvAttr.getX(i);
          uvs[o2 + 1] = uvAttr.getY(i);
        }

        if (colors && colAttr) {
          colors[o3] = colAttr.getX(i);
          colors[o3 + 1] = colAttr.getY(i);
          colors[o3 + 2] = colAttr.getZ(i);
        }
      }

      const iOffset = inst * triCountPerInst * 3;
      if (indexAttr) {
        for (let k = 0; k < triCountPerInst * 3; k++) {
          indices[iOffset + k] = indexAttr.getX(k) + vOffset;
        }
      } else {
        for (let k = 0; k < triCountPerInst * 3; k++) {
          indices[iOffset + k] = k + vOffset;
        }
      }
    }

    totalTriangles += triCountPerInst * instanceCount;
    parts.push({
      positions,
      normals,
      uvs,
      colors,
      indices,
      baseR: color.r,
      baseG: color.g,
      baseB: color.b,
      opacity,
      alphaTest,
      doubleSide,
      texture,
    });
  });

  if (!Number.isFinite(minX)) {
    minX = -0.5;
    minY = 0;
    minZ = -0.5;
    maxX = 0.5;
    maxY = 1;
    maxZ = 0.5;
  }

  const sizeX = Math.max(0.05, maxX - minX);
  const sizeY = Math.max(0.05, maxY - minY);
  const sizeZ = Math.max(0.05, maxZ - minZ);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const boundingSphereRadius = Math.max(0.1, Math.hypot(sizeX, sizeY, sizeZ) * 0.5);

  return {
    parts,
    boundsMin: [minX, minY, minZ],
    boundsMax: [maxX, maxY, maxZ],
    center: [cx, cy, cz],
    size: [sizeX, sizeY, sizeZ],
    boundingSphereRadius,
    triangleCount: totalTriangles,
  };
}

function buildCameraBasis(dir: readonly [number, number, number]): {
  readonly right: readonly [number, number, number];
  readonly up: readonly [number, number, number];
  readonly forward: readonly [number, number, number];
} {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const fx = dir[0] / len;
  const fy = dir[1] / len;
  const fz = dir[2] / len;

  // Choose stable reference up vector even at exact zenith (90 deg top-down)
  const useZUp = Math.abs(fy) > 0.985;
  const refX = 0;
  const refY = useZUp ? 0 : 1;
  const refZ = useZUp ? (fy >= 0 ? -1 : 1) : 0;

  // right = normalize(refUp × forward)
  let rx = refY * fz - refZ * fy;
  let ry = refZ * fx - refX * fz;
  let rz = refX * fy - refY * fx;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  // up = forward × right
  const ux = fy * rz - fz * ry;
  const uy = fz * rx - fx * rz;
  const uz = fx * ry - fy * rx;

  return {
    right: [rx, ry, rz],
    up: [ux, uy, uz],
    forward: [fx, fy, fz],
  };
}

/**
 * Renders a prepared botanical scene into crisp RGBA buffers (Albedo + optional World Normal & Linear Depth).
 */
export function rasterizePreparedScene(
  scene: PreparedRasterScene,
  cam: RasterCameraSpec,
): RasterFrameOutput {
  const width = Math.max(8, Math.round(cam.width));
  const height = Math.max(8, Math.round(cam.height));
  const totalPixels = width * height;

  const albedo = new Uint8ClampedArray(totalPixels * 4);
  const normalBuf = cam.renderNormals ? new Uint8ClampedArray(totalPixels * 4) : undefined;
  const depthBuf = cam.renderDepth ? new Uint8ClampedArray(totalPixels * 4) : undefined;

  if (normalBuf) {
    // Neutral flat normal background (alpha = 0)
    for (let i = 0; i < totalPixels; i++) {
      normalBuf[i * 4] = 128;
      normalBuf[i * 4 + 1] = 128;
      normalBuf[i * 4 + 2] = 255;
      normalBuf[i * 4 + 3] = 0;
    }
  }

  // Z-buffer stores camera-space Z (larger Z = closer to camera along `forward`)
  const zBuffer = new Float32Array(totalPixels);
  zBuffer.fill(-1e9);

  const basis = buildCameraBasis(cam.viewDirection);
  const [rx, ry, rz] = basis.right;
  const [ux, uy, uz] = basis.up;
  const [fx, fy, fz] = basis.forward;
  const [tx, ty, tz] = cam.target;

  const halfExtent = Math.max(0.05, cam.orthoHalfExtent);
  const aspect = width / height;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const isTelephoto = cam.projection === 'telephoto' && (cam.fovDeg ?? 0) > 1;
  const fovRad = ((cam.fovDeg ?? 24) * Math.PI) / 180;
  const camDist = isTelephoto ? halfExtent / Math.tan(fovRad * 0.5) : halfExtent * 3.5;

  const clipMinY = cam.clipYRange ? cam.clipYRange[0] : -Infinity;
  const clipMaxY = cam.clipYRange ? cam.clipYRange[1] : Infinity;
  const hasClipY = Boolean(cam.clipYRange);

  const swayX = cam.windSway?.swayXRad ?? 0;
  const swayZ = cam.windSway?.swayZRad ?? 0;
  const hasWind = Math.abs(swayX) > 1e-5 || Math.abs(swayZ) > 1e-5;
  const minSceneY = scene.boundsMin[1];
  const invSceneH = 1 / Math.max(0.15, scene.size[1]);

  const lit = cam.litAlbedo !== false;
  // Crisp studio three-point lighting in world space (sun upper-right-front + sky/ground hemisphere + warm rim)
  const sunLen = Math.hypot(0.55, 0.78, 0.45);
  const sunX = 0.55 / sunLen;
  const sunY = 0.78 / sunLen;
  const sunZ = 0.45 / sunLen;

  const depthSpan = Math.max(0.2, scene.boundingSphereRadius * 2.2);
  const depthMinZ = -depthSpan * 0.5;
  const invDepthSpan = 1 / depthSpan;

  for (const part of scene.parts) {
    const {
      positions,
      normals,
      uvs,
      colors,
      indices,
      baseR,
      baseG,
      baseB,
      opacity,
      alphaTest,
      doubleSide,
      texture,
    } = part;

    const effectiveDoubleSide = cam.forceDoubleSide === true || doubleSide;
    const alphaCutoff = Math.max(0.12, alphaTest > 0 ? alphaTest : 0.3);
    const texData = texture?.data ?? null;
    const texW = texture?.width ?? 0;
    const texH = texture?.height ?? 0;
    const texWrap = texture?.wrapRepeat ?? false;
    const texFlipY = texture?.flipY ?? true;

    for (let t = 0; t < indices.length; t += 3) {
      const i0 = indices[t]!;
      const i1 = indices[t + 1]!;
      const i2 = indices[t + 2]!;

      const p0 = i0 * 3;
      const p1 = i1 * 3;
      const p2 = i2 * 3;

      let wx0 = positions[p0]!;
      let wy0 = positions[p0 + 1]!;
      let wz0 = positions[p0 + 2]!;

      let wx1 = positions[p1]!;
      let wy1 = positions[p1 + 1]!;
      let wz1 = positions[p1 + 2]!;

      let wx2 = positions[p2]!;
      let wy2 = positions[p2 + 1]!;
      let wz2 = positions[p2 + 2]!;

      if (hasWind) {
        const h0 = Math.max(0, (wy0 - minSceneY) * invSceneH);
        const h1 = Math.max(0, (wy1 - minSceneY) * invSceneH);
        const h2 = Math.max(0, (wy2 - minSceneY) * invSceneH);
        const b0 = h0 * h0 * scene.size[1] * 0.45;
        const b1 = h1 * h1 * scene.size[1] * 0.45;
        const b2 = h2 * h2 * scene.size[1] * 0.45;
        wx0 += swayZ * b0;
        wz0 += swayX * b0;
        wx1 += swayZ * b1;
        wz1 += swayX * b1;
        wx2 += swayZ * b2;
        wz2 += swayX * b2;
      }

      // Fast vertical slab rejection for Sprite Stacking
      if (hasClipY) {
        const triMaxY = Math.max(wy0, wy1, wy2);
        const triMinY = Math.min(wy0, wy1, wy2);
        if (triMaxY < clipMinY || triMinY > clipMaxY) continue;
      }

      // Camera-space coordinates relative to target
      const dx0 = wx0 - tx;
      const dy0 = wy0 - ty;
      const dz0 = wz0 - tz;
      const cx0 = dx0 * rx + dy0 * ry + dz0 * rz;
      const cy0 = dx0 * ux + dy0 * uy + dz0 * uz;
      const cz0 = dx0 * fx + dy0 * fy + dz0 * fz;

      const dx1 = wx1 - tx;
      const dy1 = wy1 - ty;
      const dz1 = wz1 - tz;
      const cx1 = dx1 * rx + dy1 * ry + dz1 * rz;
      const cy1 = dx1 * ux + dy1 * uy + dz1 * uz;
      const cz1 = dx1 * fx + dy1 * fy + dz1 * fz;

      const dx2 = wx2 - tx;
      const dy2 = wy2 - ty;
      const dz2 = wz2 - tz;
      const cx2 = dx2 * rx + dy2 * ry + dz2 * rz;
      const cy2 = dx2 * ux + dy2 * uy + dz2 * uz;
      const cz2 = dx2 * fx + dy2 * fy + dz2 * fz;

      let sx0: number;
      let sy0: number;
      let sx1: number;
      let sy1: number;
      let sx2: number;
      let sy2: number;

      if (isTelephoto) {
        const d0 = camDist - cz0;
        const d1 = camDist - cz1;
        const d2 = camDist - cz2;
        if (d0 <= 0.05 || d1 <= 0.05 || d2 <= 0.05) continue;
        const fScale = camDist / halfExtent;
        sx0 = halfW + (cx0 * fScale / (d0 * aspect)) * halfW;
        sy0 = halfH - (cy0 * fScale / d0) * halfH;
        sx1 = halfW + (cx1 * fScale / (d1 * aspect)) * halfW;
        sy1 = halfH - (cy1 * fScale / d1) * halfH;
        sx2 = halfW + (cx2 * fScale / (d2 * aspect)) * halfW;
        sy2 = halfH - (cy2 * fScale / d2) * halfH;
      } else {
        const invExtX = 1 / (halfExtent * aspect);
        const invExtY = 1 / halfExtent;
        sx0 = halfW + cx0 * invExtX * halfW;
        sy0 = halfH - cy0 * invExtY * halfH;
        sx1 = halfW + cx1 * invExtX * halfW;
        sy1 = halfH - cy1 * invExtY * halfH;
        sx2 = halfW + cx2 * invExtX * halfW;
        sy2 = halfH - cy2 * invExtY * halfH;
      }

      // Screen-space signed area (2x triangle area)
      const area = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
      if (Math.abs(area) < 1e-4) continue;
      if (!effectiveDoubleSide && area > 0) continue; // screen Y points down: CCW in 3D yields negative area

      const minPx = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)));
      const maxPx = Math.min(width - 1, Math.ceil(Math.max(sx0, sx1, sx2)));
      const minPy = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)));
      const maxPy = Math.min(height - 1, Math.ceil(Math.max(sy0, sy1, sy2)));
      if (minPx > maxPx || minPy > maxPy) continue;

      const invArea = 1 / area;

      const nx0 = normals[p0]!;
      const ny0 = normals[p0 + 1]!;
      const nz0 = normals[p0 + 2]!;
      const nx1 = normals[p1]!;
      const ny1 = normals[p1 + 1]!;
      const nz1 = normals[p1 + 2]!;
      const nx2 = normals[p2]!;
      const ny2 = normals[p2 + 1]!;
      const nz2 = normals[p2 + 2]!;

      const u0 = uvs ? uvs[i0 * 2]! : 0;
      const v0 = uvs ? uvs[i0 * 2 + 1]! : 0;
      const u1 = uvs ? uvs[i1 * 2]! : 0;
      const v1 = uvs ? uvs[i1 * 2 + 1]! : 0;
      const u2 = uvs ? uvs[i2 * 2]! : 0;
      const v2 = uvs ? uvs[i2 * 2 + 1]! : 0;

      const r0 = colors ? colors[p0]! : 1;
      const g0 = colors ? colors[p0 + 1]! : 1;
      const b0 = colors ? colors[p0 + 2]! : 1;
      const r1 = colors ? colors[p1]! : 1;
      const g1 = colors ? colors[p1 + 1]! : 1;
      const b1 = colors ? colors[p1 + 2]! : 1;
      const r2 = colors ? colors[p2]! : 1;
      const g2 = colors ? colors[p2 + 1]! : 1;
      const b2 = colors ? colors[p2 + 2]! : 1;

      const flipBackfaceNormal = area > 0 ? -1 : 1;

      for (let py = minPy; py <= maxPy; py++) {
        const y = py + 0.5;
        const rowOffset = py * width;
        for (let px = minPx; px <= maxPx; px++) {
          const x = px + 0.5;

          const w0 = ((sx1 - x) * (sy2 - y) - (sx2 - x) * (sy1 - y)) * invArea;
          if (w0 < -1e-4) continue;
          const w1 = ((sx2 - x) * (sy0 - y) - (sx0 - x) * (sy2 - y)) * invArea;
          if (w1 < -1e-4) continue;
          const w2 = 1 - w0 - w1;
          if (w2 < -1e-4) continue;

          if (hasClipY) {
            const worldY = w0 * wy0 + w1 * wy1 + w2 * wy2;
            if (worldY < clipMinY || worldY > clipMaxY) continue;
          }

          const z = w0 * cz0 + w1 * cz1 + w2 * cz2;
          const pixelIdx = rowOffset + px;
          if (z <= zBuffer[pixelIdx]!) continue;

          // Sample texture (if present) and test alpha cutout
          let tr = 1;
          let tg = 1;
          let tb = 1;
          let ta = opacity;

          if (texData) {
            let u = w0 * u0 + w1 * u1 + w2 * u2;
            let v = w0 * v0 + w1 * v1 + w2 * v2;
            if (texWrap) {
              u = ((u % 1) + 1) % 1;
              v = ((v % 1) + 1) % 1;
            } else {
              u = Math.max(0, Math.min(0.9999, u));
              v = Math.max(0, Math.min(0.9999, v));
            }
            const txCoord = Math.min(texW - 1, Math.floor(u * texW));
            const tyCoord = Math.min(texH - 1, Math.floor((texFlipY ? 1 - v : v) * texH));
            const tOff = (tyCoord * texW + txCoord) * 4;
            ta *= texData[tOff + 3]! / 255;
            if (ta < alphaCutoff) continue;
            // DataTexture albedo is authored in sRGB bytes — convert approximate linear for shading
            const sr = texData[tOff]! / 255;
            const sg = texData[tOff + 1]! / 255;
            const sb = texData[tOff + 2]! / 255;
            tr = sr * sr;
            tg = sg * sg;
            tb = sb * sb;
          } else if (ta < alphaCutoff) {
            continue;
          }

          zBuffer[pixelIdx] = z;

          let nx = (w0 * nx0 + w1 * nx1 + w2 * nx2) * flipBackfaceNormal;
          let ny = (w0 * ny0 + w1 * ny1 + w2 * ny2) * flipBackfaceNormal;
          let nz = (w0 * nz0 + w1 * nz1 + w2 * nz2) * flipBackfaceNormal;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          let cr = baseR * tr * (w0 * r0 + w1 * r1 + w2 * r2);
          let cg = baseG * tg * (w0 * g0 + w1 * g1 + w2 * g2);
          let cb = baseB * tb * (w0 * b0 + w1 * b1 + w2 * b2);

          if (lit) {
            const ndl = Math.max(0, nx * sunX + ny * sunY + nz * sunZ);
            const hemi = 0.5 + 0.5 * ny;
            const rim = Math.pow(1 - Math.abs(nx * fx + ny * fy + nz * fz), 2.2) * 0.14;
            const lightR = 0.34 + hemi * 0.24 + ndl * 0.78 + rim * 0.45;
            const lightG = 0.36 + hemi * 0.26 + ndl * 0.75 + rim * 0.48;
            const lightB = 0.39 + hemi * 0.30 + ndl * 0.66 + rim * 0.52;
            cr *= lightR;
            cg *= lightG;
            cb *= lightB;
          }

          const outOff = pixelIdx * 4;
          albedo[outOff] = linearToSrgbByte(cr);
          albedo[outOff + 1] = linearToSrgbByte(cg);
          albedo[outOff + 2] = linearToSrgbByte(cb);
          albedo[outOff + 3] = Math.min(255, Math.round(ta * 255));

          if (normalBuf) {
            normalBuf[outOff] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
            normalBuf[outOff + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
            normalBuf[outOff + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
            normalBuf[outOff + 3] = 255;
          }

          if (depthBuf) {
            const dNorm = Math.max(0, Math.min(1, (z - depthMinZ) * invDepthSpan));
            const dByte = Math.round(dNorm * 255);
            depthBuf[outOff] = dByte;
            depthBuf[outOff + 1] = dByte;
            depthBuf[outOff + 2] = dByte;
            depthBuf[outOff + 3] = 255;
          }
        }
      }
    }
  }

  return {
    width,
    height,
    albedo,
    ...(normalBuf ? { normal: normalBuf } : {}),
    ...(depthBuf ? { depth: depthBuf } : {}),
  };
}

/**
 * Dilates RGB colors into adjacent transparent pixels so mipmapping and bilinear
 * filtering in Godot/Unity/Three.js never bleed dark fringes around foliage edges.
 */
export function applyAlphaBleedRgba(rgba: Uint8ClampedArray, width: number, height: number, iterations = 4): void {
  const passes = Math.max(0, Math.min(12, Math.round(iterations)));
  if (passes === 0) return;
  const total = width * height;
  const filled = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    filled[i] = rgba[i * 4 + 3]! >= 16 ? 1 : 0;
  }

  const nextFilled = new Uint8Array(filled);
  const copy = new Uint8ClampedArray(rgba);

  for (let pass = 0; pass < passes; pass++) {
    copy.set(rgba);
    nextFilled.set(filled);
    let changed = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx] === 1) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (filled[nIdx] === 1) {
              const o = nIdx * 4;
              sr += copy[o]!;
              sg += copy[o + 1]!;
              sb += copy[o + 2]!;
              count += 1;
            }
          }
        }
        if (count > 0) {
          const o = idx * 4;
          rgba[o] = Math.round(sr / count);
          rgba[o + 1] = Math.round(sg / count);
          rgba[o + 2] = Math.round(sb / count);
          nextFilled[idx] = 1;
          changed = true;
        }
      }
    }

    filled.set(nextFilled);
    if (!changed) break;
  }
}

/**
 * Blits a rectangular RGBA frame into a larger RGBA spritesheet at (dstX, dstY).
 */
export function blitRgbaRegion(
  target: Uint8ClampedArray,
  targetWidth: number,
  source: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  dstX: number,
  dstY: number,
): void {
  for (let y = 0; y < sourceHeight; y++) {
    const srcStart = y * sourceWidth * 4;
    const dstStart = ((dstY + y) * targetWidth + dstX) * 4;
    target.set(source.subarray(srcStart, srcStart + sourceWidth * 4), dstStart);
  }
}
