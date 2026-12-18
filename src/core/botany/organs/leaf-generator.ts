/**
 * Parametric Botanical Leaf Generator — simple & compound 3D leaves.
 *
 * Supports:
 * - Silhouettes: ovate, lanceolate, cordate, linear, elliptic, lobed, serrated, undulate, asymmetric
 * - Compound architectures: simple, pinnate, bipinnate, palmate, trifoliate
 * - Longitudinal arch, transverse cupping / V-fold, margin undulation, midrib + secondary venation relief
 * - Controlled thickness (extruded blade for Archviz vs crisp single surface for Game Asset)
 * - Clean UVs, smooth normals, per-vertex tangents, deterministic by seed
 * - Pure core module: zero DOM, zero Three.js
 */

import type { AssetLod } from '../../../model/assets/contract';
import type { CompoundLeafPattern, ProductionProfileId } from '../../../model/assets/species-definition';
import { appendMeshVertex, createPlantMeshBuffers } from '../../geometry/mesh';
import type { PlantMeshBuffers } from '../../geometry/mesh';
import {
  appendParallelTransportTube,
  computeVertexTangents,
  recomputeSmoothNormals,
} from '../../geometry/organic-surfaces';
import {
  clamp,
  crossProduct,
  lerp,
  mixVectors,
  normalizeVector,
  srgbHexToLinear,
} from '../../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../geometry/vector';
import { createSeededRandom } from '../../random';
import { evaluateLeafHalfWidth } from '../leaf-outline';
import type { LeafMarginStyle, LeafOutlineShape } from '../leaf-outline';

export type ParametricLeafShape =
  | 'ovate'
  | 'lanceolate'
  | 'cordate'
  | 'linear'
  | 'elliptic'
  | 'lobed'
  | 'serrated'
  | 'undulate'
  | 'asymmetric';

export interface ParametricLeafConfig {
  readonly shape: ParametricLeafShape;
  readonly compound?: CompoundLeafPattern;
  readonly margin?: LeafMarginStyle;
  readonly lengthMeters?: number;
  readonly widthMeters?: number;
  readonly petioleLengthMeters?: number;
  readonly longitudinalCurve?: number;
  readonly transverseCup?: number;
  readonly marginUndulation?: number;
  readonly veinRelief?: number;
  readonly thicknessMeters?: number;
  readonly leafletCount?: number;
  readonly primaryColorHex?: string;
  readonly secondaryColorHex?: string;
  readonly petioleColorHex?: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly seed?: string;
  /** Optional world/local attachment transform. */
  readonly origin?: ReadonlyVector3Tuple;
  readonly forward?: ReadonlyVector3Tuple;
  readonly up?: ReadonlyVector3Tuple;
}

export interface GeneratedLeafResult {
  readonly blade: PlantMeshBuffers<'leaf-blade'>;
  readonly petiole: PlantMeshBuffers<'leaf-petiole'>;
  readonly tangents: Float32Array;
  readonly leafletCount: number;
}

function mapShapeToOutline(shape: ParametricLeafShape, margin?: LeafMarginStyle): {
  outline: LeafOutlineShape;
  resolvedMargin: LeafMarginStyle;
  widthMultiplier: number;
  asymmetry: number;
} {
  switch (shape) {
    case 'linear':
      return { outline: 'lanceolate', resolvedMargin: margin ?? 'entire', widthMultiplier: 0.36, asymmetry: 0 };
    case 'serrated':
      return { outline: 'ovate', resolvedMargin: margin ?? 'serrate', widthMultiplier: 1.0, asymmetry: 0 };
    case 'undulate':
      return { outline: 'elliptic', resolvedMargin: margin ?? 'wavy', widthMultiplier: 1.0, asymmetry: 0 };
    case 'asymmetric':
      return { outline: 'mitten', resolvedMargin: margin ?? 'entire', widthMultiplier: 1.0, asymmetry: 0.22 };
    case 'ovate':
    case 'lanceolate':
    case 'cordate':
    case 'elliptic':
    case 'lobed':
      return { outline: shape, resolvedMargin: margin ?? 'entire', widthMultiplier: 1.0, asymmetry: 0 };
  }
}

interface BladeBasis {
  readonly origin: Vector3Tuple;
  readonly forward: Vector3Tuple;
  readonly up: Vector3Tuple;
  readonly right: Vector3Tuple;
}

