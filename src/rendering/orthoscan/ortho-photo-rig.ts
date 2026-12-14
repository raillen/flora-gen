import * as THREE from 'three';
import { computeFrameCameraBasis } from '../../core/impostor/octahedral-math';
import {
  getOrthoViewPresets,
  prepareOrthoPhotoView,
  type OrthoPhotoInput,
  type OrthoWorldSpaceBounds,
  type PreparedOrthoView,
} from '../../core/orthoscan/ortho-reconstruct';
import { clampOrthoScanConfig, type OrthoScanConfig } from '../../model/assets/orthoscan';

export interface CapturedOrthoPhotoShot {
  readonly id: string;
  readonly label: string;
  readonly direction: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
  readonly isCustomUpload: boolean;
  /** Straight RGBA captured (or uploaded) photo pixels. */
  readonly rawRgba: Uint8ClampedArray;
  /** Optional orthographic Z-buffer depth [0..1] from the 3D capture pass. */
  readonly geometricDepth?: Float32Array;
  /** Prepared multi-view analysis ready for 3D reconstruction & texture projection. */
  readonly prepared: PreparedOrthoView;
  /** Preview canvas showing the straight captured photo. */
  readonly colorCanvas: HTMLCanvasElement;
  /** Preview canvas visualizing the estimated/hybrid depth map. */
  readonly depthCanvas: HTMLCanvasElement;
}

export interface CapturedOrthoPhotoSet {
  readonly config: OrthoScanConfig;
  readonly assetName: string;
  readonly bounds: OrthoWorldSpaceBounds;
  readonly sourceDimensions: readonly [number, number, number];
  readonly shots: readonly CapturedOrthoPhotoShot[];
  readonly captureTimeMs: number;
}

function flipRgbaVertical(src: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOffset = (height - 1 - y) * rowBytes;
    const dstOffset = y * rowBytes;
    out.set(src.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
  }
  return out;
}

function createCanvasFromRgba(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }
  return canvas;
}

function createDepthPreviewCanvas(
  depthVisual01: Float32Array,
  alphaMask: Float32Array,
  width: number,
  height: number,
): HTMLCanvasElement {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = alphaMask[i]!;
    const o = i * 4;
    if (a <= 0.12) {
      rgba[o] = 17;
      rgba[o + 1] = 24;
      rgba[o + 2] = 39;
      rgba[o + 3] = 255;
    } else {
      const d = Math.max(0, Math.min(1, depthVisual01[i]!));
      // Emerald-cyan-amber perceptual depth ramp
      rgba[o] = Math.round(16 + d * 224);
      rgba[o + 1] = Math.round(52 + Math.sin(d * Math.PI * 0.85) * 175);
      rgba[o + 2] = Math.round(165 - d * 115);
      rgba[o + 3] = 255;
    }
  }
  return createCanvasFromRgba(rgba, width, height);
}

function extractLinearDepthFromRgba(rgba: Uint8ClampedArray): Float32Array {
  const count = rgba.length / 4;
  const depth = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rgba[i * 4 + 3]!;
    depth[i] = a > 24 ? rgba[i * 4]! / 255 : 0;
  }
  return depth;
}

