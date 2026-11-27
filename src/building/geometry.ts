import * as Three from 'three';

export type Coordinates = readonly [x: number, y: number, z: number];

function projectBoxTextureCoordinates(geometry: Three.BufferGeometry, tileScale: number) {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  if (!positions || !normals) return;

  // A face uses its dominant normal to keep the same texture scale across separate parts.
  const textureCoordinates = new Float32Array(positions.count * 2);
  for (let vertexIndex = 0; vertexIndex < positions.count; vertexIndex++) {
    const positionX = positions.getX(vertexIndex);
    const positionY = positions.getY(vertexIndex);
    const positionZ = positions.getZ(vertexIndex);
    const normalX = Math.abs(normals.getX(vertexIndex));
    const normalY = Math.abs(normals.getY(vertexIndex));
    const normalZ = Math.abs(normals.getZ(vertexIndex));
    const isHorizontal = normalY >= normalX && normalY >= normalZ;
    const isSide = !isHorizontal && normalX >= normalZ;
    textureCoordinates[vertexIndex * 2] = (isSide ? positionZ : positionX) * tileScale;
    textureCoordinates[vertexIndex * 2 + 1] = (isHorizontal ? positionZ : positionY) * tileScale;
  }
  geometry.setAttribute('uv', new Three.BufferAttribute(textureCoordinates, 2));
}

export function prepareFlatGeometry(geometry: Three.BufferGeometry, tileScale: number) {
  const flatGeometry = geometry.index ? geometry.toNonIndexed() : geometry;
  flatGeometry.computeVertexNormals();
  projectBoxTextureCoordinates(flatGeometry, tileScale);
  return flatGeometry;
}

export function createBeveledBox(width: number, height: number, depth: number, bevel = 0.03) {
  const bevelSize = Math.min(bevel, width * 0.2, height * 0.2, depth * 0.2);
  if (bevelSize < 0.005) return new Three.BoxGeometry(width, height, depth);

  const innerWidth = Math.max(0.01, width - bevelSize * 2);
  const innerHeight = Math.max(0.01, height - bevelSize * 2);
  const innerDepth = Math.max(0.01, depth - bevelSize * 2);
  const shape = new Three.Shape();
  shape.moveTo(-innerWidth / 2, -innerHeight / 2);
  shape.lineTo(innerWidth / 2, -innerHeight / 2);
  shape.lineTo(innerWidth / 2, innerHeight / 2);
  shape.lineTo(-innerWidth / 2, innerHeight / 2);
  shape.closePath();

  const geometry = new Three.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 1,
    curveSegments: 1,
  });
  return geometry.translate(0, 0, -innerDepth / 2);
}

export function createHipRoofGeometry(width: number, depth: number, height: number) {
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const frontLeft: Coordinates = [-halfWidth, 0, halfDepth];
  const frontRight: Coordinates = [halfWidth, 0, halfDepth];
  const backRight: Coordinates = [halfWidth, 0, -halfDepth];
  const backLeft: Coordinates = [-halfWidth, 0, -halfDepth];
  const ridgeAlongWidth = width >= depth;
  const ridgeHalfLength = Math.max(0.01, Math.abs(width - depth) * 0.5);
  const ridgeStart: Coordinates = ridgeAlongWidth ? [-ridgeHalfLength, height, 0] : [0, height, ridgeHalfLength];
  const ridgeEnd: Coordinates = ridgeAlongWidth ? [ridgeHalfLength, height, 0] : [0, height, -ridgeHalfLength];

  const vertices = ridgeAlongWidth
    ? [frontLeft, frontRight, ridgeEnd, frontLeft, ridgeEnd, ridgeStart,
       backRight, backLeft, ridgeStart, backRight, ridgeStart, ridgeEnd,
       frontRight, backRight, ridgeEnd, backLeft, frontLeft, ridgeStart]
    : [frontRight, backRight, ridgeEnd, frontRight, ridgeEnd, ridgeStart,
       backLeft, frontLeft, ridgeStart, backLeft, ridgeStart, ridgeEnd,
       frontLeft, frontRight, ridgeStart, backRight, backLeft, ridgeEnd];
  vertices.push(frontLeft, backLeft, backRight, frontLeft, backRight, frontRight);

  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(vertices.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createArchShapeGeometry(width: number, height: number, depth: number) {
  const halfWidth = width / 2;
  const archRadius = Math.min(halfWidth, height * 0.45);
  const rectangleHeight = Math.max(0.1, height - archRadius);
  const shape = new Three.Shape();
  shape.moveTo(-halfWidth, -height / 2);
  shape.lineTo(halfWidth, -height / 2);
  shape.lineTo(halfWidth, -height / 2 + rectangleHeight);
  shape.absarc(0, -height / 2 + rectangleHeight, halfWidth, 0, Math.PI, false);
  shape.lineTo(-halfWidth, -height / 2);

  const geometry = new Three.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  return geometry.translate(0, 0, -depth / 2);
}
