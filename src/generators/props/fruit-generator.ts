import {
  appendBranchingGrapeCluster,
  appendCappedBezierTube,
  appendClosedPole,
  appendCompoundPinnateLeaf,
  appendHighResBotanicalLeaf,
  appendPalmateBotanicalLeaf,
  appendSculptedStarFlower,
  appendSeamlessLatheSolid,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { alignMeshesToGround, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { getNaturePropSubtypes } from '../../model/assets/nature-prop';
import type { FruitVariant, NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import {
  buildCloudberry,
  buildCranberry,
  buildCurrant,
  buildGuaranaBush,
  buildLingonberry,
  buildQuandong,
  buildSurvivalBerryBush,
} from './berry-shrubs';
import {
  buildAvocadoTree,
  buildBlackberryBush,
  buildBlueberryBush,
  buildDragonfruitTrellis,
  buildPapayaTree,
  buildPassionfruitVine,
  buildPersimmonTree,
  buildPomegranateTree,
  buildRaspberryBush,
} from './fruit-exotics';
import { appendFruitTreeCanopy, appendHelicalTendril, appendRoundedFruitLeaf } from './fruit-helpers';
import type { FruitBuildContext } from './fruit-helpers';

/** 1. Grapevine / Vineyard Trellis — chamfered T-post arbor, gnarled root-flared vine trunk, lush 5-lobed palmate canopy, helical tendrils & bilateral conical grape clusters. */
function buildGrapevine(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isGreen = subType === 'niagara-green';
  const isRubyAutumn = subType === 'ruby-table';

  const postDark = srgbHexToLinear('#573c26');
  const postLight = srgbHexToLinear('#876342');
  const vineBark = srgbHexToLinear('#5d432c');
  const vineShoot = srgbHexToLinear('#6f5838');
  const wireCol = srgbHexToLinear('#7b7d7c');
  const leafTip = mixVectors(secondaryColor, accentColor, isRubyAutumn ? 0.56 : 0.34);
  const leafVein = mixVectors(secondaryColor, srgbHexToLinear(isRubyAutumn ? '#d99848' : '#a2d256'), 0.48);
  const bloomTint = isGreen
    ? mixVectors(primaryColor, srgbHexToLinear('#e0eb88'), 0.46)
    : isRubyAutumn
      ? mixVectors(primaryColor, srgbHexToLinear('#e0789c'), 0.42)
      : mixVectors(primaryColor, srgbHexToLinear('#b59ad6'), 0.44);

  const postSides = lod === 0 ? 10 : lod === 1 ? 8 : 6;
  const halfSpan = width * 0.44;
  const postH = height * 0.94;
  const postR = clamp(width * 0.025, 0.032, 0.052);
  const crossArmHalf = depth * 0.24;

  // Two rustic chamfered wooden T-posts grounded squarely at y = 0
  for (const side of [-1, 1] as const) {
    const px = side * halfSpan;
    appendClosedPole(soil, {
      start: [px, 0, 0],
      end: [px, postH, 0],
      radiusStart: postR * 1.14,
      radiusEnd: postR * 0.94,
      sides: postSides,
      segments: 7,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.16,
      barkFlutes: 6,
      barkAmplitude: 0.045,
      uvVScale: 2.5,
    });
    appendClosedPole(soil, {
      start: [px, postH * 0.90, -crossArmHalf],
      end: [px, postH * 0.90, crossArmHalf],
      radiusStart: postR * 0.66,
      radiusEnd: postR * 0.66,
      sides: Math.max(6, postSides - 2),
      segments: 3,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.18,
    });
  }

  // Top center ridge rail + training wires spanning between the T-arms
  appendClosedPole(soil, {
    start: [-halfSpan * 1.06, postH * 0.94, 0],
    end: [halfSpan * 1.06, postH * 0.94, 0],
    radiusStart: postR * 0.54,
    radiusEnd: postR * 0.54,
    sides: 7,
    segments: 5,
    colorStart: postDark,
    colorEnd: postLight,
    chamferRatio: 0.16,
  });
  for (const wireY of [postH * 0.65, postH * 0.90]) {
    const zOffsets = wireY > postH * 0.8 ? [-crossArmHalf * 0.82, crossArmHalf * 0.82] : [0];
    for (const wz of zOffsets) {
      appendClosedPole(soil, {
        start: [-halfSpan, wireY, wz],
        end: [halfSpan, wireY, wz],
        radiusStart: 0.0045,
        radiusEnd: 0.0045,
        sides: 5,
        segments: 3,
        colorStart: wireCol,
        colorEnd: wireCol,
      });
    }
  }

  // Gnarled twisting central grapevine trunk with visible surface roots at y = 0
  const trunkR = clamp(width * 0.036, 0.040, 0.070);
  const trunkCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [width * 0.068 * irregularity, postH * 0.26, depth * 0.055],
    p2: [-width * 0.058 * irregularity, postH * 0.54, -depth * 0.042],
    p3: [0, postH * 0.72, 0],
  };
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 18 : 11,
    sides: lod === 0 ? 12 : 8,
    radiusStart: trunkR * 1.40,
    radiusEnd: trunkR * 0.68,
    colorStart: postDark,
    colorEnd: vineBark,
    radiusProfile: (t, angle) => {
      const rootFlare = 1 + 0.38 * Math.exp(-t * 8.5);
      const gnarledTwist = 1 + 0.14 * Math.sin(angle * 4 + t * 11.5);
      return rootFlare * gnarledTwist;
    },
    uvVScale: 2.3,
  });

  if (lod < 2) {
    for (let r = 0; r < 3; r++) {
      const ra = (r / 3) * TAU + 0.4;
      const rootReach = trunkR * 3.0;
      appendCappedBezierTube(soil, {
        curve: {
          p0: [Math.cos(ra) * trunkR * 0.55, trunkR * 1.5, Math.sin(ra) * trunkR * 0.55],
          p1: [Math.cos(ra) * rootReach * 0.48, trunkR * 0.68, Math.sin(ra) * rootReach * 0.48],
          p2: [Math.cos(ra) * rootReach * 0.82, trunkR * 0.22, Math.sin(ra) * rootReach * 0.82],
          p3: [Math.cos(ra) * rootReach, 0.004, Math.sin(ra) * rootReach],
        },
        segments: 5,
        sides: 5,
        radiusStart: trunkR * 0.42,
        radiusEnd: trunkR * 0.14,
        colorStart: postDark,
        colorEnd: scaleVector(postDark, 0.85),
      });
    }
  }

  // Bilateral fruiting cordons trained along lower & upper canopy wires
  const cordonAnchor = sampleBezierPoint(trunkCurve, 0.96).position;
  const cordonCurves: BezierPoints[] = [];
  for (const side of [-1, 1] as const) {
    const lowerCordon: BezierPoints = {
      p0: cordonAnchor,
      p1: [side * halfSpan * 0.32, postH * 0.69, side * 0.045],
      p2: [side * halfSpan * 0.68, postH * 0.65, -side * 0.035],
      p3: [side * halfSpan * 0.96, postH * 0.66, 0],
    };
    const upperCordon: BezierPoints = {
      p0: sampleBezierPoint(lowerCordon, 0.22).position,
      p1: [side * halfSpan * 0.40, postH * 0.89, side * crossArmHalf * 0.46],
      p2: [side * halfSpan * 0.72, postH * 0.96, -side * crossArmHalf * 0.34],
      p3: [side * halfSpan * 0.94, postH * 0.91, side * crossArmHalf * 0.20],
    };
    cordonCurves.push(lowerCordon, upperCordon);

    appendCappedBezierTube(soil, {
      curve: lowerCordon,
      segments: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 8 : 6,
      radiusStart: trunkR * 0.54,
      radiusEnd: trunkR * 0.22,
      colorStart: vineBark,
      colorEnd: vineShoot,
      radiusProfile: (t, angle) => 1 + 0.09 * Math.sin(angle * 3 + t * 10),
    });
    appendCappedBezierTube(soil, {
      curve: upperCordon,
      segments: lod === 0 ? 11 : 7,
      sides: 6,
      radiusStart: trunkR * 0.34,
      radiusEnd: trunkR * 0.14,
      colorStart: vineBark,
      colorEnd: vineShoot,
      windStart: 0.05,
      windEnd: 0.28,
    });
  }

  // Lush multi-angled canopy of 5-lobed palmate grapevine leaves + helical climbing tendrils
  const palmateRings = lod === 0 ? 4 : lod === 1 ? 3 : 2;
  const palmateSteps = lod === 0 ? 18 : lod === 1 ? 13 : 9;
  const leavesPerCordon = Math.round(lerp(13, 17, formFactor) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.48));

  for (let cIdx = 0; cIdx < cordonCurves.length; cIdx++) {
    const curve = cordonCurves[cIdx]!;
    for (let l = 0; l < leavesPerCordon; l++) {
      const t = lerp(0.06, 0.96, l / Math.max(1, leavesPerCordon - 1));
      const basePos = sampleBezierPoint(curve, t).position;
      const sideSign = l % 2 === 0 ? 1 : -1;
      const petioleLen = width * (0.044 + 0.032 * rand());
      const outZ = sideSign * (0.55 + 0.45 * rand());
      const outX = (rand() - 0.5) * 0.52;
      const upY = 0.22 + 0.42 * rand();
      const petDir = normalizeVector([outX, upY, outZ]);
      const leafOrigin = addVectors(basePos, scaleVector(petDir, petioleLen));

      appendClosedPole(foliage, {
        start: basePos,
        end: leafOrigin,
        radiusStart: 0.0040,
        radiusEnd: 0.0026,
        sides: 5,
        segments: 1,
        colorStart: vineShoot,
        colorEnd: secondaryColor,
        windStart: 0.12,
        windEnd: 0.28,
      });

      const isAutumnLeaf = isRubyAutumn && (cIdx + l) % 3 === 0;
      const leafBaseCol = isAutumnLeaf ? mixVectors(secondaryColor, accentColor, 0.48) : scaleVector(secondaryColor, 0.88);
      const leafMarginCol = isAutumnLeaf ? mixVectors(accentColor, srgbHexToLinear('#e09a2c'), 0.35) : leafTip;
      const leafRadius = width * lerp(0.072, 0.102, rand()) * (0.86 + 0.24 * formFactor);

      appendPalmateBotanicalLeaf(foliage, {
        origin: leafOrigin,
        direction: normalizeVector([outX * 0.82, lerp(0.16, -0.34, rand()), outZ]),
        radius: leafRadius,
        lobes: 5,
        rings: palmateRings,
        angularSteps: palmateSteps,
        droop: 0.28 + 0.12 * rand(),
        cup: 0.09,
        veinDepth: 0.048,
        colorCenter: leafBaseCol,
        colorMargin: leafMarginCol,
        veinColor: leafVein,
        roll: (rand() - 0.5) * 0.44,
        windBase: 0.22,
        windTip: 0.78,
        seedPhase: cIdx * 11 + l * 2.3,
      });

      if (lod < 2 && l % 4 === 1) {
        appendHelicalTendril(foliage, {
          origin: basePos,
          direction: normalizeVector([outX * 0.6, 0.72, outZ * 0.7]),
          length: 0.13 + 0.05 * rand(),
          coilRadius: 0.014,
          turns: 2.5,
          steps: 9,
          colorStart: leafVein,
          colorEnd: leafTip,
        });
      }
    }
  }

  // Dense conical branching grape clusters hanging cleanly beneath BOTH lower fruiting cordons
  const clusterBonus = isRubyAutumn ? 1 : isGreen ? -1 : 0;
  const clusterCount = clamp(Math.round(detailCount * clamp(accentFactor + 0.22, 0.45, 1.15)) + clusterBonus, 4, 11);
  const berryCount = lod === 0 ? (isGreen ? 32 : 28) : lod === 1 ? 20 : 12;
  const berryRings = lod === 0 ? 5 : 4;
  const berrySides = lod === 0 ? 7 : 5;
  const lowerCordons = [cordonCurves[0]!, cordonCurves[2]!];

  for (let cl = 0; cl < clusterCount; cl++) {
    const cordon = lowerCordons[cl % 2]!;
    const t = lerp(0.14, 0.90, Math.floor(cl / 2) / Math.max(1, Math.ceil(clusterCount / 2) - 1));
    const anchor = sampleBezierPoint(cordon, clamp(t + (rand() - 0.5) * 0.06, 0.12, 0.92)).position;
    const zShift = (cl % 2 === 0 ? 1 : -1) * (0.048 + 0.044 * rand());
    const clusterOrigin: Vector3Tuple = [anchor[0], anchor[1] - 0.046, anchor[2] + zShift];

    appendClosedPole(soil, {
      start: anchor,
      end: [clusterOrigin[0], clusterOrigin[1] + 0.03, clusterOrigin[2]],
      radiusStart: 0.0055,
      radiusEnd: 0.0042,
      sides: 5,
      segments: 2,
      colorStart: vineShoot,
      colorEnd: vineShoot,
    });

    appendBranchingGrapeCluster(surface, foliage, {
      origin: clusterOrigin,
      length: height * (isGreen ? 0.155 : 0.148) * (0.92 + 0.16 * rand()),
      shoulderRadius: width * (0.048 + 0.010 * rand()),
      berryCount,
      berryRings,
      berrySides,
      primaryColor,
      bloomColor: bloomTint,
      stemColor: vineShoot,
      wind: 0.30,
      seedPhase: cl * 5.13,
    });
  }
}

