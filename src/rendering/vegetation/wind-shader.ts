/**
 * Packed RGBA8 GPU Wind Shader & Synchronized Animated Wind Shadows (Three.js r128).
 *
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/leaf-wind.js` & `src/wind.js`),
 * ported cleanly to Three.js r128 with `InstancedMesh` compatibility and synchronized
 * `customDepthMaterial` + `customDistanceMaterial` shadow passes so cast shadows sway with leaves.
 */

import * as Three from 'three';

export interface GpuWindUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
  uWindDir: { value: Three.Vector2 };
  uWindHeight: { value: number };
}

export interface GpuWindHandle {
  readonly uniforms: GpuWindUniforms;
  setWind(time: number, strength: number, directionRadians: number): void;
  dispose(): void;
}

const WIND_ATTRIBUTE_NAME = 'aWindData';

function clampUnit(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function hashPosition(x: number, y: number, z: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Packs per-vertex wind parameters into a compact normalized RGBA8 attribute (`aWindData`):
 * - R: base-to-tip sway weight [0..1]
 * - G: spatial phase offset [0..1]
 * - B: branch/leaf high-frequency flutter flexibility [0..1]
 * - A: normalized crown span / height weight [0..1]
 */
export function attachPackedWindAttribute(
  geometry: Three.BufferGeometry,
  weights: ArrayLike<number> | undefined,
  treeHeight: number,
  isFoliageLike: boolean,
): Three.BufferAttribute {
  const positionAttr = geometry.getAttribute('position');
  const count = positionAttr ? positionAttr.count : 0;
  const packed = new Uint8Array(count * 4);
  const invHeight = 1 / Math.max(0.5, treeHeight);

  for (let i = 0; i < count; i++) {
    const x = positionAttr.getX(i);
    const y = positionAttr.getY(i);
    const z = positionAttr.getZ(i);

    const hNorm = clampUnit(y * invHeight);
    const radialNorm = clampUnit(Math.hypot(x, z) * invHeight * 1.4);
    const rawWeight = weights && i < weights.length ? (weights[i] ?? 0) : hNorm * hNorm * 0.55;
    const baseWeight = clampUnit(isFoliageLike ? Math.max(rawWeight, hNorm * 0.65) : Math.max(rawWeight * 0.55, hNorm * hNorm * 0.35));
    const phase = hashPosition(Math.round(x * 4) * 0.25, Math.round(y * 4) * 0.25, Math.round(z * 4) * 0.25);
    const flutter = isFoliageLike ? clampUnit(0.45 + radialNorm * 0.55) : clampUnit(hNorm * 0.18);
    const span = clampUnit(hNorm * 0.72 + radialNorm * 0.28);

    const o = i * 4;
    packed[o] = Math.round(baseWeight * 255);
    packed[o + 1] = Math.round(phase * 255);
    packed[o + 2] = Math.round(flutter * 255);
    packed[o + 3] = Math.round(span * 255);
  }

  const attribute = new Three.BufferAttribute(packed, 4, true);
  geometry.setAttribute(WIND_ATTRIBUTE_NAME, attribute);
  return attribute;
}

const WIND_VERTEX_PREAMBLE = `
attribute vec4 aWindData;
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;
uniform float uWindHeight;
`;

const WIND_VERTEX_DISPLACEMENT = `
#include <begin_vertex>
if (uWindStrength > 0.0005) {
  float wBend = aWindData.r;
  float wPhase = aWindData.g * 6.2831853;
  float wFlutter = aWindData.b;
  float wSpan = aWindData.a;

  // World-space seed offset supports both regular Meshes and InstancedMesh groves.
  vec3 windOrigin = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
  #ifdef USE_INSTANCING
    windOrigin += vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  #endif
  float instancePhase = dot(windOrigin.xz, vec2(0.37, 0.53));

  float gust = sin(uWindTime * 1.15 + instancePhase + wSpan * 2.1) * 0.55
             + sin(uWindTime * 2.35 + instancePhase * 1.7 + wPhase) * 0.30
             + 0.28;
  float swayAmp = uWindStrength * (0.045 + uWindHeight * 0.022) * wBend * wSpan;
  vec2 perpDir = vec2(-uWindDir.y, uWindDir.x);

  float flutterWave = sin(uWindTime * 5.8 + wPhase * 3.0 + position.x * 4.5 + position.z * 4.5);
  float flutterAmp = uWindStrength * 0.032 * wFlutter * wBend;

  transformed.x += uWindDir.x * gust * swayAmp + perpDir.x * flutterWave * flutterAmp;
  transformed.z += uWindDir.y * gust * swayAmp + perpDir.y * flutterWave * flutterAmp;
  transformed.y += (cos(uWindTime * 2.1 + wPhase) * 0.35 - abs(gust) * 0.16) * swayAmp * 0.45;
}
`;

function patchMaterialWithWind(
  material: Three.Material,
  uniforms: GpuWindUniforms,
  cacheTag: string,
): void {
  const previousCompile = material.onBeforeCompile;
  const previousCacheKey = material.customProgramCacheKey?.bind(material);

  material.onBeforeCompile = (shader, renderer) => {
    if (previousCompile) {
      previousCompile(shader, renderer);
    }
    shader.uniforms.uWindTime = uniforms.uWindTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uWindDir = uniforms.uWindDir;
    shader.uniforms.uWindHeight = uniforms.uWindHeight;

    if (!shader.vertexShader.includes('attribute vec4 aWindData')) {
      shader.vertexShader = `${WIND_VERTEX_PREAMBLE}\n${shader.vertexShader}`;
    }
    if (!shader.vertexShader.includes('uWindStrength > 0.0005')) {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', WIND_VERTEX_DISPLACEMENT);
    }
  };

  material.customProgramCacheKey = () => {
    const base = previousCacheKey ? previousCacheKey() : '';
    return `${base}|flora-gpu-wind-v1-${cacheTag}`;
  };
  material.needsUpdate = true;
}

/**
 * Installs synchronized GPU vertex wind across a vegetation group AND attaches matching
 * `customDepthMaterial` & `customDistanceMaterial` so directional/point shadows sway in lockstep.
 */
export function attachGpuWindToGroup(
  group: Three.Object3D,
  treeHeight: number,
  weightsByMesh?: ReadonlyMap<Three.Mesh, ArrayLike<number>>,
): GpuWindHandle {
  const uniforms: GpuWindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0 },
    uWindDir: { value: new Three.Vector2(Math.cos(0.5), Math.sin(0.5)) },
    uWindHeight: { value: Math.max(0.5, treeHeight) },
  };

  const createdShadowMaterials: Three.Material[] = [];

  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const geometry = object.geometry as Three.BufferGeometry | undefined;
    if (!geometry || !geometry.getAttribute('position')) return;

    const lowerName = object.name.toLowerCase();
    const isFoliageLike =
      lowerName.includes('foliage')
      || lowerName.includes('flower')
      || lowerName.includes('corolla')
      || lowerName.includes('leaf')
      || lowerName.includes('petal');

    if (!geometry.getAttribute(WIND_ATTRIBUTE_NAME)) {
      attachPackedWindAttribute(geometry, weightsByMesh?.get(object), treeHeight, isFoliageLike);
    }

    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const primaryMat = materials[0] as Three.MeshStandardMaterial | undefined;

    for (const mat of materials) {
      if (mat instanceof Three.MeshStandardMaterial || mat instanceof Three.MeshLambertMaterial || mat instanceof Three.MeshPhysicalMaterial) {
        patchMaterialWithWind(mat, uniforms, isFoliageLike ? 'leaf' : 'wood');
      }
    }

    // Create alpha-tested depth & distance shadow materials driven by the exact same wind uniforms.
    const depthMat = new Three.MeshDepthMaterial({
      depthPacking: Three.RGBADepthPacking,
      map: primaryMat?.map ?? null,
      alphaTest: primaryMat?.alphaTest ?? 0,
      side: primaryMat?.side ?? Three.FrontSide,
    });
    patchMaterialWithWind(depthMat, uniforms, `depth-${primaryMat?.alphaTest ? 'cutout' : 'solid'}`);
    object.customDepthMaterial = depthMat;
    createdShadowMaterials.push(depthMat);

    const distanceMat = new Three.MeshDistanceMaterial({
      map: primaryMat?.map ?? null,
      alphaTest: primaryMat?.alphaTest ?? 0,
      side: primaryMat?.side ?? Three.FrontSide,
    });
    patchMaterialWithWind(distanceMat, uniforms, `dist-${primaryMat?.alphaTest ? 'cutout' : 'solid'}`);
    object.customDistanceMaterial = distanceMat;
    createdShadowMaterials.push(distanceMat);
  });

  return {
    uniforms,
    setWind(time: number, strength: number, directionRadians: number) {
      uniforms.uWindTime.value = time;
      uniforms.uWindStrength.value = Math.max(0, Math.min(1, strength));
      uniforms.uWindDir.value.set(Math.cos(directionRadians), Math.sin(directionRadians));
    },
    dispose() {
      for (const mat of createdShadowMaterials) {
        mat.dispose();
      }
    },
  };
}
