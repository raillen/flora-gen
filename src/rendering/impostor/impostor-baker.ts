import * as THREE from 'three';
import {
  buildImpostorFrameLayout,
  buildImpostorManifest,
  type ImpostorAtlasManifest,
} from '../../core/impostor/octahedral-math';
import { applyAlphaBleedAndOutline } from '../../core/photo3d/image-analysis';
import { clampImpostorConfig, type ImpostorBakeConfig } from '../../model/assets/impostor';

export interface BakedImpostorResult {
  config: ImpostorBakeConfig;
  manifest: ImpostorAtlasManifest;
  albedoCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  depthCanvas: HTMLCanvasElement;
  albedoTexture: THREE.CanvasTexture;
  normalTexture: THREE.CanvasTexture;
  depthTexture: THREE.CanvasTexture;
  bakeTimeMs: number;
  dispose(): void;
}

function createAlphaAwareNormalMaterial(sourceMat: THREE.Material): THREE.ShaderMaterial {
  const std = sourceMat as THREE.MeshStandardMaterial;
  const hasMap = Boolean(std.map);
  const hasAlphaMap = Boolean(std.alphaMap);
  const alphaCutoff = std.alphaTest > 0 ? std.alphaTest : 0.35;

  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: std.map ?? null },
      uAlphaMap: { value: std.alphaMap ?? null },
      uHasMap: { value: hasMap ? 1 : 0 },
      uHasAlphaMap: { value: hasAlphaMap ? 1 : 0 },
      uAlphaCutoff: { value: alphaCutoff },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uAlphaMap;
      uniform float uHasMap;
      uniform float uHasAlphaMap;
      uniform float uAlphaCutoff;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        float alpha = 1.0;
        if (uHasMap > 0.5) {
          alpha *= texture2D(uMap, vUv).a;
        }
        if (uHasAlphaMap > 0.5) {
          alpha *= texture2D(uAlphaMap, vUv).g;
        }
        if (alpha < uAlphaCutoff) discard;
        vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      }
    `,
    side: std.side ?? THREE.DoubleSide,
  });
}

function createAlphaAwareDepthMaterial(
  sourceMat: THREE.Material,
  nearDist: number,
  farDist: number,
): THREE.ShaderMaterial {
  const std = sourceMat as THREE.MeshStandardMaterial;
  const hasMap = Boolean(std.map);
  const hasAlphaMap = Boolean(std.alphaMap);
  const alphaCutoff = std.alphaTest > 0 ? std.alphaTest : 0.35;

  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: std.map ?? null },
      uAlphaMap: { value: std.alphaMap ?? null },
      uHasMap: { value: hasMap ? 1 : 0 },
      uHasAlphaMap: { value: hasAlphaMap ? 1 : 0 },
      uAlphaCutoff: { value: alphaCutoff },
      uNear: { value: nearDist },
      uFar: { value: farDist },
    },
    vertexShader: `
      varying float vViewZ;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -viewPos.z;
        gl_Position = projectionMatrix * viewPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uAlphaMap;
      uniform float uHasMap;
      uniform float uHasAlphaMap;
      uniform float uAlphaCutoff;
      uniform float uNear;
      uniform float uFar;
      varying float vViewZ;
      varying vec2 vUv;
      void main() {
        float alpha = 1.0;
        if (uHasMap > 0.5) {
          alpha *= texture2D(uMap, vUv).a;
        }
        if (uHasAlphaMap > 0.5) {
          alpha *= texture2D(uAlphaMap, vUv).g;
        }
        if (alpha < uAlphaCutoff) discard;
        // 1.0 = closest to camera, 0.0 = farthest
        float depth01 = clamp(1.0 - (vViewZ - uNear) / max(0.0001, uFar - uNear), 0.0, 1.0);
        gl_FragColor = vec4(vec3(depth01), 1.0);
      }
    `,
    side: std.side ?? THREE.DoubleSide,
  });
}

function flipRgbaRowsVertical(src: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOffset = (height - 1 - y) * rowBytes;
    const dstOffset = y * rowBytes;
    out.set(src.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
  }
  return out;
}

function pixelateFrameRgba(
  rgba: Uint8ClampedArray,
  frameSize: number,
  pixelGrid: number,
  outlinePixels: number,
): Uint8ClampedArray {
  const smallSize = Math.max(16, Math.min(frameSize, Math.round(pixelGrid)));
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcCanvas.height = frameSize;
  const srcCtx = srcCanvas.getContext('2d')!;
  srcCtx.putImageData(new ImageData(new Uint8ClampedArray(rgba), frameSize, frameSize), 0, 0);

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = smallCanvas.height = smallSize;
  const smallCtx = smallCanvas.getContext('2d')!;
  smallCtx.imageSmoothingEnabled = false;
  smallCtx.drawImage(srcCanvas, 0, 0, smallSize, smallSize);

  const smallData = smallCtx.getImageData(0, 0, smallSize, smallSize);
  // Crisp alpha threshold + subtle retro 24-level color quantization for authentic 2.5D pixel-art feel
  const px = smallData.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3]! < 120) {
      px[i + 3] = 0;
    } else {
      px[i] = Math.round(px[i]! / 12) * 12;
      px[i + 1] = Math.round(px[i + 1]! / 12) * 12;
      px[i + 2] = Math.round(px[i + 2]! / 12) * 12;
      px[i + 3] = 255;
    }
  }

  const outlined = applyAlphaBleedAndOutline(px, smallSize, smallSize, 2, outlinePixels);
  smallCtx.putImageData(new ImageData(new Uint8ClampedArray(outlined), smallSize, smallSize), 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outCanvas.height = frameSize;
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.imageSmoothingEnabled = false;
  outCtx.drawImage(smallCanvas, 0, 0, frameSize, frameSize);

  return outCtx.getImageData(0, 0, frameSize, frameSize).data;
}

function createCanvasTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  pixelArt: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = pixelArt ? THREE.NearestFilter : THREE.LinearFilter;
  texture.magFilter = pixelArt ? THREE.NearestFilter : THREE.LinearFilter;
  texture.anisotropy = pixelArt ? 1 : Math.max(1, anisotropy);
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function downsampleRgba2x(
  src: Uint8ClampedArray,
  srcSize: number,
  mode: 'albedo' | 'normal' | 'depth',
): Uint8ClampedArray {
  const dstSize = srcSize >> 1;
  const dst = new Uint8ClampedArray(dstSize * dstSize * 4);
  for (let dy = 0; dy < dstSize; dy++) {
    const sy0 = dy * 2;
    const sy1 = sy0 + 1;
    for (let dx = 0; dx < dstSize; dx++) {
      const sx0 = dx * 2;
      const sx1 = sx0 + 1;
      const i00 = (sy0 * srcSize + sx0) * 4;
      const i10 = (sy0 * srcSize + sx1) * 4;
      const i01 = (sy1 * srcSize + sx0) * 4;
      const i11 = (sy1 * srcSize + sx1) * 4;
      const out = (dy * dstSize + dx) * 4;

      if (mode === 'albedo') {
        const a00 = src[i00 + 3]!;
        const a10 = src[i10 + 3]!;
        const a01 = src[i01 + 3]!;
        const a11 = src[i11 + 3]!;
        const aSum = a00 + a10 + a01 + a11;
        if (aSum <= 0) {
          dst[out] = 0;
          dst[out + 1] = 0;
          dst[out + 2] = 0;
          dst[out + 3] = 0;
        } else {
          dst[out] = Math.round((src[i00]! * a00 + src[i10]! * a10 + src[i01]! * a01 + src[i11]! * a11) / aSum);
          dst[out + 1] = Math.round((src[i00 + 1]! * a00 + src[i10 + 1]! * a10 + src[i01 + 1]! * a01 + src[i11 + 1]! * a11) / aSum);
          dst[out + 2] = Math.round((src[i00 + 2]! * a00 + src[i10 + 2]! * a10 + src[i01 + 2]! * a01 + src[i11 + 2]! * a11) / aSum);
          dst[out + 3] = Math.round(aSum * 0.25);
        }
      } else if (mode === 'normal') {
        let nx = 0;
        let ny = 0;
        let nz = 0;
        let hits = 0;
        for (const idx of [i00, i10, i01, i11]) {
          if (src[idx + 3]! > 12) {
            nx += src[idx]! / 255 * 2 - 1;
            ny += src[idx + 1]! / 255 * 2 - 1;
            nz += src[idx + 2]! / 255 * 2 - 1;
            hits += 1;
          }
        }
        if (hits === 0) {
          dst[out] = 128;
          dst[out + 1] = 128;
          dst[out + 2] = 255;
          dst[out + 3] = 0;
        } else {
          const len = Math.hypot(nx, ny, nz) || 1;
          dst[out] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
          dst[out + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
          dst[out + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
          dst[out + 3] = 255;
        }
      } else {
        let dSum = 0;
        let hits = 0;
        for (const idx of [i00, i10, i01, i11]) {
          if (src[idx + 3]! > 12) {
            dSum += src[idx]!;
            hits += 1;
          }
        }
        const v = hits > 0 ? Math.round(dSum / hits) : 0;
        dst[out] = v;
        dst[out + 1] = v;
        dst[out + 2] = v;
        dst[out + 3] = hits > 0 ? 255 : 0;
      }
    }
  }
  return dst;
}

export interface ImpostorAsyncBakeOptions {
  /** Number of camera views rendered per animation frame before yielding. Defaults to 8. */
  readonly viewsPerFrame?: number;
  readonly onProgress?: (completedViews: number, totalViews: number) => void;
  readonly signal?: AbortSignal;
}

interface ImpostorBakeSession {
  readonly startMs: number;
  readonly config: ImpostorBakeConfig;
  readonly frames: ReturnType<typeof buildImpostorFrameLayout>;
  readonly frameSize: number;
  readonly captureSize: number;
  readonly supersample: 1 | 2;
  readonly radius: number;
  readonly center: THREE.Vector3;
  readonly size: THREE.Vector3;
  readonly camDist: number;
  readonly captureScene: THREE.Scene;
  readonly orthoCam: THREE.OrthographicCamera;
  readonly meshes: {
    mesh: THREE.Mesh;
    originalMaterial: THREE.Material | THREE.Material[];
    normalMaterial: THREE.Material | THREE.Material[];
    depthMaterial: THREE.Material | THREE.Material[];
  }[];
  readonly albedoTarget: THREE.WebGLRenderTarget;
  readonly dataTarget: THREE.WebGLRenderTarget;
  readonly albedoCanvas: HTMLCanvasElement;
  readonly albedoCtx: CanvasRenderingContext2D;
  readonly normalCanvas: HTMLCanvasElement;
  readonly normalCtx: CanvasRenderingContext2D;
  readonly depthCanvas: HTMLCanvasElement;
  readonly depthCtx: CanvasRenderingContext2D;
  readonly readBuffer: Uint8Array;
  readonly createdTempMaterials: THREE.Material[];
  disposeTemporaryResources(): void;
}

function createImpostorBakeSession(
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<ImpostorBakeConfig>,
): ImpostorBakeSession {
  const startMs = performance.now();
  const config = clampImpostorConfig(rawConfig);
  const frames = buildImpostorFrameLayout(config);
  const frameSize = config.frameResolution;
  const supersample: 1 | 2 = config.pixelArtMode ? 1 : config.supersample;
  const captureSize = frameSize * supersample;
  const atlasWidth = config.gridCols * frameSize;
  const atlasHeight = config.gridRows * frameSize;

  sourceGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sourceGroup);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(0.25, sphere.radius * 1.06);

  const captureScene = new THREE.Scene();
  const clonedSubject = sourceGroup.clone(true);
  clonedSubject.position.set(-center.x, -center.y, -center.z);
  clonedSubject.updateMatrixWorld(true);
  captureScene.add(clonedSubject);

  const hemi = new THREE.HemisphereLight(0xd9ecff, 0x7a8a7b, config.litAlbedo ? 0.68 : 0.74);
  const ambient = new THREE.AmbientLight(0xffffff, config.litAlbedo ? 0.14 : 0.46);
  const key = new THREE.DirectionalLight(0xfff5e4, config.litAlbedo ? 1.48 : 0.30);
  key.position.set(12, 18, 12);
  const fill = new THREE.DirectionalLight(0xc4e0ff, config.litAlbedo ? 0.38 : 0.22);
  fill.position.set(-10, 8, -10);
  captureScene.add(hemi, ambient, key, fill);

  const camDist = radius * 3.0;
  const nearPlane = Math.max(0.05, camDist - radius * 1.3);
  const farPlane = camDist + radius * 1.3;
  const orthoCam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, nearPlane, farPlane);

  const meshes: ImpostorBakeSession['meshes'] = [];
  const createdTempMaterials: THREE.Material[] = [];
  clonedSubject.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const orig = node.material;
    const mapMat = (m: THREE.Material, kind: 'normal' | 'depth'): THREE.Material => {
      const mat =
        kind === 'normal'
          ? createAlphaAwareNormalMaterial(m)
          : createAlphaAwareDepthMaterial(m, camDist - radius, camDist + radius);
      createdTempMaterials.push(mat);
      return mat;
    };
    const normalMaterial = Array.isArray(orig) ? orig.map(m => mapMat(m, 'normal')) : mapMat(orig, 'normal');
    const depthMaterial = Array.isArray(orig) ? orig.map(m => mapMat(m, 'depth')) : mapMat(orig, 'depth');
    meshes.push({ mesh: node, originalMaterial: orig, normalMaterial, depthMaterial });
  });

  const albedoTarget = new THREE.WebGLRenderTarget(captureSize, captureSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const dataTarget = new THREE.WebGLRenderTarget(captureSize, captureSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    colorSpace: THREE.NoColorSpace,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = atlasWidth;
  albedoCanvas.height = atlasHeight;
  const albedoCtx = albedoCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = atlasWidth;
  normalCanvas.height = atlasHeight;
  const normalCtx = normalCanvas.getContext('2d')!;
  normalCtx.fillStyle = '#8080ff';
  normalCtx.fillRect(0, 0, atlasWidth, atlasHeight);

  const depthCanvas = document.createElement('canvas');
  depthCanvas.width = atlasWidth;
  depthCanvas.height = atlasHeight;
  const depthCtx = depthCanvas.getContext('2d')!;
  depthCtx.fillStyle = '#000000';
  depthCtx.fillRect(0, 0, atlasWidth, atlasHeight);

  const readBuffer = new Uint8Array(captureSize * captureSize * 4);

  return {
    startMs,
    config,
    frames,
    frameSize,
    captureSize,
    supersample,
    radius,
    center,
    size,
    camDist,
    captureScene,
    orthoCam,
    meshes,
    albedoTarget,
    dataTarget,
    albedoCanvas,
    albedoCtx,
    normalCanvas,
    normalCtx,
    depthCanvas,
    depthCtx,
    readBuffer,
    createdTempMaterials,
    disposeTemporaryResources() {
      albedoTarget.dispose();
      dataTarget.dispose();
      for (const mat of createdTempMaterials) mat.dispose();
    },
  };
}

function renderSingleImpostorFrame(
  renderer: THREE.WebGLRenderer,
  session: ImpostorBakeSession,
  frame: ImpostorBakeSession['frames'][number],
): void {
  const { config, frameSize, captureSize, supersample, camDist, captureScene, orthoCam, meshes, albedoTarget, dataTarget, readBuffer } = session;
  const [dx, dy, dz] = frame.direction;
  orthoCam.position.set(dx * camDist, dy * camDist, dz * camDist);
  if (Math.abs(dy) > 0.996) {
    orthoCam.up.set(0, 0, dy > 0 ? -1 : 1);
  } else {
    orthoCam.up.set(0, 1, 0);
  }
  orthoCam.lookAt(0, 0, 0);
  orthoCam.updateMatrixWorld(true);

  const dstX = frame.col * frameSize;
  const dstY = frame.row * frameSize;

  // Pass 1: Albedo + Alpha (sRGB target)
  renderer.setRenderTarget(albedoTarget);
  for (const entry of meshes) entry.mesh.material = entry.originalMaterial;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.clear(true, true, false);
  renderer.render(captureScene, orthoCam);
  renderer.readRenderTargetPixels(albedoTarget, 0, 0, captureSize, captureSize, readBuffer);
  let albedoPixels = flipRgbaRowsVertical(readBuffer, captureSize, captureSize);
  for (let p = 0; p < albedoPixels.length; p += 4) {
    const a = albedoPixels[p + 3]!;
    if (a > 12 && a < 252) {
      const invA = 255 / a;
      albedoPixels[p] = Math.min(255, Math.round(albedoPixels[p]! * invA));
      albedoPixels[p + 1] = Math.min(255, Math.round(albedoPixels[p + 1]! * invA));
      albedoPixels[p + 2] = Math.min(255, Math.round(albedoPixels[p + 2]! * invA));
    } else if (a <= 12) {
      albedoPixels[p] = 0;
      albedoPixels[p + 1] = 0;
      albedoPixels[p + 2] = 0;
      albedoPixels[p + 3] = 0;
    }
  }
  if (supersample === 2) {
    albedoPixels = downsampleRgba2x(albedoPixels, captureSize, 'albedo');
  }
  if (config.pixelArtMode) {
    albedoPixels = pixelateFrameRgba(albedoPixels, frameSize, config.pixelGridSize, config.outlinePixels);
  } else if (config.bleedIterations > 0) {
    albedoPixels = applyAlphaBleedAndOutline(albedoPixels, frameSize, frameSize, config.bleedIterations, 0);
  }
  session.albedoCtx.putImageData(new ImageData(new Uint8ClampedArray(albedoPixels), frameSize, frameSize), dstX, dstY);

  // Pass 2: World-Space Normals (linear target, no tone mapping!)
  renderer.setRenderTarget(dataTarget);
  for (const entry of meshes) entry.mesh.material = entry.normalMaterial;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.clear(true, true, false);
  renderer.render(captureScene, orthoCam);
  renderer.readRenderTargetPixels(dataTarget, 0, 0, captureSize, captureSize, readBuffer);
  let normalPixels = flipRgbaRowsVertical(readBuffer, captureSize, captureSize);
  if (supersample === 2) {
    normalPixels = downsampleRgba2x(normalPixels, captureSize, 'normal');
  }
  if (config.bleedIterations > 0) {
    normalPixels = applyAlphaBleedAndOutline(normalPixels, frameSize, frameSize, Math.min(4, config.bleedIterations), 0);
  }
  session.normalCtx.putImageData(new ImageData(new Uint8ClampedArray(normalPixels), frameSize, frameSize), dstX, dstY);

  // Pass 3: Linear Depth (linear target, no tone mapping!)
  for (const entry of meshes) entry.mesh.material = entry.depthMaterial;
  renderer.clear(true, true, false);
  renderer.render(captureScene, orthoCam);
  renderer.readRenderTargetPixels(dataTarget, 0, 0, captureSize, captureSize, readBuffer);
  let depthPixels = flipRgbaRowsVertical(readBuffer, captureSize, captureSize);
  if (supersample === 2) {
    depthPixels = downsampleRgba2x(depthPixels, captureSize, 'depth');
  }
  session.depthCtx.putImageData(new ImageData(new Uint8ClampedArray(depthPixels), frameSize, frameSize), dstX, dstY);
}

function finalizeImpostorBake(
  renderer: THREE.WebGLRenderer,
  session: ImpostorBakeSession,
  assetName: string,
): BakedImpostorResult {
  const { config, radius, center, size, albedoCanvas, normalCanvas, depthCanvas, startMs } = session;
  const manifest = buildImpostorManifest({
    assetName,
    config,
    boundingSphereRadius: radius,
    worldCenterY: center.y,
    worldDimensions: [size.x, size.y, size.z],
  });

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const albedoTexture = createCanvasTexture(albedoCanvas, true, config.pixelArtMode, maxAniso);
  const normalTexture = createCanvasTexture(normalCanvas, false, config.pixelArtMode, maxAniso);
  const depthTexture = createCanvasTexture(depthCanvas, false, config.pixelArtMode, maxAniso);

  return {
    config,
    manifest,
    albedoCanvas,
    normalCanvas,
    depthCanvas,
    albedoTexture,
    normalTexture,
    depthTexture,
    bakeTimeMs: Math.max(1, Math.round(performance.now() - startMs)),
    dispose() {
      albedoTexture.dispose();
      normalTexture.dispose();
      depthTexture.dispose();
    },
  };
}

/**
 * Bakes a 3-channel (Albedo+Alpha, World Normal, Linear Depth) multiview impostor atlas
 * synchronously for any 3D Three.js Group using offscreen orthographic WebGL capture.
 */
export function bakeMultiviewImpostor(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<ImpostorBakeConfig>,
  assetName: string,
): BakedImpostorResult {
  const session = createImpostorBakeSession(sourceGroup, rawConfig);
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevToneMapping = renderer.toneMapping;
  const prevOutputColorSpace = renderer.outputColorSpace;

  try {
    renderer.setClearColor(0x000000, 0);
    for (const frame of session.frames) {
      renderSingleImpostorFrame(renderer, session, frame);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMapping = prevToneMapping;
    renderer.outputColorSpace = prevOutputColorSpace;
    session.disposeTemporaryResources();
  }

  return finalizeImpostorBake(renderer, session, assetName);
}

function yieldAnimationFrame(): Promise<void> {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Batched asynchronous multiview impostor baker that renders `viewsPerFrame` views per
 * animation frame, keeping the studio UI responsive during high-resolution 8x8 + 2x SS bakes.
 */
export async function bakeMultiviewImpostorAsync(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<ImpostorBakeConfig>,
  assetName: string,
  options: ImpostorAsyncBakeOptions = {},
): Promise<BakedImpostorResult | null> {
  const session = createImpostorBakeSession(sourceGroup, rawConfig);
  const viewsPerFrame = Math.max(1, Math.min(32, Math.round(options.viewsPerFrame ?? (session.supersample === 2 ? 4 : 8))));
  const total = session.frames.length;

  try {
    let completed = 0;
    while (completed < total) {
      if (options.signal?.aborted) {
        return null;
      }

      const prevTarget = renderer.getRenderTarget();
      const prevClearColor = renderer.getClearColor(new THREE.Color());
      const prevClearAlpha = renderer.getClearAlpha();
      const prevToneMapping = renderer.toneMapping;
      const prevOutputColorSpace = renderer.outputColorSpace;

      try {
        renderer.setClearColor(0x000000, 0);
        const batchEnd = Math.min(total, completed + viewsPerFrame);
        for (let i = completed; i < batchEnd; i++) {
          renderSingleImpostorFrame(renderer, session, session.frames[i]!);
        }
        completed = batchEnd;
      } finally {
        renderer.setRenderTarget(prevTarget);
        renderer.setClearColor(prevClearColor, prevClearAlpha);
        renderer.toneMapping = prevToneMapping;
        renderer.outputColorSpace = prevOutputColorSpace;
      }

      options.onProgress?.(completed, total);
      if (completed < total) {
        await yieldAnimationFrame();
      }
    }

    if (options.signal?.aborted) {
      return null;
    }
    return finalizeImpostorBake(renderer, session, assetName);
  } finally {
    session.disposeTemporaryResources();
  }
}