/** 2. Banana Plant — layered fibrous pseudostem + dried sheath skirt + pup sucker, sweeping wind-split paddle leaves, projecting peduncle with dense double-row hands & multi-bract burgundy mangará heart. */
function buildBananaPlant(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isPlantain = subType === 'plantain-green';
  const isRedDacca = subType === 'red-dacca';

  const sheathDark = srgbHexToLinear(isRedDacca ? '#54322e' : '#58492e');
  const sheathGreen = mixVectors(secondaryColor, srgbHexToLinear(isRedDacca ? '#7a4a36' : '#7ba642'), 0.34);
  const dryFiber = srgbHexToLinear('#6d583a');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#7bc43c'), 0.28);
  const midribBright = isRedDacca ? srgbHexToLinear('#9c443a') : srgbHexToLinear('#a2cc4e');
  const tipBrown = srgbHexToLinear('#382616');

  const trunkH = height * (isPlantain ? 0.70 : 0.66);
  const trunkR = clamp(width * 0.074, 0.11, 0.19);
  const leafRows = lod === 0 ? 14 : lod === 1 ? 10 : 6;
  const leafCols = lod === 0 ? 6 : 4;

  // Fibrous overlapping-sheath pseudostem grounded flush at y = 0
  const trunkCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [width * 0.016, trunkH * 0.35, -width * 0.01],
    p2: [width * 0.024, trunkH * 0.72, width * 0.014],
    p3: [0, trunkH, 0],
  };
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 18 : 11,
    sides: lod === 0 ? 14 : 9,
    radiusStart: trunkR * 1.28,
    radiusEnd: trunkR * 0.76,
    colorStart: sheathDark,
    colorEnd: sheathGreen,
    radiusProfile: (t, angle) => {
      const baseFlare = 1 + 0.18 * Math.exp(-t * 6.5);
      const sheathOverlap = 1 + 0.045 * Math.sin(t * Math.PI * 16 + angle * 2);
      return baseFlare * sheathOverlap;
    },
    uvVScale: 2.2,
  });

  // Layered dried outer leaf-sheath strips peeling subtly near the pseudostem collar
  if (lod < 2) {
    for (let sh = 0; sh < 5; sh++) {
      const sa = (sh / 5) * TAU + 0.4;
      const shT = lerp(0.18, 0.62, sh / 4);
      const shBase = sampleBezierPoint(trunkCurve, shT).position;
      const localR = lerp(trunkR * 1.24, trunkR * 0.84, shT);
      appendRoundedFruitLeaf(soil, {
        origin: [shBase[0] + Math.cos(sa) * localR * 0.92, shBase[1], shBase[2] + Math.sin(sa) * localR * 0.92],
        direction: normalizeVector([Math.cos(sa) * 0.55, -0.82, Math.sin(sa) * 0.55]),
        length: trunkH * 0.22,
        width: trunkR * 0.72,
        rows: 5,
        cols: 2,
        apexRoundness: 0.32,
        arch: 0.06,
        droop: 0.12,
        colorBase: sheathDark,
        colorTip: dryFiber,
        windBase: 0.02,
        windTip: 0.12,
      });
    }
  }

  // Healthy lateral sucker pup rooted cleanly beside the main pseudostem
  const pupX = -trunkR * 1.92;
  const pupZ = trunkR * 0.92;
  const pupH = trunkH * 0.46;
  appendClosedPole(soil, {
    start: [pupX, 0, pupZ],
    end: [pupX - trunkR * 0.26, pupH, pupZ + trunkR * 0.16],
    radiusStart: trunkR * 0.50,
    radiusEnd: trunkR * 0.30,
    sides: 10,
    segments: 5,
    colorStart: sheathDark,
    colorEnd: sheathGreen,
  });

  // Grand crown of graceful, arching wind-split tropical paddle leaves
  const crownCenter = sampleBezierPoint(trunkCurve, 0.96).position;
  const leafCount = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  for (let l = 0; l < leafCount; l++) {
    const phi = l * GOLDEN_ANGLE;
    const tier = l / Math.max(1, leafCount - 1);
    const pitch = lerp(0.24, 0.92, tier);
    const petLen = width * 0.19;
    const petDir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    const petEnd = addVectors(crownCenter, scaleVector(petDir, petLen));

    appendClosedPole(foliage, {
      start: addVectors(crownCenter, [0, -0.09 * (1 - tier), 0]),
      end: petEnd,
      radiusStart: trunkR * 0.18,
      radiusEnd: trunkR * 0.11,
      sides: 6,
      segments: 3,
      colorStart: sheathGreen,
      colorEnd: midribBright,
      windStart: 0.06,
      windEnd: 0.22,
    });

    const bladeLen = width * lerp(0.66, 0.48, tier) * (0.86 + 0.26 * formFactor);
    const bladeW = bladeLen * 0.36;
    appendHighResBotanicalLeaf(foliage, {
      origin: petEnd,
      direction: normalizeVector([Math.cos(phi) * 0.92, lerp(0.24, 0.62, tier), Math.sin(phi) * 0.92]),
      length: bladeLen,
      width: bladeW,
      shape: 'tropical-split',
      rows: leafRows,
      cols: leafCols,
      arch: 0.24,
      droop: lerp(0.62, 0.28, tier),
      cup: 0.07,
      vFold: 0.12,
      twist: (l % 2 === 0 ? 1 : -1) * 0.14,
      colorBase: secondaryColor,
      colorTip: leafTip,
      midribColor: midribBright,
      windBase: 0.20,
      windTip: 0.85,
      splitSeed: l * 3.7,
    });
  }

  // 5 graceful leaves on the pup sucker
  for (let pl = 0; pl < 5; pl++) {
    const pa = pl * 1.25 + 0.35;
    appendRoundedFruitLeaf(foliage, {
      origin: [pupX - trunkR * 0.24, pupH * 0.94, pupZ + trunkR * 0.15],
      direction: normalizeVector([Math.cos(pa) * 0.68, 0.72, Math.sin(pa) * 0.68]),
      length: width * 0.34,
      width: width * 0.125,
      rows: 8,
      cols: 4,
      apexRoundness: 0.72,
      arch: 0.20,
      droop: 0.38,
      vFold: 0.12,
      colorBase: secondaryColor,
      colorTip: leafTip,
      midribColor: midribBright,
    });
  }

  // Projecting thick arching peduncle carrying DENSE semi-circular layered hands (pencas) of plump curved bananas + multi-bract burgundy mangará heart!
  if (accentFactor > 0.12) {
    const bunchAz = 0.62;
    const cosB = Math.cos(bunchAz);
    const sinB = Math.sin(bunchAz);
    const outDist = width * 0.29;
    const pedCurve: BezierPoints = {
      p0: addVectors(crownCenter, [0, -0.02, 0]),
      p1: addVectors(crownCenter, [cosB * outDist * 0.72, height * 0.08, sinB * outDist * 0.72]),
      p2: addVectors(crownCenter, [cosB * outDist * 1.06, -height * 0.06, sinB * outDist * 1.06]),
      p3: addVectors(crownCenter, [cosB * outDist * 1.02, -height * 0.33, sinB * outDist * 1.02]),
    };
    appendCappedBezierTube(foliage, {
      curve: pedCurve,
      segments: 14,
      sides: 8,
      radiusStart: trunkR * 0.25,
      radiusEnd: trunkR * 0.13,
      colorStart: sheathGreen,
      colorEnd: scaleVector(sheathGreen, 0.76),
    });

    const hands = clamp(Math.round(detailCount * 0.95), 4, 7);
    const fingersPerRow = lod === 0 ? 11 : lod === 1 ? 8 : 6;
    const greenTipTint = isRedDacca ? srgbHexToLinear('#5c1c20') : srgbHexToLinear('#7eb22a');

    for (let h = 0; h < hands; h++) {
      const ht = lerp(0.28, 0.78, h / Math.max(1, hands - 1));
      const node = sampleBezierPoint(pedCurve, ht).position;
      const baseFingerLen = height * (isPlantain ? 0.118 : 0.098) * lerp(1.08, 0.84, ht);
      const fingerR = baseFingerLen * (isPlantain ? 0.145 : 0.172);
      const handColor = mixVectors(primaryColor, greenTipTint, ht * 0.34);

      // Thick fleshy crown cushion ("almofada da penca") where fingers radiate
      appendSeamlessLatheSolid(foliage, {
        center: node,
        height: fingerR * 1.6,
        rings: 5,
        sides: 9,
        radiusFn: rt => fingerR * 2.1 * Math.pow(Math.sin(rt * Math.PI), 0.65),
        colorFn: () => scaleVector(sheathGreen, 0.82),
      });

      // Staggered double-row radiating banana fingers curving outward and gracefully upward!
      const rows = lod === 0 ? 2 : 1;
      for (let row = 0; row < rows; row++) {
        const count = row === 0 ? fingersPerRow : Math.max(5, fingersPerRow - 2);
        const yOff = row === 0 ? 0.008 : -fingerR * 0.75;
        for (let f = 0; f < count; f++) {
          const fa = (f / count) * TAU + h * 0.55 + row * 0.28;
          const cosA = Math.cos(fa);
          const sinA = Math.sin(fa);
          const fl = baseFingerLen * (row === 0 ? 1.0 : 0.92) * (0.94 + 0.10 * rand());
          const startR = fingerR * 1.45;
          const fCurve: BezierPoints = {
            p0: [node[0] + cosA * startR, node[1] + yOff, node[2] + sinA * startR],
            p1: [node[0] + cosA * (startR + fl * 0.45), node[1] + yOff - fl * 0.08, node[2] + sinA * (startR + fl * 0.45)],
            p2: [node[0] + cosA * (startR + fl * 0.84), node[1] + yOff + fl * 0.18, node[2] + sinA * (startR + fl * 0.84)],
            p3: [node[0] + cosA * (startR + fl * 0.86), node[1] + yOff + fl * 0.48, node[2] + sinA * (startR + fl * 0.86)],
          };
          appendCappedBezierTube(surface, {
            curve: fCurve,
            segments: lod === 0 ? 7 : 5,
            sides: lod === 0 ? 7 : 5,
            radiusStart: fingerR * 0.72,
            radiusEnd: fingerR * 0.34,
            colorStart: scaleVector(handColor, 0.90),
            colorEnd: mixVectors(handColor, tipBrown, 0.36),
            radiusProfile: (bt, angle) => {
              const plump = Math.pow(Math.sin(clamp(bt, 0.04, 0.97) * Math.PI), 0.34);
              const fiveRibs = 1 + 0.07 * Math.cos(angle * 5);
              return plump * fiveRibs;
            },
            windStart: 0.16,
            windEnd: 0.28,
          });
        }
      }
    }

    // Sculpted layered burgundy-purple banana heart (mangará) with overlapping peeled bracts!
    const heartTip = sampleBezierPoint(pedCurve, 1).position;
    const heartLen = height * 0.135;
    const heartR = heartLen * 0.35;
    appendSeamlessLatheSolid(petals, {
      center: [heartTip[0], heartTip[1] - heartLen * 0.44, heartTip[2]],
      height: heartLen,
      rings: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 14 : 9,
      radiusFn: rt => heartR * Math.pow(Math.sin(rt * Math.PI), 0.72) * (0.42 + 0.68 * Math.pow(rt, 0.65)),
      colorFn: rt => mixVectors(scaleVector(accentColor, 0.70), scaleVector(accentColor, 1.18), rt),
      wind: 0.32,
    });
    if (lod < 2) {
      for (let br = 0; br < 4; br++) {
        const ba = (br / 4) * TAU + bunchAz;
        appendRoundedFruitLeaf(petals, {
          origin: [heartTip[0] + Math.cos(ba) * heartR * 0.52, heartTip[1] - heartLen * 0.12, heartTip[2] + Math.sin(ba) * heartR * 0.52],
          direction: normalizeVector([Math.cos(ba) * 0.74, -0.66, Math.sin(ba) * 0.74]),
          length: heartLen * 0.68,
          width: heartR * 1.05,
          rows: 5,
          cols: 2,
          apexRoundness: 0.42,
          arch: 0.22,
          droop: -0.18,
          colorBase: scaleVector(accentColor, 0.85),
          colorTip: mixVectors(accentColor, srgbHexToLinear('#d6a874'), 0.28),
          windBase: 0.30,
          windTip: 0.38,
        });
      }
    }
  }
}

