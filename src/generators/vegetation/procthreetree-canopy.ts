import * as Three from 'three';
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { GOLDEN_ANGLE, TAU, clamp } from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { TreeRecipe } from '../../model/assets/tree';
import type { OrchardFruitAnchor } from './orchard-fruits';
import { resolveProcThreeTreeConfig } from './procthreetree-species';
import type { ResolvedProcThreeTreeConfig } from './procthreetree-species';
import { buildProcThreeTreeWood } from './procthreetree-wood';
import type { LimbAttachmentRecord, WoodShoot } from './procthreetree-wood';
import type { SprayAnchor } from './vegetation-v5';

const UP = new Three.Vector3(0, 1, 0);
const FORWARD = new Three.Vector3(0, 0, 1);

export type ProcThreeTreeMesh = PlantMeshBuffers<'bark' | 'foliage'>;

export interface ProcThreeTreeLeafRecord {
  base: Vector3Tuple;
  shootId: string;
}

export interface ProcThreeTreeResult {
  meshes: ProcThreeTreeMesh[];
  sprayAnchors: SprayAnchor[];
  fruitAnchors: OrchardFruitAnchor[];
  groundOffset: number;
  woodShootCount: number;
  leafCount: number;
  shoots: WoodShoot[];
  leafBases: ProcThreeTreeLeafRecord[];
  limbAttachments: LimbAttachmentRecord[];
}

function safeNormalize(vector: Three.Vector3, fallback: Three.Vector3 = UP): Three.Vector3 {
  const lenSq = vector.lengthSq();
  if (lenSq < 1e-12 || !Number.isFinite(lenSq)) {
    return vector.copy(fallback);
  }
  return vector.multiplyScalar(1 / Math.sqrt(lenSq));
}

function pushSafeTriangle(
  mesh: PlantMeshBuffers<'bark' | 'foliage'>,
  a: number,
  b: number,
  c: number,
): void {
  const ax = mesh.positions[a * 3]!;
  const ay = mesh.positions[a * 3 + 1]!;
  const az = mesh.positions[a * 3 + 2]!;
  const abx = mesh.positions[b * 3]! - ax;
  const aby = mesh.positions[b * 3 + 1]! - ay;
  const abz = mesh.positions[b * 3 + 2]! - az;
  const acx = mesh.positions[c * 3]! - ax;
  const acy = mesh.positions[c * 3 + 1]! - ay;
  const acz = mesh.positions[c * 3 + 2]! - az;
  const cx = aby * acz - abz * acy;
  const cy = abz * acx - abx * acz;
  const cz = abx * acy - aby * acx;
  if (cx * cx + cy * cy + cz * cz <= 1e-16) return;
  mesh.indices.push(a, b, c);
}

function pushSafeQuad(
  mesh: PlantMeshBuffers<'bark' | 'foliage'>,
  a: number,
  b: number,
  c: number,
  d: number,
): void {
  pushSafeTriangle(mesh, a, b, c);
  pushSafeTriangle(mesh, a, c, d);
}

/**
 * Append a tiny 3-sided 3D woody petiole stalk directly into the bark mesh,
 * visually connecting the woody shoot centerline straight into the leaf lamina base.
 */
