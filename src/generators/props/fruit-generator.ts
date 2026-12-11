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
import type { FruitVariant, NaturePropRecipe } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { PropMeshSlot } from './rock-generator';

interface FruitBuildContext {
  recipe: NaturePropRecipe;
  rand: () => number;
  lod: 0 | 1 | 2;
  surface: PlantMeshBuffers<PropMeshSlot>;
  foliage: PlantMeshBuffers<PropMeshSlot>;
  petals: PlantMeshBuffers<PropMeshSlot>;
  soil: PlantMeshBuffers<PropMeshSlot>;
  primaryColor: Vector3Tuple;
  secondaryColor: Vector3Tuple;
  accentColor: Vector3Tuple;
}

/** 1. Grapevine / Vineyard Trellis — clean rustic chamfered T-post arbor (zero mud oval!), gnarled woody trunk, lush 5-lobed palmate grape leaves, curly tendrils, dense branching conical grape clusters. */
function buildGrapevine(ctx: FruitBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, irregularity, formFactor, accentFactor, detailCount } = recipe.parameters;

  const postDark = srgbHexToLinear('#573c26');
  const postLight = srgbHexToLinear('#876342');
  const vineBark = srgbHexToLinear('#5d432c');
  const vineShoot = srgbHexToLinear('#6f5838');
  const wireCol = srgbHexToLinear('#7b7d7c');
  const leafTip = mixVectors(secondaryColor, accentColor, 0.34);
  const leafVein = mixVectors(secondaryColor, srgbHexToLinear('#9ed156'), 0.48);
  const bloomLavender = mixVectors(primaryColor, srgbHexToLinear('#b59ad6'), 0.42);

  const postSides = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const halfSpan = width * 0.44;
  const postH = height * 0.94;
  const postR = clamp(width * 0.025, 0.032, 0.052);
  const crossArmHalf = depth * 0.24;

  // Two clean rustic chamfered wooden T-posts grounded squarely at y = 0 (zero hollow V-notch, zero mud blob!)
  for (const side of [-1, 1] as const) {
    const px = side * halfSpan;
    appendClosedPole(soil, {
      start: [px, 0, 0],
      end: [px, postH, 0],
      radiusStart: postR * 1.12,
      radiusEnd: postR * 0.94,
      sides: postSides,
      segments: 8,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.16,
      barkFlutes: 6,
      barkAmplitude: 0.045,
      uvVScale: 2.5,
    });
    // Horizontal T-crossbar arm near top of post
    appendClosedPole(soil, {
      start: [px, postH * 0.90, -crossArmHalf],
      end: [px, postH * 0.90, crossArmHalf],
      radiusStart: postR * 0.66,
      radiusEnd: postR * 0.66,
      sides: Math.max(6, postSides - 2),
      segments: 4,
      colorStart: postDark,
      colorEnd: postLight,
      chamferRatio: 0.18,
    });
  }

  // Top center ridge rail + two side training wires spanning between the T-arms
  appendClosedPole(soil, {
    start: [-halfSpan * 1.06, postH * 0.94, 0],
    end: [halfSpan * 1.06, postH * 0.94, 0],
    radiusStart: postR * 0.56,
    radiusEnd: postR * 0.56,
    sides: 8,
    segments: 6,
    colorStart: postDark,
    colorEnd: postLight,
    chamferRatio: 0.16,
  });
  for (const wireY of [postH * 0.66, postH * 0.90]) {
    const zOffsets = wireY > postH * 0.8 ? [-crossArmHalf * 0.82, crossArmHalf * 0.82] : [0];
    for (const wz of zOffsets) {
      appendClosedPole(soil, {
        start: [-halfSpan, wireY, wz],
        end: [halfSpan, wireY, wz],
        radiusStart: 0.0045,
        radiusEnd: 0.0045,
        sides: 5,
        segments: 4,
        colorStart: wireCol,
        colorEnd: wireCol,
      });
    }
  }

  // Gnarled twisting central grapevine trunk emerging cleanly from y = 0 with flared root base
  const trunkR = clamp(width * 0.034, 0.038, 0.068);
  const trunkCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [width * 0.055 * irregularity, postH * 0.28, depth * 0.045],
    p2: [-width * 0.048 * irregularity, postH * 0.56, -depth * 0.035],
    p3: [0, postH * 0.72, 0],
  };
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 18 : 12,
    sides: lod === 0 ? 12 : 8,
    radiusStart: trunkR * 1.32,
    radiusEnd: trunkR * 0.68,
    colorStart: postDark,
    colorEnd: vineBark,
    radiusProfile: (t, angle) => {
      const rootFlare = 1 + 0.34 * Math.exp(-t * 9);
      const gnarledTwist = 1 + 0.12 * Math.sin(angle * 4 + t * 9.5);
      return rootFlare * gnarledTwist;
    },
    uvVScale: 2.2,
  });

  // Bilateral horizontal fruiting cordons trained along middle & upper wires
  const cordonAnchor = sampleBezierPoint(trunkCurve, 0.96).position;
  const cordonCurves: BezierPoints[] = [];
  for (const side of [-1, 1] as const) {
    // Primary lower fruiting cordon
    const lowerCordon: BezierPoints = {
      p0: cordonAnchor,
      p1: [side * halfSpan * 0.32, postH * 0.70, side * 0.04],
      p2: [side * halfSpan * 0.68, postH * 0.66, -side * 0.03],
      p3: [side * halfSpan * 0.96, postH * 0.67, 0],
    };
    cordonCurves.push(lowerCordon);
    appendCappedBezierTube(soil, {
      curve: lowerCordon,
      segments: lod === 0 ? 14 : 9,
      sides: lod === 0 ? 9 : 6,
      radiusStart: trunkR * 0.54,
      radiusEnd: trunkR * 0.22,
      colorStart: vineBark,
      colorEnd: vineShoot,
      radiusProfile: (t, angle) => 1 + 0.09 * Math.sin(angle * 3 + t * 10),
    });

    // Upper canopy cane arching up to the T-arbor top rail
    const upperCordon: BezierPoints = {
      p0: sampleBezierPoint(lowerCordon, 0.22).position,
      p1: [side * halfSpan * 0.40, postH * 0.88, side * crossArmHalf * 0.45],
      p2: [side * halfSpan * 0.72, postH * 0.96, -side * crossArmHalf * 0.32],
      p3: [side * halfSpan * 0.94, postH * 0.91, side * crossArmHalf * 0.18],
    };
    cordonCurves.push(upperCordon);
    appendCappedBezierTube(soil, {
      curve: upperCordon,
      segments: lod === 0 ? 12 : 8,
      sides: 7,
      radiusStart: trunkR * 0.34,
      radiusEnd: trunkR * 0.14,
      colorStart: vineBark,
      colorEnd: vineShoot,
      windStart: 0.05,
      windEnd: 0.28,
    });
  }

  // Lush canopy of sculpted 3D 5-lobed palmate grape leaves with curved petioles
  const palmateRings = lod === 0 ? 4 : lod === 1 ? 3 : 2;
  const palmateSteps = lod === 0 ? 20 : lod === 1 ? 14 : 10;
  const leavesPerCordon = Math.round(lerp(9, 14, formFactor) * (lod === 0 ? 1 : lod === 1 ? 0.72 : 0.5));

  for (let cIdx = 0; cIdx < cordonCurves.length; cIdx++) {
    const curve = cordonCurves[cIdx]!;
    for (let l = 0; l < leavesPerCordon; l++) {
      const t = lerp(0.08, 0.96, l / Math.max(1, leavesPerCordon - 1));
      const basePos = sampleBezierPoint(curve, t).position;
      const sideSign = l % 2 === 0 ? 1 : -1;
      const petioleLen = width * (0.045 + 0.03 * rand());
      const outZ = sideSign * (0.55 + 0.45 * rand());
      const outX = (rand() - 0.5) * 0.55;
      const upY = 0.24 + 0.42 * rand();
      const petDir = normalizeVector([outX, upY, outZ]);
      const leafOrigin = addVectors(basePos, scaleVector(petDir, petioleLen));

      appendClosedPole(foliage, {
        start: basePos,
        end: leafOrigin,
        radiusStart: 0.0042,
        radiusEnd: 0.0028,
        sides: 5,
        segments: 2,
        colorStart: vineShoot,
        colorEnd: secondaryColor,
        windStart: 0.12,
        windEnd: 0.28,
      });

      const leafRadius = width * lerp(0.072, 0.098, rand()) * (0.85 + 0.25 * formFactor);
      const bladeDir = normalizeVector([outX * 0.85, lerp(0.15, -0.32, rand()), outZ]);
      appendPalmateBotanicalLeaf(foliage, {
        origin: leafOrigin,
        direction: bladeDir,
        radius: leafRadius,
        lobes: 5,
        rings: palmateRings,
        angularSteps: palmateSteps,
        droop: 0.28 + 0.12 * rand(),
        cup: 0.08,
        veinDepth: 0.048,
        colorCenter: scaleVector(secondaryColor, 0.88),
        colorMargin: leafTip,
        veinColor: leafVein,
        roll: (rand() - 0.5) * 0.42,
        windBase: 0.22,
        windTip: 0.78,
        seedPhase: cIdx * 11 + l * 2.3,
      });
    }
  }

  // Curly helical vine tendrils reaching upward from the upper canes
  if (lod < 2) {
    for (let td = 0; td < 8; td++) {
      const curve = cordonCurves[td % cordonCurves.length]!;
      const anchor = sampleBezierPoint(curve, lerp(0.16, 0.88, td / 7)).position;
      let prev = anchor;
      const steps = 10;
      const dirX = (rand() - 0.5) * 0.08;
      const dirZ = (td % 2 === 0 ? 1 : -1) * 0.10;
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const coilA = f * TAU * 2.4;
        const coilR = 0.014 * (1 - f * 0.4);
        const cur: Vector3Tuple = [
          anchor[0] + dirX * f + Math.cos(coilA) * coilR,
          anchor[1] + 0.12 * f,
          anchor[2] + dirZ * f + Math.sin(coilA) * coilR,
        ];
        appendClosedPole(foliage, {
          start: prev,
          end: cur,
          radiusStart: 0.0022,
          radiusEnd: 0.0016,
          sides: 4,
          segments: 1,
          colorStart: leafVein,
          colorEnd: leafTip,
          capStart: false,
          capEnd: s === steps,
        });
        prev = cur;
      }
    }
  }

  // Dense, plump branching conical grape clusters hanging cleanly beneath BOTH left & right fruiting cordons!
  const clusterCount = clamp(Math.round(detailCount * clamp(accentFactor + 0.25, 0.4, 1.15)), 4, 12);
  const berryCount = lod === 0 ? 32 : lod === 1 ? 22 : 14;
  const berryRings = lod === 0 ? 6 : lod === 1 ? 5 : 4;
  const berrySides = lod === 0 ? 8 : lod === 1 ? 6 : 5;
  const lowerCordons = [cordonCurves[0]!, cordonCurves[2]!];

  for (let cl = 0; cl < clusterCount; cl++) {
    const cordon = lowerCordons[cl % 2]!;
    const t = lerp(0.16, 0.90, Math.floor(cl / 2) / Math.max(1, Math.ceil(clusterCount / 2) - 1));
    const anchor = sampleBezierPoint(cordon, clamp(t + (rand() - 0.5) * 0.06, 0.12, 0.92)).position;
    const zShift = (cl % 2 === 0 ? 1 : -1) * (0.045 + 0.045 * rand());
    const clusterOrigin: Vector3Tuple = [anchor[0], anchor[1] - 0.045, anchor[2] + zShift];

    // Connect cluster cleanly to cordon with a short curved woody peduncle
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
      length: height * (0.145 + 0.035 * rand()),
      shoulderRadius: width * (0.046 + 0.010 * rand()),
      berryCount,
      berryRings,
      berrySides,
      primaryColor,
      bloomColor: bloomLavender,
      stemColor: vineShoot,
      wind: 0.30,
      seedPhase: cl * 5.13,
    });
  }
}

