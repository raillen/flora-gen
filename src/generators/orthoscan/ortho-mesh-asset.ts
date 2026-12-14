import * as THREE from 'three';
import {
  reconstructOrthoShrinkWrap,
  reconstructOrthoSurfaceNets,
  reconstructOrthoVoxelHull,
  type OrthoWorldSpaceBounds,
  type PreparedOrthoView,
} from '../../core/orthoscan/ortho-reconstruct';
import {
  bakeOrthoProjectedTextureAtlas,
  type BakedOrthoTextureMaps,
} from '../../core/orthoscan/ortho-texture-baker';
import type { ReconstructedMeshData } from '../../core/photo3d/reconstruct-geometry';
import { clampOrthoScanConfig, type OrthoScanConfig } from '../../model/assets/orthoscan';

export interface ReconstructedOrthoScanAsset {
  readonly group: THREE.Group;
  readonly config: OrthoScanConfig;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly dimensions: readonly [number, number, number];
  readonly maps?: BakedOrthoTextureMaps;
  readonly albedoCanvas?: HTMLCanvasElement;
  readonly normalCanvas?: HTMLCanvasElement;
  readonly roughnessCanvas?: HTMLCanvasElement;
  readonly rebuildTimeMs: number;
  dispose(): void;
}

function rgbaToCanvas(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }
  return canvas;
}

function createAtlasCanvasTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function toThreeBufferGeometry(data: ReconstructedMeshData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  if (data.colors) {
    geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  }
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Reconstructs a real textured Three.js 3D mesh asset from a set of orthogonal photographs
 * and depth estimates, baking a 3×2 Tri-Planar UV Texture Atlas (Albedo + Normal + Roughness)
 * directly by projecting the multi-view photographs onto every reconstructed triangle.
 */
export function buildOrthoScanMeshAsset(
  views: readonly PreparedOrthoView[],
  bounds: OrthoWorldSpaceBounds,
  rawConfig: Partial<OrthoScanConfig>,
): ReconstructedOrthoScanAsset {
  const startMs = performance.now();
  const config = clampOrthoScanConfig(rawConfig);

  const group = new THREE.Group();
  group.name = `orthoscan-${config.method}`;

  if (config.method === 'ortho-voxel-hull') {
    const voxelMesh = reconstructOrthoVoxelHull(views, bounds, config);
    const geometry = toThreeBufferGeometry(voxelMesh);
    const material = new THREE.MeshStandardMaterial({
      name: 'orthoscan-voxel-hull',
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.02,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'orthoscan-voxel-mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    return {
      group,
      config,
      triangles: voxelMesh.triangleCount,
      drawCalls: 1,
      dimensions: voxelMesh.bounds.dimensions,
      rebuildTimeMs: Math.max(1, Math.round(performance.now() - startMs)),
      dispose() {
        geometry.dispose();
        material.dispose();
      },
    };
  }

  // Organic Surface Nets or Ray-Marched Shrink-Wrap + Multi-View Projected Texture Atlas
  const rawMesh =
    config.method === 'ortho-shrinkwrap'
      ? reconstructOrthoShrinkWrap(views, bounds, config)
      : reconstructOrthoSurfaceNets(views, bounds, config);

  const { mesh: unwrapped, maps } = bakeOrthoProjectedTextureAtlas(rawMesh, views, bounds, config.atlasResolution);

  const albedoCanvas = rgbaToCanvas(maps.albedoRgba, maps.width, maps.height);
  const normalCanvas = rgbaToCanvas(maps.normalRgba, maps.width, maps.height);
  const roughnessCanvas = rgbaToCanvas(maps.roughnessRgba, maps.width, maps.height);

  const albedoTexture = createAtlasCanvasTexture(albedoCanvas, true);
  const normalTexture = createAtlasCanvasTexture(normalCanvas, false);
  const roughnessTexture = createAtlasCanvasTexture(roughnessCanvas, false);

  const geometry = toThreeBufferGeometry(unwrapped);
  const material = new THREE.MeshStandardMaterial({
    name: `orthoscan-${config.method}`,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: roughnessTexture,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `orthoscan-${config.method}-mesh`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return {
    group,
    config,
    triangles: unwrapped.triangleCount,
    drawCalls: 1,
    dimensions: unwrapped.bounds.dimensions,
    maps,
    albedoCanvas,
    normalCanvas,
    roughnessCanvas,
    rebuildTimeMs: Math.max(1, Math.round(performance.now() - startMs)),
    dispose() {
      geometry.dispose();
      material.dispose();
      albedoTexture.dispose();
      normalTexture.dispose();
      roughnessTexture.dispose();
    },
  };
}
