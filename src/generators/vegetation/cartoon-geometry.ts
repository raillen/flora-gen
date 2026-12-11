import {
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  addVectors,
  crossProduct,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';

export type PlantMesh = PlantMeshBuffers<'bark' | 'foliage' | 'flowers'>;
export type Vec = Vector3Tuple;

export const GOLDEN = GOLDEN_ANGLE;
export const add = addVectors;
export const scale = scaleVector;
export const plantMesh = createPlantMeshBuffers<'bark' | 'foliage' | 'flowers'>;
export const linearColor = srgbHexToLinear;

export function crownPoint(
  center: Vec,
  radii: Vec,
  theta: number,
  angle: number,
  phase: number,
  irregularity: number,
): Vec {
  const ripple =
    1
    + irregularity
      * Math.sin(theta) ** 2
      * (0.10 * Math.cos(5 * angle + phase + theta) + 0.065 * Math.sin(9 * angle - phase + theta * 3));
  return addVectors(center, [
    radii[0] * Math.sin(theta) * Math.cos(angle) * ripple,
    radii[1] * Math.cos(theta),
    radii[2] * Math.sin(theta) * Math.sin(angle) * ripple,
  ]);
}

/** Closed rounded lobed volume, no flat cards. Color follows height for readable cartoon masses. */
export function crownVolume(
  mesh: PlantMesh,
  center: Vec,
  radii: Vec,
  color: Vec,
  phase: number,
  irregularity: number,
  detail: number,
): void {
  const rings = detail;
  const segments = detail * 2;
  const start = mesh.positions.length / 3;
  const surface = (theta: number, angle: number): Vec => crownPoint(center, radii, theta, angle, phase, irregularity);

  const top = appendMeshVertex(mesh, surface(0, 0), [0, 1, 0], 0.5, 1, scaleVector(color, 1.15), 0.28);
  for (let ring = 1; ring < rings; ring++) {
    for (let segment = 0; segment <= segments; segment++) {
      const theta = (Math.PI * ring) / rings;
      const angle = ((segment % segments) * 2 * Math.PI) / segments;
      const point = surface(theta, angle);
      const delta = 0.001;
      const normal = normalizeVector(
        crossProduct(
          subtractVectors(surface(theta, angle + delta), surface(theta, angle - delta)),
          subtractVectors(surface(theta + delta, angle), surface(theta - delta, angle)),
        ),
        1e-9,
      );
      appendMeshVertex(
        mesh,
        point,
        normal,
        segment / segments,
        1 - ring / rings,
        scaleVector(color, 0.72 + 0.42 * ((1 + Math.cos(theta)) / 2)),
        0.28,
      );
    }
  }

  for (let segment = 0; segment < segments; segment++) {
    mesh.indices.push(top, start + 1 + segment + 1, start + 1 + segment);
  }
  for (let ring = 0; ring < rings - 2; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = start + 1 + ring * (segments + 1) + segment;
      const b = a + segments + 1;
      mesh.indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const bottom = appendMeshVertex(mesh, surface(Math.PI, 0), [0, -1, 0], 0.5, 0, scaleVector(color, 0.72), 0.28);
  const lastRow = start + 1 + (rings - 2) * (segments + 1);
  for (let segment = 0; segment < segments; segment++) {
    mesh.indices.push(lastRow + segment, lastRow + segment + 1, bottom);
  }
}

/** Curved leaf/petal: center ridge and tapered pointed perimeter, separate from the crown surface. */
export function leaf(
  mesh: PlantMesh,
  base: Vec,
  direction: Vec,
  normal: Vec,
  length: number,
  width: number,
  color: Vec,
  bend = 0.16,
): void {
  const forward = normalizeVector(direction, 1e-9);
  const side = normalizeVector(crossProduct(forward, normal), 1e-9);
  const up = normalizeVector(crossProduct(side, forward), 1e-9);
  const start = mesh.positions.length / 3;

  appendMeshVertex(mesh, base, up, 0.5, 0, scaleVector(color, 0.87), 0);
  for (const [t, breadth] of [
    [0.28, 0.78],
    [0.62, 1],
    [0.84, 0.64],
  ] as const) {
    for (const u of [-1, 0, 1]) {
      const ridge = length * bend * Math.sin(Math.PI * t) * (1 - 0.72 * Math.abs(u));
      const position = addVectors(
        base,
        addVectors(
          scaleVector(forward, length * t),
          addVectors(scaleVector(side, width * 0.5 * breadth * u), scaleVector(up, ridge)),
        ),
      );
      const leafNormal = normalizeVector(addVectors(up, scaleVector(side, -u * bend * 0.8)), 1e-9);
      appendMeshVertex(mesh, position, leafNormal, (u + 1) / 2, t, scaleVector(color, u === 0 ? 1.11 : 0.94), t * 0.65);
    }
  }

  const tip = appendMeshVertex(
    mesh,
    addVectors(base, addVectors(scaleVector(forward, length), scaleVector(up, -length * bend * 0.20))),
    up,
    0.5,
    1,
    color,
    0.70,
  );
  mesh.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  appendQuadGridIndices(mesh, start + 1, 2, 2);
  mesh.indices.push(start + 7, start + 8, tip, start + 8, start + 9, tip);
}

export function sculptedStylizedPetal(
  mesh: PlantMesh,
  base: Vec,
  direction: Vec,
  normal: Vec,
  length: number,
  width: number,
  baseColor: Vec,
  tipColor: Vec,
  options: {
    bend?: number;
    cup?: number;
    recurve?: number;
    notched?: boolean;
    baseRatio?: number;
  } = {},
): void {
  const forward = normalizeVector(direction, 1e-9);
  const side = normalizeVector(crossProduct(forward, normal), 1e-9);
  const up = normalizeVector(crossProduct(side, forward), 1e-9);
  const bend = options.bend ?? 0.16;
  const cup = options.cup ?? 0.14;
  const recurve = options.recurve ?? 0;
  const baseRatio = options.baseRatio ?? 0.30;
  const start = mesh.positions.length / 3;

  // 4 longitudinal rows x 3 columns = smooth rounded obovate petal with real 3D transverse cupping
  const rows: ReadonlyArray<readonly [number, number]> = [
    [0.0, baseRatio],
    [0.34, 0.78],
    [0.70, 1.0],
    [0.92, 0.74],
    [1.0, options.notched ? 0.42 : 0.28],
  ];

  for (let r = 0; r < rows.length; r++) {
    const [t, breadth] = rows[r]!;
    const color: Vec = [
      baseColor[0] + (tipColor[0] - baseColor[0]) * t,
      baseColor[1] + (tipColor[1] - baseColor[1]) * t,
      baseColor[2] + (tipColor[2] - baseColor[2]) * t,
    ];
    for (let c = 0; c <= 2; c++) {
      const u = c - 1; // -1, 0, +1
      const tipCut = options.notched && r === rows.length - 1 && u === 0 ? 0.88 : 1.0;
      const along = length * t * tipCut;
      const arch = length * bend * Math.sin(Math.PI * t) - length * recurve * t * t;
      const cupLift = width * cup * (u * u) * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04));
      const pos = addVectors(
        base,
        addVectors(
          scaleVector(forward, along),
          addVectors(scaleVector(side, width * 0.5 * breadth * u), scaleVector(up, arch + cupLift)),
        ),
      );
      const petalNormal = normalizeVector(addVectors(up, scaleVector(side, -u * cup * 1.4)), 1e-9);
      const shade = u === 0 ? 1.04 : 0.94;
      appendMeshVertex(mesh, pos, petalNormal, c / 2, t, scaleVector(color, shade), t * 0.65);
    }
  }
  appendQuadGridIndices(mesh, start, rows.length - 1, 2);
}