/** 3. Strawberry Plant — basal crown at y = 0, broad rounded serrated trifoliolate leaflets, curved stolon + daughter plantlet, abundant 5-petal blossoms & crisp achene-textured conical strawberries. */
function buildStrawberryPlant(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const isPineberry = subType === 'white-pineberry';
  const isAlpine = subType === 'wild-alpine';

  const crownWood = srgbHexToLinear('#62442c');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#6cb838'), 0.32);
  const leafMidrib = mixVectors(secondaryColor, srgbHexToLinear('#a2cf58'), 0.44);
  const acheneColor = isPineberry ? accentColor : srgbHexToLinear('#ebd264');
  const flowerWhite = srgbHexToLinear('#faf6ee');
  const blushPink = srgbHexToLinear('#e88a96');

  const leafRows = lod === 0 ? 7 : 5;
  const leafCols = lod === 0 ? 4 : 2;
  const berryRings = lod === 0 ? 12 : 8;
  const berrySides = lod === 0 ? 14 : 10;

  // Compact woody basal crown tucked cleanly at y = 0 beneath low inner leaves
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.09, 0],
    radiusStart: width * 0.048,
    radiusEnd: width * 0.036,
    sides: 9,
    segments: 2,
    colorStart: crownWood,
    colorEnd: scaleVector(secondaryColor, 0.72),
  });

  // Lush broad rounded-oval serrated trifoliolate leaves radiating in a dense garden mound!
  const petioleCount = lod === 0 ? 16 : lod === 1 ? 10 : 7;
  for (let p = 0; p < petioleCount; p++) {
    const phi = p * GOLDEN_ANGLE;
    const tier = p / Math.max(1, petioleCount - 1);
    const petLen = height * lerp(0.42, 0.84, tier) * (0.84 + 0.24 * formFactor);
    const spread = width * lerp(0.30, 0.12, tier);
    const petEnd: Vector3Tuple = [Math.cos(phi) * spread, petLen * 0.88, Math.sin(phi) * spread];

    appendCappedBezierTube(foliage, {
      curve: {
        p0: [0, height * 0.06, 0],
        p1: [Math.cos(phi) * spread * 0.35, petLen * 0.65, Math.sin(phi) * spread * 0.35],
        p2: [Math.cos(phi) * spread * 0.78, petLen * 0.96, Math.sin(phi) * spread * 0.78],
        p3: petEnd,
      },
      segments: 6,
      sides: 5,
      radiusStart: 0.0052,
      radiusEnd: 0.0030,
      colorStart: scaleVector(secondaryColor, 0.82),
      colorEnd: secondaryColor,
      windStart: 0.05,
      windEnd: 0.45,
    });

    const leafletLen = width * (isAlpine ? 0.125 : 0.148) * (0.90 + 0.18 * rand());
    for (const sideAng of [0, 1.02, -1.02]) {
      const la = phi + sideAng;
      appendRoundedFruitLeaf(foliage, {
        origin: petEnd,
        direction: normalizeVector([Math.cos(la), 0.10 - Math.abs(sideAng) * 0.06, Math.sin(la)]),
        length: leafletLen * (sideAng === 0 ? 1.12 : 0.88),
        width: leafletLen * (sideAng === 0 ? 0.88 : 0.74),
        rows: leafRows,
        cols: leafCols,
        apexRoundness: 0.74,
        baseWidthRatio: 0.24,
        serrationAmp: 0.14,
        serrationCount: 10,
        arch: 0.14,
        droop: 0.28,
        cup: 0.09,
        vFold: 0.11,
        colorBase: secondaryColor,
        colorTip: leafTip,
        midribColor: leafMidrib,
        windBase: 0.35,
        windTip: 0.80,
        seed: p * 3.3 + sideAng,
      });
    }
  }

  // Organic curving stolon runner arching out to a grounded daughter rosette at y = 0
  const runnerEnd: Vector3Tuple = [width * 0.44, 0.018, width * 0.18];
  appendCappedBezierTube(foliage, {
    curve: {
      p0: [0, height * 0.08, 0],
      p1: [width * 0.16, height * 0.22, width * 0.06],
      p2: [width * 0.33, height * 0.14, width * 0.16],
      p3: runnerEnd,
    },
    segments: 9,
    sides: 5,
    radiusStart: 0.0038,
    radiusEnd: 0.0026,
    colorStart: scaleVector(secondaryColor, 0.85),
    colorEnd: leafTip,
  });
  for (let dl = 0; dl < 4; dl++) {
    const da = dl * 1.57 + 0.3;
    appendRoundedFruitLeaf(foliage, {
      origin: runnerEnd,
      direction: normalizeVector([Math.cos(da) * 0.76, 0.64, Math.sin(da) * 0.76]),
      length: width * 0.095,
      width: width * 0.076,
      rows: 5,
      cols: 2,
      apexRoundness: 0.72,
      serrationAmp: 0.12,
      droop: 0.24,
      colorBase: secondaryColor,
      colorTip: leafTip,
      midribColor: leafMidrib,
    });
  }

  // Proportional conical-heart strawberries with crisp dimpled achenes (berry-skin PBR + vertex dimple accents) & 6-point green calyxes!
  const berryCount = clamp(Math.round(detailCount * (isAlpine ? 1.05 : 0.85)), 5, 11);
  for (let b = 0; b < berryCount; b++) {
    const ba = b * GOLDEN_ANGLE + 0.65;
    const dist = width * (0.24 + 0.13 * rand());
    const berryLen = height * (isAlpine ? 0.165 : 0.172) * (0.88 + 0.22 * rand());
    const berryR = berryLen * (isAlpine ? 0.35 : 0.42);
    const stalkTip: Vector3Tuple = [
      Math.cos(ba) * dist,
      Math.max(berryLen * 1.08, height * (0.28 + 0.18 * rand())),
      Math.sin(ba) * dist,
    ];

    appendCappedBezierTube(foliage, {
      curve: {
        p0: [0, height * 0.08, 0],
        p1: [Math.cos(ba) * dist * 0.42, height * 0.44, Math.sin(ba) * dist * 0.42],
        p2: [Math.cos(ba) * dist * 0.86, stalkTip[1] + 0.055, Math.sin(ba) * dist * 0.86],
        p3: stalkTip,
      },
      segments: 6,
      sides: 4,
      radiusStart: 0.0036,
      radiusEnd: 0.0024,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });

    const ripe = clamp(accentFactor + (rand() - 0.30) * 0.22, 0.55, 1);
    const skinCol = isPineberry
      ? mixVectors(primaryColor, blushPink, 0.16 + 0.20 * rand())
      : mixVectors(srgbHexToLinear('#b82422'), primaryColor, ripe);

    const berryCenter: Vector3Tuple = [stalkTip[0], stalkTip[1] - berryLen * 0.48, stalkTip[2]];
    const berryAxis = normalizeVector([Math.cos(ba) * 0.18, 1, Math.sin(ba) * 0.18]);
    appendSeamlessLatheSolid(surface, {
      center: berryCenter,
      axis: berryAxis,
      height: berryLen,
      rings: berryRings,
      sides: berrySides,
      radiusFn: rt => {
        // Clean smooth heart-cone strawberry silhouette — crisp recessed golden achenes come from 512x512 berry-skin PBR!
        return berryR * Math.pow(Math.sin(rt * Math.PI), 0.72) * lerp(0.34, 1.18, Math.pow(rt, 0.56));
      },
      colorFn: rt => {
        if (isPineberry) {
          return mixVectors(primaryColor, blushPink, Math.pow(rt, 1.4) * 0.45);
        }
        // Deep rich crimson apex brightening softly toward warm sunlit ruby shoulders (ZERO coarse yellow vertex stripes!)
        return mixVectors(scaleVector(skinCol, 0.78), mixVectors(skinCol, srgbHexToLinear('#f04632'), 0.18), rt);
      },
      wind: 0.32,
    });

    // Crisp tiny 3D golden/ruby achene seed pips studded around the berry in LOD 0 for razor-sharp botanical realism!
    if (lod === 0) {
      const pipCount = 16;
      const pipR = berryR * 0.085;
      for (let sp = 0; sp < pipCount; sp++) {
        const sFrac = (sp + 0.5) / pipCount;
        const rt = lerp(0.18, 0.84, sFrac);
        const sa = sp * GOLDEN_ANGLE + b * 2.1;
        const localR = berryR * Math.pow(Math.sin(rt * Math.PI), 0.72) * lerp(0.34, 1.18, Math.pow(rt, 0.56)) * 0.98;
        const py = berryCenter[1] + (rt - 0.5) * berryLen;
        appendSeamlessLatheSolid(petals, {
          center: [berryCenter[0] + Math.cos(sa) * localR, py, berryCenter[2] + Math.sin(sa) * localR],
          height: pipR * 1.9,
          rings: 3,
          sides: 4,
          radiusFn: prt => pipR * Math.sin(prt * Math.PI),
          colorFn: () => acheneColor,
          wind: 0.32,
        });
      }
    }

    // Snug 6-point green star calyx clasping the top shoulder
    for (let s = 0; s < 6; s++) {
      const sa = (s / 6) * TAU + b;
      appendRoundedFruitLeaf(foliage, {
        origin: [stalkTip[0], stalkTip[1] - 0.003, stalkTip[2]],
        direction: normalizeVector([Math.cos(sa) * 0.88, -0.44, Math.sin(sa) * 0.88]),
        length: berryR * 1.05,
        width: berryR * 0.42,
        rows: 4,
        cols: 2,
        apexRoundness: 0.25,
        droop: 0.26,
        colorBase: secondaryColor,
        colorTip: leafTip,
      });
    }
  }

  // Abundant crisp 5-petal white strawberry flowers rising clearly above the foliage dome!
  if (accentFactor > 0.12) {
    const flCount = lod === 2 ? 4 : isAlpine ? 9 : 7;
    for (let f = 0; f < flCount; f++) {
      const fa = (f / flCount) * TAU + 0.35;
      const dist = width * (0.16 + 0.14 * rand());
      const flCenter: Vector3Tuple = [Math.cos(fa) * dist, height * (0.86 + 0.16 * rand()), Math.sin(fa) * dist];
      appendClosedPole(foliage, {
        start: [0, height * 0.09, 0],
        end: flCenter,
        radiusStart: 0.0030,
        radiusEnd: 0.0020,
        sides: 4,
        segments: 3,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendSculptedStarFlower(petals, foliage, {
        center: flCenter,
        normal: normalizeVector([Math.cos(fa) * 0.35, 0.92, Math.sin(fa) * 0.35]),
        radius: width * 0.062,
        petalCount: 5,
        petalColorBase: flowerWhite,
        petalColorTip: flowerWhite,
        centerColor: srgbHexToLinear('#f2c21c'),
        sepalColor: secondaryColor,
        cup: 0.14,
        wind: 0.45,
      });
    }
  }
}

/** Shared ground vine runner + 5-lobed cucurbit foliage + tendrils + blossoms helper for Watermelon & Melon. */
function appendCucurbitGroundVines(
  ctx: FruitBuildContext,
  vineCount: number,
  extraFlowerChance: number,
): void {
  const { recipe, rand, lod, foliage, petals, soil, secondaryColor } = ctx;
  const { width, height, formFactor, accentFactor } = recipe.parameters;

  const flowerYellow = srgbHexToLinear('#f5be18');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#76b83e'), 0.30);
  const leafVein = srgbHexToLinear('#9ed254');

  const palmRings = lod === 0 ? 5 : 3;
  const palmSteps = lod === 0 ? 22 : 14;

  for (let v = 0; v < vineCount; v++) {
    const ang = (v / vineCount) * TAU + 0.32;
    const span = width * (0.48 + 0.08 * rand());
    const vineCurve: BezierPoints = {
      p0: [0, 0.024, 0],
      p1: [Math.cos(ang + 0.28) * span * 0.38, 0.038, Math.sin(ang + 0.28) * span * 0.38],
      p2: [Math.cos(ang - 0.20) * span * 0.74, 0.032, Math.sin(ang - 0.20) * span * 0.74],
      p3: [Math.cos(ang) * span, 0.020, Math.sin(ang) * span],
    };
    appendCappedBezierTube(soil, {
      curve: vineCurve,
      segments: 10,
      sides: 6,
      radiusStart: 0.011,
      radiusEnd: 0.0055,
      colorStart: scaleVector(secondaryColor, 0.72),
      colorEnd: secondaryColor,
    });

    const leavesOnVine = lod === 0 ? 5 : 3;
    for (let l = 0; l < leavesOnVine; l++) {
      const lt = lerp(0.14, 0.95, l / Math.max(1, leavesOnVine - 1));
      const basePos = sampleBezierPoint(vineCurve, lt).position;
      const side = l % 2 === 0 ? 1 : -1;
      const petDir = normalizeVector([Math.cos(ang + side * 0.95), 0.86, Math.sin(ang + side * 0.95)]);
      const petEnd = addVectors(basePos, scaleVector(petDir, height * (0.24 + 0.09 * rand())));
      appendClosedPole(foliage, {
        start: basePos,
        end: petEnd,
        radiusStart: 0.0056,
        radiusEnd: 0.0038,
        sides: 5,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });

      appendPalmateBotanicalLeaf(foliage, {
        origin: petEnd,
        direction: normalizeVector([Math.cos(ang + side * 0.72), 0.14, Math.sin(ang + side * 0.72)]),
        radius: width * (0.105 + 0.032 * formFactor) * (0.9 + 0.2 * rand()),
        lobes: 5,
        rings: palmRings,
        angularSteps: palmSteps,
        droop: 0.26,
        cup: 0.10,
        veinDepth: 0.05,
        colorCenter: scaleVector(secondaryColor, 0.90),
        colorMargin: leafTip,
        veinColor: leafVein,
        roll: (rand() - 0.5) * 0.32,
        windBase: 0.12,
        windTip: 0.58,
        seedPhase: v * 7 + l * 2.1,
      });

      if (lod < 2 && l % 2 === 1) {
        appendHelicalTendril(foliage, {
          origin: basePos,
          direction: normalizeVector([Math.cos(ang + side * 1.15), 0.65, Math.sin(ang + side * 1.15)]),
          length: 0.12 + 0.04 * rand(),
          coilRadius: 0.013,
          turns: 2.8,
          steps: 9,
          colorStart: leafVein,
          colorEnd: leafTip,
        });
      }
    }

    if (accentFactor > 0.20 && (v % 2 === 0 || extraFlowerChance > 0.5)) {
      const flNode = sampleBezierPoint(vineCurve, 0.62).position;
      appendSculptedStarFlower(petals, foliage, {
        center: [flNode[0], flNode[1] + 0.068, flNode[2]],
        normal: normalizeVector([Math.cos(ang) * 0.25, 0.96, Math.sin(ang) * 0.25]),
        radius: width * 0.048,
        petalCount: 5,
        petalColorBase: flowerYellow,
        petalColorTip: mixVectors(flowerYellow, srgbHexToLinear('#fff29c'), 0.32),
        centerColor: srgbHexToLinear('#d48c10'),
        sepalColor: secondaryColor,
        cup: 0.30,
        wind: 0.35,
      });
    }
  }
}

/** 4a. Watermelon Vine (Melancia) — standalone centered ground vine with oblong Crimson Sweet, spherical Sugar Baby, or compact mini-watermelons. */
function buildWatermelon(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, surface, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth } = recipe.parameters;

  const isSugarBaby = subType === 'sugar-baby-dark';
  const isMiniPatch = subType === 'mini-watermelon-patch';

  const rindLight = mixVectors(primaryColor, accentColor, 0.65);
  const melonRings = lod === 0 ? 16 : lod === 1 ? 11 : 7;
  const melonSides = lod === 0 ? 22 : lod === 1 ? 14 : 10;
  const wmR = clamp(height * 0.48, 0.18, 0.26);

  const attachPedicel = (pos: Vector3Tuple, dirX: number, dirZ: number): void => {
    appendCappedBezierTube(soil, {
      curve: {
        p0: pos,
        p1: [pos[0] + dirX * 0.04, pos[1] + 0.055, pos[2] + dirZ * 0.04],
        p2: [pos[0] + dirX * 0.09, pos[1] + 0.032, pos[2] + dirZ * 0.09],
        p3: [pos[0] + dirX * 0.12, 0.024, pos[2] + dirZ * 0.12],
      },
      segments: 6,
      sides: 5,
      radiusStart: 0.0085,
      radiusEnd: 0.0065,
      colorStart: scaleVector(secondaryColor, 0.72),
      colorEnd: secondaryColor,
    });
  };

  if (isSugarBaby) {
    // Two round deep-emerald Sugar Baby watermelons centered around origin
    const specs: [number, number, number][] = [
      [-width * 0.12, depth * 0.06, wmR * 0.98],
      [width * 0.16, -depth * 0.10, wmR * 0.76],
    ];
    for (const [cx, cz, r] of specs) {
      appendSeamlessLatheSolid(surface, {
        center: [cx, r * 0.96, cz],
        axis: normalizeVector([cx < 0 ? 0.18 : -0.16, 0.97, 0.12]),
        height: r * 2.04,
        rings: melonRings,
        sides: melonSides,
        topCavityDepth: r * 0.08,
        radiusFn: rt => r * Math.pow(Math.sin(rt * Math.PI), 0.68),
        colorFn: (rt, angle) => {
          const faintStripe = Math.sin(angle * 10) > 0.45 ? 0.16 : 0;
          const base = mixVectors(primaryColor, rindLight, faintStripe);
          return scaleVector(base, 0.86 + 0.14 * Math.sin(rt * Math.PI));
        },
      });
      attachPedicel([cx, r * 1.88, cz], -cx, -cz);
    }
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 6, 0.85);
  } else if (isMiniPatch) {
    // Three compact striped mini-watermelons clustered organically around the vine crown
    const specs: [number, number, number, Vector3Tuple][] = [
      [-width * 0.14, depth * 0.08, wmR * 0.68, normalizeVector([0.88, 0.10, 0.44])],
      [width * 0.16, -depth * 0.06, wmR * 0.62, normalizeVector([-0.82, 0.14, 0.54])],
      [0.02, -depth * 0.18, wmR * 0.56, normalizeVector([0.36, 0.92, -0.18])],
    ];
    for (const [cx, cz, r, axis] of specs) {
      appendSeamlessLatheSolid(surface, {
        center: [cx, r * 0.96, cz],
        axis,
        height: r * 2.28,
        rings: melonRings - 2,
        sides: melonSides - 2,
        topCavityDepth: r * 0.06,
        radiusFn: rt => r * Math.pow(Math.sin(rt * Math.PI), 0.66),
        colorFn: (rt, angle) => {
          const stripe = Math.sin(angle * 10 + Math.sin(rt * 18) * 0.55) > 0.20 ? 1 : 0;
          const base = mixVectors(primaryColor, rindLight, stripe * 0.88);
          return scaleVector(base, 0.88 + 0.12 * Math.sin(rt * Math.PI));
        },
      });
      attachPedicel([cx, r * 1.52, cz], -cx, -cz);
    }
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 5, 0.65);
  } else {
    // Classic Crimson Sweet: hero oblong jagged-striped watermelon + companion growing melon
    const wmLen = wmR * 2.58;
    const wmCenter: Vector3Tuple = [-width * 0.05, wmR * 0.96, depth * 0.05];
    const wmAxis = normalizeVector([0.92, 0.04, 0.36]);
    appendSeamlessLatheSolid(surface, {
      center: wmCenter,
      axis: wmAxis,
      height: wmLen,
      rings: melonRings,
      sides: melonSides,
      topCavityDepth: wmR * 0.08,
      bottomCavityDepth: wmR * 0.05,
      radiusFn: rt => wmR * Math.pow(Math.sin(rt * Math.PI), 0.64),
      colorFn: (rt, angle) => {
        const wave = Math.sin(angle * 10 + Math.sin(rt * 20) * 0.65);
        const stripeMask = wave > 0.18 ? 1 : 0;
        const base = mixVectors(primaryColor, rindLight, stripeMask * 0.88);
        return scaleVector(base, 0.86 + 0.14 * Math.sin(rt * Math.PI));
      },
    });
    attachPedicel([wmCenter[0] + wmAxis[0] * wmLen * 0.46, wmCenter[1] + 0.02, wmCenter[2] + wmAxis[2] * wmLen * 0.46], 0.8, -0.3);

    const youngR = wmR * 0.62;
    appendSeamlessLatheSolid(surface, {
      center: [width * 0.18, youngR * 0.96, -depth * 0.14],
      axis: normalizeVector([-0.74, 0.12, 0.66]),
      height: youngR * 2.38,
      rings: melonRings - 3,
      sides: melonSides - 4,
      radiusFn: rt => youngR * Math.pow(Math.sin(rt * Math.PI), 0.65),
      colorFn: (rt, angle) => {
        const wave = Math.sin(angle * 10 + Math.sin(rt * 18) * 0.55);
        return mixVectors(primaryColor, rindLight, wave > 0.22 ? 0.82 : 0);
      },
    });
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 5, 0.40);
  }
}

