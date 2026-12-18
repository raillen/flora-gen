import * as THREE from 'three';
import {
  buildGameSpriteManifest,
  computeGameSpriteSheetLayout,
  computeGameSpriteWindPhase,
  processGameSpriteFrameRgba,
  type GameSpriteManifest,
} from '../../core/sprites/game-sprite-math';
import {
  clampGameSpriteConfig,
  getGameSpriteStyleSpec,
  type GameSpriteConfig,
} from '../../model/assets/game-sprites';

export interface BakedGameSpriteResult {
  readonly config: GameSpriteConfig;
  readonly manifest: GameSpriteManifest;
  readonly albedoCanvas: HTMLCanvasElement;
  readonly normalCanvas: HTMLCanvasElement | null;
  readonly albedoTexture: THREE.CanvasTexture;
  readonly frameCanvases: readonly (readonly HTMLCanvasElement[])[];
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

function downsampleFrame2x(src: Uint8ClampedArray, srcSize: number): Uint8ClampedArray {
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
      let aSum = 0;
      let aMax = 0;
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
        dst[out + 3] = Math.min(255, Math.round(aSum * 0.18 + aMax * 0.44));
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
 * Renders a complete multi-direction, looping wind-animated Game Spritesheet (and optional Normal Map)
 * using any of the 10 standard game projection styles (Top-Down, Sidescroll, Iso 2:1, Iso True, Trimetric, HD-2D, etc.).
 */
export function bakeGameSpriteSheet(
  renderer: THREE.WebGLRenderer,
  sourceGroup: THREE.Object3D,
  rawConfig: Partial<GameSpriteConfig>,
  assetName: string,
): BakedGameSpriteResult {
  const startMs = performance.now();
  const config = clampGameSpriteConfig(rawConfig);
  const style = getGameSpriteStyleSpec(config.styleId);
  const layout = computeGameSpriteSheetLayout(
    config.directions,
    config.animFrames,
    config.frameResolution,
    config.paddingPx,
    style.baseYawDeg,
  );

  sourceGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(sourceGroup);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const captureScene = new THREE.Scene();
  const pivotRoot = new THREE.Group();
  const swayPivot = new THREE.Group();
  const clonedSubject = sourceGroup.clone(true);
  clonedSubject.position.set(-center.x, -box.min.y, -center.z);
  swayPivot.add(clonedSubject);
  pivotRoot.add(swayPivot);
  captureScene.add(pivotRoot);

  // Studio-grade botanical sprite lighting with crisp top-left key & warm bounce
  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x8ea08d, 1.0);
  const ambient = new THREE.AmbientLight(0xffffff, 0.36);
  const key = new THREE.DirectionalLight(0xfff7e8, 1.48);
  key.position.set(-10, 18, 14);
  const rim = new THREE.DirectionalLight(0xcbe4ff, 0.44);
  rim.position.set(12, 10, -10);
  captureScene.add(hemi, ambient, key, rim);

  const pitchRad = (style.pitchDeg * Math.PI) / 180;
  const maxHoriz = Math.max(0.25, Math.hypot(size.x, size.z) * 0.5);
  const heightMeters = Math.max(0.25, size.y);

  // Project bounding cylinder extents into camera plane so every style frames cleanly with generous headroom
  const projHeight = heightMeters * Math.cos(pitchRad) + maxHoriz * 2 * Math.sin(pitchRad);
  const projWidth = maxHoriz * 2;
  const halfExtent = Math.max(projWidth, projHeight) * 0.5 * 1.18;
  const targetY = heightMeters * (style.pitchDeg >= 85 ? 0.5 : 0.48);
  const camDist = Math.max(halfExtent * 6.0, heightMeters * 4.5);

  let camera: THREE.OrthographicCamera | THREE.PerspectiveCamera;
  if (style.projection === 'telephoto') {
    const fov = Math.max(14, style.fovDeg || 22);
    const persp = new THREE.PerspectiveCamera(fov, 1, 0.1, camDist * 6);
    const fitDist = halfExtent / Math.tan(((fov * 0.5) * Math.PI) / 180);
    persp.position.set(0, targetY + Math.sin(pitchRad) * fitDist, Math.cos(pitchRad) * fitDist);
    persp.lookAt(0, targetY, 0);
    camera = persp;
  } else {
    const ortho = new THREE.OrthographicCamera(
      -halfExtent,
      halfExtent,
      halfExtent,
      -halfExtent,
      0.1,
      camDist * 4,
    );
    ortho.position.set(0, targetY + Math.sin(pitchRad) * camDist, Math.cos(pitchRad) * camDist);
    if (style.pitchDeg >= 88) {
      ortho.up.set(0, 0, -1);
    }
    ortho.lookAt(0, targetY, 0);
    camera = ortho;
  }
  camera.updateProjectionMatrix();

  const supersample = config.frameResolution <= 96 ? 2 : 1;
  const captureSize = config.frameResolution * supersample;

  const renderTarget = new THREE.WebGLRenderTarget(captureSize, captureSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  renderTarget.texture.colorSpace = THREE.SRGBColorSpace;

  const normalTarget = config.includeNormalMap
    ? new THREE.WebGLRenderTarget(config.frameResolution, config.frameResolution, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      })
    : null;
  if (normalTarget) {
    normalTarget.texture.colorSpace = THREE.NoColorSpace;
  }
  const normalOverrideMat = config.includeNormalMap
    ? new THREE.MeshNormalMaterial({ side: THREE.DoubleSide })
    : null;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = layout.sheetWidth;
  albedoCanvas.height = layout.sheetHeight;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  albedoCtx.clearRect(0, 0, albedoCanvas.width, albedoCanvas.height);

  const normalCanvas = config.includeNormalMap ? document.createElement('canvas') : null;
  if (normalCanvas) {
    normalCanvas.width = layout.sheetWidth;
    normalCanvas.height = layout.sheetHeight;
  }
  const normalCtx = normalCanvas ? normalCanvas.getContext('2d')! : null;
  if (normalCtx && normalCanvas) {
    normalCtx.fillStyle = '#8080ff';
    normalCtx.fillRect(0, 0, normalCanvas.width, normalCanvas.height);
  }

  const readBuffer = new Uint8Array(captureSize * captureSize * 4);
  const normalBuffer = normalTarget
    ? new Uint8Array(config.frameResolution * config.frameResolution * 4)
    : null;

  const frameCanvases: HTMLCanvasElement[][] = Array.from({ length: config.directions }, () => []);

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;

  try {
    for (const rect of layout.frames) {
      const yawRad = (-rect.yawDeg * Math.PI) / 180;
      const wind = computeGameSpriteWindPhase(rect.frameIndex, config.animFrames, config.windStrength);
      pivotRoot.rotation.set(0, yawRad, 0);
      swayPivot.rotation.set(wind.swayXRad, 0, wind.swayZRad);
      // Subtle canopy breathing lift on gust peaks
      swayPivot.scale.set(1 + wind.gustPulse * config.windStrength * 0.015, 1, 1);
      pivotRoot.updateMatrixWorld(true);

      // Albedo pass
      captureScene.overrideMaterial = null;
      renderer.setRenderTarget(renderTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(captureScene, camera);
      renderer.readRenderTargetPixels(renderTarget, 0, 0, captureSize, captureSize, readBuffer);

      const flipped = flipRgbaRowsVertical(readBuffer, captureSize, captureSize);
      const resized = supersample === 2 ? downsampleFrame2x(flipped, captureSize) : flipped;
      const processed = processGameSpriteFrameRgba(resized, config.frameResolution, {
        pixelArtMode: config.pixelArtMode,
        colorLevels: config.colorLevels,
        outlinePixels: config.outlinePixels,
        ditherStrength: config.ditherStrength,
        castGroundShadow: config.castGroundShadow,
        shadowOpacity: config.shadowOpacity,
        pivotY: config.pivotY,
        pitchDeg: style.pitchDeg,
        alphaCutoff: 0.26,
      });

      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = config.frameResolution;
      frameCanvas.height = config.frameResolution;
      const fCtx = frameCanvas.getContext('2d')!;
      fCtx.putImageData(
        new ImageData(new Uint8ClampedArray(processed), config.frameResolution, config.frameResolution),
        0,
        0,
      );
      frameCanvases[rect.directionIndex]!.push(frameCanvas);
      albedoCtx.drawImage(frameCanvas, rect.x, rect.y);

      // Optional World/View Normal Map pass for Godot 2D / Unity URP 2D relighting
      if (normalTarget && normalBuffer && normalOverrideMat && normalCtx) {
        captureScene.overrideMaterial = normalOverrideMat;
        renderer.setRenderTarget(normalTarget);
        renderer.setClearColor(0x8080ff, 0);
        renderer.clear(true, true, false);
        renderer.render(captureScene, camera);
        renderer.readRenderTargetPixels(
          normalTarget,
          0,
          0,
          config.frameResolution,
          config.frameResolution,
          normalBuffer,
        );
        const normFlipped = flipRgbaRowsVertical(
          normalBuffer,
          config.frameResolution,
          config.frameResolution,
        );
        const nCanvas = document.createElement('canvas');
        nCanvas.width = config.frameResolution;
        nCanvas.height = config.frameResolution;
        nCanvas
          .getContext('2d')!
          .putImageData(
            new ImageData(new Uint8ClampedArray(normFlipped), config.frameResolution, config.frameResolution),
            0,
            0,
          );
        normalCtx.drawImage(nCanvas, rect.x, rect.y);
      }
    }
  } finally {
    captureScene.overrideMaterial = null;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderTarget.dispose();
    normalTarget?.dispose();
    normalOverrideMat?.dispose();
  }

  const albedoTexture = new THREE.CanvasTexture(albedoCanvas);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.minFilter = config.pixelArtMode ? THREE.NearestFilter : THREE.LinearFilter;
  albedoTexture.magFilter = config.pixelArtMode ? THREE.NearestFilter : THREE.LinearFilter;
  albedoTexture.generateMipmaps = false;
  albedoTexture.needsUpdate = true;

  const manifest = buildGameSpriteManifest(assetName, config, [size.x, size.y, size.z]);
  const bakeTimeMs = Math.max(1, Math.round(performance.now() - startMs));

  return {
    config,
    manifest,
    albedoCanvas,
    normalCanvas,
    albedoTexture,
    frameCanvases,
    bakeTimeMs,
    dispose() {
      albedoTexture.dispose();
    },
  };
}

export interface GameSpriteViewportState {
  readonly directionIndex: number;
  readonly frameIndex: number;
  readonly zoom: number;
  readonly groveMode: boolean;
  readonly showSheetMode: boolean;
  readonly darkBackdrop: boolean;
}

/**
 * Interactive full-viewport 2D Game Stage preview matching the active camera projection style:
 * draws authentic 2:1 isometric diamond tiles, true isometric grid, top-down RPG tiles,
 * sidescroll grass platform + sky horizon, or full spritesheet atlas inspection.
 */
export function renderGameSpriteViewportStage(
  canvas: HTMLCanvasElement,
  baked: BakedGameSpriteResult,
  state: GameSpriteViewportState,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  const style = getGameSpriteStyleSpec(baked.config.styleId);
  const dark = state.darkBackdrop;
  ctx.clearRect(0, 0, width, height);

  // Full Spritesheet inspection mode
  if (state.showSheetMode) {
    ctx.fillStyle = dark ? '#0b1220' : '#eef4f8';
    ctx.fillRect(0, 0, width, height);
    // Checkerboard
    const chk = 16;
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)';
    for (let y = 0; y < height; y += chk) {
      for (let x = ((y / chk) & 1) * chk; x < width; x += chk * 2) {
        ctx.fillRect(x, y, chk, chk);
      }
    }
    const pad = 44;
    const scale =
      Math.min(
        (width - pad * 2) / Math.max(1, baked.albedoCanvas.width),
        (height - pad * 2) / Math.max(1, baked.albedoCanvas.height),
      ) * Math.max(0.5, Math.min(3.5, state.zoom));
    const drawW = baked.albedoCanvas.width * scale;
    const drawH = baked.albedoCanvas.height * scale;
    const ox = (width - drawW) * 0.5;
    const oy = (height - drawH) * 0.5;

    ctx.imageSmoothingEnabled = !baked.config.pixelArtMode;
    ctx.drawImage(baked.albedoCanvas, ox, oy, drawW, drawH);

    // Highlight active frame cell
    const dirIdx = ((state.directionIndex % baked.config.directions) + baked.config.directions) % baked.config.directions;
    const frmIdx = ((state.frameIndex % baked.config.animFrames) + baked.config.animFrames) % baked.config.animFrames;
    const activeRect = baked.manifest.frames.find(
      f => f.directionIndex === dirIdx && f.frameIndex === frmIdx,
    );
    if (activeRect) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        ox + activeRect.x * scale,
        oy + activeRect.y * scale,
        activeRect.width * scale,
        activeRect.height * scale,
      );
    }
    return;
  }

  // Style-matched 2D Game World Stage Backdrop
  if (style.backdrop === 'sidescroll-platform') {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    if (dark) {
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.7, '#1e293b');
      sky.addColorStop(1, '#14261f');
    } else {
      sky.addColorStop(0, '#dff0ff');
      sky.addColorStop(0.68, '#f4f9fc');
      sky.addColorStop(1, '#dbe9dd');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const groundY = Math.round(height * 0.76);
    ctx.fillStyle = dark ? '#1f3b2c' : '#96c989';
    ctx.fillRect(0, groundY, width, 10);
    ctx.fillStyle = dark ? '#2a221c' : '#c6b092';
    ctx.fillRect(0, groundY + 10, width, height - groundY - 10);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  } else {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.55,
      width * 0.05,
      width * 0.5,
      height * 0.55,
      Math.max(width, height) * 0.72,
    );
    if (dark) {
      grad.addColorStop(0, '#1c2b28');
      grad.addColorStop(1, '#0b1318');
    } else {
      grad.addColorStop(0, '#edf5ee');
      grad.addColorStop(1, '#d7e5dc');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(148,163,184,0.16)' : 'rgba(22,78,56,0.14)';
    ctx.lineWidth = 1;
    const cx = width * 0.5;
    const cy = height * 0.58;

    if (style.backdrop === 'iso-2to1' || style.backdrop === 'iso-true') {
      const tileW = style.backdrop === 'iso-2to1' ? 84 : 80;
      const tileH = style.backdrop === 'iso-2to1' ? 42 : 46.2;
      for (let gx = -10; gx <= 10; gx++) {
        for (let gy = -10; gy <= 10; gy++) {
          const sx = cx + (gx - gy) * (tileW * 0.5);
          const sy = cy + (gx + gy) * (tileH * 0.5);
          ctx.beginPath();
          ctx.moveTo(sx, sy - tileH * 0.5);
          ctx.lineTo(sx + tileW * 0.5, sy);
          ctx.lineTo(sx, sy + tileH * 0.5);
          ctx.lineTo(sx - tileW * 0.5, sy);
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (style.backdrop === 'trimetric-grid') {
      const step = 64;
      for (let i = -14; i <= 14; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * step - 600, cy - 260);
        ctx.lineTo(cx + i * step + 600, cy + 360);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + i * step + 600, cy - 220);
        ctx.lineTo(cx + i * step - 600, cy + 380);
        ctx.stroke();
      }
    } else {
      const step = 52;
      for (let gx = step; gx < width; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = step; gy < height; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const dirCount = baked.frameCanvases.length;
  if (dirCount === 0) return;
  const dirIdx = ((state.directionIndex % dirCount) + dirCount) % dirCount;
  const dirRow = baked.frameCanvases[dirIdx]!;
  const frmIdx = ((state.frameIndex % dirRow.length) + dirRow.length) % dirRow.length;
  const sprite = dirRow[frmIdx]!;
  if (!sprite) return;

  ctx.imageSmoothingEnabled = !baked.config.pixelArtMode;
  const baseDrawSize = Math.min(width, height) * 0.52 * Math.max(0.45, Math.min(2.6, state.zoom));
  const anchorY =
    style.backdrop === 'sidescroll-platform' ? Math.round(height * 0.76) : Math.round(height * 0.72);
  const pivotOffsetY = baseDrawSize * baked.config.pivotY;

  if (state.groveMode) {
    // 5-plant Y-sorted mini game scene preview
    const placements: readonly { dx: number; dy: number; scale: number; frameShift: number }[] =
      style.backdrop === 'sidescroll-platform'
        ? [
            { dx: -0.34, dy: -0.02, scale: 0.78, frameShift: 2 },
            { dx: 0.34, dy: -0.02, scale: 0.82, frameShift: 4 },
            { dx: -0.18, dy: 0, scale: 0.92, frameShift: 1 },
            { dx: 0.19, dy: 0, scale: 0.94, frameShift: 3 },
            { dx: 0, dy: 0.01, scale: 1.0, frameShift: 0 },
          ]
        : [
            { dx: -0.22, dy: -0.14, scale: 0.82, frameShift: 2 },
            { dx: 0.22, dy: -0.12, scale: 0.84, frameShift: 4 },
            { dx: -0.26, dy: 0.04, scale: 0.92, frameShift: 1 },
            { dx: 0.25, dy: 0.06, scale: 0.94, frameShift: 3 },
            { dx: 0, dy: 0.12, scale: 1.04, frameShift: 0 },
          ];
    for (const p of placements) {
      const fIdx = (frmIdx + p.frameShift) % dirRow.length;
      const frame = dirRow[fIdx] ?? sprite;
      const s = baseDrawSize * 0.78 * p.scale;
      const x = width * 0.5 + width * p.dx - s * 0.5;
      const y = anchorY + height * p.dy - s * baked.config.pivotY;
      ctx.drawImage(frame, x, y, s, s);
    }
  } else {
    const drawX = width * 0.5 - baseDrawSize * 0.5;
    const drawY = anchorY - pivotOffsetY;
    ctx.drawImage(sprite, drawX, drawY, baseDrawSize, baseDrawSize);

    // Subtle pivot crosshair indicator
    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(52,211,153,0.65)' : 'rgba(5,150,105,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - 8, anchorY);
    ctx.lineTo(width * 0.5 + 8, anchorY);
    ctx.moveTo(width * 0.5, anchorY - 8);
    ctx.lineTo(width * 0.5, anchorY + 8);
    ctx.stroke();
    ctx.restore();
  }
}
