/**
 * Procedural skeletal rig (THREE.Bone + THREE.Skeleton + THREE.SkinnedMesh) and
 * seamless looping wind animation clip (`WindSwayLoop`) generator for GLB export.
 *
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/rig.js`),
 * implemented in strict TypeScript over Flora Gen's `PlantGraph` so exported `.glb`
 * files open immediately with a clean bone hierarchy and looping wind clip in
 * Blender, Unity, Godot, and Unreal Engine.
 */

import * as THREE from 'three';
import { resolveEffectiveTreeRecipe } from '../../core/botany/growth-simulation';
import type { BotanicalAxis } from '../../core/botany/plant-graph';
import type { TreeRecipe } from '../../model/assets/tree';
import { adaptTreeRecipeToPlantGraph } from './plant-graph-adapters';

export interface RiggedTreeOptions {
  /** Loop duration in seconds. Defaults to 4.0s. */
  readonly durationSeconds?: number;
  /** Keyframe count across the seamless loop. Defaults to 16. */
  readonly keyframeSteps?: number;
  /** Wind sway intensity [0.1..2.0]. Defaults to 1.0. */
  readonly windStrength?: number;
  /** Maximum number of primary limb bones attached to the trunk chain. Defaults to 10. */
  readonly maxLimbBones?: number;
}

export interface RiggedTreeResult {
  readonly group: THREE.Group;
  readonly skeleton: THREE.Skeleton;
  readonly animations: THREE.AnimationClip[];
  readonly boneCount: number;
  dispose(): void;
}

export interface TreeRigPreviewJoint {
  readonly name: string;
  readonly position: readonly [number, number, number];
  readonly order: number;
}

export interface TreeRigPreviewSegment {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  readonly order: number;
}

export interface TreeRigPreviewData {
  readonly joints: readonly TreeRigPreviewJoint[];
  readonly segments: readonly TreeRigPreviewSegment[];
}

interface BoneAnchor {
  readonly bone: THREE.Bone;
  readonly parentIndex: number;
  readonly worldPos: THREE.Vector3;
  readonly order: number;
  readonly heightFraction: number;
  readonly phase: number;
}

function sampleAxisPoint(axis: BotanicalAxis, t: number): THREE.Vector3 {
  const count = Math.floor(axis.points.length / 3);
  if (count <= 0) return new THREE.Vector3(0, 0, 0);
  if (count === 1) return new THREE.Vector3(axis.points[0]!, axis.points[1]!, axis.points[2]!);
  const scaled = Math.max(0, Math.min(1, t)) * (count - 1);
  const idx0 = Math.min(count - 2, Math.floor(scaled));
  const frac = scaled - idx0;
  const o0 = idx0 * 3;
  const o1 = (idx0 + 1) * 3;
  return new THREE.Vector3(
    axis.points[o0]! + (axis.points[o1]! - axis.points[o0]!) * frac,
    axis.points[o0 + 1]! + (axis.points[o1 + 1]! - axis.points[o0 + 1]!) * frac,
    axis.points[o0 + 2]! + (axis.points[o1 + 2]! - axis.points[o0 + 2]!) * frac,
  );
}

function buildTreeSkeletonAnchors(
  recipe: TreeRecipe,
  treeHeight: number,
  maxLimbBones: number,
): { readonly rootBone: THREE.Bone; readonly anchors: BoneAnchor[] } {
  const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
  const graph = adaptTreeRecipeToPlantGraph(effectiveRecipe);
  const trunkAxis = graph.axes.find(axis => axis.order === 0);

  // Align graph Y base cleanly to 0 matching the ground-aligned mesh group.
  let minGraphY = 0;
  if (trunkAxis && trunkAxis.points.length >= 3) {
    minGraphY = trunkAxis.points[1]!;
  }

  const trunkSegments = 5;
  const trunkAnchors: BoneAnchor[] = [];
  const anchors: BoneAnchor[] = [];

  for (let i = 0; i < trunkSegments; i++) {
    const t = i / (trunkSegments - 1);
    const worldPos = trunkAxis
      ? sampleAxisPoint(trunkAxis, t)
      : new THREE.Vector3(0, t * treeHeight * 0.85, 0);
    worldPos.y = Math.max(0, worldPos.y - minGraphY);

    const bone = new THREE.Bone();
    bone.name = `trunk_${i}`;
    if (i === 0) {
      bone.position.copy(worldPos);
    } else {
      const parent = trunkAnchors[i - 1]!;
      bone.position.copy(worldPos).sub(parent.worldPos);
      parent.bone.add(bone);
    }
    const anchor: BoneAnchor = {
      bone,
      parentIndex: i === 0 ? -1 : i - 1,
      worldPos,
      order: 0,
      heightFraction: Math.min(1, worldPos.y / Math.max(0.25, treeHeight)),
      phase: i * 0.45,
    };
    trunkAnchors.push(anchor);
    anchors.push(anchor);
  }

  // Attach top primary limb bones (ordered by thickness) to nearest trunk chain bone.
  const primaryLimbs = graph.axes
    .filter(axis => axis.order === 1 && axis.stiffness < 0.9 && axis.points.length >= 6)
    .sort((a, b) => (b.radii[0] ?? 0) - (a.radii[0] ?? 0))
    .slice(0, maxLimbBones);

  for (let i = 0; i < primaryLimbs.length; i++) {
    const limb = primaryLimbs[i]!;
    const basePos = sampleAxisPoint(limb, 0.25);
    const tipPos = sampleAxisPoint(limb, 0.85);
    basePos.y = Math.max(0.05, basePos.y - minGraphY);
    tipPos.y = Math.max(0.1, tipPos.y - minGraphY);

    // Find closest trunk bone to parent this limb bone.
    let bestParentIndex = trunkAnchors.length - 1;
    let bestParent = trunkAnchors[bestParentIndex]!;
    let bestDistSq = Infinity;
    for (let tIdx = 0; tIdx < trunkAnchors.length; tIdx++) {
      const candidate = trunkAnchors[tIdx]!;
      const dSq = candidate.worldPos.distanceToSquared(basePos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestParent = candidate;
        bestParentIndex = tIdx;
      }
    }

    const limbMid = basePos.clone().lerp(tipPos, 0.5);
    const bone = new THREE.Bone();
    bone.name = `limb_${i}`;
    bone.position.copy(limbMid).sub(bestParent.worldPos);
    bestParent.bone.add(bone);

    anchors.push({
      bone,
      parentIndex: bestParentIndex,
      worldPos: limbMid,
      order: 1,
      heightFraction: Math.min(1, limbMid.y / Math.max(0.25, treeHeight)),
      phase: (i * 1.6180339887) % (Math.PI * 2),
    });
  }

  return { rootBone: trunkAnchors[0]!.bone, anchors };
}