/** 4b. Melon Vine (Melão) — standalone centered melon patch: ribbed netted Cantaloupe, elongated golden Canary Melon, or smooth creamy-jade Honeydew. */
function buildMelon(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, surface, soil, primaryColor, secondaryColor } = ctx;
  const { width, height, depth } = recipe.parameters;

  const isCanary = subType === 'yellow-canary-melon';
  const isHoneydew = subType === 'green-honeydew-melon';

  const netCream = mixVectors(primaryColor, srgbHexToLinear('#f2e6c8'), 0.58);
  const grooveGreen = srgbHexToLinear('#5f783c');
  const melonRings = lod === 0 ? 15 : lod === 1 ? 10 : 7;
  const melonSides = lod === 0 ? 20 : lod === 1 ? 14 : 10;
  const baseR = clamp(height * 0.44, 0.15, 0.22);

  const attachPedicel = (pos: Vector3Tuple, dirX: number, dirZ: number): void => {
    appendCappedBezierTube(soil, {
      curve: {
        p0: pos,
        p1: [pos[0] + dirX * 0.04, pos[1] + 0.05, pos[2] + dirZ * 0.04],
        p2: [pos[0] + dirX * 0.08, pos[1] + 0.03, pos[2] + dirZ * 0.08],
        p3: [pos[0] + dirX * 0.11, 0.022, pos[2] + dirZ * 0.11],
      },
      segments: 6,
      sides: 5,
      radiusStart: 0.008,
      radiusEnd: 0.006,
      colorStart: scaleVector(secondaryColor, 0.72),
      colorEnd: secondaryColor,
    });
  };

  if (isCanary) {
    // Two plump elongated golden Canary melons resting in the centered vine patch
    const specs: [number, number, number, Vector3Tuple][] = [
      [-width * 0.10, depth * 0.06, baseR * 0.94, normalizeVector([0.88, 0.08, -0.44])],
      [width * 0.16, -depth * 0.10, baseR * 0.78, normalizeVector([-0.76, 0.12, 0.62])],
    ];
    for (const [cx, cz, r, axis] of specs) {
      appendSeamlessLatheSolid(surface, {
        center: [cx, r * 0.96, cz],
        axis,
        height: r * 2.48,
        rings: melonRings,
        sides: melonSides,
        topCavityDepth: r * 0.06,
        radiusFn: (rt, angle) => r * Math.pow(Math.sin(rt * Math.PI), 0.66) * (1 + 0.028 * Math.cos(angle * 12)),
        colorFn: rt => mixVectors(scaleVector(primaryColor, 0.86), scaleVector(primaryColor, 1.12), Math.sin(rt * Math.PI)),
      });
      attachPedicel([cx, r * 1.45, cz], -cx, -cz);
    }
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 6, 0.85);
  } else if (isHoneydew) {
    // Three smooth creamy-jade Honeydew melons nestled among vines
    const specs: [number, number, number][] = [
      [-width * 0.12, depth * 0.06, baseR * 0.92],
      [width * 0.16, -depth * 0.06, baseR * 0.80],
      [0.02, depth * 0.22, baseR * 0.68],
    ];
    for (const [cx, cz, r] of specs) {
      appendSeamlessLatheSolid(surface, {
        center: [cx, r * 0.96, cz],
        axis: normalizeVector([cx < 0 ? 0.18 : -0.16, 0.96, -0.14]),
        height: r * 2.12,
        rings: melonRings - 1,
        sides: melonSides - 2,
        topCavityDepth: r * 0.07,
        radiusFn: rt => r * Math.pow(Math.sin(rt * Math.PI), 0.68),
        colorFn: rt => mixVectors(scaleVector(primaryColor, 0.88), primaryColor, Math.sin(rt * Math.PI * 0.82)),
      });
      attachPedicel([cx, r * 1.84, cz], -cx, -cz);
    }
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 5, 0.55);
  } else {
    // Netted Cantaloupe: 2 deeply 10-ribbed netted cantaloupes centered in the vine
    const specs: [number, number, number][] = [
      [-width * 0.10, depth * 0.05, baseR * 1.02],
      [width * 0.16, -depth * 0.10, baseR * 0.82],
    ];
    for (const [cx, cz, r] of specs) {
      appendSeamlessLatheSolid(surface, {
        center: [cx, r * 0.96, cz],
        axis: normalizeVector([cx > 0 ? -0.15 : 0.16, 0.97, 0.12]),
        height: r * 1.94,
        rings: melonRings,
        sides: melonSides,
        topCavityDepth: r * 0.10,
        radiusFn: (rt, angle) => {
          const rib = 1 + 0.056 * Math.cos(angle * 10) * Math.sin(rt * Math.PI);
          return r * Math.pow(Math.sin(rt * Math.PI), 0.70) * rib;
        },
        colorFn: (rt, angle) => {
          const net = Math.sin(angle * 14 + rt * 22) * Math.sin(angle * 10 - rt * 18);
          const inGroove = Math.cos(angle * 10) < -0.58;
          const base = inGroove
            ? mixVectors(grooveGreen, primaryColor, 0.32)
            : net > 0.24
              ? mixVectors(primaryColor, netCream, 0.72)
              : primaryColor;
          return scaleVector(base, 0.88 + 0.12 * rt);
        },
      });
      attachPedicel([cx, r * 1.86, cz], -cx, -cz);
    }
    appendCucurbitGroundVines(ctx, lod === 2 ? 4 : 5, 0.40);
  }
}

