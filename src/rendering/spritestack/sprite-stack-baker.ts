import * as THREE from 'three';
import {
  buildSpriteStackManifest,
  computeSpriteStackSheetLayout,
  computeSpriteStackSlabs,
  processSpriteStackSliceRgba,
  type SpriteStackManifest,
} from '../../core/spritestack/sprite-stack-math';
import { clampSpriteStackConfig, type SpriteStackConfig } from '../../model/assets/spritestack';

export interface BakedSpriteStackResult {
  readonly config: SpriteStackConfig;
  readonly manifest: SpriteStackManifest;
  readonly sheetCanvas: HTMLCanvasElement;
  readonly sheetTexture: THREE.CanvasTexture;
  readonly sliceCanvases: readonly HTMLCanvasElement[];
  readonly bakeTimeMs: number;
  dispose(): void;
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

/**
 * Alpha-preserving 2x downsample so thin twigs and leaves inside a horizontal slice
 * keep crisp botanical silhouette coverage even at 32px–64px pixel-art resolutions.
 */
function downsampleSlice2x(src: Uint8ClampedArray, srcSize: number): Uint8ClampedArray {
  const dstSize = srcSize >> 1;
  const dst = new Uint8ClampedArray(dstSize * dstSize * 4);
  for (let dy = 0; dy < dstSize; dy++) {
    const sy0 = dy * 2;
    const sy1 = sy0 + 1;
    for (let dx = 0; dx < dstSize; dx++) {
      const sx0 = dx * 2;
      const sx1 = sx0 + 1;
      const indices = [
        (sy0 * srcSize + sx0) * 4,
        (sy0 * srcSize + sx1) * 4,
        (sy1 * srcSize + sx0) * 4,
        (sy1 * srcSize + sx1) * 4,
      ];
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aMax = 0;
      let aSum = 0;
      let wSum = 0;
      for (const idx of indices) {
        const a = src[idx + 3] ?? 0;
        aSum += a;
        if (a > aMax) aMax = a;
        if (a > 12) {
          rSum += (src[idx] ?? 0) * a;
          gSum += (src[idx + 1] ?? 0) * a;
          bSum += (src[idx + 2] ?? 0) * a;
          wSum += a;
        }
      }
      const out = (dy * dstSize + dx) * 4;
      if (wSum > 0) {
        dst[out] = Math.round(rSum / wSum);
        dst[out + 1] = Math.round(gSum / wSum);
        dst[out + 2] = Math.round(bSum / wSum);
        // Preserve fine branches/leaves by blending average and peak coverage
        dst[out + 3] = Math.min(255, Math.round(aSum * 0.16 + aMax * 0.48));
      } else {
        dst[out] = 0;
        dst[out + 1] = 0;
        dst[out + 2] = 0;
        dst[out + 3] = 0;
      }
    }
  }
  return dst;
}

/**
 * Slices a 3D botanical subject into N horizontal orthographic cross-sections (bottom -> apex)
 * using WebGL near/far slab clipping, producing a spritesheet Canvas + Texture + per-slice canvases.
 */
export function bakeSpriteStack(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<SpriteStackConfig>,
  assetName: string,
): BakedSpriteStackResult {
  const startMs = performance.now();
  const config = clampSpriteStackConfig(rawConfig);
  const layout = computeSpriteStackSheetLayout(
    config.sliceCount,
    config.sliceResolution,
    config.sheetLayout,
  );

  sourceGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sourceGroup);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const halfFootprint = Math.max(0.25, Math.max(size.x, size.z) * 0.5 * 1.08);
  const heightMeters = Math.max(0.25, size.y);

  const captureScene = new THREE.Scene();
  const clonedSubject = sourceGroup.clone(true);
  // Center horizontally on (0,0) and ground base strictly at y = 0
  clonedSubject.position.set(-center.x, -box.min.y, -center.z);
  clonedSubject.updateMatrixWorld(true);

