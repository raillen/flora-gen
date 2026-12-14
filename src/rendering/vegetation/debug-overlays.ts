/**
 * Live 3D viewport debug overlays for physics collision capsules and skeletal rig
 * visualization. Built with Three.js r128-compatible primitives (cylinder + spheres
 * for capsules, X-ray LineSegments + joint spheres for bones).
 */

import * as Three from 'three';
import type { CapsuleCollider } from '../../core/botany/colliders';
import type { TreeRigPreviewData } from '../../generators/vegetation/tree-rig';

const UP_AXIS = new Three.Vector3(0, 1, 0);

/**
 * Builds a translucent wireframe + soft tinted 3D capsule overlay matching the
 * exact world-space `CapsuleCollider` coordinates exported for game engines.
 */
export function createColliderDebugGroup(capsules: readonly CapsuleCollider[]): Three.Group {
  const group = new Three.Group();
  group.name = 'FloraGenColliderOverlay';

  const trunkFillMat = new Three.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const trunkWireMat = new Three.MeshBasicMaterial({
    color: 0x10b981,
    wireframe: true,
    transparent: true,
    opacity: 0.62,
    depthTest: false,
    depthWrite: false,
  });
  const limbFillMat = new Three.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const limbWireMat = new Three.MeshBasicMaterial({
    color: 0x0ea5e9,
    wireframe: true,
    transparent: true,
    opacity: 0.5,
    depthTest: false,
    depthWrite: false,
  });

  const sharedEndSphere = new Three.SphereGeometry(1, 10, 8);
  const sharedUnitCylinder = new Three.CylinderGeometry(1, 1, 1, 12, 1, true);

  for (const capsule of capsules) {
    const start = new Three.Vector3(capsule.start[0], capsule.start[1], capsule.start[2]);
    const end = new Three.Vector3(capsule.end[0], capsule.end[1], capsule.end[2]);
    const delta = end.clone().sub(start);
    const length = delta.length();
    const radius = Math.max(0.025, capsule.radius);

    const isTrunk = capsule.role === 'trunk';
    const fillMat = isTrunk ? trunkFillMat : limbFillMat;
    const wireMat = isTrunk ? trunkWireMat : limbWireMat;

    const capsuleNode = new Three.Group();
    capsuleNode.position.copy(start).add(end).multiplyScalar(0.5);
    if (length > 1e-4) {
      capsuleNode.quaternion.setFromUnitVectors(UP_AXIS, delta.clone().divideScalar(length));
    }

    if (length > 1e-3) {
      const shaftFill = new Three.Mesh(sharedUnitCylinder, fillMat);
      shaftFill.scale.set(radius, length, radius);
      shaftFill.renderOrder = 5;
      capsuleNode.add(shaftFill);

      const shaftWire = new Three.Mesh(sharedUnitCylinder, wireMat);
      shaftWire.scale.set(radius * 1.04, length, radius * 1.04);
      shaftWire.renderOrder = 5;
      capsuleNode.add(shaftWire);
    }

    const halfLen = length * 0.5;
    for (const sign of [-1, 1] as const) {
      const capFill = new Three.Mesh(sharedEndSphere, fillMat);
      capFill.position.y = sign * halfLen;
      capFill.scale.setScalar(radius);
      capFill.renderOrder = 5;
      capsuleNode.add(capFill);

      const capWire = new Three.Mesh(sharedEndSphere, wireMat);
      capWire.position.y = sign * halfLen;
      capWire.scale.setScalar(radius * 1.04);
      capWire.renderOrder = 5;
      capsuleNode.add(capWire);
    }

    group.add(capsuleNode);
  }

  return group;
}

/**
 * Builds an X-ray bone hierarchy overlay showing trunk and primary limb joints
 * (`trunk_0..4` in amber, `limb_0..N` in cyan) clearly visible through foliage.
 */
export function createRigDebugGroup(preview: TreeRigPreviewData, treeHeight: number): Three.Group {
  const group = new Three.Group();
  group.name = 'FloraGenRigOverlay';

  const trunkPositions: number[] = [];
  const limbPositions: number[] = [];

  for (const segment of preview.segments) {
    const target = segment.order === 0 ? trunkPositions : limbPositions;
    target.push(
      segment.from[0],
      segment.from[1],
      segment.from[2],
      segment.to[0],
      segment.to[1],
      segment.to[2],
    );
  }

  if (trunkPositions.length >= 6) {
    const trunkLineGeo = new Three.BufferGeometry();
    trunkLineGeo.setAttribute('position', new Three.Float32BufferAttribute(trunkPositions, 3));
    const trunkLineMat = new Three.LineBasicMaterial({
      color: 0xf59e0b,
      depthTest: false,
      transparent: true,
      opacity: 0.96,
    });
    const trunkLines = new Three.LineSegments(trunkLineGeo, trunkLineMat);
    trunkLines.renderOrder = 6;
    group.add(trunkLines);
  }

  if (limbPositions.length >= 6) {
    const limbLineGeo = new Three.BufferGeometry();
    limbLineGeo.setAttribute('position', new Three.Float32BufferAttribute(limbPositions, 3));
    const limbLineMat = new Three.LineBasicMaterial({
      color: 0x06b6d4,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    });
    const limbLines = new Three.LineSegments(limbLineGeo, limbLineMat);
    limbLines.renderOrder = 6;
    group.add(limbLines);
  }

  const jointBaseRadius = Math.max(0.035, Math.min(0.14, treeHeight * 0.017));
  const jointGeo = new Three.SphereGeometry(jointBaseRadius, 10, 8);
  const trunkJointMat = new Three.MeshBasicMaterial({
    color: 0xfbbf24,
    depthTest: false,
    transparent: true,
    opacity: 0.98,
  });
  const limbJointMat = new Three.MeshBasicMaterial({
    color: 0x22d3ee,
    depthTest: false,
    transparent: true,
    opacity: 0.94,
  });

  for (const joint of preview.joints) {
    const mesh = new Three.Mesh(jointGeo, joint.order === 0 ? trunkJointMat : limbJointMat);
    mesh.position.set(joint.position[0], joint.position[1], joint.position[2]);
    if (joint.order === 0) mesh.scale.setScalar(1.22);
    mesh.renderOrder = 7;
    group.add(mesh);
  }

  return group;
}

/**
 * Safely disposes all unique geometries and materials inside a debug overlay group.
 */
export function disposeDebugGroup(group: Three.Group): void {
  const geometries = new Set<Three.BufferGeometry>();
  const materials = new Set<Three.Material>();

  group.traverse(object => {
    if (object instanceof Three.Mesh || object instanceof Three.LineSegments) {
      geometries.add(object.geometry);
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const mat of mats) materials.add(mat);
    }
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) mat.dispose();
}