/** 5. Pineapple Plant — grounded glaucous bromeliad rosette (ZERO plunging spider-leg tips!), sculpted Fibonacci diamond-eye syncarp with snug bract scales & dense multi-whorl spiky crown. */
function buildPineapplePlant(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const isPinkGlow = subType === 'pinkglow-rose';
  const isRedWild = subType === 'red-ornamental-pineapple';

  const bronzeTip = srgbHexToLinear(isRedWild ? '#a83c24' : '#8f5236');
  const eyeCrevice = srgbHexToLinear(isPinkGlow ? '#82283c' : isRedWild ? '#6e1c14' : '#784c12');
  const crownGreen = accentColor;
  const crownTip = mixVectors(accentColor, srgbHexToLinear(isRedWild ? '#b8502c' : '#96c848'), 0.38);

  // Compact grounded basal core + flowering peduncle stalk
  const stalkH = height * (isRedWild ? 0.42 : 0.28);
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, stalkH, 0],
    radiusStart: width * 0.112,
    radiusEnd: width * 0.048,
    sides: 12,
    segments: 4,
    colorStart: scaleVector(secondaryColor, 0.62),
    colorEnd: secondaryColor,
  });

  // Dense sculptural rosette of arching glaucous sword-trough leaves — EVERY SINGLE leaf arches cleanly UPWARD & OUTWARD (ZERO downward leg tips!)
  const leafCount = clamp(Math.round(detailCount * (lod === 0 ? 2.5 : lod === 1 ? 1.6 : 1.0)), 20, 44);
  const leafRows = lod === 0 ? 10 : 6;
  const leafCols = lod === 0 ? 4 : 2;
  for (let i = 0; i < leafCount; i++) {
    const frac = i / Math.max(1, leafCount - 1);
    const phi = i * GOLDEN_ANGLE;
    // Pitch starts at >= 0.46 rad with minimal droop (<= 0.12) so outer tips stay gracefully suspended above the ground!
    const pitch = lerp(0.46, 1.24, frac);
    const len = width * lerp(0.50, 0.32, frac) * (0.86 + 0.20 * formFactor);
    const dir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    const originY = lerp(0.055, stalkH * 0.56, frac);

    appendHighResBotanicalLeaf(foliage, {
      origin: [Math.cos(phi) * width * 0.056, originY, Math.sin(phi) * width * 0.056],
      direction: dir,
      length: len,
      width: len * 0.155,
      shape: 'sword',
      rows: leafRows,
      cols: leafCols,
      arch: 0.12,
      droop: lerp(0.12, 0.05, frac),
      cup: 0.08,
      vFold: 0.26,
      colorBase: scaleVector(secondaryColor, 0.78),
      colorTip: mixVectors(secondaryColor, bronzeTip, (isRedWild ? 0.44 : 0.24) + 0.14 * rand()),
      windBase: 0.06,
      windTip: 0.54,
    });
  }

  // Hero Pineapple syncarp with crisp sculpted Fibonacci hexagonal/diamond eye relief
  const fruitH = height * (isRedWild ? 0.28 : 0.38);
  const fruitR = fruitH * (isRedWild ? 0.40 : 0.40);
  const fruitCenterY = stalkH + fruitH * 0.44;
  appendSeamlessLatheSolid(surface, {
    center: [0, fruitCenterY, 0],
    height: fruitH,
    rings: lod === 0 ? 20 : lod === 1 ? 13 : 8,
    sides: lod === 0 ? 22 : lod === 1 ? 15 : 10,
    radiusFn: (rt, angle) => {
      const barrel = Math.pow(Math.sin(rt * Math.PI), 0.52);
      const diamondEyes = Math.abs(Math.sin(angle * 6 + rt * Math.PI * 10) * Math.sin(angle * 6 - rt * Math.PI * 10));
      return fruitR * barrel * (0.93 + 0.12 * diamondEyes);
    },
    colorFn: (rt, angle) => {
      const diamond = Math.abs(Math.sin(angle * 6 + rt * Math.PI * 10) * Math.sin(angle * 6 - rt * Math.PI * 10));
      const shoulder = mixVectors(primaryColor, crownGreen, Math.pow(rt, 3.0) * (isPinkGlow ? 0.25 : 0.40));
      return mixVectors(eyeCrevice, scaleVector(shoulder, 1.08), 0.28 + 0.72 * diamond);
    },
    wind: 0.14,
  });

  // Compact overlapping curved diamond-eye bract tips nestled closely along the Fibonacci spirals
  if (lod < 2) {
    const bractCount = lod === 0 ? 44 : 24;
    for (let b = 0; b < bractCount; b++) {
      const frac = (b + 0.5) / bractCount;
      const rt = lerp(0.14, 0.88, frac);
      const phi = b * GOLDEN_ANGLE;
      const r = fruitR * Math.pow(Math.sin(rt * Math.PI), 0.52) * 0.96;
      const by = fruitCenterY + (rt - 0.5) * fruitH;
      appendRoundedFruitLeaf(surface, {
        origin: [Math.cos(phi) * r, by, Math.sin(phi) * r],
        direction: normalizeVector([Math.cos(phi) * 0.48, 0.88, Math.sin(phi) * 0.48]),
        length: fruitR * 0.21,
        width: fruitR * 0.19,
        rows: 3,
        cols: 2,
        apexRoundness: 0.18,
        arch: 0.06,
        droop: 0.18,
        colorBase: primaryColor,
        colorTip: mixVectors(eyeCrevice, crownGreen, rt * 0.85),
        windBase: 0.14,
        windTip: 0.18,
      });
    }
  }

  // Dense lush multi-whorl leafy crown emerging cleanly from the top of the pineapple
  const crownBaseY = fruitCenterY + fruitH * 0.44;
  const crownLeaves = lod === 0 ? 24 : lod === 1 ? 15 : 9;
  for (let c = 0; c < crownLeaves; c++) {
    const frac = c / Math.max(1, crownLeaves - 1);
    const phi = c * GOLDEN_ANGLE + 1.2;
    const pitch = lerp(0.46, 1.40, frac);
    const len = height * lerp(0.24, 0.14, frac);
    appendHighResBotanicalLeaf(foliage, {
      origin: [Math.cos(phi) * fruitR * 0.28 * (1 - frac), crownBaseY, Math.sin(phi) * fruitR * 0.28 * (1 - frac)],
      direction: normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]),
      length: len,
      width: len * 0.25,
      shape: 'sword',
      rows: 6,
      cols: 2,
      arch: 0.10,
      droop: lerp(0.28, 0.06, frac),
      vFold: 0.22,
      colorBase: crownGreen,
      colorTip: crownTip,
      windBase: 0.20,
      windTip: 0.70,
    });
  }
}

