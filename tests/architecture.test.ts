import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { disposeBuildingGeometry, generateBuilding } from '../src/building/generate';
import { serializeRecipe, serializeWavefrontObject } from '../src/export/serialize';
import { setArchitectureOption, setFloorWallTexture } from '../src/model/architecture';
import type { ArchitectureOptions } from '../src/model/architecture';
import type { BuildingParameters } from '../src/model/parameters';
import { copyPreset } from '../src/model/presets';
import { createInitialState } from '../src/model/studio';

function prepareModel(parameters: BuildingParameters) {
  const materials: MeshBasicMaterial[] = [];
  const { buildingGroup, smokeGroup } = generateBuilding(parameters, false, (color, options) => {
    const material = new MeshBasicMaterial({ color });
    material.userData.textureKey = options?.textureKey;
    materials.push(material);
    return material;
  });
  buildingGroup.updateMatrixWorld(true);

  const meshes: Mesh[] = [];
  buildingGroup.traverse(object => { if (object instanceof Mesh) meshes.push(object); });
  return {
    group: buildingGroup,
    parts: (name: string) => meshes.filter(mesh => mesh.name === name),
    [Symbol.dispose]() {
      disposeBuildingGeometry(buildingGroup, smokeGroup);
      for (const material of materials) material.dispose();
    },
  };
}

test('o anexo tem vão livre e a cobertura acompanha o segundo andar em balanço', () => {
  const parameters = copyPreset('modernHouse');
  using model = prepareModel({
    ...parameters,
    architecture: { annexSide: 'right', garageDoor: 'open', cantilever: 'deep', pergola: 'terrace' },
  });
  assert.equal(model.parts('GarageJamb').length, 2);
  assert.equal(model.parts('GarageSlattedPanel').length, 0);
  assert.equal(model.parts('GarageUpAndOverPanel').length, 0);
  assert.equal(model.parts('AnnexTerraceDeck').length, 1);
  assert.equal(model.parts('PergolaPost').length, 4);

  const [upperFloor] = model.parts('Floor_2_Body');
  const [roof] = model.parts('RoofSlab');
  assert.ok(upperFloor && roof);
  const upperFront = new Box3().setFromObject(upperFloor).max.z;
  const roofFront = new Box3().setFromObject(roof).max.z;
  assert.ok(Math.abs(upperFront - parameters.depth / 2 - 1.6) < 0.02);
  assert.ok(roofFront >= upperFront);

  using withBalcony = prepareModel({ ...parameters, architecture: { cantilever: 'deep', balconyDoors: 'open' } });
  const [doorPanel] = withBalcony.parts('BalconySlidingGlass');
  const [deck] = withBalcony.parts('BalconyDeck_1');
  assert.ok(doorPanel && deck);
  assert.ok(new Box3().setFromObject(deck).max.z > new Box3().setFromObject(doorPanel).max.z + 0.5);

  for (const [door, mesh] of [['slatted', 'GarageTimberSlat'], ['tilt', 'GarageUpAndOverPanel']] as const) {
    using garage = prepareModel({ ...parameters, architecture: { annexSide: 'left', garageDoor: door } });
    assert.ok(garage.parts(mesh).length);
  }
});

test('edícula e volume secundário usam fachadas distintas da garagem', () => {
  const parameters = copyPreset('modernHouse');
  using outbuilding = prepareModel({ ...parameters, architecture: { annexSide: 'left', annexUse: 'outbuilding' } });
  using secondary = prepareModel({ ...parameters, architecture: { annexSide: 'right', annexUse: 'secondary' } });
  assert.equal(outbuilding.parts('AnnexWindowGlass').length, 1);
  assert.equal(secondary.parts('AnnexWindowGlass').length, 0);
  for (const model of [outbuilding, secondary]) {
    assert.equal(model.parts('AnnexDoor').length, 1);
    assert.equal(model.parts('AnnexTerraceDeck').length, 1);
    assert.equal(model.parts('GarageJamb').length, 0);
  }
});

