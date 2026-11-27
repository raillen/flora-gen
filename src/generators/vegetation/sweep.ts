import * as Three from 'three';

/** Closed, tapered tube using transported frames. Ring seam normals are explicit. */
export function createTaperedSweep(points: Three.Vector3[], startRadius: number, endRadius: number, segments: number, sides: number) {
  const curve = new Three.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segments, false);
  const length = curve.getLength();
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let ring = 0; ring <= segments; ring++) {
    const fraction = ring / segments;
    const center = curve.getPointAt(fraction);
    const normal = frames.normals[ring]!, binormal = frames.binormals[ring]!;
    const radius = Three.MathUtils.lerp(startRadius, endRadius, fraction);
    for (let side = 0; side <= sides; side++) {
      const angle = 2 * Math.PI * side / sides;
      const radial = normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(binormal, Math.sin(angle));
      positions.push(...center.clone().addScaledVector(radial, radius).toArray());
      normals.push(...radial.toArray());
      uvs.push(side / sides, fraction * length);
    }
  }
  for (let ring = 0; ring < segments; ring++) {
    for (let side = 0; side < sides; side++) {
      const first = ring * (sides + 1) + side, next = first + sides + 1;
      indices.push(first, first + 1, next, first + 1, next + 1, next);
    }
  }
  for (const endpoint of [0, segments]) {
    const center = curve.getPointAt(endpoint / segments);
    const capNormal = frames.tangents[endpoint]!.clone().multiplyScalar(endpoint === 0 ? -1 : 1);
    const centerIndex = positions.length / 3;
    positions.push(...center.toArray()); normals.push(...capNormal.toArray()); uvs.push(0.5, 0.5);
    for (let side = 0; side < sides; side++) {
      const source = (endpoint * (sides + 1) + side) * 3;
      positions.push(positions[source]!, positions[source + 1]!, positions[source + 2]!);
      normals.push(...capNormal.toArray());
      const angle = 2 * Math.PI * side / sides;
      uvs.push(0.5 + 0.5 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle));
    }
    for (let side = 0; side < sides; side++) {
      const current = centerIndex + 1 + side, next = centerIndex + 1 + (side + 1) % sides;
      if (endpoint === 0) indices.push(centerIndex, next, current);
      else indices.push(centerIndex, current, next);
    }
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Three.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
