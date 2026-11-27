import * as Three from 'three';
import type { ArchitectureOptions } from '../model/architecture';
import { buildRoofDetails } from './roof-details';
import type { RoofDimensions } from './roof-details';
import { createBeveledBox, createHipRoofGeometry } from './geometry';
import type { BuildingContext } from './parts';

export function buildRoof(context: BuildingContext, width: number, depth: number, roofBaseY: number, architecture: ArchitectureOptions) {
  const { parameters } = context;
  const roof = { width, depth, roofBaseY, height: parameters.roofHeight, overhang: parameters.roofOverhang };
  const accessoryBaseY = roofBuilders[parameters.roofType](context, roof);

  if (parameters.hasChimney) buildChimney(context, roof);
  if (parameters.hasAirConditioningUnits && parameters.roofType === 'flat') buildAirConditioning(context, roof, accessoryBaseY);
  if (parameters.hasSolarPanels) buildSolarPanels(context, roof, accessoryBaseY);
  if (parameters.hasRoofGarden && parameters.roofType === 'flat') buildRoofGarden(context, roof, accessoryBaseY);
  buildRoofDetails(context, roof, accessoryBaseY, architecture);
}

const roofBuilders = {
  flat: buildFlatRoof,
  gable: buildGableRoof,
  hip: buildHipRoof,
  shed: buildShedRoof,
};

function buildFlatRoof(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight, overhang }: RoofDimensions) {
  const { addPart, materials, buildingGroup, parameters } = context;
  const parapetHeight = Math.max(0.28, Math.min(0.85, roofHeight));
  const parapetThickness = 0.24;
  const outerWidth = width + overhang * 2;
  const outerDepth = depth + overhang * 2;

  addPart(buildingGroup, createBeveledBox(outerWidth, 0.18, outerDepth, 0.025), materials.roof, [0, roofBaseY + 0.09, 0], [0, 0, 0], 'RoofSlab');

  buildParapet(context, { outerWidth, outerDepth, parapetHeight, parapetThickness, roofBaseY });

  addPart(buildingGroup, new Three.BoxGeometry(outerWidth - parapetThickness * 2, 0.1, outerDepth - parapetThickness * 2), materials.dark, [0, roofBaseY + 0.15, 0], [0, 0, 0], 'RoofDeck', false);
  const accessoryBaseY = roofBaseY + 0.2;

  if (parameters.hasArchitecturalDetails && outerWidth > 3.8 && outerDepth > 3.2) buildSkylight(context, accessoryBaseY);
  return accessoryBaseY;
}

interface ParapetDimensions {
  outerWidth: number;
  outerDepth: number;
  parapetHeight: number;
  parapetThickness: number;
  roofBaseY: number;
}

function buildParapet(context: BuildingContext, dimensions: ParapetDimensions) {
  const { addPart, materials, buildingGroup } = context;
  const { outerWidth, outerDepth, parapetHeight, parapetThickness, roofBaseY } = dimensions;
  const wallCenterY = roofBaseY + parapetHeight / 2 + 0.1;
  const capY = roofBaseY + parapetHeight + 0.11;
  const longWallZ = outerDepth / 2 - parapetThickness / 2;
  const shortWallX = outerWidth / 2 - parapetThickness / 2;
  const shortWallDepth = outerDepth - parapetThickness * 2;
  const walls = [
    { suffix: 'F', centerX: 0, centerZ: longWallZ, width: outerWidth, depth: parapetThickness, capDepth: parapetThickness + 0.04 },
    { suffix: 'B', centerX: 0, centerZ: -longWallZ, width: outerWidth, depth: parapetThickness, capDepth: parapetThickness + 0.04 },
    { suffix: 'R', centerX: shortWallX, centerZ: 0, width: parapetThickness, depth: shortWallDepth, capDepth: shortWallDepth },
    { suffix: 'L', centerX: -shortWallX, centerZ: 0, width: parapetThickness, depth: shortWallDepth, capDepth: shortWallDepth },
  ];

  for (const wall of walls) {
    const geometry = createBeveledBox(wall.width, parapetHeight, wall.depth, 0.02);
    addPart(buildingGroup, geometry, materials.roof, [wall.centerX, wallCenterY, wall.centerZ], [0, 0, 0], `Parapet${wall.suffix}`);
  }
  for (const wall of walls) {
    const geometry = new Three.BoxGeometry(wall.width + 0.04, 0.045, wall.capDepth);
    addPart(buildingGroup, geometry, materials.metal, [wall.centerX, capY, wall.centerZ], [0, 0, 0], `Coping${wall.suffix}`, false);
  }
}