/** 6a. Dwarf Coconut Palm (Coqueiro-Anão) — centered ringed curved palm stipe, pinnate frond crown & abundant coconut cluster. */
function buildDwarfCoconut(ctx: FruitBuildContext): void {
  const { recipe, subType, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const isGolden = subType === 'golden-malayan-coconut';
  const isKing = subType === 'king-orange-coconut';

  const barkDark = srgbHexToLinear('#5c4430');
  const barkPale = mixVectors(accentColor, srgbHexToLinear('#9c8468'), 0.45);
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#74b838'), 0.32);

  const palmH = height * (isKing ? 0.88 : isGolden ? 0.84 : 0.82);
  const palmCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [-width * 0.04, palmH * 0.36, width * 0.025],
    p2: [width * 0.035, palmH * 0.72, -width * 0.02],
    p3: [0.015, palmH, 0],
  };
  appendCappedBezierTube(soil, {
    curve: palmCurve,
    segments: lod === 0 ? 18 : lod === 1 ? 12 : 8,
    sides: lod === 0 ? 12 : 8,
    radiusStart: width * 0.056,
    radiusEnd: width * 0.028,
    colorStart: barkDark,
    colorEnd: barkPale,
    radiusProfile: t => 1 + 0.28 * Math.exp(-t * 8) + 0.055 * Math.sin(t * Math.PI * 20),
    uvVScale: 2.5,
  });

  const palmCrown = sampleBezierPoint(palmCurve, 0.98).position;
  const baseFronds = isGolden ? 13 : isKing ? 11 : 12;
  const frondCount = lod === 0 ? baseFronds : lod === 1 ? Math.round(baseFronds * 0.7) : 6;
  for (let f = 0; f < frondCount; f++) {
    const fa = (f / frondCount) * TAU + 0.2;
    const tier = f % 2;
    appendCompoundPinnateLeaf(foliage, foliage, {
      origin: palmCrown,
      direction: normalizeVector([Math.cos(fa), tier === 0 ? 0.38 : 0.78, Math.sin(fa)]),
      length: width * (0.50 + 0.10 * formFactor),
      leafletPairs: lod === 0 ? 9 : lod === 1 ? 6 : 4,
      leafletLength: width * 0.165,
      leafletWidth: width * 0.030,
      leafletShape: 'lanceolate',
      rachisRadius: 0.010,
      rachisDroop: tier === 0 ? 0.46 : 0.28,
      rowsPerLeaflet: 5,
      colsPerLeaflet: 2,
      colorBase: secondaryColor,
      colorTip: leafTip,
      rachisColor: scaleVector(secondaryColor, 0.76),
      windBase: 0.25,
      windTip: 0.85,
      seed: f * 3.1,
    });
  }

  const cocoCount = clamp(Math.round(detailCount * (isKing ? 0.92 : isGolden ? 0.82 : 0.75)), 6, 12);
  const cocoR = width * (isKing ? 0.050 : 0.046);
  for (let c = 0; c < cocoCount; c++) {
    const ca = (c / cocoCount) * TAU + (c % 2) * 0.18;
    const rowDrop = (c % 2) * cocoR * 0.95;
    appendSeamlessLatheSolid(surface, {
      center: [
        palmCrown[0] + Math.cos(ca) * cocoR * 1.55,
        palmCrown[1] - cocoR * 1.38 - rowDrop,
        palmCrown[2] + Math.sin(ca) * cocoR * 1.55,
      ],
      height: cocoR * 2.34,
      rings: lod === 0 ? 10 : 7,
      sides: lod === 0 ? 12 : 8,
      radiusFn: rt => cocoR * Math.pow(Math.sin(rt * Math.PI), 0.68),
      colorFn: rt => mixVectors(scaleVector(primaryColor, 0.85), primaryColor, rt),
      wind: 0.22,
    });
  }
}