function appendPetioleStalk(
  bark: PlantMeshBuffers<'bark'>,
  base: Three.Vector3,
  dir: Three.Vector3,
  side: Three.Vector3,
  length: number,
  radius: number,
  windWeight: number,
  redPetiole: boolean,
): void {
  const safeRadius = Math.max(0.0012, radius);
  const upVec = safeNormalize(side.clone().cross(dir), UP);
  const tip = base.clone().addScaledVector(dir, length);
  const start = bark.positions.length / 3;
  const sides = 3;
  const colorR = redPetiole ? 0.96 : 0.78;
  const colorG = redPetiole ? 0.62 : 0.86;
  const colorB = redPetiole ? 0.52 : 0.64;

  for (let ring = 0; ring <= 1; ring++) {
    const center = ring === 0 ? base : tip;
    const r = ring === 0 ? safeRadius * 1.15 : safeRadius * 0.75;
    for (let s = 0; s < sides; s++) {
      const a = (s * TAU) / sides;
      const radialDir = safeNormalize(
        side.clone().multiplyScalar(Math.cos(a)).addScaledVector(upVec, Math.sin(a)),
        UP,
      );
      const pos = center.clone().addScaledVector(radialDir, r);
      bark.positions.push(pos.x, pos.y, pos.z);
      bark.normals.push(radialDir.x, radialDir.y, radialDir.z);
      bark.uvs.push(s / sides, ring * 0.25);
      bark.colors.push(colorR, colorG, colorB);
      bark.weights.push(clamp(windWeight + ring * 0.04, 0, 1));
    }
  }

  for (let s = 0; s < sides; s++) {
    const next = (s + 1) % sides;
    pushSafeQuad(bark, start + s, start + next, start + sides + next, start + sides + s);
  }
}

/**
 * Native conifer shoot layout (ported from ProcThreeTree/src/shoot-layout.js).
 * Places feathered lateral and terminal needle/scale shoots directly along woody twigs.
 */
function createConiferShootLayout(
  config: ResolvedProcThreeTreeConfig,
  j: () => number,
) {
  const isPine = config.rule.habit === 'conifer-pine';
  const baseLength = Math.min(0.14 * config.height, config.leafSize * config.rule.shootScale);
  const flank = new Three.Vector3();
  const normal = new Three.Vector3();
  const tangent = new Three.Vector3();
  let size = baseLength;
  let line: Three.Vector3[] = [];
  let chord = new Three.Vector3(0, 1, 0);
  let phase = 0;

  return {
    start(path: Three.Vector3[], direction: Three.Vector3, roll: number) {
      line = path;
      chord = direction;
      phase = roll;
      flank.crossVectors(chord, Math.abs(chord.y) > 0.94 ? FORWARD : UP);
      safeNormalize(flank, new Three.Vector3(1, 0, 0));
      flank.applyAxisAngle(chord, 0.36 * Math.sin(phase));
      normal.crossVectors(flank, chord);
      safeNormalize(normal, UP);
      const span = line[0]!.distanceTo(line[line.length - 1]!);
      size = Math.min(baseLength * (isPine ? 1.15 : 1.24), baseLength * 0.85 + span * 0.68) * (0.95 + 0.12 * Math.cos(phase));
    },
    place(
      k: number,
      i: number,
      t: number,
      outDir: Three.Vector3,
      outSide: Three.Vector3,
    ): number {
      const leader = t >= 0.999;
      const jitter = j();
      const sign = (i % 2 ? -1 : 1) * (Math.cos(phase) < 0 ? -1 : 1);
      tangent.subVectors(line[k + 1]!, line[k]!);
      safeNormalize(tangent, chord);
      tangent.lerp(chord, 0.36);
      safeNormalize(tangent, chord);

      const sweep = leader ? jitter * 0.08 : sign * (1.10 - 0.52 * t + 0.30 * jitter);
      const lift = (isPine ? 0.38 - 0.48 * config.droop : 0.28 * t - 0.44 * config.droop) + j() * 0.34;
      outDir.copy(tangent).addScaledVector(flank, sweep).addScaledVector(normal, lift);
      safeNormalize(outDir, chord);

      outSide.crossVectors(outDir, normal);
      safeNormalize(outSide, flank);
      outSide.applyAxisAngle(outDir, (isPine ? 0.80 : 0.62) * Math.sin(phase + i * 2.4) + 0.22 * j());
      return size * (leader ? 1.08 : 0.84 + 0.14 * t) * (1 + 0.20 * j());
    },
  };
}