function buildSkylight(context: BuildingContext, accessoryBaseY: number) {
  const { addPart, materials, buildingGroup } = context;
  const width = 1.15;
  const depth = 0.85;
  addPart(buildingGroup, createBeveledBox(width, 0.22, depth, 0.02), materials.frame, [0.1, accessoryBaseY + 0.11, 0.1], [0, 0, 0], 'SkylightCurb', false);
  addPart(buildingGroup, new Three.BoxGeometry(width - 0.14, 0.04, depth - 0.14), materials.interiorBack, [0.1, accessoryBaseY + 0.13, 0.1], [0, 0, 0], 'SkylightInner', false);
  addPart(buildingGroup, new Three.BoxGeometry(width - 0.08, 0.035, depth - 0.08), materials.glass, [0.1, accessoryBaseY + 0.23, 0.1], [0, 0, 0], 'SkylightGlass', false);
}

function buildGableRoof(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight, overhang }: RoofDimensions) {
  const { addPart, materials, buildingGroup, parameters } = context;
  const gableShape = new Three.Shape();
  gableShape.moveTo(-width / 2, 0);
  gableShape.lineTo(width / 2, 0);
  gableShape.lineTo(0, roofHeight);
  gableShape.closePath();

  const gableGeometry = new Three.ExtrudeGeometry(gableShape, { depth, bevelEnabled: false });
  gableGeometry.translate(0, 0, -depth / 2);
  addPart(buildingGroup, gableGeometry, materials.wall, [0, roofBaseY, 0], [0, 0, 0], 'GableWall', true, 0.48);

  const slopeLength = Math.hypot(width / 2, roofHeight) + overhang * 1.15;
  const angle = Math.atan2(roofHeight, width / 2);
  const plateThickness = 0.2;

  const plateGeometry = createBeveledBox(slopeLength, plateThickness, depth + overhang * 2, 0.025);
  const plateX = (width / 4) + overhang * 0.25;
  const plateY = roofBaseY + roofHeight / 2 + plateThickness * 0.45 - Math.sin(angle) * overhang * 0.2;

  addPart(buildingGroup, plateGeometry, materials.roof, [-plateX, plateY, 0], [0, 0, angle], 'GableSlopeL', true, 0.72);
  addPart(buildingGroup, plateGeometry, materials.roof, [plateX, plateY, 0], [0, 0, -angle], 'GableSlopeR', true, 0.72);

  addPart(buildingGroup, createBeveledBox(0.26, 0.24, depth + overhang * 2 + 0.08, 0.03), materials.frame, [0, roofBaseY + roofHeight + 0.11, 0], [0, 0, 0], 'RoofRidge');

  if (parameters.hasArchitecturalDetails) {
    const eaveX = width / 2 + overhang + 0.04;
    const eaveY = roofBaseY - Math.sin(angle) * overhang + 0.02;
    addPart(buildingGroup, createBeveledBox(0.11, 0.09, depth + overhang * 2 + 0.04, 0.015), materials.darkMetal, [-eaveX, eaveY, 0], [0, 0, 0], 'GutterL', false);
    addPart(buildingGroup, createBeveledBox(0.11, 0.09, depth + overhang * 2 + 0.04, 0.015), materials.darkMetal, [eaveX, eaveY, 0], [0, 0, 0], 'GutterR', false);
  }
  return roofBaseY + roofHeight * 0.55;
}

function buildHipRoof(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight, overhang }: RoofDimensions) {
  const { addPart, materials, buildingGroup } = context;
  const hipGeometry = createHipRoofGeometry(width + overhang * 2, depth + overhang * 2, roofHeight);
  addPart(buildingGroup, hipGeometry, materials.roof, [0, roofBaseY, 0], [0, 0, 0], 'HipRoof', true, 0.72);
  addPart(buildingGroup, createBeveledBox(width + overhang * 2 + 0.04, 0.14, depth + overhang * 2 + 0.04, 0.02), materials.frame, [0, roofBaseY - 0.02, 0], [0, 0, 0], 'HipFascia', false);
  return roofBaseY + roofHeight * 0.45;
}