/** 2. Banana Plant — clean ringed fibrous pseudostem + pup sucker at y = 0, lush wind-split tropical paddle leaves, arched banana hands + layered burgundy banana heart. */
function buildBananaPlant(ctx: FruitBuildContext): void {
  const { recipe, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const sheathDark = srgbHexToLinear('#5c4e32');
  const sheathGreen = mixVectors(secondaryColor, srgbHexToLinear('#7da842'), 0.32);
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#7bc43c'), 0.28);
  const midribBright = srgbHexToLinear('#a2cc4e');
  const tipBrown = srgbHexToLinear('#3b2a18');

  const trunkH = height * 0.66;
  const trunkR = clamp(width * 0.072, 0.11, 0.19);
  const leafRows = lod === 0 ? 14 : lod === 1 ? 10 : 6;
  const leafCols = lod === 0 ? 6 : 4;

  // Clean fibrous ringed pseudostem grounded flush at y = 0
  const trunkCurve: BezierPoints = {
    p0: [0, 0, 0],
    p1: [width * 0.015, trunkH * 0.35, -width * 0.01],
    p2: [width * 0.025, trunkH * 0.72, width * 0.015],
    p3: [0, trunkH, 0],
  };
  appendCappedBezierTube(soil, {
    curve: trunkCurve,
    segments: lod === 0 ? 16 : 10,
    sides: lod === 0 ? 14 : 9,
    radiusStart: trunkR * 1.24,
    radiusEnd: trunkR * 0.76,
    colorStart: sheathDark,
    colorEnd: sheathGreen,
    radiusProfile: t => 1 + 0.14 * Math.exp(-t * 7) + 0.03 * Math.sin(t * Math.PI * 12),
    uvVScale: 2.0,
  });

  // Smaller healthy sucker pup rooted cleanly beside the main pseudostem
  const pupX = -trunkR * 1.85;
  const pupZ = trunkR * 0.9;
  const pupH = trunkH * 0.44;
  appendClosedPole(soil, {
    start: [pupX, 0, pupZ],
    end: [pupX - trunkR * 0.25, pupH, pupZ + trunkR * 0.15],
    radiusStart: trunkR * 0.48,
    radiusEnd: trunkR * 0.30,
    sides: 10,
    segments: 5,
    colorStart: sheathDark,
    colorEnd: sheathGreen,
  });

  // Grand crown of sweeping wind-split tropical banana leaves
  const crownCenter = sampleBezierPoint(trunkCurve, 0.96).position;
  const leafCount = lod === 0 ? 11 : lod === 1 ? 8 : 6;
  for (let l = 0; l < leafCount; l++) {
    const phi = l * GOLDEN_ANGLE;
    const tier = l / Math.max(1, leafCount - 1);
    const pitch = lerp(0.18, 0.88, tier);
    const petLen = width * 0.18;
    const petDir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    const petEnd = addVectors(crownCenter, scaleVector(petDir, petLen));

    appendClosedPole(foliage, {
      start: addVectors(crownCenter, [0, -0.08 * (1 - tier), 0]),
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

    const bladeLen = width * lerp(0.62, 0.46, tier) * (0.85 + 0.28 * formFactor);
    const bladeW = bladeLen * 0.34;
    appendHighResBotanicalLeaf(foliage, {
      origin: petEnd,
      direction: normalizeVector([Math.cos(phi) * 0.92, lerp(0.28, 0.65, tier), Math.sin(phi) * 0.92]),
      length: bladeLen,
      width: bladeW,
      shape: 'tropical-split',
      rows: leafRows,
      cols: leafCols,
      arch: 0.22,
      droop: lerp(0.56, 0.26, tier),
      cup: 0.06,
      vFold: 0.14,
      twist: (l % 2 === 0 ? 1 : -1) * 0.14,
      colorBase: secondaryColor,
      colorTip: leafTip,
      midribColor: midribBright,
      windBase: 0.20,
      windTip: 0.85,
      splitSeed: l * 3.7,
    });
  }

  // 4 smaller upright leaves on the pup sucker
  for (let pl = 0; pl < 4; pl++) {
    const pa = pl * 1.55 + 0.5;
    appendHighResBotanicalLeaf(foliage, {
      origin: [pupX - trunkR * 0.22, pupH * 0.94, pupZ + trunkR * 0.14],
      direction: normalizeVector([Math.cos(pa) * 0.68, 0.72, Math.sin(pa) * 0.68]),
      length: width * 0.32,
      width: width * 0.11,
      shape: 'ovate',
      rows: 8,
      cols: 4,
      arch: 0.18,
      droop: 0.32,
      vFold: 0.12,
      colorBase: secondaryColor,
      colorTip: leafTip,
      midribColor: midribBright,
    });
  }

  // Heavy curving fruiting peduncle carrying layered hands (pencas) of plump arched bananas + burgundy banana heart!
  if (accentFactor > 0.12) {
    const bunchAz = 0.65;
    const pedCurve: BezierPoints = {
      p0: crownCenter,
      p1: addVectors(crownCenter, [Math.cos(bunchAz) * width * 0.16, height * 0.08, Math.sin(bunchAz) * width * 0.16]),
      p2: addVectors(crownCenter, [Math.cos(bunchAz) * width * 0.24, -height * 0.08, Math.sin(bunchAz) * width * 0.24]),
      p3: addVectors(crownCenter, [Math.cos(bunchAz) * width * 0.24, -height * 0.34, Math.sin(bunchAz) * width * 0.24]),
    };
    appendCappedBezierTube(foliage, {
      curve: pedCurve,
      segments: 12,
      sides: 7,
      radiusStart: trunkR * 0.22,
      radiusEnd: trunkR * 0.11,
      colorStart: sheathGreen,
      colorEnd: scaleVector(sheathGreen, 0.78),
    });

    const hands = clamp(Math.round(detailCount * 0.85), 3, 6);
    const fingersPerHand = lod === 0 ? 10 : lod === 1 ? 7 : 5;
    for (let h = 0; h < hands; h++) {
      const ht = lerp(0.30, 0.76, h / Math.max(1, hands - 1));
      const node = sampleBezierPoint(pedCurve, ht).position;
      const fingerLen = height * 0.082 * lerp(1.06, 0.84, ht);
      const fingerR = fingerLen * 0.145;
      const handColor = mixVectors(primaryColor, srgbHexToLinear('#8cb82c'), ht * 0.38);

      for (let f = 0; f < fingersPerHand; f++) {
        const fa = (f / fingersPerHand) * TAU + h * 0.45;
        const cosA = Math.cos(fa);
        const sinA = Math.sin(fa);
        // Real bananas curve outward and slightly UPWARD in compact radiating hands
        const fCurve: BezierPoints = {
          p0: addVectors(node, [cosA * 0.022, 0, sinA * 0.022]),
          p1: addVectors(node, [cosA * fingerLen * 0.48, -fingerLen * 0.06, sinA * fingerLen * 0.48]),
          p2: addVectors(node, [cosA * fingerLen * 0.86, fingerLen * 0.14, sinA * fingerLen * 0.86]),
          p3: addVectors(node, [cosA * fingerLen * 0.92, fingerLen * 0.38, sinA * fingerLen * 0.92]),
        };
        appendCappedBezierTube(surface, {
          curve: fCurve,
          segments: lod === 0 ? 7 : 5,
          sides: lod === 0 ? 7 : 5,
          radiusStart: fingerR * 0.55,
          radiusEnd: fingerR * 0.26,
          colorStart: scaleVector(handColor, 0.92),
          colorEnd: mixVectors(handColor, tipBrown, 0.32),
          radiusProfile: (bt, angle) => {
            const plump = Math.pow(Math.sin(bt * Math.PI), 0.38);
            const fiveRibs = 1 + 0.06 * Math.cos(angle * 5);
            return plump * fiveRibs;
          },
          windStart: 0.18,
          windEnd: 0.30,
        });
      }
    }

    // Sculpted layered burgundy-purple banana heart (coração/mangará) dangling from the peduncle tip
    const heartTip = sampleBezierPoint(pedCurve, 1).position;
    const heartLen = height * 0.125;
    const heartR = heartLen * 0.34;
    appendSeamlessLatheSolid(petals, {
      center: [heartTip[0], heartTip[1] - heartLen * 0.42, heartTip[2]],
      height: heartLen,
      rings: lod === 0 ? 12 : 8,
      sides: lod === 0 ? 14 : 9,
      radiusFn: rt => heartR * Math.pow(Math.sin(rt * Math.PI), 0.72) * (0.45 + 0.65 * Math.pow(rt, 0.65)),
      colorFn: rt => mixVectors(scaleVector(accentColor, 0.72), scaleVector(accentColor, 1.16), rt),
      wind: 0.32,
    });
  }
}

/** 3. Strawberry Plant — clean basal crown at y = 0, serrated trifoliolate leaves, arching runner to daughter plantlet, white 5-petal flowers & glossy heart-shaped strawberries. */
function buildStrawberryPlant(ctx: FruitBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, accentFactor, detailCount } = recipe.parameters;

  const crownWood = srgbHexToLinear('#62442c');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#6cb838'), 0.30);
  const seedGold = srgbHexToLinear('#ebd268');
  const leafRows = lod === 0 ? 8 : 5;
  const leafCols = lod === 0 ? 4 : 2;
  const berryRings = lod === 0 ? 12 : 8;
  const berrySides = lod === 0 ? 14 : 10;

  // Compact woody basal crown sitting cleanly at y = 0 (zero mud mound!)
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, height * 0.12, 0],
    radiusStart: width * 0.055,
    radiusEnd: width * 0.045,
    sides: 9,
    segments: 2,
    colorStart: crownWood,
    colorEnd: scaleVector(secondaryColor, 0.72),
  });

  // Lush serrated trifoliolate leaves radiating from the crown
  const petioleCount = lod === 0 ? 11 : lod === 1 ? 8 : 6;
  for (let p = 0; p < petioleCount; p++) {
    const phi = p * GOLDEN_ANGLE;
    const tier = p / Math.max(1, petioleCount - 1);
    const petLen = height * lerp(0.56, 0.84, tier) * (0.82 + 0.28 * formFactor);
    const spread = width * lerp(0.32, 0.18, tier);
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
      radiusStart: 0.0055,
      radiusEnd: 0.0032,
      colorStart: scaleVector(secondaryColor, 0.82),
      colorEnd: secondaryColor,
      windStart: 0.05,
      windEnd: 0.45,
    });

    const leafletLen = width * (0.145 + 0.03 * rand());
    for (const sideAng of [0, 0.96, -0.96]) {
      const la = phi + sideAng;
      appendHighResBotanicalLeaf(foliage, {
        origin: petEnd,
        direction: normalizeVector([Math.cos(la), 0.12 - Math.abs(sideAng) * 0.08, Math.sin(la)]),
        length: leafletLen * (sideAng === 0 ? 1.10 : 0.88),
        width: leafletLen * (sideAng === 0 ? 0.78 : 0.66),
        shape: 'serrated',
        rows: leafRows,
        cols: leafCols,
        arch: 0.14,
        droop: 0.30,
        cup: 0.08,
        vFold: 0.12,
        colorBase: secondaryColor,
        colorTip: leafTip,
        windBase: 0.35,
        windTip: 0.80,
        splitSeed: p * 3.3 + sideAng,
      });
    }
  }

  // Arching stolon runner curving gracefully out to a tiny daughter rosette at y = 0
  const runnerEnd: Vector3Tuple = [width * 0.44, 0.02, width * 0.18];
  appendCappedBezierTube(foliage, {
    curve: {
      p0: [0, height * 0.08, 0],
      p1: [width * 0.18, height * 0.18, width * 0.08],
      p2: [width * 0.34, height * 0.12, width * 0.14],
      p3: runnerEnd,
    },
    segments: 8,
    sides: 5,
    radiusStart: 0.0038,
    radiusEnd: 0.0028,
    colorStart: scaleVector(secondaryColor, 0.85),
    colorEnd: leafTip,
  });
  for (let dl = 0; dl < 3; dl++) {
    const da = dl * 2.1 + 0.3;
    appendHighResBotanicalLeaf(foliage, {
      origin: runnerEnd,
      direction: normalizeVector([Math.cos(da) * 0.78, 0.62, Math.sin(da) * 0.78]),
      length: width * 0.10,
      width: width * 0.068,
      shape: 'serrated',
      rows: 5,
      cols: 2,
      droop: 0.25,
      colorBase: secondaryColor,
      colorTip: leafTip,
    });
  }

  // Plump glossy conical-heart strawberries arching down on fruiting pedicels
  const berryCount = clamp(Math.round(detailCount * 0.85), 4, 10);
  for (let b = 0; b < berryCount; b++) {
    const ba = b * GOLDEN_ANGLE + 0.7;
    const dist = width * (0.22 + 0.14 * rand());
    const berryLen = height * (0.20 + 0.05 * rand());
    const berryR = berryLen * 0.42;
    const stalkTip: Vector3Tuple = [Math.cos(ba) * dist, Math.max(berryLen * 1.05, height * (0.26 + 0.18 * rand())), Math.sin(ba) * dist];

    appendCappedBezierTube(foliage, {
      curve: {
        p0: [0, height * 0.08, 0],
        p1: [Math.cos(ba) * dist * 0.45, height * 0.42, Math.sin(ba) * dist * 0.45],
        p2: [Math.cos(ba) * dist * 0.88, stalkTip[1] + 0.05, Math.sin(ba) * dist * 0.88],
        p3: stalkTip,
      },
      segments: 6,
      sides: 4,
      radiusStart: 0.0038,
      radiusEnd: 0.0026,
      colorStart: secondaryColor,
      colorEnd: secondaryColor,
    });

    const ripe = clamp(accentFactor + (rand() - 0.35) * 0.35, 0.25, 1);
    const skinCol = mixVectors(srgbHexToLinear('#e08a38'), primaryColor, ripe);
    appendSeamlessLatheSolid(surface, {
      center: [stalkTip[0], stalkTip[1] - berryLen * 0.48, stalkTip[2]],
      axis: normalizeVector([Math.cos(ba) * 0.18, 1, Math.sin(ba) * 0.18]),
      height: berryLen,
      rings: berryRings,
      sides: berrySides,
      radiusFn: rt => {
        // Pointed lower apex, broad rounded shoulders beneath the green calyx
        return berryR * Math.pow(Math.sin(rt * Math.PI), 0.72) * lerp(0.36, 1.18, Math.pow(rt, 0.58));
      },
      colorFn: (rt, angle) => {
        const seedPattern = Math.sin(angle * 11 + rt * 18) * Math.sin(rt * Math.PI * 10);
        const base = mixVectors(scaleVector(skinCol, 0.84), skinCol, rt);
        return seedPattern > 0.72 ? mixVectors(base, seedGold, 0.55) : base;
      },
      wind: 0.32,
    });

    // Snug 6-point green star calyx clasping the top shoulder
    for (let s = 0; s < 6; s++) {
      const sa = (s / 6) * TAU + b;
      appendHighResBotanicalLeaf(foliage, {
        origin: [stalkTip[0], stalkTip[1] - 0.004, stalkTip[2]],
        direction: normalizeVector([Math.cos(sa) * 0.86, -0.45, Math.sin(sa) * 0.86]),
        length: berryR * 0.95,
        width: berryR * 0.36,
        shape: 'lanceolate',
        rows: 4,
        cols: 2,
        droop: 0.28,
        colorBase: secondaryColor,
        colorTip: leafTip,
      });
    }
  }

  // Crisp 5-petal white strawberry flowers with bright golden stamens
  if (accentFactor > 0.15) {
    const flCount = lod === 2 ? 3 : 5;
    for (let f = 0; f < flCount; f++) {
      const fa = (f / flCount) * TAU + 0.35;
      const dist = width * (0.18 + 0.10 * rand());
      const flCenter: Vector3Tuple = [Math.cos(fa) * dist, height * (0.58 + 0.16 * rand()), Math.sin(fa) * dist];
      appendClosedPole(foliage, {
        start: [0, height * 0.10, 0],
        end: flCenter,
        radiusStart: 0.0032,
        radiusEnd: 0.0022,
        sides: 4,
        segments: 3,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });
      appendSculptedStarFlower(petals, foliage, {
        center: flCenter,
        normal: normalizeVector([Math.cos(fa) * 0.35, 0.92, Math.sin(fa) * 0.35]),
        radius: width * 0.056,
        petalCount: 5,
        petalColorBase: accentColor,
        petalColorTip: accentColor,
        centerColor: srgbHexToLinear('#f2c21c'),
        sepalColor: secondaryColor,
        cup: 0.14,
        wind: 0.45,
      });
    }
  }
}