function buildBasis(
  origin: ReadonlyVector3Tuple,
  forward: ReadonlyVector3Tuple,
  upHint: ReadonlyVector3Tuple,
): BladeBasis {
  const fwd = normalizeVector(forward);
  const rawRight = crossProduct(fwd, upHint);
  const right =
    Math.hypot(rawRight[0], rawRight[1], rawRight[2]) > 1e-5
      ? normalizeVector(rawRight)
      : normalizeVector(crossProduct(fwd, Math.abs(fwd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const up = normalizeVector(crossProduct(right, fwd));
  return { origin: [origin[0], origin[1], origin[2]], forward: fwd, up, right };
}

function appendSingleLeafBlade(
  mesh: PlantMeshBuffers<'leaf-blade'>,
  basis: BladeBasis,
  opts: {
    readonly outline: LeafOutlineShape;
    readonly margin: LeafMarginStyle;
    readonly asymmetry: number;
    readonly length: number;
    readonly width: number;
    readonly longitudinalCurve: number;
    readonly transverseCup: number;
    readonly marginUndulation: number;
    readonly veinRelief: number;
    readonly thickness: number;
    readonly segsL: number;
    readonly segsW: number;
    readonly baseColor: ReadonlyVector3Tuple;
    readonly tipColor: ReadonlyVector3Tuple;
    readonly veinColor: ReadonlyVector3Tuple;
    readonly seedPhase: number;
    readonly doubleSidedExtrude: boolean;
  },
): void {
  const { segsL, segsW } = opts;
  const stride = segsW + 1;

  const emitSurface = (zOffsetSign: number, flipWinding: boolean): number => {
    const startIdx = mesh.positions.length / 3;
    for (let row = 0; row <= segsL; row += 1) {
      const v = row / segsL;
      const halfRight = evaluateLeafHalfWidth(
        { shape: opts.outline, margin: opts.margin, asymmetry: opts.asymmetry },
        v,
        1,
      );
      const halfLeft = evaluateLeafHalfWidth(
        { shape: opts.outline, margin: opts.margin, asymmetry: opts.asymmetry },
        v,
        -1,
      );

      // Longitudinal arch (gentle upward rise then organic droop toward tip)
      const archY =
        Math.sin(v * Math.PI) * opts.length * 0.14 * (1 - opts.longitudinalCurve * 0.4)
        - Math.pow(v, 2.2) * opts.length * 0.34 * opts.longitudinalCurve;

      for (let col = 0; col <= segsW; col += 1) {
        const u = col / segsW;
        const s = u * 2 - 1; // [-1, 1]
        const absS = Math.abs(s);
        const sideHalfWidth = s >= 0 ? halfRight : halfLeft;
        const localX = s * sideHalfWidth * opts.width * 0.5;
        const localZ = v * opts.length;

        // Midrib V-fold + transverse cupping + secondary pinnate vein ribs
        const vFold = absS * opts.width * 0.14 * opts.transverseCup;
        const cup = (1 - s * s) * opts.width * 0.08 * opts.transverseCup;
        const midrib = Math.exp(-absS * 12) * opts.width * 0.018 * opts.veinRelief * (1 - v * 0.6);
        const veinPhase = (v * 9.5 - absS * 2.8) * Math.PI;
        const secondaryVein =
          Math.pow(Math.max(0, Math.cos(veinPhase)), 8)
          * Math.sin(v * Math.PI)
          * (1 - absS * 0.7)
          * opts.width
          * 0.009
          * opts.veinRelief;
        const undulate =
          Math.pow(absS, 1.8)
          * Math.sin(v * Math.PI * 6 + opts.seedPhase)
          * opts.width
          * 0.08
          * opts.marginUndulation;

        const halfThick = opts.doubleSidedExtrude
          ? opts.thickness * 0.5 * Math.sin(Math.max(0.05, Math.min(0.95, v)) * Math.PI) * (1 - absS * 0.65)
          : 0;

        const localY = archY + vFold - cup - midrib + secondaryVein + undulate + zOffsetSign * halfThick;

        const worldPos: Vector3Tuple = [
          basis.origin[0] + basis.right[0] * localX + basis.up[0] * localY + basis.forward[0] * localZ,
          basis.origin[1] + basis.right[1] * localX + basis.up[1] * localY + basis.forward[1] * localZ,
          basis.origin[2] + basis.right[2] * localX + basis.up[2] * localY + basis.forward[2] * localZ,
        ];

        const veinMix = clamp((Math.exp(-absS * 14) * 0.55 + secondaryVein * 28) * opts.veinRelief, 0, 0.45);
        const bladeColor = mixVectors(opts.baseColor, opts.tipColor, clamp(v * 0.8 + absS * 0.2, 0, 1));
        const finalColor = mixVectors(bladeColor, opts.veinColor, veinMix);

        appendMeshVertex(
          mesh,
          worldPos,
          flipWinding ? [-basis.up[0], -basis.up[1], -basis.up[2]] : basis.up,
          u,
          v,
          finalColor,
          clamp(0.18 + v * 0.82, 0, 1),
        );
      }
    }

    for (let row = 0; row < segsL; row += 1) {
      for (let col = 0; col < segsW; col += 1) {
        const a = startIdx + row * stride + col;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (flipWinding) {
          mesh.indices.push(a, c, b, b, c, d);
        } else {
          mesh.indices.push(a, b, c, b, d, c);
        }
      }
    }
    return startIdx;
  };

  if (opts.doubleSidedExtrude) {
    const topStart = emitSurface(1, false);
    const botStart = emitSurface(-1, true);
    // Stitch perimeter edge cleanly between top and bottom blade surfaces
    for (let row = 0; row < segsL; row += 1) {
      // Left edge (col = 0)
      const tl0 = topStart + row * stride;
      const tl1 = tl0 + stride;
      const bl0 = botStart + row * stride;
      const bl1 = bl0 + stride;
      mesh.indices.push(tl0, tl1, bl0, tl1, bl1, bl0);
      // Right edge (col = segsW)
      const tr0 = tl0 + segsW;
      const tr1 = tl1 + segsW;
      const br0 = bl0 + segsW;
      const br1 = bl1 + segsW;
      mesh.indices.push(tr0, br0, tr1, tr1, br0, br1);
    }
  } else {
    emitSurface(0, false);
  }
}

/**
 * Builds a complete parametric 3D simple or compound botanical leaf with petiole/rachis,
 * smooth normals, UVs, and glTF-compatible tangents.
 */
export function generateParametricLeaf(config: ParametricLeafConfig): GeneratedLeafResult {
  const blade = createPlantMeshBuffers('leaf-blade');
  const petiole = createPlantMeshBuffers('leaf-petiole');
  const rng = createSeededRandom(`leaf:${config.shape}:${config.compound ?? 'simple'}:${config.seed ?? 'default'}`);

  const profile = config.profile ?? 'game';
  const lod = config.lod ?? 0;
  const compound = config.compound ?? 'simple';
  const mapped = mapShapeToOutline(config.shape, config.margin);

  const length = Math.max(0.012, config.lengthMeters ?? 0.14);
  const width = Math.max(0.004, (config.widthMeters ?? length * 0.56) * mapped.widthMultiplier);
  const petioleLen = Math.max(0.004, config.petioleLengthMeters ?? length * 0.24);
  const longitudinalCurve = clamp(config.longitudinalCurve ?? 0.25, -0.5, 1.0);
  const transverseCup = clamp(config.transverseCup ?? 0.22, -0.5, 1.0);
  const marginUndulation = clamp(config.marginUndulation ?? (config.shape === 'undulate' ? 0.65 : 0.12), 0, 1.0);
  const veinRelief = clamp(config.veinRelief ?? 0.55, 0, 1.0);
  const thickness = clamp(config.thicknessMeters ?? 0.0016, 0.0004, 0.01);

  const baseColor = srgbHexToLinear(config.primaryColorHex ?? '#3b7329');
  const tipColor = srgbHexToLinear(config.secondaryColorHex ?? '#6ba43e');
  const veinColor = mixVectors(tipColor, srgbHexToLinear('#c6db78'), 0.48);
  const petioleColor = srgbHexToLinear(config.petioleColorHex ?? '#4a7030');

  const segsL = profile === 'archviz' ? (lod === 0 ? 14 : 10) : lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const segsW = profile === 'archviz' ? (lod === 0 ? 8 : 6) : lod === 0 ? 4 : 2;
  const doubleSidedExtrude = profile === 'archviz' && lod === 0;

  const rootBasis = buildBasis(
    config.origin ?? [0, 0, 0],
    config.forward ?? [0, 0, 1],
    config.up ?? [0, 1, 0],
  );

  // Build petiole / rachis stalk
  const rachisLength = compound === 'simple' || compound === 'palmate' || compound === 'trifoliate'
    ? petioleLen
    : petioleLen + length * 0.85;
  const rachisSegments = compound === 'simple' ? 3 : 8;
  const rachisPts: Vector3Tuple[] = [];
  const rachisRadii: number[] = [];
  for (let i = 0; i <= rachisSegments; i += 1) {
    const t = i / rachisSegments;
    const z = t * rachisLength;
    const y = -Math.pow(t, 2.0) * rachisLength * 0.14 * Math.max(0, longitudinalCurve);
    rachisPts.push([
      rootBasis.origin[0] + rootBasis.forward[0] * z + rootBasis.up[0] * y,
      rootBasis.origin[1] + rootBasis.forward[1] * z + rootBasis.up[1] * y,
      rootBasis.origin[2] + rootBasis.forward[2] * z + rootBasis.up[2] * y,
    ]);
    rachisRadii.push(lerp(Math.max(0.001, width * 0.045), Math.max(0.0006, width * 0.018), t));
  }
  appendParallelTransportTube(petiole, {
    points: rachisPts,
    radii: rachisRadii,
    radialSegments: profile === 'archviz' ? 7 : 5,
    colorStart: petioleColor,
    colorEnd: baseColor,
    windStart: 0.05,
    windEnd: 0.4,
    capStart: true,
    capEnd: true,
  });

  const apexOrigin = rachisPts[rachisPts.length - 1]!;
  let emittedLeaflets = 0;

  if (compound === 'simple') {
    appendSingleLeafBlade(blade, buildBasis(apexOrigin, rootBasis.forward, rootBasis.up), {
      outline: mapped.outline,
      margin: mapped.resolvedMargin,
      asymmetry: mapped.asymmetry,
      length,
      width,
      longitudinalCurve,
      transverseCup,
      marginUndulation,
      veinRelief,
      thickness,
      segsL,
      segsW,
      baseColor,
      tipColor,
      veinColor,
      seedPhase: rng() * Math.PI * 2,
      doubleSidedExtrude,
    });
    emittedLeaflets = 1;
  } else if (compound === 'trifoliate' || compound === 'palmate') {
    const count = compound === 'trifoliate' ? 3 : Math.max(5, Math.min(9, config.leafletCount ?? 5));
    const fanHalf = compound === 'trifoliate' ? 1.02 : 1.48;
    for (let i = 0; i < count; i += 1) {
      const f = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const angle = f * fanHalf;
      const scale = 1 - Math.abs(f) * 0.34;
      const fwd = normalizeVector([
        rootBasis.forward[0] * Math.cos(angle) + rootBasis.right[0] * Math.sin(angle),
        rootBasis.forward[1] * Math.cos(angle) + rootBasis.right[1] * Math.sin(angle) - Math.abs(f) * 0.08,
        rootBasis.forward[2] * Math.cos(angle) + rootBasis.right[2] * Math.sin(angle),
      ]);
      appendSingleLeafBlade(blade, buildBasis(apexOrigin, fwd, rootBasis.up), {
        outline: mapped.outline,
        margin: mapped.resolvedMargin,
        asymmetry: mapped.asymmetry,
        length: length * scale * 0.78,
        width: width * scale * 0.56,
        longitudinalCurve,
        transverseCup,
        marginUndulation,
        veinRelief,
        thickness,
        segsL: Math.max(4, segsL - 2),
        segsW: Math.max(2, segsW - 1),
        baseColor,
        tipColor,
        veinColor,
        seedPhase: rng() * Math.PI * 2,
        doubleSidedExtrude,
      });
      emittedLeaflets += 1;
    }
  } else {
    // Pinnate & bipinnate paired leaflets along rachis + terminal leaflet
    const pairs = Math.max(2, Math.min(12, Math.floor((config.leafletCount ?? 7) / 2)));
    const isBipinnate = compound === 'bipinnate';
    for (let p = 0; p < pairs; p += 1) {
      const tPair = (p + 0.6) / (pairs + 0.6);
      const fracOnRachis = clamp((petioleLen + tPair * length * 0.85) / rachisLength, 0.15, 0.96);
      const idxFloat = fracOnRachis * rachisSegments;
      const i0 = Math.min(rachisSegments - 1, Math.floor(idxFloat));
      const blend = idxFloat - i0;
      const attach: Vector3Tuple = [
        lerp(rachisPts[i0]![0], rachisPts[i0 + 1]![0], blend),
        lerp(rachisPts[i0]![1], rachisPts[i0 + 1]![1], blend),
        lerp(rachisPts[i0]![2], rachisPts[i0 + 1]![2], blend),
      ];
      const envelope = Math.sin(clamp(tPair * 0.85 + 0.12, 0.08, 0.95) * Math.PI);
      const leafletLen = length * (0.28 + 0.22 * envelope);
      const leafletWid = width * (0.24 + 0.16 * envelope);

      for (const side of [-1, 1] as const) {
        const splay = side * (1.08 - tPair * 0.25);
        const dir = normalizeVector([
          rootBasis.forward[0] * Math.cos(splay) + rootBasis.right[0] * Math.sin(splay),
          rootBasis.forward[1] * Math.cos(splay) + rootBasis.right[1] * Math.sin(splay) + 0.06,
          rootBasis.forward[2] * Math.cos(splay) + rootBasis.right[2] * Math.sin(splay),
        ]);
        if (isBipinnate) {
          const subCount = Math.max(2, profile === 'archviz' ? 4 : 3);
          for (let sub = 0; sub < subCount; sub += 1) {
            const subT = (sub + 0.5) / subCount;
            const subOrigin: Vector3Tuple = [
              attach[0] + dir[0] * leafletLen * subT,
              attach[1] + dir[1] * leafletLen * subT,
              attach[2] + dir[2] * leafletLen * subT,
            ];
            for (const subSide of [-1, 1] as const) {
              const subRight = normalizeVector(crossProduct(dir, rootBasis.up));
              const subDir = normalizeVector([
                dir[0] * 0.52 + subRight[0] * subSide * 0.85,
                dir[1] * 0.52 + subRight[1] * subSide * 0.85,
                dir[2] * 0.52 + subRight[2] * subSide * 0.85,
              ]);
              appendSingleLeafBlade(blade, buildBasis(subOrigin, subDir, rootBasis.up), {
                outline: mapped.outline,
                margin: mapped.resolvedMargin,
                asymmetry: 0,
                length: leafletLen * 0.42 * (1 - subT * 0.3),
                width: leafletWid * 0.45 * (1 - subT * 0.3),
                longitudinalCurve: longitudinalCurve * 0.6,
                transverseCup: transverseCup * 0.6,
                marginUndulation: marginUndulation * 0.5,
                veinRelief: veinRelief * 0.6,
                thickness: thickness * 0.7,
                segsL: Math.max(3, segsL - 4),
                segsW: Math.max(2, segsW - 2),
                baseColor,
                tipColor,
                veinColor,
                seedPhase: rng() * Math.PI * 2,
                doubleSidedExtrude: false,
              });
              emittedLeaflets += 1;
            }
          }
        } else {
          appendSingleLeafBlade(blade, buildBasis(attach, dir, rootBasis.up), {
            outline: mapped.outline,
            margin: mapped.resolvedMargin,
            asymmetry: mapped.asymmetry,
            length: leafletLen,
            width: leafletWid,
            longitudinalCurve: longitudinalCurve * 0.7,
            transverseCup,
            marginUndulation,
            veinRelief,
            thickness,
            segsL: Math.max(4, segsL - 2),
            segsW: Math.max(2, segsW - 1),
            baseColor,
            tipColor,
            veinColor,
            seedPhase: rng() * Math.PI * 2,
            doubleSidedExtrude,
          });
          emittedLeaflets += 1;
        }
      }
    }

    // Terminal apical leaflet
    if (!isBipinnate) {
      appendSingleLeafBlade(blade, buildBasis(apexOrigin, rootBasis.forward, rootBasis.up), {
        outline: mapped.outline,
        margin: mapped.resolvedMargin,
        asymmetry: 0,
        length: length * 0.36,
        width: width * 0.3,
        longitudinalCurve: longitudinalCurve * 0.7,
        transverseCup,
        marginUndulation,
        veinRelief,
        thickness,
        segsL: Math.max(4, segsL - 2),
        segsW: Math.max(2, segsW - 1),
        baseColor,
        tipColor,
        veinColor,
        seedPhase: rng() * Math.PI * 2,
        doubleSidedExtrude,
      });
      emittedLeaflets += 1;
    }
  }

  recomputeSmoothNormals(blade);
  recomputeSmoothNormals(petiole);
  const tangents = computeVertexTangents(blade);

  return {
    blade,
    petiole,
    tangents,
    leafletCount: emittedLeaflets,
  };
}
