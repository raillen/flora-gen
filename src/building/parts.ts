import * as Three from 'three';
import type { BuildingParameters } from '../model/parameters';
import type { BuildingMaterials } from './materials';
import { prepareFlatGeometry } from './geometry';
import type { Coordinates } from './geometry';

export interface FloorPlacement {
  index: number;
  width: number;
  depth: number;
  baseY: number;
  isSetback: boolean;
  offsetZ: number;
}

export interface SmokePuff {
  mesh: Three.Mesh;
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
}

export interface BuildingContext {
  parameters: BuildingParameters;
  materials: BuildingMaterials;
  buildingGroup: Three.Group;
  smokeGroup: Three.Group;
  smokePuffs: SmokePuff[];
  addPart: ReturnType<typeof createPartWriter>;
}

export function createPartWriter(outlineMaterial: Three.ShaderMaterial | null) {
  return function addPart(
    parent: Three.Object3D,
    geometry: Three.BufferGeometry,
    material: Three.Material,
    position: Coordinates = [0, 0, 0],
    rotation: Coordinates = [0, 0, 0],
    name = 'Part',
    allowOutline = true,
    tileScale = 0.45,
  ) {
    const mesh = new Three.Mesh(prepareFlatGeometry(geometry, tileScale), material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.name = name;
    const isShaderGlass = material instanceof Three.ShaderMaterial && material.uniforms.glassEnabled?.value === 1;
    const isTransparent = material.transparent && (material.opacity < 0.9 || isShaderGlass);
    mesh.castShadow = !isTransparent;
    mesh.receiveShadow = !isTransparent;
    parent.add(mesh);

    if (outlineMaterial && allowOutline && !isTransparent) {
      const outlineGeometry = geometry.clone();
      outlineGeometry.computeVertexNormals();
      const outline = new Three.Mesh(outlineGeometry, outlineMaterial);
      outline.userData.isOutline = true;
      mesh.add(outline);
    }
    return mesh;
  };
}

export function isAssetMesh(object: Three.Object3D): object is Three.Mesh {
  return object instanceof Three.Mesh && object.userData.isOutline !== true;
}