/** Stylized curved stamen filament + anther tip. */
function stylizedStamen(
  mesh: PlantMesh,
  base: Vec,
  direction: Vec,
  length: number,
  color: Vec,
): void {
  const dir = normalizeVector(direction, 1e-9);
  const tip = addVectors(base, scaleVector(dir, length));
  crownVolume(mesh, tip, [length * 0.16, length * 0.16, length * 0.16], color, 0, 0, 3);
}

export function blossom(mesh: PlantMesh, center: Vec, normal: Vec, size: number, color: Vec, lobes = 5): void {
  const forward = normalizeVector(normal, 1e-9);
  const right = normalizeVector(crossProduct(Math.abs(forward[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], forward), 1e-9);
  const up = crossProduct(forward, right);
  const throatColor: Vec = lobes === 4
    ? scaleVector(color, 0.78)
    : [
        color[0] * 0.72 + 0.18,
        color[1] * 0.52 + 0.04,
        color[2] * 0.62 + 0.08,
      ];
  const tipColor = scaleVector(color, 1.08);
  for (let lobe = 0; lobe < lobes; lobe++) {
    const angle = (lobe * Math.PI * 2) / lobes;
    const petalDirection = addVectors(scaleVector(right, Math.cos(angle)), scaleVector(up, Math.sin(angle)));
    const tiltedDir = normalizeVector(addVectors(scaleVector(petalDirection, 0.92), scaleVector(forward, 0.36)), 1e-9);
    sculptedStylizedPetal(mesh, center, tiltedDir, forward, size * 0.56, size * (lobes === 4 ? 0.52 : 0.44), throatColor, tipColor, {
      bend: 0.14,
      cup: 0.18,
    });
  }
  const centerColor = lobes === 4 ? srgbHexToLinear('#3b62c8') : srgbHexToLinear('#e9b64d');
  crownVolume(
    mesh,
    addVectors(center, scaleVector(forward, size * 0.05)),
    [size * 0.11, size * 0.09, size * 0.11],
    centerColor,
    0,
    0,
    4,
  );
}

/** Species-specific stylized 3D blossom for Cartoon, Toon, Low-Poly, Voxel, and Retro flowering trees. */
export function ornamentalStylizedBlossom(
  mesh: PlantMesh,
  center: Vec,
  normal: Vec,
  size: number,
  color: Vec,
  ornamental: string | undefined,
): void {
  const forward = normalizeVector(normal, 1e-9);
  const right = normalizeVector(crossProduct(Math.abs(forward[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], forward), 1e-9);
  const up = crossProduct(forward, right);
  const gold = srgbHexToLinear('#f3c42a');
  const cream = srgbHexToLinear('#fff7df');

  if (ornamental === 'acacia') {
    // Acacia dealbata (Mimosa): fluffy cluster of 3 plump golden puffball pom-poms
    const puffOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
      [0, 0, 0.10, 0.27],
      [0.24, 0.16, 0.02, 0.21],
      [-0.22, -0.14, 0.04, 0.20],
    ];
    for (const [ox, oy, oz, rMul] of puffOffsets) {
      const puffCenter = addVectors(
        center,
        addVectors(
          scaleVector(right, ox * size),
          addVectors(scaleVector(up, oy * size), scaleVector(forward, oz * size)),
        ),
      );
      const r = size * rMul;
      crownVolume(mesh, puffCenter, [r, r, r], color, ox * 10, 0.45, 4);
    }
    return;
  }

  if (ornamental === 'magnolia') {
    // Magnolia x soulangeana: upright fleshy chalice/tulip cup of 2 alternating rings of 3 broad tepals
    const baseBlush: Vec = [
      color[0] * 0.78 + 0.18,
      color[1] * 0.62 + 0.08,
      color[2] * 0.68 + 0.12,
    ];
    const tipIvory: Vec = [
      Math.min(1, color[0] * 0.72 + cream[0] * 0.32),
      Math.min(1, color[1] * 0.72 + cream[1] * 0.32),
      Math.min(1, color[2] * 0.72 + cream[2] * 0.32),
    ];
    const rings = [
      { offset: 0, flare: 0.48, len: size * 0.66, w: size * 0.46 },
      { offset: Math.PI / 3, flare: 0.28, len: size * 0.60, w: size * 0.42 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + ring.offset;
        const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
        const dir = normalizeVector(addVectors(scaleVector(radial, ring.flare), scaleVector(forward, 1 - ring.flare * 0.35)), 1e-9);
        const inwardNormal = normalizeVector(addVectors(scaleVector(forward, 0.45), scaleVector(radial, -0.85)), 1e-9);
        sculptedStylizedPetal(mesh, center, dir, inwardNormal, ring.len, ring.w, baseBlush, tipIvory, {
          bend: 0.22,
          cup: 0.26,
          baseRatio: 0.36,
        });
      }
    }
    crownVolume(
      mesh,
      addVectors(center, scaleVector(forward, size * 0.22)),
      [size * 0.10, size * 0.18, size * 0.10],
      srgbHexToLinear('#d9d468'),
      0,
      0,
      4,
    );
    return;
  }

  if (ornamental === 'jacaranda') {
    // Jacaranda mimosifolia: gracefully drooping slender tubular bell with bilabiate flared mouth
    const bellDir = normalizeVector(addVectors(scaleVector(forward, 0.78), [0, -0.52, 0]), 1e-9);
    const bellRight = normalizeVector(crossProduct([0, 1, 0], bellDir), 1e-9);
    const bellUp = normalizeVector(crossProduct(bellDir, bellRight), 1e-9);
    const throat = addVectors(center, scaleVector(bellDir, size * 0.36));
    const deepTube = scaleVector(color, 0.72);
    const brightLip = scaleVector(color, 1.12);
    // Elongated tubular bell body
    crownVolume(
      mesh,
      addVectors(center, scaleVector(bellDir, size * 0.18)),
      [size * 0.14, size * 0.26, size * 0.14],
      deepTube,
      0,
      0,
      4,
    );
    // 5 bilabiate lobes around mouth (2 upper + 3 projecting lower)
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + Math.PI * 0.1;
      const radial = addVectors(scaleVector(bellRight, Math.cos(a)), scaleVector(bellUp, Math.sin(a)));
      const lowerBoost = Math.sin(a) < 0 ? 1.18 : 0.90;
      const dir = normalizeVector(addVectors(scaleVector(bellDir, 0.62), scaleVector(radial, 0.78)), 1e-9);
      sculptedStylizedPetal(mesh, throat, dir, bellDir, size * 0.34 * lowerBoost, size * 0.26, deepTube, brightLip, {
        bend: 0.12,
        cup: 0.16,
      });
    }
    return;
  }

  if (ornamental === 'flamboyant') {
    // Delonix regia: 5 bold wide petals with creamy-white painted upper banner petal + curved stamens
    const deepBase = scaleVector(color, 0.72);
    const brightTip = scaleVector(color, 1.10);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + Math.PI * 0.5;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const dir = normalizeVector(addVectors(scaleVector(radial, 0.90), scaleVector(forward, 0.42)), 1e-9);
      const isBanner = i === 0;
      sculptedStylizedPetal(
        mesh,
        center,
        dir,
        forward,
        size * (isBanner ? 0.64 : 0.58),
        size * (isBanner ? 0.48 : 0.42),
        isBanner ? cream : deepBase,
        isBanner ? gold : brightTip,
        { bend: 0.18, cup: 0.16, baseRatio: 0.18 },
      );
    }
    for (let s = 0; s < 3; s++) {
      const sa = (s - 1) * 0.45;
      const sDir = addVectors(scaleVector(forward, 0.85), scaleVector(right, sa * 0.45));
      stylizedStamen(mesh, center, sDir, size * 0.44, gold);
    }
    return;
  }

  if (ornamental === 'cherry') {
    // Prunus serrulata (Sakura): 5 rounded heart-notched petals + ruby eye + golden stamens
    const rubyEye = srgbHexToLinear('#c63d66');
    const tipSoft = scaleVector(color, 1.08);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const dir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(forward, 0.32)), 1e-9);
      sculptedStylizedPetal(mesh, center, dir, forward, size * 0.54, size * 0.44, rubyEye, tipSoft, {
        bend: 0.14,
        cup: 0.16,
        notched: true,
      });
    }
    crownVolume(mesh, addVectors(center, scaleVector(forward, size * 0.05)), [size * 0.11, size * 0.09, size * 0.11], gold, 0, 0, 4);
    return;
  }

  if (ornamental === 'paineira') {
    // Ceiba speciosa: 5 elongated recurved petals sweeping backward from creamy-gold throat + protruding staminal column
    const tipPink = scaleVector(color, 1.06);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const dir = normalizeVector(addVectors(scaleVector(radial, 0.92), scaleVector(forward, 0.25)), 1e-9);
      sculptedStylizedPetal(mesh, center, dir, forward, size * 0.66, size * 0.30, cream, tipPink, {
        bend: 0.10,
        cup: 0.10,
        recurve: 0.36,
      });
    }
    stylizedStamen(mesh, center, forward, size * 0.52, gold);
    return;
  }

  if (ornamental === 'quaresmeira' || ornamental === 'manaca') {
    // Pleroma: 5 broad rounded obovate open-star petals + bright pale center + curved stamens
    const eyeCol = ornamental === 'manaca' ? cream : scaleVector(color, 1.24);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
      const dir = normalizeVector(addVectors(scaleVector(radial, 0.94), scaleVector(forward, 0.30)), 1e-9);
      sculptedStylizedPetal(mesh, center, dir, forward, size * 0.58, size * 0.48, eyeCol, color, {
        bend: 0.12,
        cup: 0.16,
      });
    }
    for (let s = 0; s < 3; s++) {
      const sa = (s - 1) * 0.5;
      const sDir = addVectors(scaleVector(forward, 0.80), addVectors(scaleVector(right, sa * 0.5), scaleVector(up, -0.25)));
      stylizedStamen(mesh, center, sDir, size * 0.38, gold);
    }
    return;
  }

  // Default & Ipê (Handroanthus): flared 5-lobed trumpet bell with warm honey-gold throat
  const throatBase = addVectors(center, scaleVector(forward, size * 0.16));
  const throatHue: Vec = ornamental === 'ipe-white' || ornamental === 'ipe-pink' || ornamental === 'ipe-purple'
    ? gold
    : scaleVector(color, 0.72);
  crownVolume(mesh, addVectors(center, scaleVector(forward, size * 0.08)), [size * 0.14, size * 0.16, size * 0.14], throatHue, 0, 0, 4);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(up, Math.sin(a)));
    const dir = normalizeVector(addVectors(scaleVector(radial, 0.78), scaleVector(forward, 0.62)), 1e-9);
    sculptedStylizedPetal(mesh, throatBase, dir, forward, size * 0.48, size * 0.42, throatHue, scaleVector(color, 1.08), {
      bend: 0.16,
      cup: 0.18,
      recurve: 0.14,
    });
  }
}

