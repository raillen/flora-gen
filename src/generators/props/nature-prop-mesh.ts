import * as Three from 'three';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { clamp } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { generateCropPropBuffers } from './crop-generator';
import { generateFlowerPropBuffers } from './flower-generator';
import { generateFruitPropBuffers } from './fruit-generator';
import { generateGrassPropBuffers } from './grass-generator';
import { generateHerbPropBuffers } from './herb-generator';
import { generateVegetablePropBuffers } from './vegetable-generator';
import { generateWildFloraPropBuffers } from './wild-flora-generator';

export interface PropTextureSet {
  readonly map?: Three.Texture;
  readonly normalMap?: Three.Texture;
  readonly roughnessMap?: Three.Texture;
  readonly aoMap?: Three.Texture;
}

export type PropTextureProvider = (slot: PropMeshSlot) => PropTextureSet | undefined;

export interface NaturePropAsset {
  readonly recipe: NaturePropRecipe;
  readonly group: Three.Group;
  readonly triangleCount: number;
  readonly triangles: number;
  readonly meshCount: number;
  readonly activeSlots: readonly PropMeshSlot[];
  readonly metadata: {
    readonly dimensions: [number, number, number];
    readonly materialSlots: readonly PropMeshSlot[];
  };
  readonly flowerFocus?: [number, number, number];
  updateWind(timeSeconds: number, strength: number): void;
  setWind(timeSeconds: number, strength: number, direction?: number): void;
  dispose(): void;
}

interface WindTarget {
  geometry: Three.BufferGeometry;
  rest: Float32Array;
  live: Float32Array;
  weights: Float32Array;
}

export function generateNaturePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  switch (recipe.category) {
    case 'flowers':
      return generateFlowerPropBuffers(recipe);
    case 'grasses':
      return generateGrassPropBuffers(recipe);
    case 'wild-flora':
      return generateWildFloraPropBuffers(recipe);
    case 'vegetables':
      return generateVegetablePropBuffers(recipe);
    case 'fruits':
      return generateFruitPropBuffers(recipe);
    case 'herbs':
      return generateHerbPropBuffers(recipe);
    case 'crops':
      return generateCropPropBuffers(recipe);
  }
}