/**
 * 48×48×48 3D Voxel Canopy Ambient Occlusion (ported directly from ProcThreeTree/src/grow.js:2252-2275).
 * Integrates foliage mass across the crown, propagates sky shadow top-down with 5-tap blur,
 * and shades every wood and foliage vertex cleanly.
 */
export function applyVoxelCanopyAo(
  height: number,
  leafSize: number,
  foliage: PlantMeshBuffers<'foliage'>,
  leafRows: number,
  targetMeshes: ReadonlyArray<PlantMeshBuffers<'bark' | 'foliage' | 'pedicels' | 'corollas' | 'flowers'>>,
): void {
  if (foliage.positions.length === 0) return;

  const N = 48;
  const stride = N * N;
  const vox = new Float32Array(N * N * N);
  const safeH = Math.max(0.5, height);
  const cell = (v: number, shift: number) => Math.min(N - 1, Math.max(0, Math.floor(((v / safeH + shift) * N) / 1.75)));
  const indexAt = (arr: readonly number[], i: number) =>
    cell(arr[i]!, 0.875) + N * cell(arr[i + 2]!, 0.875) + stride * cell(arr[i + 1]!, 0.08);

  const bladeVerts = 3 * leafRows;
  const bladeStride = bladeVerts * 3;
  const leafWeight = clamp((leafSize / safeH) * (leafSize / safeH) * 520, 0.04, 0.34);

  for (let i = 0; i < foliage.positions.length; i += bladeStride) {
    vox[indexAt(foliage.positions, i)]! += leafWeight;
  }

  for (let y = N - 2; y >= 0; y--) {
    for (let z = 1; z < N - 1; z++) {
      for (let x = 1; x < N - 1; x++) {
        const idx = x + z * N + y * stride;
        const above = idx + stride;
        vox[idx]! += 0.84 * (
          vox[above]! * 0.40
          + 0.15 * (vox[above - 1]! + vox[above + 1]! + vox[above - N]! + vox[above + N]!)
        );
      }
    }
  }

  for (const mesh of targetMeshes) {
    const isBark = mesh.name === 'bark';
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const density = vox[indexAt(mesh.positions, i)]!;
      const ao = isBark
        ? 0.42 + 0.58 * Math.exp(-density * 0.95)
        : 0.38 + 0.62 * Math.exp(-density * 1.15);
      mesh.colors[i] = clamp(mesh.colors[i]! * ao, 0.20, 1.12);
      mesh.colors[i + 1] = clamp(mesh.colors[i + 1]! * ao, 0.20, 1.12);
      mesh.colors[i + 2] = clamp(mesh.colors[i + 2]! * ao, 0.18, 1.10);
    }
  }
}

/**
 * Master entry point: generates a full ProcThreeTree-derived 3D botanical tree with:
 * - Connected 4-level organic woody skeleton + smooth collar junctions + surface roots
 * - Individual 3D folded/cupped/twisted leaves physically rooted directly onto every woody twig
 * - 3D petiole stalks on outer leaves at LOD0
 * - 48×48×48 3D Voxel Canopy AO shading both wood and foliage
 * - Exact woody shoot anchors for 3D flowers and orchard fruits
 */