/** 4. Watermelon & Melon Vine — clean sprawling ground vines resting flush on y = 0, sculpted 5-lobed cucurbit leaves, yellow trumpet flowers, striped watermelon + netted cantaloupe + honeydew. */
function buildMelonVine(ctx: FruitBuildContext): void {
  const { recipe, rand, lod, surface, foliage, petals, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, depth, formFactor, accentFactor } = recipe.parameters;

  const rindLight = mixVectors(primaryColor, srgbHexToLinear('#8cc642'), 0.56);
  const netCream = mixVectors(accentColor, srgbHexToLinear('#ebe0c2'), 0.45);
  const honeydew = srgbHexToLinear('#c8de8a');
  const flowerYellow = srgbHexToLinear('#f5be18');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#76b83e'), 0.28);

  const melonRings = lod === 0 ? 16 : lod === 1 ? 11 : 7;
  const melonSides = lod === 0 ? 22 : lod === 1 ? 14 : 10;

  // 1) Hero Striped Oblong Watermelon resting squarely on y = 0
  const wmR = clamp(height * 0.38, 0.14, 0.24);
  const wmLen = wmR * 2.55;
  const wmCenter: Vector3Tuple = [-width * 0.16, wmR * 0.96, depth * 0.08];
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
      const wave = Math.sin(angle * 10 + Math.sin(rt * 18) * 0.55);
      const stripeMask = wave > 0.2 ? 1 : 0;
      const base = mixVectors(primaryColor, rindLight, stripeMask * 0.85);
      return scaleVector(base, 0.86 + 0.14 * Math.sin(rt * Math.PI));
    },
  });

  // 2) Netted Golden Cantaloupe resting flush on y = 0
  const cantR = wmR * 0.74;
  const cantCenter: Vector3Tuple = [width * 0.20, cantR * 0.96, -depth * 0.06];
  appendSeamlessLatheSolid(surface, {
    center: cantCenter,
    axis: normalizeVector([-0.15, 0.98, 0.12]),
    height: cantR * 1.94,
    rings: melonRings - 2,
    sides: melonSides - 2,
    topCavityDepth: cantR * 0.09,
    radiusFn: (rt, angle) => {
      const rib = 1 + 0.038 * Math.cos(angle * 10) * Math.sin(rt * Math.PI);
      return cantR * Math.pow(Math.sin(rt * Math.PI), 0.70) * rib;
    },
    colorFn: (rt, angle) => {
      const net = Math.sin(angle * 14 + rt * 22) * Math.sin(angle * 10 - rt * 18);
      const groove = Math.cos(angle * 10) < -0.7 ? 0.84 : 1.0;
      const base = net > 0.35 ? mixVectors(accentColor, netCream, 0.62) : accentColor;
      return scaleVector(base, groove * (0.90 + 0.10 * rt));
    },
  });

  // 3) Pale Jade Honeydew Melon nestled beside the vine
  if (accentFactor > 0.3) {
    const hdR = wmR * 0.62;
    appendSeamlessLatheSolid(surface, {
      center: [width * 0.06, hdR * 0.96, depth * 0.28],
      axis: normalizeVector([0.24, 0.95, -0.18]),
      height: hdR * 2.15,
      rings: 12,
      sides: 14,
      radiusFn: rt => hdR * Math.pow(Math.sin(rt * Math.PI), 0.68),
      colorFn: rt => mixVectors(scaleVector(honeydew, 0.88), honeydew, Math.sin(rt * Math.PI * 0.8)),
    });
  }

  // Clean sprawling vines + 5-lobed palmate cucurbit leaves + golden flowers
  const vineCount = lod === 2 ? 3 : 4;
  const palmRings = lod === 0 ? 5 : 3;
  const palmSteps = lod === 0 ? 28 : 16;

  for (let v = 0; v < vineCount; v++) {
    const ang = (v / vineCount) * TAU + 0.35;
    const span = width * (0.48 + 0.08 * rand());
    const vineCurve: BezierPoints = {
      p0: [0, 0.024, 0],
      p1: [Math.cos(ang + 0.25) * span * 0.38, 0.036, Math.sin(ang + 0.25) * span * 0.38],
      p2: [Math.cos(ang - 0.18) * span * 0.74, 0.032, Math.sin(ang - 0.18) * span * 0.74],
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

    const leavesOnVine = lod === 0 ? 4 : 3;
    for (let l = 0; l < leavesOnVine; l++) {
      const lt = lerp(0.18, 0.94, l / Math.max(1, leavesOnVine - 1));
      const basePos = sampleBezierPoint(vineCurve, lt).position;
      const side = l % 2 === 0 ? 1 : -1;
      const petDir = normalizeVector([Math.cos(ang + side * 0.9), 0.85, Math.sin(ang + side * 0.9)]);
      const petEnd = addVectors(basePos, scaleVector(petDir, height * (0.22 + 0.08 * rand())));
      appendClosedPole(foliage, {
        start: basePos,
        end: petEnd,
        radiusStart: 0.0055,
        radiusEnd: 0.0038,
        sides: 5,
        segments: 2,
        colorStart: secondaryColor,
        colorEnd: secondaryColor,
      });

      appendPalmateBotanicalLeaf(foliage, {
        origin: petEnd,
        direction: normalizeVector([Math.cos(ang + side * 0.7), 0.12, Math.sin(ang + side * 0.7)]),
        radius: width * (0.095 + 0.025 * formFactor),
        lobes: 5,
        rings: palmRings,
        angularSteps: palmSteps,
        droop: 0.24,
        cup: 0.08,
        colorCenter: secondaryColor,
        colorMargin: leafTip,
        windBase: 0.12,
        windTip: 0.55,
        seedPhase: v * 7 + l * 2.1,
      });
    }

    if (accentFactor > 0.25) {
      const flNode = sampleBezierPoint(vineCurve, 0.65).position;
      appendSculptedStarFlower(petals, foliage, {
        center: [flNode[0], flNode[1] + 0.055, flNode[2]],
        normal: [0, 1, 0],
        radius: width * 0.042,
        petalCount: 5,
        petalColorBase: flowerYellow,
        petalColorTip: mixVectors(flowerYellow, srgbHexToLinear('#fff29c'), 0.3),
        centerColor: srgbHexToLinear('#d48c10'),
        sepalColor: secondaryColor,
        cup: 0.28,
        wind: 0.35,
      });
    }
  }
}

