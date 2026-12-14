import * as THREE from 'three';
import { computeStackedLayerTransform } from '../../core/spritestack/sprite-stack-math';
import type { BakedSpriteStackResult } from './sprite-stack-baker';

export interface SpriteStack3dPreview {
  readonly group: THREE.Group;
  readonly triangles: number;
  setExploded(exploded: boolean): void;
  dispose(): void;
}

/**
 * Renders the baked Sprite Stack slices on a 2D HTML5 Canvas using authentic
 * danielwh2/sprite-stacking layer projection (rotation + vertical pitch + pixel-crisp drawImage).
 */
export function renderSpriteStack2dTurntable(
  canvas: HTMLCanvasElement,
  baked: BakedSpriteStackResult,
  yawRad: number,
  options: {
    pitchDeg?: number;
    layerSpacingPx?: number;
    zoom?: number;
    darkBackdrop?: boolean;
  } = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width;
  const height = canvas.height;
  const { config, sliceCanvases } = baked;
  const sliceCount = sliceCanvases.length;
  if (sliceCount === 0) return;

  const pitchDeg = options.pitchDeg ?? config.pitchDeg;
  const layerSpacingPx = options.layerSpacingPx ?? config.layerSpacingPx;
  const zoom = Math.max(0.55, Math.min(2.4, options.zoom ?? 1.0));

  // Subtle retro studio stage backdrop
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.62,
    width * 0.06,
    width * 0.5,
    height * 0.55,
    width * 0.68,
  );
  if (options.darkBackdrop) {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0b1220');
  } else {
    grad.addColorStop(0, '#f4f8fb');
    grad.addColorStop(1, '#dce7f2');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle pixel grid floor reference
  ctx.save();
  ctx.strokeStyle = options.darkBackdrop ? 'rgba(148,163,184,0.12)' : 'rgba(51,65,85,0.09)';
  ctx.lineWidth = 1;
  const gridStep = 24;
  for (let gx = gridStep; gx < width; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = gridStep; gy < height; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.restore();

  const res = config.sliceResolution;
  const baseScale = (Math.min(width, height) / (res * 1.44)) * zoom;

  // Estimate full vertical stack height so the stack stays visually centered regardless of slice count
  const topTransform = computeStackedLayerTransform(
    sliceCount - 1,
    sliceCount,
    yawRad,
    pitchDeg,
    layerSpacingPx,
    config.heightShading,
  );
  const stackHeightPx = Math.abs(topTransform.offsetY) * baseScale;
  const centerX = width * 0.5;
  const baseY = Math.min(height * 0.87, height * 0.54 + stackHeightPx * 0.48);

  // Ground contact drop shadow under slice 0
  if (config.dropShadow) {
    ctx.save();
    ctx.translate(centerX, baseY + 3);
    ctx.scale(1, Math.max(0.24, topTransform.scaleY));
    ctx.beginPath();
    ctx.arc(0, 0, res * baseScale * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = options.darkBackdrop ? 'rgba(2,6,23,0.48)' : 'rgba(15,23,42,0.18)';
    ctx.fill();
    ctx.restore();
  }

  ctx.imageSmoothingEnabled = !config.pixelArtMode;

  for (let i = 0; i < sliceCount; i++) {
    const sliceCanvas = sliceCanvases[i]!;
    const tf = computeStackedLayerTransform(
      i,
      sliceCount,
      yawRad,
      pitchDeg,
      layerSpacingPx,
      config.heightShading,
    );
    ctx.save();
    ctx.translate(centerX, baseY + tf.offsetY * baseScale);
    ctx.scale(baseScale, baseScale * tf.scaleY);
    ctx.rotate(tf.rotationRad);
    ctx.drawImage(sliceCanvas, -res * 0.5, -res * 0.5, res, res);
    ctx.restore();
  }
}

/**
 * Builds a single merged Three.js BufferGeometry containing N stacked horizontal slice quads
 * sampling their exact UV rectangles from the baked Sprite Stack spritesheet (1 draw call!).
 */
function createStackedPlanesGeometry(
  baked: BakedSpriteStackResult,
  exploded: boolean,
): THREE.BufferGeometry {
  const { manifest } = baked;
  const count = manifest.sliceCount;
  const halfSize = manifest.footprintDiameterMeters * 0.5;
  const totalHeight = Math.max(0.25, manifest.worldDimensions[1]) * (exploded ? 1.55 : 1.0);
  const stepY = totalHeight / Math.max(1, count);

  const positions = new Float32Array(count * 4 * 3);
  const normals = new Float32Array(count * 4 * 3);
  const uvs = new Float32Array(count * 4 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const rect = manifest.slices[i]!;
    const y = (i + 0.5) * stepY;
    const vBase = i * 4;

    // Quad lying in XZ plane, facing +Y (UV v=0 is bottom in WebGL textures, Canvas y=0 is top -> flip V!)
    const u0 = rect.u0;
    const u1 = rect.u1;
    const vTop = 1 - rect.v0;
    const vBottom = 1 - rect.v1;

    const coords: readonly [number, number, number, number, number][] = [
      [-halfSize, y, -halfSize, u0, vTop],
      [halfSize, y, -halfSize, u1, vTop],
      [halfSize, y, halfSize, u1, vBottom],
      [-halfSize, y, halfSize, u0, vBottom],
    ];

    for (let k = 0; k < 4; k++) {
      const [px, py, pz, u, v] = coords[k]!;
      const pIdx = (vBase + k) * 3;
      positions[pIdx] = px;
      positions[pIdx + 1] = py;
      positions[pIdx + 2] = pz;
      normals[pIdx] = 0;
      normals[pIdx + 1] = 1;
      normals[pIdx + 2] = 0;
      const uvIdx = (vBase + k) * 2;
      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
    }

    indices.push(vBase, vBase + 2, vBase + 1, vBase, vBase + 3, vBase + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates a Three.js interactive 3D representation of the Sprite Stack (1× or 16× grove),
 * sharing one merged geometry + one spritesheet material (1 draw call even for 16×!).
 */
export function createSpriteStack3dPreview(
  baked: BakedSpriteStackResult,
  instanceCount: 1 | 16 = 1,
  exploded = false,
): SpriteStack3dPreview {
  const group = new THREE.Group();
  let currentGeo = createStackedPlanesGeometry(baked, exploded);
  const material = new THREE.MeshBasicMaterial({
    map: baked.sheetTexture,
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
  });

  let mesh: THREE.Mesh | THREE.InstancedMesh;
  if (instanceCount === 1) {
    mesh = new THREE.Mesh(currentGeo, material);
    group.add(mesh);
  } else {
    const inst = new THREE.InstancedMesh(currentGeo, material, instanceCount);
    const span = Math.max(2.0, baked.manifest.footprintDiameterMeters * 1.18);
    const grid = 4;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const jitterX = Math.sin(idx * 12.9898) * span * 0.14;
        const jitterZ = Math.cos(idx * 78.233) * span * 0.14;
        dummy.position.set(
          (c - (grid - 1) * 0.5) * span + jitterX,
          0,
          (r - (grid - 1) * 0.5) * span + jitterZ,
        );
        dummy.rotation.set(0, idx * 0.92, 0);
        const s = 0.86 + ((idx * 37) % 10) * 0.03;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    mesh = inst;
    group.add(inst);
  }

  return {
    group,
    triangles: baked.manifest.sliceCount * 2 * instanceCount,
    setExploded(nextExploded: boolean) {
      const nextGeo = createStackedPlanesGeometry(baked, nextExploded);
      mesh.geometry = nextGeo;
      currentGeo.dispose();
      currentGeo = nextGeo;
    },
    dispose() {
      currentGeo.dispose();
      material.dispose();
    },
  };
}