export function generateProcThreeTree(recipe: TreeRecipe): ProcThreeTreeResult {
  const config: ResolvedProcThreeTreeConfig = resolveProcThreeTreeConfig(recipe);
  const wood = buildProcThreeTreeWood(config, recipe.seed);
  const foliage = createPlantMeshBuffers<'foliage'>('foliage');

  const leafRand = createAssetRandom(deriveAssetSeed(recipe.seed, 'ptt-foliage'));
  const j = () => leafRand() * 2 - 1;

  const rows = config.leafRows;
  const leafBases: ProcThreeTreeLeafRecord[] = [];
  const sprayAnchors: SprayAnchor[] = [];
  const fruitAnchors: OrchardFruitAnchor[] = [];

  // Export trunk anchors for cauliflorous species (jabuticaba).
  for (const ta of wood.trunkAnchors) {
    fruitAnchors.push({
      id: ta.id,
      position: ta.position,
      direction: [0, 1, 0],
      radius: ta.radius,
      isTrunk: true,
    });
  }

  // Export woody shoot tips as deterministic flower & orchard fruit anchors.
  for (const shoot of wood.shoots) {
    const tip = shoot.points[shoot.points.length - 1]!;
    const prev = shoot.points[Math.max(0, shoot.points.length - 2)]!;
    const dir = safeNormalize(tip.clone().sub(prev), UP);
    sprayAnchors.push({
      base: [tip.x, tip.y, tip.z],
      angle: shoot.angle,
      id: shoot.id,
      inner: !shoot.isOuter,
    });
    if (shoot.isOuter) {
      fruitAnchors.push({
        id: shoot.id,
        position: [tip.x, tip.y, tip.z],
        direction: [dir.x, dir.y, dir.z],
        radius: shoot.radius,
        isTrunk: false,
      });
    }
  }

  if (config.hasFoliage && wood.shoots.length > 0) {
    const pt = new Three.Vector3();
    const fold = new Three.Vector3();
    const bladeNormal = new Three.Vector3();
    const shootNormal = new Three.Vector3();
    const sprayBase = new Three.Vector3();
    const tangent = new Three.Vector3();
    const axis = new Three.Vector3();
    const across = new Three.Vector3();

    const coniferLayout = config.isConifer ? createConiferShootLayout(config, j) : null;
    const isWillow = config.rule.habit === 'weeping';
    const isGum = config.rule.habit === 'eucalyptus';
    const isAutumn = recipe.parameters.season === 'autumn' && !config.rule.evergreen;
    const isSpring = recipe.parameters.season === 'spring';
    const lodLeafMultiplier = config.lod === 0 ? 1 : config.lod === 1 ? 0.68 : 0.46;

    let leafCounter = 0;

    /**
     * Port of ProcThreeTree/src/grow.js `blade()`:
     * Emits ONE individual 3D folded, cupped, curved, twisted leaf directly rooted at `base`.
     */
    const emitBlade = (
      base: Three.Vector3,
      dir: Three.Vector3,
      side: Three.Vector3,
      size: number,
      cluster: Three.Vector3,
      tint: number,
      widthRatio: number,
      windBase: number,
      shootId: string,
      emitStalk: boolean,
    ): void => {
      // Outward spherical canopy normal blended with blade surface normal for rich volumetric shading.
      bladeNormal.copy(base).sub(cluster);
      bladeNormal.y += size * 0.42;
      safeNormalize(bladeNormal, UP);

      shootNormal.crossVectors(dir, side);
      safeNormalize(shootNormal, UP);
      if (shootNormal.dot(bladeNormal) < 0) shootNormal.negate();

      const roll = leafRand();
      const curl = (roll * 2 - 1) * 0.12 + 0.085;
      const variant = leafCounter % 4;

      // Subtle per-leaf hue & luminance variation so individual leaves stand out sharply.
      const hueShift = j() * (isAutumn ? 0.11 : 0.055);
      const lum = clamp(tint * (0.90 + 0.18 * roll), 0.62, 1.12);
      const colorR = clamp(lum * (1 + hueShift * (isAutumn ? 1.2 : 0.5) + (isSpring ? 0.03 : 0)), 0.45, 1.14);
      const colorG = clamp(lum * (1 + hueShift * (isAutumn ? -0.35 : 0.45) + (isSpring ? 0.05 : 0)), 0.45, 1.14);
      const colorB = clamp(lum * (1 - Math.abs(hueShift) * 0.45), 0.40, 1.10);

      const startIdx = foliage.positions.length / 3;
      const w = widthRatio;
      const isTwig = config.isConifer;

      for (let row = 0; row < rows; row++) {
        const y = row / (rows - 1);
        for (let x = -1; x <= 1; x++) {
          pt.copy(base)
            .addScaledVector(dir, size * y)
            .addScaledVector(side, size * w * x);

          if (isTwig) {
            const lift = w * y * (Math.abs(x) * (0.30 + config.leafFold + config.leafCup * y) + config.leafTwist * x);
            pt.addScaledVector(shootNormal, size * (lift - config.leafCurl * y * y));
          } else {
            const lift =
              w * (config.leafFold * Math.abs(x) + config.leafCup * x * x * (0.5 + y) + config.leafTwist * x * y)
              - config.leafCurl * y * y;
            pt.addScaledVector(bladeNormal, lift * size);
            pt.y += size * (Math.abs(x) * w * (0.18 + 0.08 * y) - y * curl + Math.sin(Math.PI * y) * (0.075 + curl * 0.18));
          }

          fold
            .copy(bladeNormal)
            .lerp(shootNormal, isTwig ? 0.42 : 0.28)
            .addScaledVector(
              side,
              x * ((isTwig ? 0.28 : 0.40) + config.leafFold + config.leafCup * y) + config.leafTwist * y,
            )
            .addScaledVector(dir, (y - 0.5) * 0.34);
          safeNormalize(fold, UP);

          const uvU = ((variant % 2) + 0.5 + x * 0.490) * 0.5;
          const uvV = (Math.floor(variant / 2) + 0.008 + y * 0.984) * 0.5;
          const vertexShade = 0.90 + 0.14 * y;

          foliage.positions.push(pt.x, pt.y, pt.z);
          foliage.normals.push(fold.x, fold.y, fold.z);
          foliage.uvs.push(uvU, uvV);
          foliage.colors.push(colorR * vertexShade, colorG * vertexShade, colorB * vertexShade);
          foliage.weights.push(clamp(windBase + y * 0.16, 0, 1));
        }
      }

      for (let r = 0; r < rows - 1; r++) {
        const i = startIdx + r * 3;
        pushSafeQuad(foliage, i, i + 1, i + 4, i + 3);
        pushSafeQuad(foliage, i + 1, i + 2, i + 5, i + 4);
      }

      // Physical 3D petiole stalk joining woody shoot -> leaf lamina base at LOD0.
      if (emitStalk && size > 0.04) {
        appendPetioleStalk(
          wood.bark,
          base,
          dir,
          side,
          size * 0.135,
          size * 0.011,
          windBase,
          Boolean(config.rule.redPetiole),
        );
      }

      // Record attachment sample (every leaf is anchored strictly at `base` on its woody shoot).
      if (leafCounter < 512) {
        leafBases.push({ base: [base.x, base.y, base.z], shootId });
      }
      leafCounter++;
    };

    /**
     * Port of ProcThreeTree/src/grow.js `spray()`:
     * Places individual leaves directly along every woody shoot polyline with botanical phyllotaxis.
     */
    const baseLeavesPerShoot = config.isConifer
      ? (config.rule.habit === 'conifer-cone' || config.rule.habit === 'conifer-sequoia' ? 6 : 7)
      : isWillow
        ? 13
        : config.species === 'oak'
          ? 10
          : 9;

    const group =
      config.rule.arrangement === 'opposite'
        ? 2
        : config.rule.arrangement === 'whorled'
          ? config.rule.whorlSize
          : 1;

    for (const shoot of wood.shoots) {
      const line = shoot.points;
      if (line.length < 2) continue;
      const count = Math.max(
        2,
        Math.round(baseLeavesPerShoot * config.leafDensity * lodLeafMultiplier * (0.85 + 0.30 * leafRand())),
      );
      const phase = leafRand() * TAU;
      tangent.copy(line[line.length - 1]!).sub(line[0]!);
      safeNormalize(tangent, UP);

      if (coniferLayout) {
        coniferLayout.start(line, tangent, phase);
      }

      const localTint = shoot.lightFactor * (1 + j() * (config.isConifer ? 0.08 : 0.16));
      const first = isGum ? 0.14 : config.isConifer ? 0.16 : 0.06;

      for (let i = 0; i < count; i++) {
        const along =
          group === 1
            ? i + leafRand()
            : ((Math.floor(i / group) + 0.5) * count) / Math.ceil(count / group);
        const t =
          coniferLayout && i === count - 1
            ? 1
            : clamp(first + ((1 - first) * along) / count, 0.02, 1);

        const s = t * (line.length - 1);
        const k = Math.min(line.length - 2, Math.floor(s));
        // CRITICAL: leaf base is interpolated directly onto the woody shoot centerline — ZERO floating gap!
        sprayBase.copy(line[k]!).lerp(line[k + 1]!, s - k);

        if (coniferLayout) {
          const size = coniferLayout.place(k, i, t, axis, across);
          emitBlade(
            sprayBase,
            axis,
            across,
            size,
            shoot.clusterCenter,
            localTint * (0.90 + 0.16 * t),
            config.leafWidth * config.rule.shootAspect,
            shoot.windBase,
            shoot.id,
            false,
          );
          continue;
        }

        const a =
          group > 1
            ? phase + Math.floor(i / group) * (Math.PI * 0.5) + ((i % group) * TAU) / group
            : (config.rule.arrangement === 'alternate' ? i * Math.PI : i * GOLDEN_ANGLE)
              + phase
              + j() * 0.36;

        axis
          .set(Math.cos(a), j() * 0.68 + 0.36 - config.droop * 0.85, Math.sin(a))
          .addScaledVector(tangent, isWillow ? 1.05 : 0.48);
        safeNormalize(axis, UP);

        across.set(-Math.sin(a), 0, Math.cos(a));
        across.addScaledVector(axis, -across.dot(axis));
        safeNormalize(across, new Three.Vector3(1, 0, 0));
        across.applyAxisAngle(axis, j() * 0.85);

        if (isGum) {
          axis.y -= 0.58 + 0.22 * config.droop - 0.30 * t;
          safeNormalize(axis, UP);
          across.crossVectors(axis, UP);
          safeNormalize(across, new Three.Vector3(1, 0, 0));
          across.applyAxisAngle(axis, j() * 1.15);
        }

        const size = config.leafSize * (0.82 + 0.38 * leafRand());
        const emitStalk = config.emitPetioles && shoot.isOuter && i % 2 === 0;
        emitBlade(
          sprayBase,
          axis,
          across,
          size,
          shoot.clusterCenter,
          localTint,
          config.leafWidth,
          shoot.windBase,
          shoot.id,
          emitStalk,
        );
      }
    }

    // Apply ProcThreeTree's 48×48×48 3D Voxel Canopy AO across both wood and foliage!
    applyVoxelCanopyAo(config.height, config.leafSize, foliage, rows, [wood.bark, foliage]);

    const meshes: ProcThreeTreeMesh[] = [wood.bark, foliage].filter(m => m.indices.length > 0);
    const groundOffset = alignMeshesToGround(meshes);

    return {
      meshes,
      sprayAnchors,
      fruitAnchors,
      groundOffset,
      woodShootCount: wood.shoots.length,
      leafCount: leafCounter,
      shoots: wood.shoots,
      leafBases,
      limbAttachments: wood.limbAttachments,
    };
  }

  const meshes: ProcThreeTreeMesh[] = [wood.bark].filter(m => m.indices.length > 0);
  const groundOffset = alignMeshesToGround(meshes);
  return {
    meshes,
    sprayAnchors,
    fruitAnchors,
    groundOffset,
    woodShootCount: wood.shoots.length,
    leafCount: 0,
    shoots: wood.shoots,
    leafBases,
    limbAttachments: wood.limbAttachments,
  };
}
