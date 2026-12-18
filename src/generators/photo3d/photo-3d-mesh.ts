import * as THREE from 'three';
import {
  analyzePhotoRgba,
  type PhotoAnalysisResult,
} from '../../core/photo3d/image-analysis';
import {
  buildAxialLatheGeometry,
  buildCrossedCardsGeometry,
  buildDepthReliefGeometry,
  buildLayeredSlicesData,
  buildVoxelSculptGeometry,
  type ReconstructedMeshData,
} from '../../core/photo3d/reconstruct-geometry';
import type { Photo3dReconstructionConfig } from '../../model/assets/impostor';

export interface PhotoRgbaSource {
  name: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface ReconstructedPhotoAsset {
  group: THREE.Group;
  analysis: PhotoAnalysisResult;
  triangles: number;
  drawCalls: number;
  dimensions: readonly [number, number, number];
  dispose(): void;
}

function createRgbaDataTexture(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  isColor: boolean,
): THREE.DataTexture {
  const buffer = new Uint8Array(rgba.length);
  buffer.set(rgba);
  const texture = new THREE.DataTexture(buffer, width, height, THREE.RGBAFormat);
  texture.flipY = true;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function toBufferGeometry(data: ReconstructedMeshData): THREE.BufferGeometry {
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
 * Reconstructs a Three.js 3D asset from a single photo (plus optional 2nd side/back photo)
 * using one of 5 distinct Photo-to-3D techniques:
 * - depth-relief: Sculpted front/back inflated mesh with synthesized normal map
 * - crossed-cards: Ultra-lightweight 2-4 curved intersecting foliage/prop billboards
 * - layered-slices: 4-12 parallel depth-banded parallax volumetric shells
 * - axial-lathe: 360° solid revolution from silhouette profile with cylindrical UV wrap
 * - voxel-sculpt: Culled 3D color-baked voxel sculpture
 */
export function buildPhoto3dAsset(
  source: PhotoRgbaSource,
  config: Photo3dReconstructionConfig,
  secondarySource?: PhotoRgbaSource,
): ReconstructedPhotoAsset {
  const analysis = analyzePhotoRgba(source.rgba, source.width, source.height, {
    bgRemovalEnabled: config.bgRemovalEnabled,
    bgThreshold: config.bgThreshold,
    shadingWeight: config.shadingWeight,
    smoothIterations: config.smoothIterations,
  });

  const group = new THREE.Group();
  group.name = `photo3d-${config.technique}`;
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  let totalTriangles = 0;

  if (config.technique === 'layered-slices') {
    const layered = buildLayeredSlicesData(analysis, config);
    const normalTex = createRgbaDataTexture(analysis.normalRgba, analysis.width, analysis.height, false);
    disposableTextures.push(normalTex);

    const planeGeo = new THREE.PlaneGeometry(layered.planeWidth, layered.planeHeight, 1, 1);
    planeGeo.translate(0, layered.planeHeight * 0.5, 0);
    disposableGeometries.push(planeGeo);

    for (const slice of layered.slices) {
      const sliceTex = createRgbaDataTexture(slice.rgba, slice.width, slice.height, true);
      disposableTextures.push(sliceTex);

      const mat = new THREE.MeshStandardMaterial({
        name: `photo-slice-${slice.sliceIndex}`,
        map: sliceTex,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        alphaTest: 0.32,
        roughness: 0.78,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      disposableMaterials.push(mat);

      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.name = `slice-${slice.sliceIndex}`;
      mesh.position.z = slice.zOffset;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      totalTriangles += 2;
    }

    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    return {
      group,
      analysis,
      triangles: totalTriangles,
      drawCalls: layered.slices.length,
      dimensions: [size.x, size.y, size.z],
      dispose() {
        for (const g of disposableGeometries) g.dispose();
        for (const m of disposableMaterials) m.dispose();
        for (const t of disposableTextures) t.dispose();
      },
    };
  }

  if (config.technique === 'voxel-sculpt') {
    const voxelData = buildVoxelSculptGeometry(analysis, config);
    const geometry = toBufferGeometry(voxelData);
    const material = new THREE.MeshStandardMaterial({
      name: 'photo-voxel-sculpt',
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.02,
      flatShading: true,
    });
    disposableGeometries.push(geometry);
    disposableMaterials.push(material);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'photo-voxel-mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    return {
      group,
      analysis,
      triangles: voxelData.triangleCount,
      drawCalls: 1,
      dimensions: voxelData.bounds.dimensions,
      dispose() {
        for (const g of disposableGeometries) g.dispose();
        for (const m of disposableMaterials) m.dispose();
      },
    };
  }

  // Techniques using the photo albedo + synthesized Sobel normal map
  const albedoTex = createRgbaDataTexture(analysis.rgba, analysis.width, analysis.height, true);
  const normalTex = createRgbaDataTexture(analysis.normalRgba, analysis.width, analysis.height, false);
  disposableTextures.push(albedoTex, normalTex);

  if (config.technique === 'crossed-cards' && secondarySource) {
    // True 2-photo orthogonal crossed cards: Photo 1 at 0°, Photo 2 at 90°!
    const secondaryAnalysis = analyzePhotoRgba(
      secondarySource.rgba,
      secondarySource.width,
      secondarySource.height,
      {
        bgRemovalEnabled: config.bgRemovalEnabled,
        bgThreshold: config.bgThreshold,
        shadingWeight: config.shadingWeight,
        smoothIterations: config.smoothIterations,
      },
    );
    const secAlbedo = createRgbaDataTexture(secondaryAnalysis.rgba, secondaryAnalysis.width, secondaryAnalysis.height, true);
    const secNormal = createRgbaDataTexture(secondaryAnalysis.normalRgba, secondaryAnalysis.width, secondaryAnalysis.height, false);
    disposableTextures.push(secAlbedo, secNormal);

    const singleCardConfig: Photo3dReconstructionConfig = { ...config, cardCount: 2 };
    const cardA = buildCrossedCardsGeometry(analysis, { ...singleCardConfig, cardCount: 1 });
    const cardB = buildCrossedCardsGeometry(secondaryAnalysis, { ...singleCardConfig, cardCount: 1 });

    const geoA = toBufferGeometry(cardA);
    const geoB = toBufferGeometry(cardB);
    geoB.rotateY(Math.PI * 0.5);
    disposableGeometries.push(geoA, geoB);

    const matA = new THREE.MeshStandardMaterial({
      name: 'photo-card-front',
      map: albedoTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      alphaTest: 0.35,
      roughness: 0.8,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const matB = new THREE.MeshStandardMaterial({
      name: 'photo-card-side',
      map: secAlbedo,
      normalMap: secNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      alphaTest: 0.35,
      roughness: 0.8,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    disposableMaterials.push(matA, matB);

    const meshA = new THREE.Mesh(geoA, matA);
    meshA.name = 'photo-card-front';
    meshA.castShadow = true;
    meshA.receiveShadow = true;

    const meshB = new THREE.Mesh(geoB, matB);
    meshB.name = 'photo-card-side';
    meshB.castShadow = true;
    meshB.receiveShadow = true;

    group.add(meshA, meshB);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    return {
      group,
      analysis,
      triangles: cardA.triangleCount + cardB.triangleCount,
      drawCalls: 2,
      dimensions: [size.x, size.y, size.z],
      dispose() {
        for (const g of disposableGeometries) g.dispose();
        for (const m of disposableMaterials) m.dispose();
        for (const t of disposableTextures) t.dispose();
      },
    };
  }

  const meshData =
    config.technique === 'axial-lathe'
      ? buildAxialLatheGeometry(analysis, config)
      : config.technique === 'crossed-cards'
        ? buildCrossedCardsGeometry(analysis, config)
        : buildDepthReliefGeometry(analysis, config);

  const geometry = toBufferGeometry(meshData);
  const material = new THREE.MeshStandardMaterial({
    name: `photo-${config.technique}`,
    map: albedoTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(config.technique === 'crossed-cards' ? 0.65 : 0.55, 0.55),
    alphaTest: config.technique === 'crossed-cards' ? 0.36 : 0,
    roughness: 0.8,
    metalness: 0.0,
    side: config.technique === 'crossed-cards' || !config.doubleSidedRelief ? THREE.DoubleSide : THREE.FrontSide,
  });
  disposableGeometries.push(geometry);
  disposableMaterials.push(material);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `photo-${config.technique}-mesh`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return {
    group,
    analysis,
    triangles: meshData.triangleCount,
    drawCalls: 1,
    dimensions: meshData.bounds.dimensions,
    dispose() {
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