test('vitrines e portas abertas ocupam vãos na parede e são exportadas no OBJ', () => {
  const parameters = copyPreset('cartoonTownhouse');
  using model = prepareModel({
    ...parameters,
    architecture: { hasCommercialGroundFloor: true, balconyDoors: 'open', hasExternalStair: true },
  });
  const front = parameters.depth / 2;
  const ground = new Raycaster(new Vector3(parameters.width * 0.31, parameters.foundationHeight + 0.8, front + 0.38),
    new Vector3(0, 0, -1), 0, 0.8);
  const balcony = new Raycaster(new Vector3(parameters.width * 0.11, parameters.foundationHeight + parameters.floorHeight + 0.8, front + 0.45),
    new Vector3(0, 0, -1), 0, 0.8);
  assert.ok(ground.intersectObjects(model.parts('ShopDisplayGlass')).length > 0);
  assert.equal(ground.intersectObjects(model.parts('WallPanel')).length, 0);
  assert.equal(balcony.intersectObjects(model.parts('WallPanel')).length, 0);
  assert.equal(balcony.intersectObjects(model.parts('BalconySlidingGlass')).length, 0);
  assert.ok(model.parts('ShopAwningStripe').length > 1);
  assert.ok(model.parts('ShopLetter').length > 1);
  assert.ok(model.parts('ExternalStairTread').length > 1);
  const object = serializeWavefrontObject(model.group, 'cartoonTownhouse', new Date('2026-01-01T00:00:00Z'));
  assert.match(object, /\no ShopDisplayGlass\n/);
  assert.match(object, /\no BalconySlidingGlass\n/);
});

test('janelas de canto têm vidro nos dois planos e o vão saliente sai da fachada', () => {
  const parameters = { ...copyPreset('cartoonTownhouse'), width: 8 };
  using model = prepareModel({
    ...parameters,
    architecture: { hasBayWindows: true, hasCornerWindows: true, shutters: 'open' },
  });
  const cornerGlass = model.parts('CornerWindowGlass');
  assert.equal(cornerGlass.length, parameters.floors * 2);
  assert.ok(cornerGlass.some(mesh => mesh.getWorldPosition(new Vector3()).z > parameters.depth / 2));
  assert.ok(cornerGlass.some(mesh => mesh.getWorldPosition(new Vector3()).x > parameters.width / 2));
  assert.ok(model.parts('BayWindowGlass').some(mesh => mesh.getWorldPosition(new Vector3()).z > parameters.depth / 2 + 0.4));
  assert.ok(model.parts('ShutterLouver').length > 0);

  using closed = prepareModel({ ...parameters, architecture: { shutters: 'closed' } });
  assert.ok(closed.parts('ShutterLouver').length > 0);
  assert.equal(model.parts('Pillar_0_3').length, 0);
});

test('águas-furtadas, suportes técnicos, letreiro e alpendre funcionam com telhados de duas e quatro águas', () => {
  const options: Partial<ArchitectureOptions> = {
    hasDormers: true, hasElevatorTower: true, hasWaterTank: true, hasAntennas: true, hasNeonSign: true,
    hasPorch: true, pergola: 'yard',
  };
  for (const roofType of ['gable', 'hip'] as const) {
    using model = prepareModel({ ...copyPreset('cartoonTownhouse'), roofType, architecture: options });
    for (const name of ['DormerGlass', 'RoofEquipmentSupport', 'ElevatorTower', 'WaterTank', 'AntennaMast',
      'NeonTube', 'PorchColumn', 'PergolaBeam']) {
      assert.ok(model.parts(name).length > 0, `${roofType}: ${name}`);
    }
  }
  using flat = prepareModel({ ...copyPreset('modernHouse'), architecture: { ...options, pergola: 'terrace' } });
  assert.equal(flat.parts('DormerGlass').length, 0);
  assert.equal(flat.parts('RoofEquipmentSupport').length, 0);
  assert.equal(flat.parts('WaterTank').length, 1);
  assert.equal(flat.parts('PergolaPost').length, 4);
});

test('revestimento individual prevalece sobre o grupo e a receita omite opções restauradas', () => {
  const base = copyPreset('urbanBuilding');
  const ground = setArchitectureOption(base, 'groundWallTexture', 'concrete');
  const upper = setArchitectureOption(ground, 'upperWallTexture', 'stucco');
  const parameters = setFloorWallTexture(upper, 2, 'wood');
  using model = prepareModel(parameters);
  for (const [name, texture] of [['Floor_1_Body', 'concrete'], ['Floor_2_Body', 'wood'], ['Floor_3_Body', 'stucco']] as const) {
    const [floor] = model.parts(name);
    assert.ok(floor);
    assert.ok(!Array.isArray(floor.material));
    assert.equal(floor.material.userData.textureKey, texture);
  }

  const { shader } = createInitialState();
  assert.match(serializeRecipe(parameters, shader), /"floorWallTextures":\s*{\s*"2": "wood"/);
  const restored = setFloorWallTexture(setArchitectureOption(upper, 'upperWallTexture', 'inherit'), 2, 'inherit');
  assert.deepEqual(restored.architecture, { groundWallTexture: 'concrete' });
  assert.equal(setArchitectureOption(restored, 'groundWallTexture', 'inherit').architecture, undefined);
  assert.equal(base.architecture, undefined);
});