  const clonedMaterials: THREE.Material[] = [];
  clonedSubject.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const convert = (mat: THREE.Material): THREE.Material => {
      const cloned = mat.clone();
      // DoubleSide ensures hollow trunk cross-sections show solid bark rings when sliced from above
      cloned.side = THREE.DoubleSide;
      clonedMaterials.push(cloned);
      return cloned;
    };
    node.material = Array.isArray(node.material)
      ? node.material.map(convert)
      : convert(node.material);
  });
  captureScene.add(clonedSubject);

  // Balanced top-down + lateral studio rig so vertical bark and foliage both read richly without black undersides
  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x9aa994, 1.06);
  const ambient = new THREE.AmbientLight(0xffffff, 0.62);
  const key = new THREE.DirectionalLight(0xfff6e5, 1.32);
  key.position.set(10, 22, 10);
  const sideWarm = new THREE.DirectionalLight(0xffe7c8, 0.56);
  sideWarm.position.set(-14, 7, 14);
  const fill = new THREE.DirectionalLight(0xcbe2ff, 0.48);
  fill.position.set(14, 8, -12);
  captureScene.add(hemi, ambient, key, sideWarm, fill);

  const supersample = config.sliceResolution <= 64 ? 2 : 1;
  const captureSize = config.sliceResolution * supersample;

  const camY = heightMeters + 2.0;
  const orthoCam = new THREE.OrthographicCamera(
    -halfFootprint,
    halfFootprint,
    halfFootprint,
    -halfFootprint,
    0.1,
    camY + 2.0,
  );
  orthoCam.position.set(0, camY, 0);
  orthoCam.up.set(0, 0, -1);
  orthoCam.lookAt(0, 0, 0);

  const renderTarget = new THREE.WebGLRenderTarget(captureSize, captureSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  renderTarget.texture.colorSpace = THREE.SRGBColorSpace;

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = layout.sheetWidth;
  sheetCanvas.height = layout.sheetHeight;
  const sheetCtx = sheetCanvas.getContext('2d')!;
  sheetCtx.clearRect(0, 0, sheetCanvas.width, sheetCanvas.height);

  const sliceCanvases: HTMLCanvasElement[] = [];
  const readBuffer = new Uint8Array(captureSize * captureSize * 4);
  const slabs = computeSpriteStackSlabs(0, heightMeters, config.sliceCount, config.sliceOverlap);

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;

  try {
    renderer.setRenderTarget(renderTarget);
    renderer.setClearColor(0x000000, 0);

    for (let i = 0; i < slabs.length; i++) {
      const slab = slabs[i]!;
      const rect = layout.slices[i]!;
      // Hardware Z-clipping strictly isolates [slab.yBottom, slab.yTop]
      orthoCam.near = Math.max(0.05, camY - slab.yTop);
      orthoCam.far = Math.max(orthoCam.near + 0.01, camY - slab.yBottom);
      orthoCam.updateProjectionMatrix();

      renderer.clear(true, true, false);
      renderer.render(captureScene, orthoCam);
      renderer.readRenderTargetPixels(renderTarget, 0, 0, captureSize, captureSize, readBuffer);

      const flipped = flipRgbaRowsVertical(readBuffer, captureSize, captureSize);
      const resized = supersample === 2 ? downsampleSlice2x(flipped, captureSize) : flipped;
      const processed = processSpriteStackSliceRgba(resized, config.sliceResolution, {
        normalizedHeight: slab.normalizedHeight,
        pixelArtMode: config.pixelArtMode,
        colorLevels: config.colorLevels,
        outlinePixels: config.outlinePixels,
        heightShading: config.heightShading,
        alphaCutoff: 0.24,
      });

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = config.sliceResolution;
      sliceCanvas.height = config.sliceResolution;
      const sliceCtx = sliceCanvas.getContext('2d')!;
      sliceCtx.putImageData(
        new ImageData(new Uint8ClampedArray(processed), config.sliceResolution, config.sliceResolution),
        0,
        0,
      );
      sliceCanvases.push(sliceCanvas);
      sheetCtx.drawImage(sliceCanvas, rect.x, rect.y);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderTarget.dispose();
    for (const mat of clonedMaterials) mat.dispose();
  }

  const sheetTexture = new THREE.CanvasTexture(sheetCanvas);
  sheetTexture.colorSpace = THREE.SRGBColorSpace;
  sheetTexture.wrapS = THREE.ClampToEdgeWrapping;
  sheetTexture.wrapT = THREE.ClampToEdgeWrapping;
  sheetTexture.minFilter = config.pixelArtMode ? THREE.NearestFilter : THREE.LinearFilter;
  sheetTexture.magFilter = config.pixelArtMode ? THREE.NearestFilter : THREE.LinearFilter;
  sheetTexture.generateMipmaps = false;
  sheetTexture.needsUpdate = true;

  const manifest = buildSpriteStackManifest(
    assetName,
    config,
    [size.x, size.y, size.z],
    halfFootprint * 2,
  );
  const bakeTimeMs = Math.max(1, Math.round(performance.now() - startMs));

  return {
    config,
    manifest,
    sheetCanvas,
    sheetTexture,
    sliceCanvases,
    bakeTimeMs,
    dispose() {
      sheetTexture.dispose();
    },
  };
}