/** 6b. Cashew Tree (Cajueiro) — single centered orchard tree with broad coriaceous foliage, plump cashew apples & curved kidney castanhas. */
function buildCashewTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor } = recipe.parameters;

  const isGolden = subType === 'golden-yellow-cashew';
  const isDwarf = subType === 'early-dwarf-cashew';

  const barkDark = srgbHexToLinear('#5c4430');
  const barkPale = srgbHexToLinear('#8d745c');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#74b838'), 0.30);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * (isDwarf ? 0.84 : 0.95),
    canopyRadius: width * (isDwarf ? 0.44 : 0.40) * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.036,
    branchCount: isGolden ? 10 : isDwarf ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight: barkPale,
    leafBase: secondaryColor,
    leafTip,
    leafLength: width * 0.105,
    leafWidth: width * 0.068,
    leafRoundness: 0.78,
    crownStartRatio: isDwarf ? 0.24 : 0.30,
    phaseOffset: 0.35,
  });

  const appleH = height * (isDwarf ? 0.095 : 0.088);
  const appleR = appleH * 0.38;
  for (let i = 0; i < anchors.length; i++) {
    const fNode = anchors[i]!.position;
    const appleCol = isDwarf && i % 2 === 1
      ? mixVectors(primaryColor, srgbHexToLinear('#df2c1e'), 0.65)
      : primaryColor;
    const center: Vector3Tuple = [fNode[0], fNode[1] - appleH * 0.56, fNode[2]];
    appendSeamlessLatheSolid(surface, {
      center,
      height: appleH,
      rings: lod === 0 ? 10 : 7,
      sides: lod === 0 ? 12 : 8,
      radiusFn: rt => appleR * Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.18, 0.56, rt),
      colorFn: rt => mixVectors(appleCol, srgbHexToLinear('#f2c828'), (1 - rt) * 0.30),
      wind: 0.24,
    });
    appendCappedBezierTube(soil, {
      curve: {
        p0: [center[0], center[1] - appleH * 0.46, center[2]],
        p1: [center[0] + appleR * 0.56, center[1] - appleH * 0.66, center[2]],
        p2: [center[0] + appleR * 0.42, center[1] - appleH * 0.90, center[2]],
        p3: [center[0] - appleR * 0.14, center[1] - appleH * 0.85, center[2]],
      },
      segments: 6,
      sides: 6,
      radiusStart: appleR * 0.34,
      radiusEnd: appleR * 0.22,
      colorStart: accentColor,
      colorEnd: scaleVector(accentColor, 0.82),
    });
  }
}

/** 6c. Guava Tree (Goiabeira) — single centered orchard tree with smooth cinnamon bark, veined leaves, plump guavas & persistent blossom crowns. */
function buildGuavaTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor } = recipe.parameters;

  const isWhite = subType === 'white-cream-guava';
  const isAraza = subType === 'strawberry-cattley-guava';

  const barkDark = srgbHexToLinear('#6d4f38');
  const barkPale = srgbHexToLinear('#a28162');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#76ba3a'), 0.28);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * (isAraza ? 0.86 : 0.95),
    canopyRadius: width * (isAraza ? 0.38 : 0.41) * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.034,
    branchCount: isWhite ? 10 : isAraza ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight: barkPale,
    leafBase: secondaryColor,
    leafTip,
    leafLength: width * (isAraza ? 0.082 : 0.098),
    leafWidth: width * (isAraza ? 0.048 : 0.056),
    leafRoundness: 0.62,
    crownStartRatio: 0.30,
    phaseOffset: 1.6,
  });

  const gR = height * (isAraza ? 0.034 : 0.045);
  for (let i = 0; i < anchors.length; i++) {
    const fNode = anchors[i]!.position;
    const center: Vector3Tuple = [fNode[0], fNode[1] - gR * 1.18, fNode[2]];
    appendSeamlessLatheSolid(surface, {
      center,
      height: gR * 2.12,
      rings: lod === 0 ? 10 : 7,
      sides: lod === 0 ? 12 : 8,
      radiusFn: rt => gR * Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.04, 0.86, rt),
      colorFn: rt => mixVectors(primaryColor, isAraza ? scaleVector(primaryColor, 0.72) : srgbHexToLinear('#84b42c'), rt * 0.36),
      wind: 0.24,
    });
    appendClosedPole(soil, {
      start: [center[0], center[1] - gR * 0.98, center[2]],
      end: [center[0], center[1] - gR * 1.20, center[2]],
      radiusStart: gR * 0.18,
      radiusEnd: gR * 0.12,
      sides: 5,
      segments: 1,
      colorStart: barkDark,
      colorEnd: barkDark,
    });
    if ((isWhite || accentFactor > 0.55) && i % 3 === 0 && lod < 2) {
      appendSculptedStarFlower(petals, foliage, {
        center: [fNode[0] + anchors[i]!.outward[0] * 0.04, fNode[1] + 0.025, fNode[2] + anchors[i]!.outward[2] * 0.04],
        normal: normalizeVector([anchors[i]!.outward[0], 0.72, anchors[i]!.outward[2]]),
        radius: gR * 0.68,
        petalCount: 5,
        petalColorBase: srgbHexToLinear('#faf6ea'),
        petalColorTip: accentColor,
        centerColor: srgbHexToLinear('#f2d048'),
        sepalColor: secondaryColor,
        cup: 0.16,
        wind: 0.36,
      });
    }
  }
}