function buildShedRoof(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight, overhang }: RoofDimensions) {
  const { addPart, materials, buildingGroup } = context;
  const shedShape = new Three.Shape();
  shedShape.moveTo(-depth / 2, 0);
  shedShape.lineTo(depth / 2, 0);
  shedShape.lineTo(depth / 2, roofHeight);
  shedShape.closePath();

  const shedGeometry = new Three.ExtrudeGeometry(shedShape, { depth: width, bevelEnabled: false });
  shedGeometry.translate(0, 0, -width / 2);
  addPart(buildingGroup, shedGeometry, materials.wall, [0, roofBaseY, 0], [0, -Math.PI / 2, 0], 'ShedInfill', true, 0.48);

  const slopeLength = Math.hypot(depth, roofHeight) + overhang * 2;
  const angle = Math.atan2(roofHeight, depth);
  const slabGeometry = createBeveledBox(width + overhang * 2, 0.2, slopeLength, 0.025);
  addPart(buildingGroup, slabGeometry, materials.roof, [0, roofBaseY + roofHeight / 2 + 0.1, 0], [-angle, 0, 0], 'ShedSlab', true, 0.72);
  return roofBaseY + roofHeight * 0.65;
}

function buildChimney(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight }: RoofDimensions) {
  const { addPart, materials, buildingGroup, parameters, smokeGroup, smokePuffs } = context;
  const chimneyX = width * 0.26;
  const chimneyZ = -depth * 0.18;
  const chimneyHeight = parameters.roofType === 'flat' ? 1.15 : roofHeight + 0.6;
  const chimneyCenterY = roofBaseY + chimneyHeight / 2;
  addPart(buildingGroup, createBeveledBox(0.64, chimneyHeight, 0.64, 0.025), materials.foundation, [chimneyX, chimneyCenterY, chimneyZ], [0, 0, 0], 'Chimney', true, 0.75);
  addPart(buildingGroup, createBeveledBox(0.78, 0.14, 0.78, 0.02), materials.frame, [chimneyX, roofBaseY + chimneyHeight + 0.06, chimneyZ], [0, 0, 0], 'ChimneyCap');
  addPart(buildingGroup, new Three.CylinderGeometry(0.16, 0.18, 0.22, 8), materials.darkMetal, [chimneyX, roofBaseY + chimneyHeight + 0.2, chimneyZ], [0, 0, 0], 'ChimneyFlue', false);

  for (let puffIndex = 0; puffIndex < 4; puffIndex++) {
    const puff = addPart(
      smokeGroup,
      new Three.IcosahedronGeometry(0.18 + puffIndex * 0.04, 1),
      materials.white,
      [chimneyX, roofBaseY + chimneyHeight + 0.42 + puffIndex * 0.42, chimneyZ],
      [0, 0, 0],
      `Smoke_${puffIndex}`,
      false
    );
    smokePuffs.push({
      mesh: puff,
      originX: chimneyX,
      originY: roofBaseY + chimneyHeight + 0.38,
      originZ: chimneyZ,
      phase: puffIndex * 0.25
    });
  }
}

function buildAirConditioning(context: BuildingContext, { width, depth }: RoofDimensions, accessoryBaseY: number) {
  const { addPart, materials, buildingGroup } = context;
  const unitX = -width * 0.24;
  const unitZ = -depth * 0.18;
  addPart(buildingGroup, createBeveledBox(1.18, 0.88, 1.08, 0.025), materials.accent, [unitX, accessoryBaseY + 0.44, unitZ], [0, 0, 0], 'TechBox');
  addPart(buildingGroup, createBeveledBox(1.28, 0.1, 1.18, 0.02), materials.frame, [unitX, accessoryBaseY + 0.91, unitZ], [0, 0, 0], 'TechCap', false);

  addPart(buildingGroup, createBeveledBox(0.45, 0.65, 0.05, 0.01), materials.darkMetal, [unitX, accessoryBaseY + 0.34, unitZ + 0.55], [0, 0, 0], 'TechDoor', false);

  addPart(buildingGroup, createBeveledBox(0.68, 0.46, 0.56, 0.02), materials.white, [unitX + 1.05, accessoryBaseY + 0.23, unitZ], [0, 0, 0], 'HVAC_1');
  addPart(buildingGroup, new Three.CylinderGeometry(0.18, 0.18, 0.06, 12), materials.darkMetal, [unitX + 1.05, accessoryBaseY + 0.47, unitZ], [0, 0, 0], 'HVAC_Fan', false);
  addPart(buildingGroup, new Three.TorusGeometry(0.18, 0.025, 6, 12), materials.metal, [unitX + 1.05, accessoryBaseY + 0.49, unitZ], [Math.PI / 2, 0, 0], 'HVAC_Ring', false);
}