/** 5. Pineapple Plant — clean glaucous bromeliad sword-leaf rosette at y = 0, plump golden syncarp with sculpted Fibonacci diamond-eye bracts & crisp spiky leafy crown. */
function buildPineapplePlant(ctx: FruitBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor, detailCount } = recipe.parameters;

  const bronzeTip = srgbHexToLinear('#9a5838');
  const eyeCrevice = srgbHexToLinear('#825414');
  const crownGreen = accentColor;
  const crownTip = mixVectors(accentColor, srgbHexToLinear('#98c848'), 0.35);

  // Clean compact basal core resting flush at y = 0
  const stalkH = height * 0.34;
  appendClosedPole(soil, {
    start: [0, 0, 0],
    end: [0, stalkH, 0],
    radiusStart: width * 0.068,
    radiusEnd: width * 0.042,
    sides: 10,
    segments: 4,
    colorStart: scaleVector(secondaryColor, 0.68),
    colorEnd: secondaryColor,
  });

  // Dense sculptural rosette of arching glaucous sword-trough leaves
  const leafCount = clamp(Math.round(detailCount * (lod === 0 ? 2.2 : lod === 1 ? 1.5 : 1.0)), 14, 38);
  const leafRows = lod === 0 ? 10 : 6;
  const leafCols = lod === 0 ? 4 : 2;
  for (let i = 0; i < leafCount; i++) {
    const frac = i / Math.max(1, leafCount - 1);
    const phi = i * GOLDEN_ANGLE;
    const pitch = lerp(0.18, 1.08, frac);
    const len = width * lerp(0.60, 0.38, frac) * (0.85 + 0.25 * formFactor);
    const dir = normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]);
    appendHighResBotanicalLeaf(foliage, {
      origin: [Math.cos(phi) * width * 0.045, lerp(0.03, stalkH * 0.62, frac), Math.sin(phi) * width * 0.045],
      direction: dir,
      length: len,
      width: len * 0.145,
      shape: 'sword',
      rows: leafRows,
      cols: leafCols,
      arch: 0.16,
      droop: lerp(0.42, 0.14, frac),
      cup: 0.06,
      vFold: 0.24,
      colorBase: scaleVector(secondaryColor, 0.78),
      colorTip: mixVectors(secondaryColor, bronzeTip, 0.28 + 0.14 * rand()),
      windBase: 0.08,
      windTip: 0.58,
    });
  }

  // Hero golden-amber Pineapple syncarp with Fibonacci diamond-eye surface relief & individual bract tips
  const fruitH = height * 0.34;
  const fruitR = fruitH * 0.36;
  const fruitCenterY = stalkH + fruitH * 0.44;
  appendSeamlessLatheSolid(surface, {
    center: [0, fruitCenterY, 0],
    height: fruitH,
    rings: lod === 0 ? 18 : lod === 1 ? 12 : 8,
    sides: lod === 0 ? 20 : lod === 1 ? 14 : 10,
    radiusFn: (rt, angle) => {
      const barrel = Math.pow(Math.sin(rt * Math.PI), 0.56);
      const diamondEyes = Math.abs(Math.sin(angle * 6 + rt * Math.PI * 10) * Math.sin(angle * 6 - rt * Math.PI * 10));
      return fruitR * barrel * (0.94 + 0.11 * diamondEyes);
    },
    colorFn: (rt, angle) => {
      const diamond = Math.abs(Math.sin(angle * 6 + rt * Math.PI * 10) * Math.sin(angle * 6 - rt * Math.PI * 10));
      const base = mixVectors(primaryColor, crownGreen, Math.pow(rt, 3.2) * 0.42);
      return mixVectors(eyeCrevice, scaleVector(base, 1.08), 0.32 + 0.68 * diamond);
    },
    wind: 0.16,
  });

  // Sculpted pointed diamond-eye bract tips in Fibonacci spirals around the syncarp
  if (lod < 2) {
    const bractCount = lod === 0 ? 48 : 26;
    for (let b = 0; b < bractCount; b++) {
      const frac = (b + 0.5) / bractCount;
      const rt = lerp(0.14, 0.88, frac);
      const phi = b * GOLDEN_ANGLE;
      const r = fruitR * Math.pow(Math.sin(rt * Math.PI), 0.56) * 0.98;
      const by = fruitCenterY + (rt - 0.5) * fruitH;
      appendHighResBotanicalLeaf(surface, {
        origin: [Math.cos(phi) * r, by, Math.sin(phi) * r],
        direction: normalizeVector([Math.cos(phi) * 0.62, 0.78, Math.sin(phi) * 0.62]),
        length: fruitR * 0.24,
        width: fruitR * 0.18,
        shape: 'sword',
        rows: 3,
        cols: 2,
        arch: 0.08,
        droop: 0.12,
        colorBase: primaryColor,
        colorTip: mixVectors(eyeCrevice, crownGreen, rt),
        windBase: 0.16,
        windTip: 0.20,
      });
    }
  }

  // Crisp multi-whorl leafy crown emerging from the top of the pineapple
  const crownBaseY = fruitCenterY + fruitH * 0.45;
  const crownLeaves = lod === 0 ? 20 : lod === 1 ? 14 : 9;
  for (let c = 0; c < crownLeaves; c++) {
    const frac = c / Math.max(1, crownLeaves - 1);
    const phi = c * GOLDEN_ANGLE + 1.2;
    const pitch = lerp(0.42, 1.38, frac);
    const len = height * lerp(0.24, 0.14, frac);
    appendHighResBotanicalLeaf(foliage, {
      origin: [Math.cos(phi) * fruitR * 0.26 * (1 - frac), crownBaseY, Math.sin(phi) * fruitR * 0.26 * (1 - frac)],
      direction: normalizeVector([Math.cos(phi) * Math.cos(pitch), Math.sin(pitch), Math.sin(phi) * Math.cos(pitch)]),
      length: len,
      width: len * 0.24,
      shape: 'sword',
      rows: 6,
      cols: 2,
      arch: 0.12,
      droop: lerp(0.32, 0.06, frac),
      vFold: 0.20,
      colorBase: crownGreen,
      colorTip: crownTip,
      windBase: 0.22,
      windTip: 0.72,
    });
  }
}