function createLinearOrthoDepthMaterial(
  baseMat: THREE.Material,
  nearDist: number,
  farDist: number,
): THREE.ShaderMaterial {
  const candidate = baseMat as THREE.MeshStandardMaterial;
  const hasMap = Boolean(candidate.map);
  const alphaTest = typeof candidate.alphaTest === 'number' && candidate.alphaTest > 0 ? candidate.alphaTest : 0.0;

  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: candidate.map ?? null },
      uHasMap: { value: hasMap ? 1.0 : 0.0 },
      uAlphaTest: { value: alphaTest },
      uNear: { value: nearDist },
      uFar: { value: farDist },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vViewDist;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uAlphaTest;
      uniform float uNear;
      uniform float uFar;
      varying vec2 vUv;
      varying float vViewDist;
      void main() {
        float a = 1.0;
        if (uHasMap > 0.5) {
          a = texture2D(uMap, vUv).a;
          if (uAlphaTest > 0.0 && a < uAlphaTest) discard;
        }
        float d = clamp(1.0 - (vViewDist - uNear) / max(0.0001, uFar - uNear), 0.0, 1.0);
        gl_FragColor = vec4(d, d, d, a);
      }
    `,
    side: baseMat.side,
    transparent: false,
  });
}

function cloneUniformLitMaterial(src: THREE.Material): THREE.Material {
  const cloned = src.clone();
  if (cloned instanceof THREE.MeshStandardMaterial) {
    // Slightly softer roughness so projected studio photos stay clean and even without harsh specular clips
    cloned.roughness = Math.min(1, Math.max(0.58, cloned.roughness));
    cloned.metalness = Math.min(0.12, cloned.metalness);
  }
  return cloned;
}

/**
 * Photographs a 3D Flora Gen subject from 6 canonical orthogonal views (+Z/+X/-Z/-X/+Y/-Y)
 * or 10 multi-angle orthographic views, producing crisp studio photographs + depth estimates
 * ready for volumetric 3D mesh reconstruction and multi-view UV texture baking.
 */
export function captureOrthogonalPhotoSet(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<OrthoScanConfig>,
  assetName = 'flora-orthoscan',
): CapturedOrthoPhotoSet {
  const startMs = performance.now();
  const config = clampOrthoScanConfig(rawConfig);
  const res = config.photoResolution;
  const presets = getOrthoViewPresets(config.viewSet);

  const captureRoot = sourceGroup.clone(true);
  captureRoot.position.set(0, 0, 0);
  captureRoot.rotation.set(0, 0, 0);
  captureRoot.scale.set(1, 1, 1);
  captureRoot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(captureRoot);
  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.5, 0.5));
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  captureRoot.position.set(-center.x, -center.y, -center.z);
  captureRoot.updateMatrixWorld(true);

  const sphere = new THREE.Sphere();
  box.getBoundingSphere(sphere);
  const orthoRadius = Math.max(0.35, sphere.radius * 1.07);

  const camDist = orthoRadius * 3.0;
  const nearPlane = camDist - orthoRadius;
  const farPlane = camDist + orthoRadius;

  const captureScene = new THREE.Scene();
  // Diffuse-calibrated studio lightbox so projected PBR albedo textures stay rich and never blow out under real-time scene lights
  const hemi = new THREE.HemisphereLight(0xf0f4f8, 0x6f786d, 0.82);
  const key = new THREE.DirectionalLight(0xfff8ee, 0.56);
  key.position.set(5, 9, 6);
  const fill = new THREE.DirectionalLight(0xdce8f8, 0.28);
  fill.position.set(-6, 5, -5);
  const underBounce = new THREE.DirectionalLight(0xc8d4c8, 0.14);
  underBounce.position.set(2, -7, 3);
  captureScene.add(hemi, key, fill, underBounce, captureRoot);

  const meshes: Array<{
    mesh: THREE.Mesh;
    photoMaterial: THREE.Material | THREE.Material[];
    depthMaterial: THREE.Material | THREE.Material[];
  }> = [];
  const tempMaterials: THREE.Material[] = [];

  captureRoot.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const orig = node.material;
    if (Array.isArray(orig)) {
      const photoMats = orig.map(m => {
        const c = cloneUniformLitMaterial(m);
        tempMaterials.push(c);
        return c;
      });
      const depthMats = orig.map(m => {
        const d = createLinearOrthoDepthMaterial(m, nearPlane, farPlane);
        tempMaterials.push(d);
        return d;
      });
      meshes.push({ mesh: node, photoMaterial: photoMats, depthMaterial: depthMats });
    } else {
      const photoMat = cloneUniformLitMaterial(orig);
      const depthMat = createLinearOrthoDepthMaterial(orig, nearPlane, farPlane);
      tempMaterials.push(photoMat, depthMat);
      meshes.push({ mesh: node, photoMaterial: photoMat, depthMaterial: depthMat });
    }
  });

  const orthoCam = new THREE.OrthographicCamera(
    -orthoRadius,
    orthoRadius,
    orthoRadius,
    -orthoRadius,
    Math.max(0.02, camDist - orthoRadius * 1.6),
    camDist + orthoRadius * 1.6,
  );

  const colorTarget = new THREE.WebGLRenderTarget(res, res, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    encoding: THREE.sRGBEncoding,
  });

  const depthTarget = new THREE.WebGLRenderTarget(res, res, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
    encoding: THREE.LinearEncoding,
  });

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevToneMapping = renderer.toneMapping;
  const prevOutputEncoding = renderer.outputEncoding;

  const readBuffer = new Uint8Array(res * res * 4);
  const shots: CapturedOrthoPhotoShot[] = [];

  try {
    renderer.setClearColor(0x000000, 0);

    for (const preset of presets) {
      const basis = computeFrameCameraBasis(preset.direction);
      orthoCam.position.set(
        basis.dir[0] * camDist,
        basis.dir[1] * camDist,
        basis.dir[2] * camDist,
      );
      orthoCam.up.set(basis.up[0], basis.up[1], basis.up[2]);
      orthoCam.lookAt(0, 0, 0);
      orthoCam.updateMatrixWorld(true);

      // Move key light gently with camera so each shot has subtle readable 3D shading for Shape-from-Shading
      key.position.set(
        basis.dir[0] * 6 + basis.right[0] * 3 + basis.up[0] * 4,
        basis.dir[1] * 6 + basis.right[1] * 3 + basis.up[1] * 4,
        basis.dir[2] * 6 + basis.right[2] * 3 + basis.up[2] * 4,
      );

      // Pass 1: Straight sRGB Photographic Albedo + Alpha
      renderer.setRenderTarget(colorTarget);
      for (const entry of meshes) entry.mesh.material = entry.photoMaterial;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(colorTarget, 0, 0, res, res, readBuffer);
      const rawRgba = flipRgbaVertical(readBuffer, res, res);
      for (let p = 0; p < rawRgba.length; p += 4) {
        const a = rawRgba[p + 3]!;
        if (a > 12 && a < 252) {
          const invA = 255 / a;
          rawRgba[p] = Math.min(255, Math.round(rawRgba[p]! * invA));
          rawRgba[p + 1] = Math.min(255, Math.round(rawRgba[p + 1]! * invA));
          rawRgba[p + 2] = Math.min(255, Math.round(rawRgba[p + 2]! * invA));
        } else if (a <= 12) {
          rawRgba[p] = 0;
          rawRgba[p + 1] = 0;
          rawRgba[p + 2] = 0;
          rawRgba[p + 3] = 0;
        }
      }

      // Pass 2: Orthographic Linear Depth (always captured so user can toggle Pure Photo vs Hybrid Depth instantaneously!)
      renderer.setRenderTarget(depthTarget);
      for (const entry of meshes) entry.mesh.material = entry.depthMaterial;
      renderer.outputEncoding = THREE.LinearEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(depthTarget, 0, 0, res, res, readBuffer);
      const depthRgba = flipRgbaVertical(readBuffer, res, res);
      const geometricDepth = extractLinearDepthFromRgba(depthRgba);

      const input: OrthoPhotoInput = {
        id: preset.id,
        label: preset.label,
        direction: preset.direction,
        width: res,
        height: res,
        rgba: rawRgba,
        geometricDepth,
      };
      const prepared = prepareOrthoPhotoView(input, config);

      shots.push({
        id: preset.id,
        label: preset.label,
        direction: preset.direction,
        width: res,
        height: res,
        isCustomUpload: false,
        rawRgba,
        geometricDepth,
        prepared,
        colorCanvas: createCanvasFromRgba(prepared.rgba, res, res),
        depthCanvas: createDepthPreviewCanvas(prepared.depthVisual01, prepared.alphaMask, res, res),
      });
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMapping = prevToneMapping;
    renderer.outputEncoding = prevOutputEncoding;
    colorTarget.dispose();
    depthTarget.dispose();
    for (const mat of tempMaterials) mat.dispose();
  }

  return {
    config,
    assetName,
    bounds: {
      orthoRadius,
      worldCenterY: center.y,
    },
    sourceDimensions: [size.x, size.y, size.z],
    shots,
    captureTimeMs: Math.max(1, Math.round(performance.now() - startMs)),
  };
}

/**
 * Re-prepares all shots in a captured set when the user changes `depthSource` or `bgThreshold`
 * without needing to re-render the WebGL camera rig!
 */
export function reprepareOrthoPhotoSet(
  photoSet: CapturedOrthoPhotoSet,
  rawConfig: Partial<OrthoScanConfig>,
): CapturedOrthoPhotoSet {
  const config = clampOrthoScanConfig(rawConfig);
  const shots = photoSet.shots.map(shot => {
    const prepared = prepareOrthoPhotoView(
      {
        id: shot.id,
        label: shot.label,
        direction: [shot.direction[0], shot.direction[1], shot.direction[2]],
        width: shot.width,
        height: shot.height,
        rgba: shot.rawRgba,
        geometricDepth: shot.isCustomUpload ? undefined : shot.geometricDepth,
      },
      config,
    );
    return {
      ...shot,
      prepared,
      colorCanvas: createCanvasFromRgba(prepared.rgba, shot.width, shot.height),
      depthCanvas: createDepthPreviewCanvas(prepared.depthVisual01, prepared.alphaMask, shot.width, shot.height),
    };
  });
  return { ...photoSet, config, shots };
}

/**
 * Replaces a single orthogonal camera view with an external user-uploaded photograph.
 */
export function replaceOrthoPhotoShot(
  photoSet: CapturedOrthoPhotoSet,
  shotId: string,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  rawConfig: Partial<OrthoScanConfig>,
): CapturedOrthoPhotoSet {
  const config = clampOrthoScanConfig(rawConfig);
  const shots = photoSet.shots.map(shot => {
    if (shot.id !== shotId) return shot;
    const prepared = prepareOrthoPhotoView(
      {
        id: shot.id,
        label: shot.label,
        direction: [shot.direction[0], shot.direction[1], shot.direction[2]],
        width,
        height,
        rgba,
      },
      config,
    );
    return {
      ...shot,
      width,
      height,
      isCustomUpload: true,
      rawRgba: rgba,
      geometricDepth: undefined,
      prepared,
      colorCanvas: createCanvasFromRgba(prepared.rgba, width, height),
      depthCanvas: createDepthPreviewCanvas(prepared.depthVisual01, prepared.alphaMask, width, height),
    };
  });
  return { ...photoSet, config, shots };
}