/** 6d. Pitanga Tree (Pitangueira) — single centered orchard shrub/tree loaded with deeply 8-ribbed glossy pitangas. */
function buildPitangaTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor } = recipe.parameters;

  const isBlack = subType === 'black-surinam-pitanga';
  const isOrange = subType === 'orange-pitanga';

  const barkDark = srgbHexToLinear('#5c4430');
  const barkPale = srgbHexToLinear('#8e7358');
  const leafTip = isOrange
    ? mixVectors(secondaryColor, srgbHexToLinear('#b85c28'), 0.34)
    : mixVectors(secondaryColor, srgbHexToLinear('#74b838'), 0.28);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * 0.94,
    canopyRadius: width * 0.40 * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.032,
    branchCount: isBlack ? 10 : isOrange ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight: barkPale,
    leafBase: secondaryColor,
    leafTip,
    leafLength: width * 0.078,
    leafWidth: width * 0.044,
    leafRoundness: 0.48,
    crownStartRatio: 0.24,
    phaseOffset: 0.6,
  });

  const pR = height * 0.040;
  for (let i = 0; i < anchors.length; i++) {
    const fNode = anchors[i]!.position;
    const col = i % 3 === 0 ? mixVectors(primaryColor, accentColor, 0.22) : primaryColor;
    appendSeamlessLatheSolid(surface, {
      center: [fNode[0], fNode[1] - pR * 1.12, fNode[2]],
      height: pR * 1.72,
      rings: lod === 0 ? 10 : 7,
      sides: lod === 0 ? 16 : 10,
      topCavityDepth: pR * 0.14,
      radiusFn: (rt, angle) =>
        pR * Math.pow(Math.sin(rt * Math.PI), 0.72) * (1 + 0.18 * Math.cos(angle * 8) * Math.sin(rt * Math.PI)),
      colorFn: rt => mixVectors(scaleVector(col, 0.84), scaleVector(col, 1.16), rt),
      wind: 0.26,
    });
    if (accentFactor > 0.45 && i % 4 === 0 && lod < 2) {
      appendSculptedStarFlower(petals, foliage, {
        center: [fNode[0] + anchors[i]!.outward[0] * 0.035, fNode[1] + 0.02, fNode[2] + anchors[i]!.outward[2] * 0.035],
        normal: normalizeVector([anchors[i]!.outward[0], 0.75, anchors[i]!.outward[2]]),
        radius: pR * 0.56,
        petalCount: 4,
        petalColorBase: srgbHexToLinear('#faf6ee'),
        petalColorTip: srgbHexToLinear('#faf6ee'),
        centerColor: srgbHexToLinear('#f0d058'),
        sepalColor: secondaryColor,
        cup: 0.14,
        wind: 0.36,
      });
    }
  }
}

/** 6e. Acerola Bush (Aceroleira) — single centered orchard bush loaded with 3-lobed crimson/orange acerolas and delicate pink blossoms. */
function buildAcerolaTree(ctx: FruitBuildContext): void {
  const { recipe, subType, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor } = recipe.parameters;

  const isOrange = subType === 'orange-acerola';
  const isFlowering = subType === 'dwarf-acerola';

  const barkDark = srgbHexToLinear('#5c4430');
  const barkPale = srgbHexToLinear('#8d7258');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#72b838'), 0.28);

  const anchors = appendFruitTreeCanopy(soil, foliage, {
    baseX: 0,
    baseZ: 0,
    height: height * (isFlowering ? 0.86 : 0.94),
    canopyRadius: width * 0.40 * (0.88 + 0.20 * formFactor),
    trunkRadius: width * 0.031,
    branchCount: isOrange ? 10 : isFlowering ? 8 : 9,
    lod,
    rand,
    barkDark,
    barkLight: barkPale,
    leafBase: secondaryColor,
    leafTip,
    leafLength: width * 0.072,
    leafWidth: width * 0.042,
    leafRoundness: 0.55,
    crownStartRatio: 0.22,
    phaseOffset: 2.1,
  });

  const aR = height * 0.036;
  for (let i = 0; i < anchors.length; i++) {
    const fNode = anchors[i]!.position;
    const col = isOrange && i % 2 === 1 ? srgbHexToLinear('#d81e28') : primaryColor;
    appendSeamlessLatheSolid(surface, {
      center: [fNode[0], fNode[1] - aR * 1.06, fNode[2]],
      height: aR * 1.82,
      rings: lod === 0 ? 9 : 6,
      sides: lod === 0 ? 12 : 8,
      topCavityDepth: aR * 0.14,
      radiusFn: (rt, angle) =>
        aR * Math.pow(Math.sin(rt * Math.PI), 0.70) * (1 + 0.10 * Math.cos(angle * 3) * Math.sin(rt * Math.PI)),
      colorFn: rt => mixVectors(scaleVector(col, 0.84), scaleVector(col, 1.15), rt),
      wind: 0.28,
    });
    const flowerStep = isFlowering ? 1 : 3;
    if (accentFactor > 0.25 && i % flowerStep === 0 && lod < 2) {
      appendSculptedStarFlower(petals, foliage, {
        center: [fNode[0] + anchors[i]!.outward[0] * 0.035, fNode[1] + 0.022, fNode[2] + anchors[i]!.outward[2] * 0.035],
        normal: normalizeVector([anchors[i]!.outward[0], 0.72, anchors[i]!.outward[2]]),
        radius: aR * (isFlowering ? 0.74 : 0.60),
        petalCount: 5,
        petalColorBase: accentColor,
        petalColorTip: mixVectors(accentColor, srgbHexToLinear('#fff2f6'), 0.40),
        centerColor: srgbHexToLinear('#f2c828'),
        sepalColor: secondaryColor,
        cup: 0.18,
        wind: 0.40,
      });
    }
  }
}

export function generateFruitPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as FruitVariant;
  const subType = recipe.parameters.subType ?? getNaturePropSubtypes(variant)[0]?.id ?? '';
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `fruit:${variant}:${subType}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: FruitBuildContext = {
    recipe,
    subType,
    rand,
    lod: recipe.lod,
    surface,
    foliage,
    petals,
    soil,
    primaryColor: srgbHexToLinear(recipe.parameters.primaryColor),
    secondaryColor: srgbHexToLinear(recipe.parameters.secondaryColor),
    accentColor: srgbHexToLinear(recipe.parameters.accentColor),
  };

  switch (variant) {
    case 'grapevine':
      buildGrapevine(ctx);
      break;
    case 'banana-plant':
      buildBananaPlant(ctx);
      break;
    case 'strawberry-plant':
      buildStrawberryPlant(ctx);
      break;
    case 'watermelon':
      buildWatermelon(ctx);
      break;
    case 'melon':
      buildMelon(ctx);
      break;
    case 'pineapple-plant':
      buildPineapplePlant(ctx);
      break;
    case 'dwarf-coconut':
      buildDwarfCoconut(ctx);
      break;
    case 'cashew':
      buildCashewTree(ctx);
      break;
    case 'guava':
      buildGuavaTree(ctx);
      break;
    case 'pitanga':
      buildPitangaTree(ctx);
      break;
    case 'acerola':
      buildAcerolaTree(ctx);
      break;
    case 'passionfruit-vine':
      buildPassionfruitVine(ctx);
      break;
    case 'blackberry':
      buildBlackberryBush(ctx);
      break;
    case 'raspberry':
      buildRaspberryBush(ctx);
      break;
    case 'blueberry':
      buildBlueberryBush(ctx);
      break;
    case 'papaya-tree':
      buildPapayaTree(ctx);
      break;
    case 'dragonfruit-trellis':
      buildDragonfruitTrellis(ctx);
      break;
    case 'pomegranate':
      buildPomegranateTree(ctx);
      break;
    case 'avocado':
      buildAvocadoTree(ctx);
      break;
    case 'persimmon':
      buildPersimmonTree(ctx);
      break;
    case 'survival-berry-bush':
      buildSurvivalBerryBush(ctx);
      break;
    case 'lingonberry':
      buildLingonberry(ctx);
      break;
    case 'cloudberry':
      buildCloudberry(ctx);
      break;
    case 'cranberry':
      buildCranberry(ctx);
      break;
    case 'currant':
      buildCurrant(ctx);
      break;
    case 'guarana-bush':
      buildGuaranaBush(ctx);
      break;
    case 'quandong':
      buildQuandong(ctx);
      break;
  }

  const buffers = [surface, foliage, petals, soil].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(buffers);
  return buffers;
}