/** Converts a mesh buffer into a crisp voxelized block shell when Voxel art style is active. */
function buildVoxelGeometryFromBuffer(data: PlantMeshBuffers<PropMeshSlot>, voxelSize: number): Three.BufferGeometry {
  const occupied = new Map<string, [number, number, number, number, number, number, number]>();
  const vertCount = data.positions.length / 3;
  const inv = 1 / Math.max(0.015, voxelSize);

  const addSample = (px: number, py: number, pz: number, r: number, g: number, b: number) => {
    const gx = Math.round(px * inv);
    const gy = Math.max(0, Math.round(py * inv));
    const gz = Math.round(pz * inv);
    const key = `${gx},${gy},${gz}`;
    const existing = occupied.get(key);
    if (existing) {
      existing[3] += r;
      existing[4] += g;
      existing[5] += b;
      existing[6] += 1;
    } else {
      occupied.set(key, [gx, gy, gz, r, g, b, 1]);
    }
  };

  for (let i = 0; i < vertCount; i++) {
    addSample(
      data.positions[i * 3]!,
      data.positions[i * 3 + 1]!,
      data.positions[i * 3 + 2]!,
      data.colors[i * 3]!,
      data.colors[i * 3 + 1]!,
      data.colors[i * 3 + 2]!,
    );
  }
  for (let t = 0; t < data.indices.length; t += 3) {
    const ia = data.indices[t]! * 3;
    const ib = data.indices[t + 1]! * 3;
    const ic = data.indices[t + 2]! * 3;
    addSample(
      (data.positions[ia]! + data.positions[ib]! + data.positions[ic]!) / 3,
      (data.positions[ia + 1]! + data.positions[ib + 1]! + data.positions[ic + 1]!) / 3,
      (data.positions[ia + 2]! + data.positions[ib + 2]! + data.positions[ic + 2]!) / 3,
      (data.colors[ia]! + data.colors[ib]! + data.colors[ic]!) / 3,
      (data.colors[ia + 1]! + data.colors[ib + 1]! + data.colors[ic + 1]!) / 3,
      (data.colors[ia + 2]! + data.colors[ib + 2]! + data.colors[ic + 2]!) / 3,
    );
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const h = voxelSize * 0.5;

  const dirs: { d: [number, number, number]; v: [number, number, number][]; s: number }[] = [
    { d: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]], s: 0.94 },
    { d: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]], s: 0.90 },
    { d: [0, 1, 0], v: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]], s: 1.06 },
    { d: [0, -1, 0], v: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]], s: 0.72 },
    { d: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]], s: 0.98 },
    { d: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]], s: 0.88 },
  ];

  for (const [gx, gy, gz, rSum, gSum, bSum, count] of occupied.values()) {
    const cx = gx * voxelSize;
    const cy = gy * voxelSize + h;
    const cz = gz * voxelSize;
    const r = rSum / count;
    const g = gSum / count;
    const b = bSum / count;

    for (const face of dirs) {
      const nKey = `${gx + face.d[0]},${gy + face.d[1]},${gz + face.d[2]}`;
      if (occupied.has(nKey)) continue;
      const base = positions.length / 3;
      const faceUv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let i = 0; i < 4; i++) {
        const corner = face.v[i]!;
        positions.push(cx + corner[0], cy + corner[1], cz + corner[2]);
        normals.push(face.d[0], face.d[1], face.d[2]);
        colors.push(r * face.s, g * face.s, b * face.s);
        uvs.push(faceUv[i]![0], faceUv[i]![1]);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Three.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Three.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('uv2', new Three.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createToonGradientTexture(): Three.DataTexture {
  const data = new Uint8Array([92, 92, 92, 255, 168, 168, 168, 255, 224, 224, 224, 255, 255, 255, 255, 255]);
  const tex = new Three.DataTexture(data, 4, 1, Three.RGBAFormat);
  tex.minFilter = Three.NearestFilter;
  tex.magFilter = Three.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createNaturePropAsset(
  recipe: NaturePropRecipe,
  getTextures?: PropTextureProvider,
): NaturePropAsset {
  const buffers = generateNaturePropBuffers(recipe);
  const group = new Three.Group();
  group.name = `nature-prop:${recipe.category}:${recipe.parameters.variant}`;

  const disposables: { dispose(): void }[] = [];
  const windTargets: WindTarget[] = [];
  const activeSlots: PropMeshSlot[] = [];
  let triangleCount = 0;

  const isVoxel = recipe.style === 'voxel';
  const isToon = recipe.style === 'toon';
  const isLowPoly = recipe.style === 'low-poly';
  const isCartoon = recipe.style === 'cartoon';
  const isRetro = recipe.style === 'retro-ps1';
  const isHandPainted = recipe.style === 'hand-painted';
  const toonGrad = isToon ? createToonGradientTexture() : undefined;
  if (toonGrad) disposables.push(toonGrad);

  const refSpan = Math.max(0.25, recipe.parameters.width, recipe.parameters.height);
  const voxelSize = refSpan / (recipe.lod === 0 ? 22 : recipe.lod === 1 ? 15 : 10);

  for (const data of buffers) {
    if (data.positions.length === 0 || data.indices.length === 0) continue;
    activeSlots.push(data.name);

    let geometry: Three.BufferGeometry;
    let windTarget: WindTarget | undefined;

    if (isVoxel) {
      geometry = buildVoxelGeometryFromBuffer(data, voxelSize);
    } else {
      geometry = new Three.BufferGeometry();
      const rest = new Float32Array(data.positions);
      if (isRetro) {
        const snap = refSpan * 0.012;
        for (let i = 0; i < rest.length; i++) {
          rest[i] = Math.round(rest[i]! / snap) * snap;
        }
      }
      const live = rest.slice();
      geometry.setAttribute('position', new Three.BufferAttribute(live, 3).setUsage(Three.DynamicDrawUsage));
      geometry.setAttribute('normal', new Three.Float32BufferAttribute(data.normals, 3));
      const uvAttr = new Three.Float32BufferAttribute(data.uvs, 2);
      geometry.setAttribute('uv', uvAttr);
      geometry.setAttribute('uv2', uvAttr);
      geometry.setAttribute('color', new Three.Float32BufferAttribute(data.colors, 3));
      geometry.setIndex(data.indices);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      const hasWind = data.weights.some(w => w > 0.01);
      if (hasWind) {
        windTarget = { geometry, rest, live, weights: new Float32Array(data.weights) };
      }
    }

    const isThinBotanical = data.name === 'foliage' || data.name === 'petals';
    const tex = !isVoxel && !isCartoon && !isLowPoly ? getTextures?.(data.name) : undefined;
    const variant = recipe.parameters.variant;
    const subType = recipe.parameters.subType;
    const baseRough = recipe.parameters.surfaceRoughness;
    const isMushroomCap = data.name === 'petals' && variant === 'mushroom';
    const isBiolumMushroom = variant === 'mushroom' && subType === 'bioluminescent';
    const isWoodBark =
      data.name === 'surface'
      && (variant === 'fallen-log'
        || variant === 'stump'
        || variant === 'fallen-branch'
        || variant === 'rosemary'
        || variant === 'lavender');
    const isGlossyHerbLeaf = data.name === 'foliage' && variant === 'basil';
    const isVelvetHerbLeaf = data.name === 'foliage' && variant === 'lavender';
    const isMossVelvet =
      data.name === 'foliage'
      && (variant === 'fallen-log'
        || variant === 'stump'
        || (variant === 'fallen-branch' && (!subType || subType === 'oak-gnarled' || subType === 'driftwood')));
    const isLilyPad = data.name === 'foliage' && variant === 'water-lily';
    const isDriedLeaf = data.name === 'foliage' && variant === 'leaf-litter';
    const isFlowerStem = data.name === 'soil' && recipe.category === 'flowers';
    const isFlowerDisc = data.name === 'surface' && recipe.category === 'flowers';
    const isGrassBlade = data.name === 'foliage' && recipe.category === 'grasses';
    const isGrassCulm = data.name === 'soil' && recipe.category === 'grasses';
    const isGrassPlume = data.name === 'petals' && recipe.category === 'grasses';
    const isCattailVelvet =
      data.name === 'surface' && variant === 'cattail' && subType !== 'marsh-rush-papyrus';
    const isGrassSurface = data.name === 'surface' && recipe.category === 'grasses' && !isCattailVelvet;

    const slotRough =
      data.name === 'soil'
        ? isFlowerStem
          ? 0.58
          : isGrassCulm
            ? Math.max(0.74, baseRough)
            : variant === 'mushroom'
              ? 0.72
              : 0.90
        : isCattailVelvet
          ? 0.93
          : isFlowerDisc || isGrassSurface
            ? 0.80
            : isMushroomCap
              ? clamp(baseRough, 0.42, 0.80)
              : isGrassPlume
                ? Math.max(0.82, baseRough + 0.10)
                : data.name === 'petals'
                  ? Math.max(0.76, baseRough)
                  : isMossVelvet
                    ? 0.92
                    : isDriedLeaf
                      ? 0.82
                      : isGlossyHerbLeaf
                        ? clamp(baseRough, 0.42, 0.56)
                        : isVelvetHerbLeaf
                          ? Math.max(0.76, baseRough)
                          : isGrassBlade
                            ? clamp(baseRough, 0.52, 0.84)
                            : data.name === 'foliage'
                              ? Math.max(0.50, baseRough)
                              : baseRough;
    const hasRoughMap = !isRetro && Boolean(tex?.roughnessMap);
    const isWaxyBotanicalSurface =
      data.name === 'surface'
      && (recipe.category === 'fruits'
        || recipe.category === 'vegetables'
        || variant === 'fruit-harvest'
        || variant === 'pumpkin'
        || (variant === 'fallen-branch' && subType === 'bamboo-cane'))
      && baseRough < 0.62;
    const isDewyAmanitaCap =
      isMushroomCap && (!subType || subType === 'amanita' || subType === 'bolete') && recipe.style === 'stylized';
    const usePhysical = recipe.style === 'stylized' && (isWaxyBotanicalSurface || isDewyAmanitaCap);

    let material: Three.Material;
    if (isToon) {
      material = new Three.MeshToonMaterial({
        vertexColors: true,
        color: '#ffffff',
        gradientMap: toonGrad ?? null,
        side: isThinBotanical ? Three.DoubleSide : Three.FrontSide,
      });
    } else if (usePhysical) {
      const phys = new Three.MeshPhysicalMaterial({
        vertexColors: true,
        color: '#ffffff',
        map: tex?.map ?? null,
        normalMap: tex?.normalMap ?? null,
        roughnessMap: hasRoughMap ? (tex?.roughnessMap ?? null) : null,
        aoMap: tex?.aoMap ?? null,
        aoMapIntensity: isDewyAmanitaCap ? 0.56 : 0.50,
        roughness: hasRoughMap ? 1.0 : slotRough,
        metalness: 0,
        clearcoat: isDewyAmanitaCap ? 0.18 : 0.10,
        clearcoatRoughness: isDewyAmanitaCap ? 0.32 : 0.26,
        reflectivity: 0.44,
        envMapIntensity: isDewyAmanitaCap ? 0.32 : 0.28,
        side: isThinBotanical ? Three.DoubleSide : Three.FrontSide,
      });
      if (phys.normalMap) {
        const ns = isDewyAmanitaCap ? 0.72 : 0.62;
        phys.normalScale.set(ns, ns);
      }
      material = phys;
    } else {
      const std = new Three.MeshStandardMaterial({
        vertexColors: true,
        color: '#ffffff',
        map: tex?.map ?? null,
        normalMap: !isRetro && !isToon ? (tex?.normalMap ?? null) : null,
        roughnessMap: hasRoughMap ? (tex?.roughnessMap ?? null) : null,
        aoMap: !isRetro ? (tex?.aoMap ?? null) : null,
        aoMapIntensity: isWoodBark
          ? 0.74
          : isMossVelvet || isCattailVelvet
            ? 0.68
            : isFlowerDisc || isGrassCulm
              ? 0.62
              : isGrassPlume || isGrassSurface
                ? 0.52
                : isFlowerStem || isGrassBlade
                  ? 0.44
                  : data.name === 'surface'
                    ? 0.58
                    : data.name === 'soil'
                      ? 0.60
                      : 0.42,
        // Three.js multiplies material.roughness * roughnessMap; keep multiplier at 1.0 when map already stores target roughness.
        roughness: isCartoon
          ? 0.78
          : isHandPainted
            ? 0.84
            : isLowPoly
              ? 0.86
              : hasRoughMap
                ? 1.0
                : slotRough,
        metalness: 0,
        emissive: isBiolumMushroom && (data.name === 'petals' || data.name === 'soil')
          ? new Three.Color(recipe.parameters.accentColor)
          : new Three.Color(0x000000),
        emissiveIntensity: isBiolumMushroom ? (data.name === 'petals' ? 0.34 : 0.16) : 0,
        envMapIntensity: isWoodBark
          ? 0.22
          : isMossVelvet || isCattailVelvet
            ? 0.08
            : isGrassPlume || isGrassSurface
              ? 0.12
              : isLilyPad
                ? 0.34
                : isFlowerDisc || isGrassCulm
                  ? 0.16
                  : isFlowerStem
                    ? 0.24
                    : data.name === 'surface'
                      ? baseRough < 0.5
                        ? 0.48
                        : 0.24
                      : data.name === 'foliage'
                        ? isDriedLeaf || isVelvetHerbLeaf
                          ? 0.14
                          : isGlossyHerbLeaf
                            ? 0.34
                            : isGrassBlade
                              ? variant === 'dry-tuft'
                                ? 0.14
                                : 0.22
                              : 0.22
                        : 0.14,
        flatShading: isLowPoly || isRetro,
        side: isThinBotanical ? Three.DoubleSide : Three.FrontSide,
      });
      if (std.normalMap) {
        const ns = isHandPainted
          ? 0.55
          : isWoodBark
            ? 1.32
            : isMossVelvet || isCattailVelvet
              ? 1.28
              : isLilyPad
                ? 1.18
                : isFlowerDisc || isGrassCulm
                  ? 1.12
                  : isDriedLeaf
                    ? 1.12
                    : isGrassBlade
                      ? 1.02
                      : isGrassPlume || isGrassSurface
                        ? 0.90
                        : isFlowerStem
                          ? 0.86
                          : data.name === 'soil'
                            ? 1.05
                            : data.name === 'foliage'
                              ? 0.96
                              : data.name === 'petals'
                                ? 0.76
                                : 0.92;
        std.normalScale.set(ns, ns);
      }
      material = std;
    }

    material.name = data.name;
    const mesh = new Three.Mesh(geometry, material);
    mesh.name = data.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (windTarget) mesh.frustumCulled = false;

    group.add(mesh);
    disposables.push(geometry, material);
    if (windTarget) windTargets.push(windTarget);
    const posAttr = geometry.getAttribute('position');
    triangleCount += (geometry.index ? geometry.index.count : (posAttr ? posAttr.count : 0)) / 3;
  }

  const roundedTriangles = Math.round(triangleCount);
  const updateWind = (timeSeconds: number, strength: number): void => {
    if (windTargets.length === 0) return;
    const amp = strength * 0.045;
    for (const target of windTargets) {
      const { rest, live, weights, geometry } = target;
      if (amp < 1e-4) {
        live.set(rest);
      } else {
        for (let i = 0; i < weights.length; i++) {
          const w = weights[i]!;
          const idx = i * 3;
          const rx = rest[idx]!;
          const ry = rest[idx + 1]!;
          const rz = rest[idx + 2]!;
          if (w <= 0.001) {
            live[idx] = rx;
            live[idx + 1] = ry;
            live[idx + 2] = rz;
            continue;
          }
          const phase = timeSeconds * 2.1 + rx * 2.4 + rz * 1.9 + ry * 0.8;
          const gust = Math.sin(phase) * 0.72 + Math.sin(phase * 1.7 + 1.1) * 0.28;
          live[idx] = rx + gust * amp * w;
          live[idx + 1] = ry - Math.abs(gust) * amp * 0.16 * w;
          live[idx + 2] = rz + Math.cos(phase * 0.85) * amp * 0.45 * w;
        }
      }
      (geometry.attributes.position as Three.BufferAttribute).needsUpdate = true;
    }
  };

  return {
    recipe,
    group,
    triangleCount: roundedTriangles,
    triangles: roundedTriangles,
    meshCount: group.children.length,
    activeSlots,
    metadata: {
      dimensions: [recipe.parameters.width, recipe.parameters.height, recipe.parameters.depth],
      materialSlots: activeSlots,
    },
    updateWind,
    setWind(timeSeconds: number, strength: number) {
      updateWind(timeSeconds, strength);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