export function surfaceLeaves(
  mesh: PlantMesh,
  center: Vec,
  radii: Vec,
  count: number,
  length: number,
  color: Vec,
  phase: number,
  irregularity: number,
): void {
  for (let index = 0; index < count; index++) {
    const y = 1 - (2 * (index + 0.5)) / count;
    const angle = index * GOLDEN_ANGLE + phase;
    const radial = Math.sqrt(Math.max(0, 1 - y * y));
    const unitNormal: Vec = [radial * Math.cos(angle), y, radial * Math.sin(angle)];
    const normal = normalizeVector([unitNormal[0] / radii[0], unitNormal[1] / radii[1], unitNormal[2] / radii[2]], 1e-9);
    const point = addVectors(crownPoint(center, radii, Math.acos(y), angle, phase, irregularity), scaleVector(normal, length * 0.035));
    const tangent = normalizeVector(crossProduct(Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal), 1e-9);
    const down = crossProduct(tangent, normal);
    const orientation = addVectors(scaleVector(down, 0.85), scaleVector(tangent, 0.58 * Math.sin(index * 2.1)));
    leaf(
      mesh,
      point,
      orientation,
      normal,
      length * (0.82 + 0.18 * Math.sin(index * 3.3 + phase)),
      length * 0.64,
      scaleVector(color, 0.77 + 0.35 * (0.5 + 0.5 * Math.cos(index * 2.7))),
      0.24,
    );
  }
}