/** 6. Tropical Orchard Quartet — clean standalone Dwarf Coconut Palm, Cashew Sapling (with cashew apples + kidney nuts), Guava Sapling & 8-ribbed Pitanga Shrub, all rooted at y = 0. */
function buildTropicalOrchard(ctx: FruitBuildContext): void {
  const { recipe, rand, lod, surface, foliage, soil, primaryColor, secondaryColor, accentColor } = ctx;
  const { width, height, formFactor } = recipe.parameters;

  const barkDark = srgbHexToLinear('#5f4733');
  const barkPale = srgbHexToLinear('#8d745c');
  const nutGrey = srgbHexToLinear('#6f6454');
  const coconutGreen = srgbHexToLinear('#4a862a');
  const guavaYellow = srgbHexToLinear('#b8ce38');
  const pitangaRuby = srgbHexToLinear('#d41824');
  const leafTip = mixVectors(secondaryColor, srgbHexToLinear('#74b838'), 0.30);

  // 1) Dwarf Coconut Palm (rear-left)
  const palmX = -width * 0.26;
  const palmZ = -width * 0.14;
  const palmH = height * 0.88;
  const palmCurve: BezierPoints = {
    p0: [palmX, 0, palmZ],
    p1: [palmX - 0.06, palmH * 0.36, palmZ + 0.04],
    p2: [palmX + 0.05, palmH * 0.72, palmZ - 0.03],
    p3: [palmX + 0.02, palmH, palmZ],
  };
  appendCappedBezierTube(soil, {
    curve: palmCurve,
    segments: lod === 0 ? 16 : 10,
    sides: lod === 0 ? 10 : 7,
    radiusStart: width * 0.044,
    radiusEnd: width * 0.024,
    colorStart: barkDark,
    colorEnd: barkPale,
    radiusProfile: t => 1 + 0.22 * Math.exp(-t * 8) + 0.05 * Math.sin(t * Math.PI * 18),
  });
  const palmCrown = sampleBezierPoint(palmCurve, 0.98).position;
  const frondCount = lod === 0 ? 9 : lod === 1 ? 7 : 5;
  for (let f = 0; f < frondCount; f++) {
    const fa = (f / frondCount) * TAU + 0.2;
    const tier = f % 2;
    appendCompoundPinnateLeaf(foliage, foliage, {
      origin: palmCrown,
      direction: normalizeVector([Math.cos(fa), tier === 0 ? 0.42 : 0.76, Math.sin(fa)]),
      length: width * (0.44 + 0.08 * formFactor),
      leafletPairs: lod === 0 ? 7 : 4,
      leafletLength: width * 0.14,
      leafletWidth: width * 0.028,
      leafletShape: 'lanceolate',
      rachisRadius: 0.009,
      rachisDroop: tier === 0 ? 0.44 : 0.28,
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
  // Cluster of plump smooth coconuts nestled beneath the palm crown
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * TAU;
    const cocoR = width * 0.042;
    appendSeamlessLatheSolid(surface, {
      center: [palmCrown[0] + Math.cos(ca) * cocoR * 1.45, palmCrown[1] - cocoR * 1.4, palmCrown[2] + Math.sin(ca) * cocoR * 1.45],
      height: cocoR * 2.25,
      rings: 9,
      sides: 11,
      radiusFn: rt => cocoR * Math.pow(Math.sin(rt * Math.PI), 0.68),
      colorFn: rt => mixVectors(coconutGreen, accentColor, rt * 0.35),
      wind: 0.22,
    });
  }

  // Helper to build clean woody fruit saplings (Cashew, Guava, Pitanga) rooted at y = 0
  const buildFruitSapling = (
    sx: number,
    sz: number,
    sh: number,
    canopyR: number,
    fruitType: 'cashew' | 'guava' | 'pitanga',
  ): void => {
    const trunkR = sh * 0.032;
    appendClosedPole(soil, {
      start: [sx, 0, sz],
      end: [sx, sh * 0.44, sz],
      radiusStart: trunkR * 1.25,
      radiusEnd: trunkR * 0.82,
      sides: 9,
      segments: 5,
      colorStart: barkDark,
      colorEnd: barkPale,
    });

    const branchCount = lod === 2 ? 4 : 6;
    for (let b = 0; b < branchCount; b++) {
      const ba = (b / branchCount) * TAU + (fruitType === 'cashew' ? 0.2 : fruitType === 'guava' ? 0.7 : 1.1);
      const bCurve: BezierPoints = {
        p0: [sx, sh * 0.38, sz],
        p1: [sx + Math.cos(ba) * canopyR * 0.45, sh * 0.68, sz + Math.sin(ba) * canopyR * 0.45],
        p2: [sx + Math.cos(ba) * canopyR * 0.85, sh * 0.88, sz + Math.sin(ba) * canopyR * 0.85],
        p3: [sx + Math.cos(ba) * canopyR, sh * (0.92 + 0.10 * rand()), sz + Math.sin(ba) * canopyR],
      };
      appendCappedBezierTube(soil, {
        curve: bCurve,
        segments: 7,
        sides: 6,
        radiusStart: trunkR * 0.56,
        radiusEnd: trunkR * 0.20,
        colorStart: barkDark,
        colorEnd: barkPale,
      });

      // Full leafy canopy sprays along each branch
      const leaves = lod === 0 ? 5 : 3;
      for (let l = 0; l < leaves; l++) {
        const lt = lerp(0.38, 1.0, l / Math.max(1, leaves - 1));
        const pos = sampleBezierPoint(bCurve, lt).position;
        const la = ba + (l - 2) * 0.65;
        appendHighResBotanicalLeaf(foliage, {
          origin: pos,
          direction: normalizeVector([Math.cos(la), 0.24 + 0.16 * rand(), Math.sin(la)]),
          length: canopyR * (fruitType === 'pitanga' ? 0.34 : 0.48),
          width: canopyR * (fruitType === 'pitanga' ? 0.19 : 0.28),
          shape: 'ovate',
          rows: 6,
          cols: 3,
          arch: 0.14,
          droop: 0.26,
          colorBase: secondaryColor,
          colorTip: leafTip,
          windBase: 0.22,
          windTip: 0.72,
        });
      }

      // Signature hanging tropical fruit on every branch
      const fNode = sampleBezierPoint(bCurve, 0.76).position;
      if (fruitType === 'cashew') {
        const appleH = sh * 0.115;
        const appleR = appleH * 0.36;
        const appleCol = b % 2 === 0 ? primaryColor : accentColor;
        const center: Vector3Tuple = [fNode[0], fNode[1] - appleH * 0.55, fNode[2]];
        appendSeamlessLatheSolid(surface, {
          center,
          height: appleH,
          rings: 10,
          sides: 12,
          radiusFn: rt => appleR * Math.pow(Math.sin(rt * Math.PI), 0.68) * lerp(1.16, 0.58, rt),
          colorFn: rt => mixVectors(appleCol, accentColor, (1 - rt) * 0.35),
        });
        // Iconic curved kidney-shaped cashew nut (castanha) hanging beneath the cashew apple!
        appendCappedBezierTube(soil, {
          curve: {
            p0: [center[0], center[1] - appleH * 0.46, center[2]],
            p1: [center[0] + appleR * 0.55, center[1] - appleH * 0.65, center[2]],
            p2: [center[0] + appleR * 0.42, center[1] - appleH * 0.88, center[2]],
            p3: [center[0] - appleR * 0.12, center[1] - appleH * 0.84, center[2]],
          },
          segments: 6,
          sides: 6,
          radiusStart: appleR * 0.34,
          radiusEnd: appleR * 0.22,
          colorStart: nutGrey,
          colorEnd: scaleVector(nutGrey, 0.82),
        });
      } else if (fruitType === 'guava') {
        const gR = sh * 0.056;
        appendSeamlessLatheSolid(surface, {
          center: [fNode[0], fNode[1] - gR * 1.2, fNode[2]],
          height: gR * 2.15,
          rings: 10,
          sides: 12,
          radiusFn: rt => gR * Math.pow(Math.sin(rt * Math.PI), 0.70),
          colorFn: rt => mixVectors(guavaYellow, accentColor, rt * 0.35),
        });
      } else {
        // Iconic 8-ribbed glossy ruby-red Pitanga berry!
        const pR = sh * 0.044;
        appendSeamlessLatheSolid(surface, {
          center: [fNode[0], fNode[1] - pR * 1.1, fNode[2]],
          height: pR * 1.75,
          rings: 10,
          sides: 16,
          topCavityDepth: pR * 0.14,
          radiusFn: (rt, angle) => pR * Math.pow(Math.sin(rt * Math.PI), 0.72) * (1 + 0.16 * Math.cos(angle * 8) * Math.sin(rt * Math.PI)),
          colorFn: rt => mixVectors(scaleVector(pitangaRuby, 0.84), scaleVector(pitangaRuby, 1.15), rt),
        });
      }
    }
  };

  // 2) Cashew Sapling (rear-right)
  buildFruitSapling(width * 0.24, -width * 0.12, height * 0.78, width * 0.24, 'cashew');
  // 3) Guava Sapling (front-left)
  buildFruitSapling(-width * 0.20, width * 0.22, height * 0.64, width * 0.20, 'guava');
  // 4) Pitanga Shrub (front-right)
  buildFruitSapling(width * 0.22, width * 0.22, height * 0.52, width * 0.18, 'pitanga');
}

export function generateFruitPropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const variant = recipe.parameters.variant as FruitVariant;
  const rand = createAssetRandom(deriveAssetSeed(recipe.seed, `fruit:${variant}`));

  const surface = createPlantMeshBuffers<PropMeshSlot>('surface');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const petals = createPlantMeshBuffers<PropMeshSlot>('petals');
  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');

  const ctx: FruitBuildContext = {
    recipe,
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
    case 'melon-vine':
      buildMelonVine(ctx);
      break;
    case 'pineapple-plant':
      buildPineapplePlant(ctx);
      break;
    case 'tropical-orchard':
      buildTropicalOrchard(ctx);
      break;
  }

  const all = [surface, foliage, petals, soil].filter(buf => buf.positions.length > 0 && buf.indices.length > 0);
  alignMeshesToGround(all);
  return all;
}
