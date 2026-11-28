import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serializeAssetRecipe } from '../src/export/asset-obj';
import { supportsShrubFoliageMode, supportsShrubStyle, supportsTreeStyle } from '../src/model/assets/compatibility';
import {
  createBotanicalShrubRecipe,
  createBoxwoodRecipe,
  createShrubRecipe,
  parseShrubRecipe,
  shrubStages,
  shrubTypes,
} from '../src/model/assets/shrub';
import type { ShrubRecipe, ShrubStyle } from '../src/model/assets/shrub';
import {
  createTreeRecipe,
  crownDefaultsV9,
  flowerDefaultsV5,
  fusionDefaultsV8,
  materialDefaultsV10,
  parseTreeRecipe,
  treePresets,
  treeSpecies,
  vegetationDefaults,
  woodDefaultsV7,
} from '../src/model/assets/tree';
import type { TreeGeneratorVersion, TreeParameters, TreeRecipe, TreeSpecies, VegetationOptions } from '../src/model/assets/tree';
import { styleFields, treeStyles } from '../src/model/assets/vegetation-style';
import type { StyleOptions, TreeStyle } from '../src/model/assets/vegetation-style';

const treeVersions: readonly TreeGeneratorVersion[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const shrubStyles: readonly ShrubStyle[] = ['cartoon', 'stylized', 'low-poly', 'hand-painted', 'toon', 'voxel', 'retro-ps1'];
const lods = [0, 1, 2] as const;

function defaultStyleOptions(style: TreeStyle): StyleOptions | undefined {
  const fields = styleFields[style];
  if (fields.length === 0) return undefined;
  return Object.fromEntries(fields.map(([key, , , , , defaultValue]) => [key, defaultValue])) as StyleOptions;
}

function createTreeMatrixRecipe(
  generatorVersion: TreeGeneratorVersion,
  species: TreeSpecies,
  lod: TreeRecipe['lod'],
  style: TreeStyle = 'faceted',
  form: TreeParameters['form'] = 'tree',
): TreeRecipe {
  const base = createTreeRecipe(species, `PC-MATRIX-${generatorVersion}-${species}-${lod}`);
  const parameters: TreeParameters = {
    ...base.parameters,
    ...(generatorVersion >= 3 ? { form } : {}),
  };
  if (form === 'shrub') {
    parameters.height = 1.45;
    parameters.trunkRadius = 0.075;
  }

  const options: VegetationOptions = {};
  if (generatorVersion >= 4) Object.assign(options, vegetationDefaults, { bloomStage: 'foliage', crownShape: 'natural' });
  if (generatorVersion >= 5) Object.assign(options, flowerDefaultsV5);
  if (generatorVersion >= 6) options.corollaFraction = 0.15;
  if (generatorVersion >= 7) Object.assign(options, woodDefaultsV7);
  if (generatorVersion >= 8) Object.assign(options, fusionDefaultsV8);
  if (generatorVersion >= 9) Object.assign(options, crownDefaultsV9);
  if (generatorVersion >= 10) Object.assign(options, materialDefaultsV10);

  return {
    ...base,
    generatorVersion,
    style,
    ...(defaultStyleOptions(style) === undefined ? {} : { styleOptions: defaultStyleOptions(style) }),
    lod,
    parameters: { ...parameters, ...options },
  };
}

function assertTreeRoundTrip(recipe: TreeRecipe): void {
  const serialized = serializeAssetRecipe(recipe);
  const raw = JSON.parse(serialized) as unknown;
  assert.deepEqual(parseTreeRecipe(raw), recipe);
  assert.equal((raw as { generatorVersion: number }).generatorVersion, recipe.generatorVersion);
}

function assertShrubRoundTrip(recipe: ShrubRecipe): void {
  const serialized = serializeAssetRecipe(recipe);
  const raw = JSON.parse(serialized) as unknown;
  assert.deepEqual(parseShrubRecipe(raw), recipe);
  assert.equal((raw as { generatorVersion: number }).generatorVersion, recipe.generatorVersion);
}

test('V1–V10 faceted preservam espécies, LODs e round-trip JSON', () => {
  for (const generatorVersion of treeVersions) {
    for (const species of treeSpecies) {
      for (const lod of lods) {
        assertTreeRoundTrip(createTreeMatrixRecipe(generatorVersion, species, lod));
      }
    }
  }
});

test('matriz de estilos de árvore coincide com o parser', () => {
  for (const generatorVersion of treeVersions) {
    const forms: readonly TreeParameters['form'][] = generatorVersion >= 3 ? ['tree', 'shrub'] : ['tree'];
    for (const style of treeStyles) {
      for (const form of forms) {
        const recipe = createTreeMatrixRecipe(generatorVersion, 'oak', 0, style, form);
        if (supportsTreeStyle(generatorVersion, style, form)) assertTreeRoundTrip(recipe);
        else assert.throws(() => parseTreeRecipe(recipe));
      }
    }
  }
});

test('ipês ornamentais são compatíveis de V4 a V10 e mantêm a receita', () => {
  for (const generatorVersion of treeVersions) {
    const recipe = createTreeMatrixRecipe(generatorVersion, 'oak', 0);
    recipe.parameters = { ...recipe.parameters, ornamental: 'ipe-yellow', bloomStage: 'bloom' };
    if (generatorVersion >= 4) assertTreeRoundTrip(recipe);
    else assert.throws(() => parseTreeRecipe(recipe));
  }
});

test('V1 e V3 de arbustos preservam 6 tipos × 7 estilos × 3 LODs', () => {
  for (const type of shrubTypes) {
    for (const style of shrubStyles) {
      for (const lod of lods) {
        const legacy = { ...createShrubRecipe(type, `PC-MATRIX-V1-${type}-${style}-${lod}`, style), lod };
        assertShrubRoundTrip(legacy);

        const botanical = { ...createBotanicalShrubRecipe(type, `PC-MATRIX-V3-${type}-${style}-${lod}`, style), lod };
        assert.equal(
          botanical.foliageMode,
          supportsShrubFoliageMode(3, style, 'hybrid') ? 'hybrid' : 'individual',
        );
        assertShrubRoundTrip(botanical);
      }
    }
  }
});

test('matriz V2 aceita somente buxinho Stylized sem florada', () => {
  for (const type of shrubTypes) {
    for (const style of shrubStyles) {
      for (const stage of shrubStages) {
        const recipe: ShrubRecipe = {
          ...createBoxwoodRecipe(`PC-MATRIX-V2-${type}-${style}-${stage}`),
          style,
          parameters: { ...createShrubRecipe(type).parameters, stage },
          lod: 0,
        };
        if (supportsShrubStyle(2, style, type, stage)) assertShrubRoundTrip(recipe);
        else assert.throws(() => parseShrubRecipe(recipe));
      }
    }
  }
});

test('V2 preserva o mesmo contrato em todos os LODs', () => {
  for (const lod of lods) assertShrubRoundTrip({ ...createBoxwoodRecipe(), lod });
});

test('presets base continuam sendo receitas V10 válidas', () => {
  for (const species of treeSpecies) {
    const recipe = createTreeRecipe(species);
    assert.equal(recipe.parameters.height, treePresets[species].height);
    assertTreeRoundTrip(recipe);
  }
});