/**
 * Computes lightweight joint coordinates and parent-child bone segments for live
 * skeleton debug visualization without cloning or skinning any mesh geometry.
 */
export function buildTreeRigPreviewData(
  recipe: TreeRecipe,
  treeHeight: number,
  maxLimbBones = 10,
): TreeRigPreviewData {
  const safeHeight = Math.max(0.5, treeHeight);
  const clampedLimbs = Math.max(2, Math.min(14, maxLimbBones));
  const { anchors } = buildTreeSkeletonAnchors(recipe, safeHeight, clampedLimbs);

  const joints: TreeRigPreviewJoint[] = anchors.map(anchor => ({
    name: anchor.bone.name,
    position: [anchor.worldPos.x, anchor.worldPos.y, anchor.worldPos.z],
    order: anchor.order,
  }));

  const segments: TreeRigPreviewSegment[] = [];
  for (const anchor of anchors) {
    if (anchor.parentIndex < 0) continue;
    const parent = anchors[anchor.parentIndex];
    if (!parent) continue;
    segments.push({
      from: [parent.worldPos.x, parent.worldPos.y, parent.worldPos.z],
      to: [anchor.worldPos.x, anchor.worldPos.y, anchor.worldPos.z],
      order: anchor.order,
    });
  }

  return { joints, segments };
}

