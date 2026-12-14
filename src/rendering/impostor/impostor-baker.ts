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
  texture.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = pixelArt ? THREE.NearestFilter : THREE.LinearFilter;
  texture.magFilter = pixelArt ? THREE.NearestFilter : THREE.LinearFilter;
  texture.anisotropy = pixelArt ? 1 : Math.max(1, anisotropy);
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Bakes a 3-channel (Albedo+Alpha, World Normal, Linear Depth) multiview impostor atlas
 * for any 3D Three.js Group using offscreen orthographic WebGL capture.
 */
export function bakeMultiviewImpostor(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<ImpostorBakeConfig>,
  assetName: string,
): BakedImpostorResult {
  const startMs = performance.now();
  const config = clampImpostorConfig(rawConfig);
  const frames = buildImpostorFrameLayout(config);
  const frameSize = config.frameResolution;
  const atlasWidth = config.gridCols * frameSize;
  const atlasHeight = config.gridRows * frameSize;

  // Compute exact world bounds & bounding sphere of the source asset
  sourceGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sourceGroup);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(0.25, sphere.radius * 1.06);

  // Clone hierarchy into an isolated bake scene centered on the bounding sphere
  const captureScene = new THREE.Scene();
  const clonedSubject = sourceGroup.clone(true);
  clonedSubject.position.set(-center.x, -center.y, -center.z);
  clonedSubject.updateMatrixWorld(true);
  captureScene.add(clonedSubject);

  // Lighting rig for Albedo pass calibrated to Flora Gen studio presets (balanced neutral fill when litAlbedo === false)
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

  // Prepare per-mesh material maps for Normal and Depth passes (preserving exact alpha cutout!)
  const meshes: {
    mesh: THREE.Mesh;
    originalMaterial: THREE.Material | THREE.Material[];
    normalMaterial: THREE.Material | THREE.Material[];
    depthMaterial: THREE.Material | THREE.Material[];
  }[] = [];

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

  // Dedicated sRGB target for Albedo avoids 8-bit shadow banding in Three.js r128; Linear target keeps Normal/Depth exact
  const albedoTarget = new THREE.WebGLRenderTarget(frameSize, frameSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    encoding: THREE.sRGBEncoding,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const dataTarget = new THREE.WebGLRenderTarget(frameSize, frameSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    encoding: THREE.LinearEncoding,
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

  const readBuffer = new Uint8Array(frameSize * frameSize * 4);

  // Preserve renderer state so main viewport is never disturbed
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevToneMapping = renderer.toneMapping;
  const prevOutputEncoding = renderer.outputEncoding;

  try {
    renderer.setClearColor(0x000000, 0);

    for (const frame of frames) {
      const [dx, dy, dz] = frame.direction;
      orthoCam.position.set(dx * camDist, dy * camDist, dz * camDist);
      // Avoid gimbal degeneracy at exact +Y/-Y poles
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
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(albedoTarget, 0, 0, frameSize, frameSize, readBuffer);
      let albedoPixels = flipRgbaRowsVertical(readBuffer, frameSize, frameSize);
      // Un-premultiply anti-aliased edge pixels rendered over black clear color so alpha-bleed has zero dark halo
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
      if (config.pixelArtMode) {
        albedoPixels = pixelateFrameRgba(albedoPixels, frameSize, config.pixelGridSize, config.outlinePixels);
      } else if (config.bleedIterations > 0) {
        albedoPixels = applyAlphaBleedAndOutline(albedoPixels, frameSize, frameSize, config.bleedIterations, 0);
      }
      albedoCtx.putImageData(new ImageData(new Uint8ClampedArray(albedoPixels), frameSize, frameSize), dstX, dstY);

      // Pass 2: World-Space Normals (linear target, no tone mapping!)
      renderer.setRenderTarget(dataTarget);
      for (const entry of meshes) entry.mesh.material = entry.normalMaterial;
      renderer.outputEncoding = THREE.LinearEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(dataTarget, 0, 0, frameSize, frameSize, readBuffer);
      let normalPixels = flipRgbaRowsVertical(readBuffer, frameSize, frameSize);
      if (config.bleedIterations > 0) {
        normalPixels = applyAlphaBleedAndOutline(normalPixels, frameSize, frameSize, Math.min(4, config.bleedIterations), 0);
      }
      normalCtx.putImageData(new ImageData(new Uint8ClampedArray(normalPixels), frameSize, frameSize), dstX, dstY);

      // Pass 3: Linear Depth (linear target, no tone mapping!)
      for (const entry of meshes) entry.mesh.material = entry.depthMaterial;
      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(dataTarget, 0, 0, frameSize, frameSize, readBuffer);
      const depthPixels = flipRgbaRowsVertical(readBuffer, frameSize, frameSize);
      depthCtx.putImageData(new ImageData(new Uint8ClampedArray(depthPixels), frameSize, frameSize), dstX, dstY);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMapping = prevToneMapping;
    renderer.outputEncoding = prevOutputEncoding;
    albedoTarget.dispose();
    dataTarget.dispose();
    for (const mat of createdTempMaterials) mat.dispose();
  }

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