function buildSolarPanels(context: BuildingContext, { width, depth, roofBaseY, height: roofHeight }: RoofDimensions, accessoryBaseY: number) {
  const { addPart, materials, buildingGroup, parameters } = context;
  const panelCount = Math.max(1, Math.min(3, Math.floor(width / 2.2)));
  const baseZ = parameters.roofType === 'flat' ? depth * 0.2 : depth * 0.14;
  let tiltX = 0.35;
  let panelY = accessoryBaseY + 0.24;
  if (parameters.roofType === 'shed') {
    tiltX = -Math.atan2(roofHeight, depth);
    panelY = roofBaseY + roofHeight * 0.62 + 0.28;
  } else if (parameters.roofType === 'gable') {
    tiltX = 0;
    panelY = roofBaseY + roofHeight * 0.52 + 0.26;
  }

  for (let panelIndex = 0; panelIndex < panelCount; panelIndex++) {
    const panelX = -((panelCount - 1) * 1.18) / 2 + panelIndex * 1.18;
    const panelGroup = new Three.Group();
    if (parameters.roofType === 'gable') {
      const gableAngle = Math.atan2(roofHeight, width / 2);
      panelGroup.position.set(width * 0.24, roofBaseY + roofHeight * 0.54 + 0.22, -((panelCount - 1) * 1.08) / 2 + panelIndex * 1.08);
      panelGroup.rotation.z = -gableAngle;
      panelGroup.rotation.y = Math.PI / 2;
    } else {
      panelGroup.position.set(panelX, panelY, baseZ);
      panelGroup.rotation.x = tiltX;
    }
    buildingGroup.add(panelGroup);
    addPart(panelGroup, createBeveledBox(1.0, 0.06, 0.72, 0.01), materials.metal, [0, 0, 0], [0, 0, 0], 'SolarFrame', false);
    addPart(panelGroup, new Three.BoxGeometry(0.92, 0.072, 0.64), materials.solar, [0, 0.01, 0], [0, 0, 0], 'SolarCell', false, 1.35);
    if (parameters.roofType === 'flat') {
      addPart(panelGroup, new Three.BoxGeometry(0.06, 0.26, 0.06), materials.darkMetal, [-0.35, -0.14, -0.18], [-tiltX, 0, 0], 'SolarStandL', false);
      addPart(panelGroup, new Three.BoxGeometry(0.06, 0.26, 0.06), materials.darkMetal, [0.35, -0.14, -0.18], [-tiltX, 0, 0], 'SolarStandR', false);
    }
  }
}

function buildRoofGarden(context: BuildingContext, { width, depth }: RoofDimensions, accessoryBaseY: number) {
  const { addPart, materials, buildingGroup } = context;
  const gardenX = width * 0.26;
  const gardenZ = -depth * 0.18;
  addPart(buildingGroup, createBeveledBox(1.36, 0.34, 0.9, 0.02), materials.woodAccent, [gardenX, accessoryBaseY + 0.17, gardenZ], [0, 0, 0], 'RoofPlanter', true, 1.0);
  addPart(buildingGroup, new Three.BoxGeometry(1.22, 0.06, 0.76), materials.soil, [gardenX, accessoryBaseY + 0.32, gardenZ], [0, 0, 0], 'RoofSoil', false);
  addPart(buildingGroup, new Three.IcosahedronGeometry(0.32, 0), materials.lightFoliage, [gardenX - 0.32, accessoryBaseY + 0.5, gardenZ], [0.2, 0.3, 0], 'RoofBush1');
  addPart(buildingGroup, new Three.IcosahedronGeometry(0.28, 0), materials.darkFoliage, [gardenX + 0.26, accessoryBaseY + 0.46, gardenZ + 0.06], [0.2, 0.7, 0], 'RoofBush2');
  addPart(buildingGroup, new Three.IcosahedronGeometry(0.22, 0), materials.brightFoliage, [gardenX - 0.02, accessoryBaseY + 0.45, gardenZ - 0.12], [0.4, 0.1, 0], 'RoofBush3');
}