function attachSkinAttributes(
  geometry: THREE.BufferGeometry,
  anchors: readonly BoneAnchor[],
  treeHeight: number,
): void {
  const posAttr = geometry.getAttribute('position');
  const vertexCount = posAttr.count;
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);
  const falloffRadiusSq = Math.pow(Math.max(0.45, treeHeight * 0.22), 2);

  const topIdx = [0, 0, 0, 0];
  const topW = [0, 0, 0, 0];

  for (let v = 0; v < vertexCount; v++) {
    const vx = posAttr.getX(v);
    const vy = posAttr.getY(v);
    const vz = posAttr.getZ(v);

    // Pin root base vertices cleanly to trunk_0 so ground contact never slips during animation.
    if (vy <= treeHeight * 0.04) {
      const o = v * 4;
      skinIndices[o] = 0;
      skinWeights[o] = 1;
      continue;
    }

    topIdx[0] = topIdx[1] = topIdx[2] = topIdx[3] = 0;
    topW[0] = topW[1] = topW[2] = topW[3] = 0;

    for (let b = 0; b < anchors.length; b++) {
      const p = anchors[b]!.worldPos;
      const dx = vx - p.x;
      const dy = vy - p.y;
      const dz = vz - p.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const weight = 1 / (distSq / falloffRadiusSq + 0.035);

      if (weight > topW[3]!) {
        topW[3] = weight;
        topIdx[3] = b;
        // Bubble up to keep top 4 sorted descending.
        for (let k = 3; k > 0 && topW[k]! > topW[k - 1]!; k--) {
          const tmpW = topW[k - 1]!;
          const tmpI = topIdx[k - 1]!;
          topW[k - 1] = topW[k]!;
          topIdx[k - 1] = topIdx[k]!;
          topW[k] = tmpW;
          topIdx[k] = tmpI;
        }
      }
    }

    const sum = topW[0]! + topW[1]! + topW[2]! + topW[3]!;
    const invSum = sum > 1e-6 ? 1 / sum : 1;
    const o = v * 4;
    for (let k = 0; k < 4; k++) {
      skinIndices[o + k] = topIdx[k]!;
      skinWeights[o + k] = sum > 1e-6 ? topW[k]! * invSum : k === 0 ? 1 : 0;
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

function buildSeamlessWindClip(
  anchors: readonly BoneAnchor[],
  durationSeconds: number,
  keyframeSteps: number,
  windStrength: number,
): THREE.AnimationClip {
  const steps = Math.max(8, Math.min(32, Math.round(keyframeSteps)));
  const times = new Float32Array(steps + 1);
  for (let s = 0; s <= steps; s++) {
    times[s] = (s / steps) * durationSeconds;
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();

  for (let i = 1; i < anchors.length; i++) {
    const anchor = anchors[i]!;
    const values = new Float32Array((steps + 1) * 4);
    const amp = (anchor.order === 0 ? 0.032 : 0.068) * (0.35 + anchor.heightFraction * 0.75) * windStrength;

    for (let s = 0; s <= steps; s++) {
      // Exact periodic angle: s === 0 and s === steps evaluate identical angles for seamless looping.
      const cycle = (s / steps) * Math.PI * 2;
      const swayZ =
        Math.sin(cycle + anchor.phase) * amp
        + Math.sin(cycle * 2 + anchor.phase * 1.3) * (amp * 0.28);
      const swayX =
        Math.cos(cycle + anchor.phase * 0.7) * (amp * 0.55)
        + Math.sin(cycle * 2 - anchor.phase) * (amp * 0.18);
      const twistY = Math.sin(cycle + anchor.phase * 1.7) * (amp * 0.22);

      euler.set(swayX, twistY, swayZ, 'XYZ');
      quat.setFromEuler(euler);
      const o = s * 4;
      values[o] = quat.x;
      values[o + 1] = quat.y;
      values[o + 2] = quat.z;
      values[o + 3] = quat.w;
    }

    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${anchor.bone.name}.quaternion`,
        Array.from(times),
        Array.from(values),
      ),
    );
  }

  return new THREE.AnimationClip('WindSwayLoop', durationSeconds, tracks);
}

/**
 * Clones a generated tree group into a game-ready skeletal `THREE.Group` with
 * `SkinnedMesh`es bound to a trunk + primary limb `THREE.Skeleton` and a seamless
 * looping `WindSwayLoop` `THREE.AnimationClip` ready for `.glb` export.
 */
export function buildRiggedTreeWithWindAnimation(
  sourceGroup: THREE.Group,
  recipe: TreeRecipe,
  options: RiggedTreeOptions = {},
): RiggedTreeResult {
  const durationSeconds = Math.max(1, options.durationSeconds ?? 4.0);
  const keyframeSteps = options.keyframeSteps ?? 16;
  const windStrength = Math.max(0.1, Math.min(2.0, options.windStrength ?? 1.0));
  const maxLimbBones = Math.max(2, Math.min(14, options.maxLimbBones ?? 10));

  sourceGroup.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(sourceGroup);
  const treeHeight = Math.max(0.5, bounds.max.y - bounds.min.y);

  const { rootBone, anchors } = buildTreeSkeletonAnchors(recipe, treeHeight, maxLimbBones);
  const bones = anchors.map(a => a.bone);

  const rigGroup = new THREE.Group();
  rigGroup.name = `${sourceGroup.name || 'FloraGenTree'}_Rigged`;
  rigGroup.add(rootBone);
  rigGroup.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const clonedGeometries: THREE.BufferGeometry[] = [];
  const clonedMaterials: THREE.Material[] = [];

  sourceGroup.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const clonedGeo = object.geometry.clone();
    // Bake local child offset (e.g. ground alignment Y shift) into geometry so bindMatrix is identity.
    if (object.position.lengthSq() > 1e-10) {
      clonedGeo.translate(object.position.x, object.position.y, object.position.z);
    }
    attachSkinAttributes(clonedGeo, anchors, treeHeight);
    clonedGeometries.push(clonedGeo);

    const cloneMat = (mat: THREE.Material): THREE.Material => {
      const copy = mat.clone();
      if ('skinning' in copy) {
        (copy as THREE.MeshStandardMaterial).skinning = true;
      }
      clonedMaterials.push(copy);
      return copy;
    };

    const material = Array.isArray(object.material)
      ? object.material.map(cloneMat)
      : cloneMat(object.material);

    const skinned = new THREE.SkinnedMesh(clonedGeo, material);
    skinned.name = object.name || 'mesh';
    skinned.castShadow = object.castShadow;
    skinned.receiveShadow = object.receiveShadow;
    rigGroup.add(skinned);
    skinned.bind(skeleton);
  });

  rigGroup.updateMatrixWorld(true);
  const windClip = buildSeamlessWindClip(anchors, durationSeconds, keyframeSteps, windStrength);

  return {
    group: rigGroup,
    skeleton,
    animations: [windClip],
    boneCount: bones.length,
    dispose() {
      for (const geo of clonedGeometries) geo.dispose();
      for (const mat of clonedMaterials) mat.dispose();
      skeleton.dispose();
    },
  };
}
